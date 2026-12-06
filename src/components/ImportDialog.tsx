import { useState } from 'react';
import type { EventDoc, Poi, PoiType } from '../types';
import { diffPois, fixPrimary, parsePois, type PoiDiff } from '../model';
import { Dropdown, FileButton, Modal } from './ui';

/** Imports a catalog feed (e.g. the sponsors JSON). Re-importing the same feed updates names and
 *  logos, adds new items and reports removed ones; assignments of removed items are flagged in Checks. */
export function ImportDialog({ ev, onClose, onApply }: { ev: EventDoc; onClose: () => void; onApply: (next: EventDoc) => void }) {
  const [type, setType] = useState<PoiType>('sponsor');
  const [file, setFile] = useState<{ name: string; pois: Poi[] } | null>(null);
  const [diff, setDiff] = useState<PoiDiff | null>(null);
  const [error, setError] = useState('');

  const read = async (f: File, as: PoiType = type) => {
    setError(''); setDiff(null); setFile(null);
    try {
      const pois = parsePois(JSON.parse(await f.text()), as);
      if (!pois.length) throw new Error('No items with an id and a name found in this file.');
      const wrongEvent = pois.filter(p => !p.id.endsWith(ev.id)).length;
      setFile({ name: f.name, pois });
      setDiff(diffPois(ev.pois, pois, as, ev.assignments));
      if (wrongEvent === pois.length && /_[a-z0-9]+$/.test(pois[0].id)) setError(`These ids don't end in this event's code (${ev.id}). Is this the feed for another event?`);
    } catch (e) {
      setError(e instanceof SyntaxError ? "This file isn't valid JSON." : (e as Error).message);
    }
  };

  const apply = () => {
    if (!file) return;
    const others = ev.pois.filter(p => p.type !== type);
    let assignments = ev.assignments;
    for (const p of file.pois) assignments = fixPrimary(assignments, p.id);
    onApply({
      ...ev,
      pois: [...others, ...file.pois],
      assignments,
      poiSources: [...ev.poiSources.filter(s => s.type !== type), { type, fileName: file.name, importedAt: new Date().toISOString(), count: file.pois.length }],
    });
    onClose();
  };

  const source = ev.poiSources.find(s => s.type === type);

  return (
    <Modal title="Import POIs" onClose={onClose} actions={<>
      <button className="btn" onClick={onClose}>Cancel</button>
      <button className="btn primary" disabled={!diff} onClick={apply}>Import {file?.pois.length ?? ''} items</button>
    </>}>
      <p className="muted">Import the catalog feed as it is. Only the id, name, tier, logo and categories are used. The app keeps getting names and descriptions from the catalog; the export only says where each id is.</p>
      <div className="row">
        <label><span className="lbl">Feed</span>
          <Dropdown value={type} onChange={e => { setType(e.target.value as PoiType); setFile(null); setDiff(null); }}>
            <option value="sponsor">Sponsors</option>
            <option value="session">Sessions</option>
            <option value="other">Other</option>
          </Dropdown>
        </label>
        <FileButton accept=".json,application/json" onFile={f => read(f)}>Choose JSON file…</FileButton>
      </div>
      {source && <p className="muted small">Last import: {source.fileName}, {source.count} items, {new Date(source.importedAt).toLocaleString()}.</p>}
      {error && <p className="callout warn">{error}</p>}
      {diff && file && (
        <ul className="diff">
          <li>{file.name}: {file.pois.length} items</li>
          {diff.kept > 0 && <li className="ok">{diff.kept} already here{diff.renamed.length > 0 && `, ${diff.renamed.length} renamed`}</li>}
          {diff.added.length > 0 && <li className="add">{diff.added.length} new: {diff.added.slice(0, 8).map(p => p.name).join(', ')}{diff.added.length > 8 ? '…' : ''}</li>}
          {diff.removed.length > 0 && (
            <li className="del">
              {diff.removed.length} no longer in the feed: {diff.removed.slice(0, 8).map(p => p.name).join(', ')}{diff.removed.length > 8 ? '…' : ''}
              {diff.removed.some(p => p.assigned) && <> — their places on the map show up in Checks</>}
            </li>
          )}
        </ul>
      )}
    </Modal>
  );
}
