// The venue's base map for one level and its permanent areas (halls, rooms, restrooms…).

import { useState } from 'react';
import type { Area, Level, Pt, Venue } from '../types';
import { venuePath, wsUrl } from '../api';
import { levelLabel, t } from '../model';
import { labelPoint, roundPt } from '../geometry';
import { useDoc } from '../useDoc';
import { MapCanvas, type DrawMode } from '../components/MapCanvas';
import { AreaDetails } from '../components/AreaDetails';
import { prepareUpload, UploadReport, type PendingUpload } from '../components/MapUpload';
import { FileButton, SaveStatus } from '../components/ui';

export function LevelEditor({ venueId, levelId }: { venueId: string; levelId: string }) {
  const { data: venue, update, status } = useDoc<Venue>(venuePath(venueId));
  const [tool, setTool] = useState<DrawMode>('select');
  const [selected, setSelected] = useState<string | null>(null);
  const [pending, setPending] = useState<PendingUpload | null>(null);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState('');

  if (!venue) return <main className="page"><p className="muted">Loading…</p></main>;
  const level = venue.levels.find(l => l.id === levelId);
  if (!level) return <main className="page"><p>Level not found. <a href={`#/venue/${venueId}`}>Back</a></p></main>;
  const loc = venue.defaultLocale;

  const setLevel = (fn: (l: Level) => Level) => update(v => ({ ...v, levels: v.levels.map(l => (l.id === levelId ? fn(l) : l)) }));
  const setArea = (code: string, patch: Partial<Area>) => setLevel(l => ({ ...l, areas: l.areas.map(a => (a.code === code ? { ...a, ...patch } : a)) }));

  const upload = async (file: File) => {
    setError('');
    try { setPending(await prepareUpload(file, `venues/${venueId}`, levelId, level.areas, [])); }
    catch (e) { setError((e as Error).message); }
  };

  const draw = (shape: Pt[]) => {
    let n = 1;
    while (level.areas.some(a => a.code === `new-${n}`)) n++;
    const code = `new-${n}`;
    setLevel(l => ({ ...l, areas: [...l.areas, { code, kind: 'room', shape, label: roundPt(labelPoint(shape)), origin: 'drawn' }] }));
    setSelected(code);
    setTool('select');
  };

  const area = level.areas.find(a => a.code === selected);
  const shown = level.areas.filter(a => !filter || a.code.toLowerCase().includes(filter.toLowerCase()) || t(a.name, loc).toLowerCase().includes(filter.toLowerCase()));

  return (
    <div className="workbench">
      <header className="bar">
        <nav className="crumbs">
          <a href="#/">Venues</a> / <a href={`#/venue/${venueId}`}>{t(venue.name, loc, venueId)}</a> / <span>{levelLabel(level, loc)}</span>
          <SaveStatus status={status} />
        </nav>
        <div className="row">
          <FileButton accept=".svg,.png,.jpg,.jpeg,.webp" onFile={upload} className={level.map ? '' : 'primary'}>{level.map ? 'Replace base map' : 'Upload base map'}</FileButton>
        </div>
      </header>
      {error && <p className="error banner">{error}</p>}

      <div className="panes">
        <aside className="side">
          <h3>Permanent areas <span className="count">{level.areas.length}</span></h3>
          <p className="muted small">Spaces that stay the same at every event. Events reuse their names and kinds when their own maps use the same codes.</p>
          <input placeholder="Filter" value={filter} onChange={e => setFilter(e.target.value)} />
          <ul className="area-list">
            {shown.map(a => (
              <li key={a.code} className={a.code === selected ? 'on' : ''} onClick={() => setSelected(a.code)}>
                <span className="code">{a.code}</span>
                <span className="grow">{t(a.name, loc)}</span>
                <span className="tag">{a.kind}</span>
              </li>
            ))}
          </ul>
        </aside>

        <section className="stage">
          <div className="toolbar">
            <div className="seg">
              <button className={tool === 'select' ? 'on' : ''} onClick={() => setTool('select')}>Select</button>
              <button className={tool === 'rect' ? 'on' : ''} onClick={() => setTool('rect')} disabled={!level.map}>Rectangle</button>
              <button className={tool === 'polygon' ? 'on' : ''} onClick={() => setTool('polygon')} disabled={!level.map}>Polygon</button>
            </div>
          </div>
          {level.map ? (
            <MapCanvas
              src={wsUrl(level.map.file)} width={level.map.width} height={level.map.height} background={level.map.background}
              areas={level.areas.map(a => ({ key: a.code, code: a.code, shape: a.shape, label: a.label, selected: a.code === selected, filled: !!a.name }))}
              mode={tool}
              onAreaClick={k => setSelected(k)}
              onBackgroundClick={() => setSelected(null)}
              onDraw={draw}
            />
          ) : (
            <div className="empty-state center">
              <p>Upload the base map for this level. An SVG whose shapes follow the naming convention gives you areas straight away; with a PNG or JPG you draw them.</p>
              <FileButton accept=".svg,.png,.jpg,.jpeg,.webp" onFile={upload} className="primary">Upload base map</FileButton>
            </div>
          )}
        </section>

        <aside className="side right">
          {area ? (
            <>
              <h3>Area</h3>
              <AreaDetails
                area={area} locales={venue.locales}
                onChange={p => setArea(area.code, p)}
                onRename={code => { if (!level.areas.some(a => a.code === code)) { setArea(area.code, { code }); setSelected(code); } }}
                onDelete={() => { setLevel(l => ({ ...l, areas: l.areas.filter(a => a.code !== area.code) })); setSelected(null); }}
              />
            </>
          ) : (
            <div className="muted small">
              <h3>Map</h3>
              {level.map ? <p>{level.map.originalName}<br />{Math.round(level.map.width)} × {Math.round(level.map.height)}<br />Uploaded {new Date(level.map.uploadedAt).toLocaleString()}</p> : <p>No map yet.</p>}
              {level.map && (
                <label><span className="lbl">Background color</span>
                  <input type="color" value={level.map.background ?? '#ffffff'} onChange={e => setLevel(l => ({ ...l, map: l.map && { ...l.map, background: e.target.value } }))} />
                </label>
              )}
              <p>Select an area to name it or change its kind.</p>
            </div>
          )}
        </aside>
      </div>

      {pending && (
        <UploadReport
          pending={pending} hadMap={!!level.map}
          onCancel={() => setPending(null)}
          onApply={() => { setLevel(l => ({ ...l, map: { ...pending.asset, background: l.map?.background }, areas: pending.areas })); setPending(null); setSelected(null); }}
        />
      )}
    </div>
  );
}
