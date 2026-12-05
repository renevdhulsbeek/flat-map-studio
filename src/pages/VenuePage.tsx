import { useEffect, useState } from 'react';
import type { EventDoc, Level, Venue } from '../types';
import { eventPath, list, readJson, venuePath, writeJson, wsUrl } from '../api';
import { levelLabel, newEvent, slug, t } from '../model';
import { useDoc } from '../useDoc';
import { go } from '../router';
import { LocalizedInput, SaveStatus } from '../components/ui';

export function VenuePage({ venueId }: { venueId: string }) {
  const { data: venue, update, status } = useDoc<Venue>(venuePath(venueId));
  const [events, setEvents] = useState<EventDoc[]>([]);
  const [lvl, setLvl] = useState({ number: '', name: '' });
  const [evForm, setEvForm] = useState({ id: '', name: '', copy: '' });
  const [newLocale, setNewLocale] = useState('');

  useEffect(() => {
    (async () => {
      const dirs = (await list(`venues/${venueId}/events`)).filter(d => d.dir);
      const docs = await Promise.all(dirs.map(d => readJson<EventDoc>(eventPath(venueId, d.name))));
      setEvents(docs.filter((e): e is EventDoc => !!e));
    })();
  }, [venueId]);

  if (status === 'missing') return <main className="page narrow"><p>This venue doesn't exist. <a href="#/">Back to venues</a></p></main>;
  if (!venue) return <main className="page narrow"><p className="muted">Loading…</p></main>;
  const loc = venue.defaultLocale;

  const setLevels = (fn: (l: Level[]) => Level[]) => update(v => ({ ...v, levels: fn(v.levels).sort((a, b) => b.number - a.number) }));

  const addLevel = () => {
    const number = parseInt(lvl.number, 10);
    if (!Number.isFinite(number)) return;
    const id = `L${number}`.replace('-', 'B');
    if (venue.levels.some(l => l.id === id)) return;
    setLevels(ls => [...ls, { id, number, name: lvl.name.trim() ? { [loc]: lvl.name.trim() } : {}, areas: [] }]);
    setLvl({ number: '', name: '' });
  };

  const createEvent = async () => {
    const id = slug(evForm.id);
    if (!id || !evForm.name.trim() || events.some(e => e.id === id)) return;
    const from = events.find(e => e.id === evForm.copy) ?? null;
    await writeJson(eventPath(venue.id, id), newEvent(venue, id, evForm.name.trim(), from));
    go(`/venue/${venue.id}/event/${id}`);
  };

  return (
    <main className="page">
      <nav className="crumbs"><a href="#/">Venues</a> / <span>{t(venue.name, loc, venue.id)}</span><SaveStatus status={status} /></nav>

      <div className="columns">
        <section className="panel">
          <h2>Venue</h2>
          <span className="lbl">Name</span>
          <LocalizedInput locales={venue.locales} value={venue.name} onChange={name => update(v => ({ ...v, name }))} />
          <span className="lbl">Languages</span>
          <div className="row wrap">
            {venue.locales.map(l => (
              <span key={l} className={'chip' + (l === loc ? ' on' : '')}>
                <button className="link" title="Make this the fallback language" onClick={() => update(v => ({ ...v, defaultLocale: l }))}>{l.toUpperCase()}</button>
                {venue.locales.length > 1 && <button className="icon small" title="Remove" onClick={() => update(v => ({ ...v, locales: v.locales.filter(x => x !== l), defaultLocale: v.defaultLocale === l ? v.locales.find(x => x !== l)! : v.defaultLocale }))}>✕</button>}
              </span>
            ))}
            <input className="tiny" value={newLocale} placeholder="add" onChange={e => setNewLocale(e.target.value)} onKeyDown={e => {
              const code = newLocale.trim();
              if (e.key === 'Enter' && /^[a-z]{2}(-[A-Z]{2})?$/.test(code) && !venue.locales.includes(code)) { update(v => ({ ...v, locales: [...v.locales, code] })); setNewLocale(''); }
            }} />
          </div>
          <p className="muted small">The highlighted language is the fallback. Every name needs it.</p>
        </section>

        <section className="panel">
          <h2>Events</h2>
          {events.length === 0 && <p className="muted">No events yet.</p>}
          <ul className="list">
            {events.map(e => (
              <li key={e.id}>
                <a href={`#/venue/${venue.id}/event/${e.id}`}><strong>{e.name}</strong></a>
                <span className="muted small"> {e.id} · {e.pois.length} POIs · {e.lastExport ? `exported ${new Date(e.lastExport.at).toLocaleString()}` : 'not exported'}</span>
              </li>
            ))}
          </ul>
          <h3>New event</h3>
          <div className="row wrap">
            <label><span className="lbl">Event code</span><input value={evForm.id} onChange={e => setEvForm({ ...evForm, id: e.target.value })} placeholder="wtnyc26dec" /></label>
            <label className="grow"><span className="lbl">Name</span><input value={evForm.name} onChange={e => setEvForm({ ...evForm, name: e.target.value })} placeholder="World Tour New York" /></label>
          </div>
          {events.length > 0 && (
            <label><span className="lbl">Start from</span>
              <select value={evForm.copy} onChange={e => setEvForm({ ...evForm, copy: e.target.value })}>
                <option value="">An empty event</option>
                {events.map(e => <option key={e.id} value={e.id}>The maps and booths of {e.name}</option>)}
              </select>
            </label>
          )}
          <p className="muted small">Use the event code from the catalog, so exports match its POI ids.</p>
          <button className="btn primary" onClick={createEvent} disabled={!slug(evForm.id) || !evForm.name.trim()}>Create event</button>
        </section>
      </div>

      <section className="panel">
        <h2>Levels</h2>
        <p className="muted">The base map of each level and its permanent spaces. Events use these unless they upload a map of their own.</p>
        <table className="levels">
          <thead><tr><th>Level</th><th>Name</th><th>Base map</th><th>Areas</th><th /></tr></thead>
          <tbody>
            {venue.levels.map(l => (
              <tr key={l.id}>
                <td><strong>{l.number}</strong> <span className="muted small">{l.id}</span></td>
                <td><LocalizedInput locales={venue.locales} value={l.name} placeholder={`Level ${l.number}`} onChange={name => setLevels(ls => ls.map(x => x.id === l.id ? { ...x, name } : x))} /></td>
                <td>{l.map ? <img className="thumb small" src={wsUrl(l.map.file)} alt="" /> : <span className="muted">None</span>}</td>
                <td>{l.areas.length}</td>
                <td className="actions">
                  <a className="btn small" href={`#/venue/${venue.id}/level/${l.id}`}>Edit map</a>
                  <button className="icon" title="Delete level" onClick={() => confirm(`Delete ${levelLabel(l, loc)} and its areas?`) && setLevels(ls => ls.filter(x => x.id !== l.id))}>✕</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="row wrap add-level">
          <label><span className="lbl">Floor number</span><input className="tiny" type="number" value={lvl.number} onChange={e => setLvl({ ...lvl, number: e.target.value })} /></label>
          <label className="grow"><span className="lbl">Name ({loc.toUpperCase()})</span><input value={lvl.name} onChange={e => setLvl({ ...lvl, name: e.target.value })} placeholder="Exhibition Hall" onKeyDown={e => e.key === 'Enter' && addLevel()} /></label>
          <button className="btn" onClick={addLevel} disabled={!lvl.number}>Add level</button>
        </div>
      </section>
    </main>
  );
}
