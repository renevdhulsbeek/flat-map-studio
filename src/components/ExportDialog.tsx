import { useState } from 'react';
import type { EventDoc, Venue } from '../types';
import type { Issue } from '../validate';
import { runExport } from '../exporter';
import { Modal } from './ui';

export function ExportDialog({ venue, ev, issues, onClose, onShowChecks, onDone }: {
  venue: Venue; ev: EventDoc; issues: Issue[];
  onClose: () => void; onShowChecks: () => void; onDone: (revision: number) => void;
}) {
  const [step, setStep] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<{ json: string; dir: string; revision: number; areas: number; pois: number } | null>(null);
  const errors = issues.filter(i => i.severity === 'error');
  const warnings = issues.length - errors.length;

  const run = async () => {
    setBusy(true); setError('');
    try {
      const { data, dir } = await runExport(venue, ev, setStep);
      setResult({ json: JSON.stringify(data, null, 2), dir, revision: data.revision, areas: data.levels.reduce((n, l) => n + l.areas.length, 0), pois: data.pois.length });
      onDone(data.revision);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false); setStep('');
    }
  };

  const download = () => {
    if (!result) return;
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([result.json], { type: 'application/json' }));
    a.download = `${ev.id}-flat-map.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  return (
    <Modal title="Export for the Event App" onClose={onClose} actions={result
      ? <><button className="btn" onClick={download}>Download JSON</button><button className="btn primary" onClick={onClose}>Done</button></>
      : <><button className="btn" onClick={onClose}>Cancel</button><button className="btn primary" disabled={busy || errors.length > 0} onClick={run}>{busy ? step || 'Exporting…' : `Export revision ${ev.revision + 1}`}</button></>}>
      {result ? (
        <>
          <p className="callout ok">Revision {result.revision} exported: {result.areas} areas, {result.pois} POIs with a place.</p>
          <p className="muted small">Saved in the workspace at <code>{result.dir}/</code>: <code>flat-map.json</code>, a PNG per level in two sizes, and the schema it was checked against.</p>
        </>
      ) : (
        <>
          <p>Renders each level's map to PNG, writes the JSON and checks it against <code>schema/flat-map.schema.json</code>.</p>
          {errors.length > 0 && <p className="callout warn">{errors.length} problem{errors.length > 1 ? 's' : ''} must be fixed first. <button className="link" onClick={onShowChecks}>Show checks</button></p>}
          {errors.length === 0 && warnings > 0 && <p className="muted small">{warnings} warning{warnings > 1 ? 's' : ''} — export works, but <button className="link small" onClick={onShowChecks}>have a look</button>.</p>}
          {ev.lastExport && <p className="muted small">Last export: revision {ev.lastExport.revision}, {new Date(ev.lastExport.at).toLocaleString()}.</p>}
          {error && <pre className="error">{error}</pre>}
        </>
      )}
    </Modal>
  );
}
