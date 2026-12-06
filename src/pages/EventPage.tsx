// One event: its maps per level, the POIs from the catalog, and which POIs are where.
//
// Two modes:
//   Assign  (event ops): pick a POI in the list, click its booth(s) on the map.
//   Shapes  (designers): upload or replace the event's map for a level, draw areas on image maps.

import { useEffect, useMemo, useState } from 'react';
import type { Area, EventDoc, EventLevel, Pt, Venue } from '../types';
import { areaId } from '../types';
import { eventDir, eventPath, venuePath, wsUrl } from '../api';
import { levelLabel, renameAreaInAssignments, resolveLevel, setPrimary, toggleAssignment, fixPrimary } from '../model';
import { labelPoint, roundPt } from '../geometry';
import { validateEvent } from '../validate';
import { useDoc } from '../useDoc';
import { MapCanvas, type DrawMode } from '../components/MapCanvas';
import { AreaDetails } from '../components/AreaDetails';
import { prepareUpload, UploadReport, type PendingUpload } from '../components/MapUpload';
import { FileButton, LogoTile, ReturnIcon, SaveStatus, SegmentFilter, ToggleChip, XIcon } from '../components/ui';
import homeIcon from '../assets/home.svg';
import levelsIcon from '../assets/levels.svg';
import { ImportDialog } from '../components/ImportDialog';
import { ChecksDialog } from '../components/ChecksDialog';
import { ExportDialog } from '../components/ExportDialog';

type Mode = 'assign' | 'shapes';
type PoiFilter = 'all' | 'unmapped' | 'mapped';

