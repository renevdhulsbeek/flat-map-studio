import type { Issue } from '../validate';
import { Modal } from './ui';

export function ChecksDialog({ issues, onClose, onGo, onRemoveOrphans }: { issues: Issue[]; onClose: () => void; onGo: (i: Issue) => void; onRemoveOrphans: () => void }) {
  const errors = issues.filter(i => i.severity === 'error');
  const warnings = issues.filter(i => i.severity === 'warning');
  const row = (i: Issue, k: number) => (
    <li key={k} className={i.severity}>
      <span className="grow">{i.message}</span>
      {i.levelId && <button className="link small" onClick={() => onGo(i)}>Show</button>}
      {i.fix === 'remove-orphans' && <button className="link small" onClick={onRemoveOrphans}>Remove</button>}
    </li>
  );
  return (
    <Modal title="Checks" onClose={onClose} wide>
      {issues.length === 0 && <p className="callout ok">Everything checks out. Ready to export.</p>}
      {errors.length > 0 && <><h3>Must fix before export</h3><ul className="issues">{errors.map(row)}</ul></>}
      {warnings.length > 0 && <><h3>Worth a look</h3><ul className="issues">{warnings.map(row)}</ul></>}
    </Modal>
  );
}
