import type { Area, AreaKind, Poi } from '../types';
import { AREA_KINDS } from '../types';
import { Dropdown, LogoTile, XIcon } from './ui';

const NAMED: AreaKind[] = ['room', 'hall', 'stage', 'lounge', 'food'];
const label = (k: string) => k.charAt(0).toUpperCase() + k.slice(1).replace(/-/g, ' ');

interface Props {
  area: Area & { scope?: 'venue' | 'event' };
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

/** The right panel for a selected booth or other area: its kind, its name, and the POIs placed in it. */
export function AreaDetails({ area, inherited, pois, onChange, onRename, onDelete, onUnassign, onPrimary, onPickPoi }: Props) {
  return (
    <div className="area-details">
      {area.origin === 'drawn' && !inherited && onRename && (
        <label>
          <span className="lbl">Code</span>
          <input defaultValue={area.code} key={area.code} onBlur={e => e.target.value.trim() && e.target.value.trim() !== area.code && onRename(e.target.value.trim())} />
        </label>
      )}

      <Dropdown aria-label="Kind" value={area.kind} disabled={inherited} onChange={e => onChange?.({ kind: e.target.value as AreaKind })}>
        {AREA_KINDS.map(k => <option key={k} value={k}>{label(k)}</option>)}
      </Dropdown>
      {inherited && <p className="muted small">From the venue: edit it on the venue page.</p>}

      {(NAMED.includes(area.kind) || area.name) && (
        <label>
          <span className="lbl">Name</span>
          {inherited
            ? <div className="value">{area.name || '—'}</div>
            : <input value={area.name ?? ''} placeholder={area.code} onChange={e => onChange?.({ name: e.target.value || undefined })} />}
        </label>
      )}

      {pois && (
        <section className="area-pois">
          <h4>Points of interest</h4>
          {pois.length === 0 && <p className="empty">None yet. Pick a POI in the list, then click this area.</p>}
          <ul>
            {pois.map(({ poi, primary, multi }) => (
              <li key={poi.id}>
                {/* List item from the design: 44px tile, 1px #e5e5e5 border, 32px logo. */}
                <LogoTile url={poi.logoUrl} name={poi.name} size={44} logoSize={32} />
                <button className="body grow" onClick={() => onPickPoi?.(poi.id)} title={`Show ${poi.name}`}>
                  <span className="name">{poi.name}</span>
                  {(poi.tier ?? poi.type) && <span className="sub">{poi.tier ?? poi.type}</span>}
                </button>
                {multi && (primary
                  ? <span className="tag">main booth</span>
                  : <button className="link small" onClick={() => onPrimary?.(poi.id)}>make main</button>)}
                <button className="close" title="Remove from this area" aria-label={`Remove ${poi.name} from this area`} onClick={() => onUnassign?.(poi.id)}><XIcon /></button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {area.origin === 'drawn' && !inherited && onDelete && <button className="btn danger small" onClick={onDelete}>Delete area</button>}
    </div>
  );
}