export function EventPage({ venueId, eventId }: { venueId: string; eventId: string }) {
  const venueDoc = useDoc<Venue>(venuePath(venueId));
  const { data: ev, update, status } = useDoc<EventDoc>(eventPath(venueId, eventId));
  const venue = venueDoc.data;

  const [levelId, setLevelId] = useState<string | null>(null);
  const [mode, setMode] = useState<Mode>('assign');
  const [tool, setTool] = useState<DrawMode>('select');
  const [poiId, setPoiId] = useState<string | null>(null);
  const [selArea, setSelArea] = useState<string | null>(null);
  const [hoverPoi, setHoverPoi] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [poiFilter, setPoiFilter] = useState<PoiFilter>('all');
  const [focus, setFocus] = useState<{ shape: Pt[]; n: number; zoom?: boolean } | null>(null);
  const [pending, setPending] = useState<PendingUpload | null>(null);
  const [dialog, setDialog] = useState<'import' | 'checks' | 'export' | null>(null);
  const [showAreas, setShowAreas] = useState(true);
  const [showTips, setShowTips] = useState(false);
  const [error, setError] = useState('');

  const issues = useMemo(() => (venue && ev ? validateEvent(venue, ev) : []), [venue, ev]);

  // While placing a sponsor: Enter is "Done", Esc deselects it (both end placing). Left alone while
  // typing, on a focused button (Enter clicks it already) and while a dialog is open.
  useEffect(() => {
    if (!poiId || mode !== 'assign' || dialog || pending) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Enter' && e.key !== 'Escape') return;
      const t = e.target as HTMLElement;
      if (t.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName)) return;
      if (e.key === 'Enter' && t.closest('button, a, label')) return;
      e.preventDefault();
      setPoiId(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [poiId, mode, dialog, pending]);

  if (status === 'missing') return <main className="page narrow"><p>This event doesn't exist. <a href={`#/venue/${venueId}`}>Back to the venue</a></p></main>;
  if (!venue || !ev) return <main className="page"><p className="muted">Loading…</p></main>;

  const level = venue.levels.find(l => l.id === (levelId ?? ev.defaultLevelId)) ?? venue.levels[0];
  if (!level) return <main className="page narrow"><p>This venue has no levels yet. <a href={`#/venue/${venueId}`}>Add levels first.</a></p></main>;
  const r = resolveLevel(venue, ev, level);
  const ownAreas: Area[] = ev.levels[level.id]?.areas ?? [];

  const poisById = new Map(ev.pois.map(p => [p.id, p]));
  const assigned = (pid: string) => ev.assignments.filter(a => a.poiId === pid);
  const poi = poiId ? poisById.get(poiId) : undefined;
  const poiAreas = new Set(poi ? assigned(poi.id).map(a => a.areaId) : []);

  const setEventLevel = (fn: (l: EventLevel) => EventLevel) =>
    update(e => ({ ...e, levels: { ...e.levels, [level.id]: fn(e.levels[level.id] ?? { areas: [] }) } }));

  // ---- POIs ------------------------------------------------------------------------------------

  const q = query.trim().toLowerCase();
  const shownPois = ev.pois
    .filter(p => !q || p.name.toLowerCase().includes(q) || p.tier?.toLowerCase().includes(q))
    .filter(p => poiFilter === 'all' || (poiFilter === 'mapped') === assigned(p.id).length > 0)
    .sort((a, b) => a.name.localeCompare(b.name));

  const pickPoi = (id: string | null) => {
    setPoiId(id);
    if (!id) return;
    // The right panel shows the booth when one is selected, so let go of it to show the sponsor.
    setSelArea(null);
    const mine = assigned(id);
    const main = mine.find(a => a.primary) ?? mine[0];
    if (!main) return;
    const [lid, code] = [main.areaId.split('/')[0], main.areaId.slice(main.areaId.indexOf('/') + 1)];
    const lv = venue.levels.find(l => l.id === lid);
    if (!lv) return;
    setLevelId(lid);
    const a = resolveLevel(venue, ev, lv).areas.find(x => x.code === code);
    // Show the whole map at 100% with the sponsor's booths highlighted, rather than zooming in.
    if (a) setFocus({ shape: a.shape, n: Date.now(), zoom: false });
  };

  // ---- map interaction -------------------------------------------------------------------------

  const clickArea = (code: string) => {
    const id = areaId(level.id, code);
    // While placing a sponsor, keep its details in the right panel; its "Placed in" list updates as you click.
    if (mode === 'assign' && poi) { update(e => ({ ...e, assignments: toggleAssignment(e.assignments, poi.id, id) })); return; }
    setSelArea(code);
  };

  const draw = (shape: Pt[]) => {
    let n = 1;
    while (r.areas.some(a => a.code === `new-${n}`)) n++;
    const code = `new-${n}`;
    setEventLevel(l => ({ ...l, areas: [...l.areas, { code, kind: 'booth', shape, label: roundPt(labelPoint(shape)), origin: 'drawn' }] }));
    setSelArea(code);
    setTool('select');
  };

  const upload = async (file: File) => {
    setError('');
    try { setPending(await prepareUpload(file, eventDir(venueId, eventId), level.id, ownAreas, ev.assignments)); }
    catch (e) { setError((e as Error).message); }
  };

  const area = r.areas.find(a => a.code === selArea);
  const areaKey = area ? areaId(level.id, area.code) : '';
  const areaPois = area
    ? ev.assignments.filter(a => a.areaId === areaKey).map(a => {
        const p = poisById.get(a.poiId);
        return p ? { poi: p, primary: !!a.primary, multi: assigned(p.id).length > 1 } : null;
      }).filter((x): x is NonNullable<typeof x> => !!x)
    : [];

  const errors = issues.filter(i => i.severity === 'error').length;
  const warnings = issues.length - errors;

  // Where a POI is, per level: "Level 1 - Booth 204A, 204B", or a room's name ("Level 2 - Room 201").
  const areasByLevel = new Map(venue.levels.map(l => [l.id, new Map(resolveLevel(venue, ev, l).areas.map(a => [a.code, a]))]));
  const placedIn = (p: { id: string }) => venue.levels.map(l => {
    const codes = assigned(p.id).filter(a => a.areaId.startsWith(l.id + '/')).map(a => a.areaId.slice(l.id.length + 1));
    if (!codes.length) return '';
    const found = codes.map(c => areasByLevel.get(l.id)?.get(c));
    const what = found.every(a => !a || a.kind === 'booth')
      ? `Booth ${codes.join(', ')}`
      : found.map((a, i) => a?.name || codes[i]).join(', ');
    return `Level ${l.number} - ${what}`;
  }).filter(Boolean).join(' · ');
  const modeSwitch = (
    <div className="seg-switch">
      <button className={mode === 'assign' ? 'on' : ''} onClick={() => { setMode('assign'); setTool('select'); }}>Assign POIs</button>
      <button className={mode === 'shapes' ? 'on' : ''} onClick={() => { setMode('shapes'); setPoiId(null); }}>Maps &amp; Shapes</button>
    </div>
  );

  return (
    <div className="workbench">
      <header className="bar">
        <nav className="crumbs">
          <a href="#/" className="home" aria-label="Venues"><img src={homeIcon} alt="" width={20} height={18} /></a>
          <a href="#/">Venues</a> / <a href={`#/venue/${venueId}`}>{venue.name || venueId}</a> / <span>{ev.name}</span>
        </nav>
        <SaveStatus status={status} />
        <div className="row">
          <button className="btn" onClick={() => setDialog('import')}>Import POIs</button>
          <button className="btn check-btn" onClick={() => setDialog('checks')}>
            Check {issues.length > 0 && <span className={'count-badge' + (errors ? ' err' : '')} title={`${errors} errors, ${warnings} warnings`}>{issues.length}</span>}
          </button>
          <button className="btn cta" onClick={() => setDialog('export')}>Export</button>
        </div>
      </header>
      {error && <p className="error banner">{error}</p>}

      <div className="panes">
        {/* ---- left: POIs (assign) or areas (shapes) ---- */}
        <aside className="side">
          {mode === 'assign' ? (
            <>
              <div className="top-section">
                <h3>Points of Interest</h3>
                {ev.pois.length > 0 && <>
                  <input className="search" placeholder="Search name or tier" value={query} onChange={e => setQuery(e.target.value)} />
                  <SegmentFilter<PoiFilter>
                    label="Show"
                    value={poiFilter}
                    onChange={f => { setPoiFilter(f); setShowTips(f === 'mapped'); }}
                    options={[{ value: 'all', label: 'All' }, { value: 'mapped', label: 'Placed' }, { value: 'unmapped', label: 'Not Placed' }]}
                  />
                </>}
              </div>
              {ev.pois.length === 0 ? (
                <div className="empty-state">
                  <p className="small">Import the sponsor feed to start placing sponsors on the map.</p>
                  <button className="btn cta" onClick={() => setDialog('import')}>Import POIs</button>
                </div>
              ) : (
                <>
                  <ul className="poi-list">
                    {shownPois.map(p => {
                      const where = placedIn(p);
                      return (
                        <li key={p.id} className={p.id === poiId ? 'on' : ''} onClick={() => pickPoi(p.id === poiId ? null : p.id)}
                          onMouseEnter={() => setHoverPoi(p.id)} onMouseLeave={() => setHoverPoi(h => (h === p.id ? null : h))}>
                          <LogoTile url={p.logoUrl} name={p.name} bordered={p.id !== poiId} />
                          <span className="grow">
                            <span className="name">{p.name}</span>
                            <span className="sub">{where || (p.tier ?? p.type)}</span>
                          </span>
                          <span className={'status ' + (where ? 'placed' : 'todo')} title={where ? 'Placed' : 'Not placed'} />
                        </li>
                      );
                    })}
                  </ul>
                </>
              )}
            </>
          ) : (
            <>
              <div className="side-head">
                <h3>Areas on this level</h3>
                <p>{r.areas.length} areas</p>
              </div>
              <ul className="area-list">
                {r.areas.map(a => (
                  <li key={a.code} className={a.code === selArea ? 'on' : ''} onClick={() => { setSelArea(a.code); setFocus({ shape: a.shape, n: Date.now() }); }}>
                    <span className="code">{a.code}</span>
                    <span className="grow muted small">{(a.name ?? '')}</span>
                    {a.scope === 'venue' && <span className="tag muted" title="From the venue">venue</span>}
                    <span className="tag">{a.kind}</span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </aside>

        {/* ---- center: map ---- */}
        <section className="stage">
          <div className="toolbar">
            <div className="tabs">
              <img className="tabs-icon" src={levelsIcon} alt="" width={48} height={48} />
              {venue.levels.map(l => (
                <button key={l.id} className={l.id === level.id ? 'on' : ''} onClick={() => { setLevelId(l.id); setSelArea(null); }}>
                  {l.number} - {levelLabel(l)}
                </button>
              ))}
            </div>
            <div className="row">
              {mode === 'shapes' && (
                <div className="seg-switch small">
                  <button className={tool === 'select' ? 'on' : ''} onClick={() => setTool('select')}>Select</button>
                  <button className={tool === 'rect' ? 'on' : ''} onClick={() => setTool('rect')} disabled={!r.map}>Rectangle</button>
                  <button className={tool === 'polygon' ? 'on' : ''} onClick={() => setTool('polygon')} disabled={!r.map}>Polygon</button>
                </div>
              )}
              <div className="toggles">
                {mode === 'assign' && <ToggleChip label="Tooltips" on={showTips} onChange={setShowTips} />}
                <ToggleChip label="Areas" on={showAreas} onChange={setShowAreas} />
              </div>
            </div>
          </div>

          {mode === 'shapes' && (
            <div className="source-bar">
              {r.overridden
                ? <>Event map: <strong>{r.map?.originalName}</strong>
                    <FileButton accept=".svg,.png,.jpg,.jpeg,.webp" onFile={upload} className="small">Replace</FileButton>
                    <button className="btn small" onClick={() => confirm('Go back to the venue\'s base map for this level? The event map and its areas are removed from this event.') && setEventLevel(() => ({ areas: [] }))}>Use venue map</button></>
                : <>{r.map ? <>Venue base map: <strong>{r.map.originalName}</strong></> : 'This level has no base map.'}
                    <FileButton accept=".svg,.png,.jpg,.jpeg,.webp" onFile={upload} className="small primary">Upload event map</FileButton></>}
            </div>
          )}

          {mode === 'assign' && poi && (
            <div className="assign-bar">
              <span className="grow">Click areas to place <strong>{poi.name}</strong>. Click again to remove.</span>
              <button className="done" onClick={() => setPoiId(null)} aria-keyshortcuts="Enter">Done <ReturnIcon /></button>
            </div>
          )}

          {r.map ? (
            <MapCanvas
              src={wsUrl(r.map.file)} width={r.map.width} height={r.map.height} background={r.map.background}
              showAreas={showAreas}
              areas={r.areas.map(a => {
                const id = areaId(level.id, a.code);
                const here = ev.assignments.filter(x => x.areaId === id);
                const names = here.map(x => poisById.get(x.poiId)?.name).filter(Boolean).join(', ');
                return {
                  // Sponsor names above the area: always with the Tooltips toggle on; otherwise on hover, and kept
                  // while the area, or a sponsor in it, is picked or hovered in the list.
                  tooltip: mode === 'assign' && names ? names : undefined,
                  pinTooltip: showTips || a.code === selArea || here.some(x => x.poiId === hoverPoi || x.poiId === poiId),
                  key: a.code, code: a.code, shape: a.shape, label: a.label,
                  highlight: poiAreas.has(id),
                  selected: a.code === selArea,
                  filled: ev.assignments.some(x => x.areaId === id),
                  inherited: a.scope === 'venue' && mode === 'shapes',
                  muted: mode === 'assign' && !!poi && a.kind !== 'booth' && !poiAreas.has(id),
                };
              })}
              mode={mode === 'shapes' ? tool : 'select'}
              onAreaClick={clickArea}
              onBackgroundClick={() => setSelArea(null)}
              onDraw={draw}
              focus={focus}
              footer={modeSwitch}
            />
          ) : (
            <>
              <div className="empty-state center">
                <p>No map for {levelLabel(level)} yet. Upload one for this event, or add a base map on the venue page.</p>
                <FileButton accept=".svg,.png,.jpg,.jpeg,.webp" onFile={f => { setMode('shapes'); void upload(f); }} className="primary">Upload event map</FileButton>
              </div>
              <div className="map-footer"><div className="map-footer-center">{modeSwitch}</div></div>
            </>
          )}
        </section>

        {/* ---- right: details ---- */}
        <aside className="side right">
          {area ? (
            <>
              <h3>{area.kind === 'booth' ? 'Booth' : 'Area'} {area.code}</h3>
              <AreaDetails
                area={area}
                inherited={area.scope === 'venue'}
                pois={areaPois}
                onChange={p => setEventLevel(l => ({ ...l, areas: l.areas.map(a => (a.code === area.code ? { ...a, ...p } : a)) }))}
                onRename={code => {
                  if (r.areas.some(a => a.code === code)) return;
                  update(e => {
                    const el = e.levels[level.id] ?? { areas: [] };
                    return {
                      ...e,
                      levels: { ...e.levels, [level.id]: { ...el, areas: el.areas.map(a => (a.code === area.code ? { ...a, code } : a)) } },
                      assignments: renameAreaInAssignments(e.assignments, areaKey, areaId(level.id, code)),
                    };
                  });
                  setSelArea(code);
                }}
                onDelete={() => { setEventLevel(l => ({ ...l, areas: l.areas.filter(a => a.code !== area.code) })); setSelArea(null); }}
                onUnassign={pid => update(e => ({ ...e, assignments: fixPrimary(e.assignments.filter(a => !(a.poiId === pid && a.areaId === areaKey)), pid) }))}
                onPrimary={pid => update(e => ({ ...e, assignments: setPrimary(e.assignments, pid, areaKey) }))}
                onPickPoi={pid => { setMode('assign'); pickPoi(pid); }}
              />
            </>
          ) : poi ? (
            <>
              <div className="poi-head">
                <LogoTile url={poi.logoUrl} name={poi.name} size={44} logoSize={32} />
                <span className="grow">
                  <span className="name">{poi.name}</span>
                  <span className="sub">{poi.tier ?? poi.type}</span>
                </span>
              </div>
              <h3>Placed in</h3>
              {assigned(poi.id).length === 0 ? <p className="muted">Nowhere yet. Click its booth on the map.</p> : (
                <ul className="placed-in">
                  {assigned(poi.id).map(a => {
                    const [lid, code] = [a.areaId.split('/')[0], a.areaId.slice(a.areaId.indexOf('/') + 1)];
                    const lv = venue.levels.find(l => l.id === lid);
                    return (
                      <li key={a.areaId}>
                        <button className="where grow" onClick={() => { setLevelId(lid); setSelArea(code); }}><strong>{code}</strong> - {lv ? levelLabel(lv) : lid}</button>
                        {assigned(poi.id).length > 1 && (a.primary ? <span className="tag">main booth</span> : <button className="link small" onClick={() => update(e => ({ ...e, assignments: setPrimary(e.assignments, poi.id, a.areaId) }))}>make main</button>)}
                        <button className="close" title="Remove" aria-label={`Remove from ${code}`} onClick={() => update(e => ({ ...e, assignments: toggleAssignment(e.assignments, poi.id, a.areaId) }))}><XIcon /></button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </>
          ) : (
            <div className="level-info">
              <h3>{levelLabel(level)}</h3>
              <section>
                <h4>{r.areas.length} areas, {r.areas.filter(a => a.kind === 'booth').length} booths</h4>
                <p>{mode === 'assign'
                  ? 'Pick a POI on the left, then click its booth on the map. A POI can have several booths, and a booth can hold several POIs.'
                  : 'Upload this event\'s map for the level. Named shapes in an SVG become areas; on an image, draw them.'}</p>
                <label className="first-level"><input type="radio" checked={(ev.defaultLevelId ?? venue.levels[0].id) === level.id} onChange={() => update(e => ({ ...e, defaultLevelId: level.id }))} /> Show this level first in the app</label>
              </section>
            </div>
          )}
        </aside>
      </div>

      {pending && (
        <UploadReport
          pending={pending} hadMap={r.overridden}
          onCancel={() => setPending(null)}
          onApply={() => { setEventLevel(() => ({ map: pending.asset, areas: pending.areas })); setPending(null); setSelArea(null); }}
        />
      )}
      {dialog === 'import' && <ImportDialog ev={ev} onClose={() => setDialog(null)} onApply={next => update(() => next)} />}
      {dialog === 'checks' && (
        <ChecksDialog
          issues={issues}
          onClose={() => setDialog(null)}
          onGo={i => { if (i.levelId) setLevelId(i.levelId); setDialog(null); }}
          onRemoveOrphans={() => update(e => {
            const ids = new Set<string>();
            for (const l of venue.levels) for (const a of resolveLevel(venue, e, l).areas) ids.add(areaId(l.id, a.code));
            const pois = new Set(e.pois.map(p => p.id));
            let list = e.assignments.filter(a => ids.has(a.areaId) && pois.has(a.poiId));
            for (const pid of pois) list = fixPrimary(list, pid);
            return { ...e, assignments: list };
          })}
        />
      )}
      {dialog === 'export' && (
        <ExportDialog
          venue={venue} ev={ev} issues={issues}
          onClose={() => setDialog(null)}
          onShowChecks={() => setDialog('checks')}
          onDone={rev => update(e => ({ ...e, revision: rev, lastExport: { at: new Date().toISOString(), revision: rev } }))}
        />
      )}
    </div>
  );
}
