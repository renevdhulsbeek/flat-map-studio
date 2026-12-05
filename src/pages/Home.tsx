import { useEffect, useState } from 'react';
import type { Venue } from '../types';
import { list, readJson, venuePath, writeJson } from '../api';
import { slug } from '../model';
import { loadExample } from '../example';
import { go } from '../router';

export function Home() {
  const [venues, setVenues] = useState<Venue[] | null>(null);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [adding, setAdding] = useState(false);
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
    const venue: Venue = { id, name: name.trim(), levels: [] };
    await writeJson(venuePath(id), venue);
    go(`/venue/${id}`);
  };

  const example = async () => {
    setBusy(true); setError('');
    try { go(await loadExample()); } catch (e) { setError(String((e as Error).message ?? e)); } finally { setBusy(false); }
  };

  return (
    <main className="page">
      <header className="page-head">
        <div className="eyebrow">Flat Map Studio</div>
        <h1>Venues</h1>
        <p className="lead">Each venue keeps its levels, base maps and permanent spaces. Events at the venue add their own booth layouts and sponsors.</p>
      </header>

      {venues === null ? <p className="muted">Loading…</p> : (
        <ul className="cards">
          {venues.map(v => (
            <li key={v.id}>
              <a href={`#/venue/${v.id}`} className="card">
                <span>
                  <strong>{v.name || v.id}</strong>
                  <span className="muted small"> · {v.levels.length} level{v.levels.length === 1 ? '' : 's'}</span>
                </span>
                <span className="arrow" aria-hidden>
                  {/* "arrow.right" from the design: 14px, medium weight, in a 40px round frame. */}
                  <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d="M1.5 7h11M8 2.5 12.5 7 8 11.5" /></svg>
                </span>
              </a>
            </li>
          ))}
          {venues.length === 0 && !adding && (
            <li className="empty-state">
              <p>No venues yet. Create one, or load an example to see how it works.</p>
              <button className="btn primary" onClick={example} disabled={busy}>{busy ? 'Loading example…' : 'Load example venue'}</button>
            </li>
          )}
        </ul>
      )}

      {adding ? (
        <section className="panel">
          <h2>New venue</h2>
          <div className="row wrap">
            <label className="grow"><span className="lbl">Name</span><input autoFocus value={name} onChange={e => { setName(e.target.value); setError(''); }} onKeyDown={e => e.key === 'Enter' && create()} placeholder="e.g. Javits Center North" /></label>
            <button className="btn cta lg" onClick={create} disabled={!slug(name)}>Create venue</button>
            <button className="btn ghost lg" onClick={() => { setAdding(false); setName(''); setError(''); }}>Cancel</button>
          </div>
          <p className="muted small" style={{ marginTop: 10 }}>ID: <code>{slug(name) || '…'}</code></p>
          {error && <p className="error">{error}</p>}
        </section>
      ) : venues !== null && (
        <div className="row" style={{ marginTop: 24 }}>
          <button className="btn cta lg" onClick={() => setAdding(true)}><span aria-hidden>+</span> Add Venue</button>
          {venues.length > 0 && !venues.some(v => v.id === 'example-expo') && <button className="btn ghost" onClick={example} disabled={busy}>Load example venue</button>}
        </div>
      )}
    </main>
  );
}
