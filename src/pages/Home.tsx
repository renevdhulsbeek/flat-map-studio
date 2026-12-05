import { useEffect, useState } from 'react';
import type { Venue } from '../types';
import { list, readJson, venuePath, writeJson } from '../api';
import { slug, t } from '../model';
import { loadExample } from '../example';
import { go } from '../router';

export function Home() {
  const [venues, setVenues] = useState<Venue[] | null>(null);
  const [name, setName] = useState('');
  const [locales, setLocales] = useState('en');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    (async () => {
      const dirs = (await list('venues')).filter(d => d.dir);
      const docs = await Promise.all(dirs.map(d => readJson<Venue>(venuePath(d.name))));
      setVenues(docs.filter((v): v is Venue => !!v));
    })();
  }, []);

  const create = async () => {
    const id = slug(name);
    if (!id) return;
    if (venues?.some(v => v.id === id)) { setError('A venue with this name already exists.'); return; }
    const locs = [...new Set(locales.split(/[\s,]+/).map(s => s.trim()).filter(Boolean))];
    const venue: Venue = { id, name: { [locs[0] ?? 'en']: name.trim() }, locales: locs.length ? locs : ['en'], defaultLocale: locs[0] ?? 'en', levels: [] };
    await writeJson(venuePath(id), venue);
    go(`/venue/${id}`);
  };

  const example = async () => {
    setBusy(true); setError('');
    try { go(await loadExample()); } catch (e) { setError(String((e as Error).message ?? e)); } finally { setBusy(false); }
  };

  return (
    <main className="page narrow">
      <h1>Venues</h1>
      <p className="muted">A venue holds its levels, the base map of each level and the spaces that don't change between events: halls, rooms, restrooms, entrances. Events at the venue add their own booth layouts and POIs.</p>

      {venues === null ? <p className="muted">Loading…</p> : venues.length === 0 ? (
        <div className="empty-state">
          <p>No venues yet. Create one, or load an example to see how it works.</p>
          <button className="btn" onClick={example} disabled={busy}>{busy ? 'Loading example…' : 'Load example venue'}</button>
        </div>
      ) : (
        <ul className="cards">
          {venues.map(v => (
            <li key={v.id}>
              <a href={`#/venue/${v.id}`} className="card">
                <strong>{t(v.name, v.defaultLocale, v.id)}</strong>
                <span className="muted small">{v.levels.length} level{v.levels.length === 1 ? '' : 's'} · {v.locales.map(l => l.toUpperCase()).join(' ')}</span>
              </a>
            </li>
          ))}
        </ul>
      )}

      <section className="panel">
        <h2>New venue</h2>
        <div className="row wrap">
          <label className="grow"><span className="lbl">Name</span><input value={name} onChange={e => { setName(e.target.value); setError(''); }} placeholder="e.g. Javits Center North" /></label>
          <label><span className="lbl">Languages</span><input value={locales} onChange={e => setLocales(e.target.value)} placeholder="en, fr, de" /></label>
        </div>
        <p className="muted small">Language codes separated by commas; the first is the fallback. ID: <code>{slug(name) || '…'}</code></p>
        {error && <p className="error">{error}</p>}
        <div className="row">
          <button className="btn primary" onClick={create} disabled={!slug(name)}>Create venue</button>
          {venues && venues.length > 0 && !venues.some(v => v.id === 'example-expo') && <button className="btn" onClick={example} disabled={busy}>Load example venue</button>}
        </div>
      </section>
    </main>
  );
}
