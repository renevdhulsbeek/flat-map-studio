import { useEffect, useState } from 'react';
import type { EventDoc, Level, Venue } from '../types';
import { eventPath, list, readJson, venuePath, writeJson, wsUrl } from '../api';
import { levelLabel, newEvent, slug } from '../model';
import { useDoc } from '../useDoc';
import { go } from '../router';
import { SaveStatus } from '../components/ui';

export function VenuePage({ venueId }: { venueId: string }) {
  const { data: venue, update, status } = useDoc<Venue>(venuePath(venueId));
  const [events, setEvents] = useState<EventDoc[]>([]);
  const [lvl, setLvl] = useState({ number: '', name: '' });
  const [evForm, setEvForm] = useState({ id: '', name: '', copy: '' });
  const [adding, setAdding] = useState(false);
  const [addingLevel, setAddingLevel] = useState(false);

  useEffect(() => {
    (async () => {
      const dirs = (await list(`venues/${venueId}/events`)).filter(d => d.dir);
      const docs = await Promise.all(dirs.map(d => readJson<EventDoc>(eventPath(venueId, d.name))));
      setEvents(docs.filter((e): e is EventDoc => !!e));
    })();
  }, [venueId]);

  if (status === 'missing') return <main className="page narrow"><p>This venue doesn't exist. <a href="#/">Back to venues</a></p></main>;
  if (!venue) return <main className="page narrow"><p className="muted">Loading…</p></main>;

  const setLevels = (fn: (l: Level[]) => Level[]) => update(v => ({ ...v, levels: fn(v.levels).sort((a, b) => b.number - a.number) }));

  const addLevel = () => {
    const number = parseInt(lvl.number, 10);
    if (!Number.isFinite(number)) return;
    const id = `L${number}`.replace('-', 'B');
    if (venue.levels.some(l => l.id === id)) return;
    setLevels(ls => [...ls, { id, number, name: lvl.name.trim(), areas: [] }]);
    setLvl({ number: '', name: '' });
    setAddingLevel(false);
  };
  const lvlTaken = lvl.number !== '' && venue.levels.some(l => l.id === `L${parseInt(lvl.number, 10)}`.replace('-', 'B'));

  const createEvent = async () => {
    const id = slug(evForm.id);
    if (!id || !evForm.name.trim() || events.some(e => e.id === id)) return;
    const from = events.find(e => e.id === evForm.copy) ?? null;
    await writeJson(eventPath(venue.id, id), newEvent(venue, id, evForm.name.trim(), from));
    go(`/venue/${venue.id}/event/${id}`);
  };

  return (
    <main className="page">
      <nav className="crumbs"><a href="#/">Venues</a> / <span>{venue.name || venue.id}</span><SaveStatus status={status} /></nav>

      <header className="page-head">
        <input className="title-input" aria-label="Venue name" value={venue.name} placeholder="Venue name" onChange={e => update(v => ({ ...v, name: e.target.value }))} />
      </header>

      <section className="panel">
        <h2>Events</h2>
        <table className="levels events">
          <thead><tr><th>Event</th><th>Code</th><th>POIs</th><th>Last export</th><th /></tr></thead>
          <tbody>
            {events.length === 0 && !adding && <tr><td colSpan={5} className="muted">No events yet.</td></tr>}
            {events.map(e => {
              const placed = new Set(e.assignments.map(a => a.poiId)).size;
              return (
                <tr key={e.id}>
                  <td><a className="event-title" href={`#/venue/${venue.id}/event/${e.id}`}>{e.name}</a></td>
                  <td><code>{e.id}</code></td>
                  <td>{placed} / {e.pois.length} placed</td>
                  <td>{e.lastExport ? <>Revision {e.lastExport.revision} <span className="muted small">· {new Date(e.lastExport.at).toLocaleString()}</span></> : <span className="muted">Not exported</span>}</td>
                  <td className="actions"><a className="btn small" href={`#/venue/${venue.id}/event/${e.id}`}>Open</a></td>
                </tr>
              );
            })}
            {adding ? (
              <tr className="new-event">
                <td colSpan={5}>
                  <div className="row wrap">
                    <label><span className="lbl">Event code</span><input autoFocus value={evForm.id} onChange={e => setEvForm({ ...evForm, id: e.target.value })} placeholder="wtnyc26dec" /></label>
                    <label className="grow"><span className="lbl">Name</span><input value={evForm.name} onChange={e => setEvForm({ ...evForm, name: e.target.value })} placeholder="World Tour New York" onKeyDown={e => e.key === 'Enter' && createEvent()} /></label>
                    {events.length > 0 && (
                      <label className="grow"><span className="lbl">Start from</span>
                        <select value={evForm.copy} onChange={e => setEvForm({ ...evForm, copy: e.target.value })}>
                          <option value="">An empty event</option>
                          {events.map(e => <option key={e.id} value={e.id}>The maps and booths of {e.name}</option>)}
                        </select>
                      </label>
                    )}
                    <button className="btn cta lg" onClick={createEvent} disabled={!slug(evForm.id) || !evForm.name.trim()}>Create event</button>
                    <button className="btn ghost lg" onClick={() => { setAdding(false); setEvForm({ id: '', name: '', copy: '' }); }}>Cancel</button>
                  </div>
                  <p className="muted small">Use the event code from the catalog, so exports match its POI ids.{slug(evForm.id) && events.some(e => e.id === slug(evForm.id)) && <span className="error"> An event with this code already exists.</span>}</p>
                </td>
              </tr>
            ) : (
              <tr className="add-row">
                <td colSpan={5}><button className="btn cta lg" onClick={() => setAdding(true)}><span aria-hidden>+</span> Add Event</button></td>
              </tr>
            )}
          </tbody>
        </table>
      </section>

      <section className="panel">
        <h2>Levels</h2>
        <p className="muted">The base map of each level and its permanent spaces. Events use these unless they upload a map of their own.</p>
        <table className="levels events">
          <thead><tr><th>Level</th><th>Name</th><th>Base map</th><th>Areas</th><th /></tr></thead>
          <tbody>
            {venue.levels.map(l => (
              <tr key={l.id}>
                <td><strong>{l.number}</strong></td>
                <td><input value={l.name} placeholder={`Level ${l.number}`} onChange={e => setLevels(ls => ls.map(x => x.id === l.id ? { ...x, name: e.target.value } : x))} /></td>
                <td>{l.map ? <a className="thumb-link" href={`#/venue/${venue.id}/level/${l.id}`} title={`Edit the map of ${levelLabel(l)}`}><img className="thumb small" src={wsUrl(l.map.file)} alt={`Map of ${levelLabel(l)}`} /></a> : <span className="muted">None</span>}</td>
                <td>{l.areas.length}</td>
                <td className="actions">
                  <a className="btn small" href={`#/venue/${venue.id}/level/${l.id}`}>Edit map</a>
                  <button className="remove" title="Delete level" aria-label={`Delete ${levelLabel(l)}`} onClick={() => confirm(`Delete ${levelLabel(l)} and its areas?`) && setLevels(ls => ls.filter(x => x.id !== l.id))}>
                    {/* "Remove" from the design: a 17×19 trash icon in a 40×40 hit area. */}
                    <svg width="17" height="19" viewBox="0 0 17 19" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                      <path d="M1 4.25h15M6 4.25V2.5a1 1 0 0 1 1-1h3a1 1 0 0 1 1 1v1.75M2.75 4.25l.9 12.1a1.6 1.6 0 0 0 1.6 1.5h6.5a1.6 1.6 0 0 0 1.6-1.5l.9-12.1M6.5 7.5v7M8.5 7.5v7M10.5 7.5v7" />
                    </svg>
                  </button>
                </td>
              </tr>
            ))}
            {venue.levels.length === 0 && !addingLevel && <tr><td colSpan={5} className="muted">No levels yet.</td></tr>}
            {addingLevel ? (
              <tr className="new-event">
                <td colSpan={5}>
                  <div className="row wrap">
                    <label><span className="lbl">Floor number</span><input autoFocus className="tiny" type="number" value={lvl.number} onChange={e => setLvl({ ...lvl, number: e.target.value })} /></label>
                    <label className="grow"><span className="lbl">Name</span><input value={lvl.name} onChange={e => setLvl({ ...lvl, name: e.target.value })} placeholder="Exhibition Hall" onKeyDown={e => e.key === 'Enter' && addLevel()} /></label>
                    <button className="btn cta lg" onClick={addLevel} disabled={!lvl.number || lvlTaken}>Add Level</button>
                    <button className="btn ghost lg" onClick={() => { setAddingLevel(false); setLvl({ number: '', name: '' }); }}>Cancel</button>
                  </div>
                  <p className="muted small">Use the floor number signed in the venue; basements are negative.{lvlTaken && <span className="error"> This venue already has floor {lvl.number}.</span>}</p>
                </td>
              </tr>
            ) : (
              <tr className="add-row">
                <td colSpan={5}><button className="btn cta lg" onClick={() => setAddingLevel(true)}><span aria-hidden>+</span> Add Level</button></td>
              </tr>
            )}
          </tbody>
        </table>
      </section>
    </main>
  );
}
