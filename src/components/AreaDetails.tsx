import type { Area, AreaKind, Poi } from '../types';
import { AREA_KINDS } from '../types';
import { LocalizedInput, Logo } from './ui';

const NAMED: AreaKind[] = ['room', 'hall', 'stage', 'lounge', 'food'];

interface Props {
  area: Area & { scope?: 'venue' | 'event' };
  locales: string[];
  /** Read-only: a venue area seen from an event. */
  inherited?: boolean;
  pois?: { poi: Poi; primary: boolean; multi: boolean }[];
  onChange?: (patch: Partial<Area>) => void;
  onRename?: (code: string) => void;
  onDelete?: () => void;
  onUnassign?: (poiId: string) => void;
  onPrimary?: (poiId: string) => void;
  onPickPoi?: (poiId: string) => void;
}

export function AreaDetails({ area, locales, inherited, pois, onChange, onRename, onDelete, onUnassign, onPrimary, onPickPoi }: Props) {
  return (
    <div className="area-details">
      <div className="row">
        <label className="grow">
          <span className="lbl">Code</span>
          {area.origin === 'drawn' && !inherited && onRename
            ? <input defaultValue={area.code} key={area.code} onBlur={e => e.target.value.trim() && e.target.value.trim() !== area.code && onRename(e.target.value.trim())} />
            : <div className="value">{area.code}</div>}
        </label>
        <label>
          <span className="lbl">Kind</span>
          <select value={area.kind} disabled={inherited} onChange={e => onChange?.({ kind: e.target.value as AreaKind })}>
            {AREA_KINDS.map(k => <option key={k} value={k}>{k}</option>)}
          </select>
        </label>
      </div>
      <p className="muted small">
        {inherited ? 'From the venue: edit it on the venue page.' : area.origin === 'svg' ? 'From the SVG: reshape or rename it in the design file.' : 'Drawn here.'}
      </p>

      {(NAMED.includes(area.kind) || area.name) && (
        <div>
          <span className="lbl">Name</span>
          {inherited
            ? <div className="value">{Object.values(area.name ?? {})[0] ?? '—'}</div>
            : <LocalizedInput locales={locales} value={area.name} placeholder={area.code} onChange={name => onChange?.({ name: Object.keys(name).length ? name : undefined })} />}
        </div>
      )}

      {pois && (
        <div>
          <span className="lbl">POIs here</span>
          {pois.length === 0 && <p className="muted small">None yet. Pick a POI in the list, then click this area.</p>}
          <ul className="poi-mini">
            {pois.map(({ poi, primary, multi }) => (
              <li key={poi.id}>
                <Logo url={poi.logoUrl} name={poi.name} size={22} />
                <button className="link grow" onClick={() => onPickPoi?.(poi.id)}>{poi.name}</button>
                {multi && (primary
                  ? <span className="tag">main booth</span>
                  : <button className="link small" onClick={() => onPrimary?.(poi.id)}>make main</button>)}
                <button className="icon" title="Remove from this area" onClick={() => onUnassign?.(poi.id)}>✕</button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {area.origin === 'drawn' && !inherited && onDelete && <button className="btn danger small" onClick={onDelete}>Delete area</button>}
    </div>
  );
}
