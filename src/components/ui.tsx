import { useEffect, useLayoutEffect, useRef, useState, type ReactNode, type SelectHTMLAttributes } from 'react';
import { DEMO } from '../api';

/**
 * Segmented control. The black "selected" box is one shape that slides and resizes
 * to the option you pick, instead of jumping.
 */
export function SegmentFilter<T extends string>({ options, value, onChange, label }: { options: { value: T; label: string }[]; value: T; onChange: (v: T) => void; label?: string }) {
  const wrap = useRef<HTMLDivElement>(null);
  const [pill, setPill] = useState<{ left: number; width: number; animate: boolean } | null>(null);

  useLayoutEffect(() => {
    const el = wrap.current;
    if (!el) return;
    // Measure the chosen option; again whenever the control changes size (e.g. once fonts load).
    const measure = (animate: boolean) => {
      const btn = el.querySelector<HTMLElement>(`[data-value="${CSS.escape(value)}"]`);
      if (btn) setPill(p => ({ left: btn.offsetLeft, width: btn.offsetWidth, animate: animate && !!p }));
    };
    measure(true);
    // A new observer reports once straight away; skip that, or it would cut the slide short.
    let first = true;
    const ro = new ResizeObserver(() => { if (first) { first = false; return; } measure(false); });
    ro.observe(el);
    return () => ro.disconnect();
  }, [value]);

  return (
    <div className="segment-filter" ref={wrap} role="radiogroup" aria-label={label}>
      {pill && <span className={'segment-pill' + (pill.animate ? ' animate' : '')} style={{ transform: `translateX(${pill.left}px)`, width: pill.width }} aria-hidden />}
      {options.map(o => (
        <button key={o.value} data-value={o.value} role="radio" aria-checked={o.value === value} className={o.value === value ? 'on' : ''} onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** A labelled on/off switch: green track when on, grey when off. */
export function ToggleChip({ label, on, onChange }: { label: string; on: boolean; onChange: (on: boolean) => void }) {
  return (
    <button className="toggle-chip" role="switch" aria-checked={on} onClick={() => onChange(!on)}>
      {label}
      <span className="track" aria-hidden><span /></span>
    </button>
  );
}

export function Modal({ title, children, actions, onClose, wide }: { title: string; children: ReactNode; actions?: ReactNode; onClose: () => void; wide?: boolean }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onClose]);
  return (
    <div className="modal-back" onMouseDown={e => e.target === e.currentTarget && onClose()}>
      <div className={'modal' + (wide ? ' wide' : '')} role="dialog" aria-label={title}>
        <header><h2>{title}</h2><button className="icon" onClick={onClose} aria-label="Close">✕</button></header>
        <div className="modal-body">{children}</div>
        {actions && <footer>{actions}</footer>}
      </div>
    </div>
  );
}

/**
 * "All Changes Saved" shows only once a change has been saved (not on page load), for 4 seconds,
 * then fades out. "Saving…" and errors show while they last.
 */
export function SaveStatus({ status }: { status: string }) {
  const prev = useRef(status);
  const [justSaved, setJustSaved] = useState(false);
  useEffect(() => {
    const was = prev.current;
    prev.current = status;
    if (status !== 'saved') { setJustSaved(false); return; }
    if (was !== 'saving') return;
    setJustSaved(true);
    const t = window.setTimeout(() => setJustSaved(false), 4000);
    return () => window.clearTimeout(t);
  }, [status]);
  const text = { saving: 'Saving…', saved: 'All Changes Saved', error: 'Could not save', loading: 'Loading…', missing: '' }[status] ?? '';
  // The demo saves nothing, so it doesn't claim to.
  const hidden = (status === 'saved' && !justSaved) || (DEMO && status !== 'loading');
  return <span className={'save-status ' + status + (hidden ? ' hidden' : '')} aria-live="polite">{text}</span>;
}

export function FileButton({ accept, onFile, children, className = '' }: { accept: string; onFile: (f: File) => void; children: ReactNode; className?: string }) {
  return (
    <label className={'btn ' + className}>
      {children}
      <input type="file" accept={accept} hidden onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) onFile(f); }} />
    </label>
  );
}

/** A POI logo (28px) centred in a white 40px tile, as in the POI list and details. */
export function LogoTile({ url, name, bordered = true, size = 40, logoSize = 28 }: { url?: string; name: string; bordered?: boolean; size?: number; logoSize?: number }) {
  return <span className={'logo-tile' + (bordered ? ' bordered' : '')} style={size !== 40 ? { width: size, height: size } : undefined}><Logo url={url} name={name} size={logoSize} /></span>;
}

// The designs use SF Symbols (xmark, plus, minus), which Apple licenses only for its own platforms,
// so these are drawn to match.
export const XIcon = ({ size = 12 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden><path d="M2 2l8 8M10 2l-8 8" /></svg>
);
/** Stand-in for the SF Symbol "chevron.down". */
export const ChevronDownIcon = () => (
  <svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M2 4.25l4 4 4-4" /></svg>
);
/** Dropdown from the design: a grey 48px field with a chevron. A native select underneath, so the
 *  keyboard, screen readers and the option list work as usual. */
export function Dropdown({ className = '', children, ...props }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <span className={('dropdown ' + className).trim()}>
      <select {...props}>{children}</select>
      <ChevronDownIcon />
    </span>
  );
}
/** Stand-in for the SF Symbol "return" (↵), for the Enter-key hint. */
export const ReturnIcon = () => (
  <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M12.5 3.5v4a2 2 0 0 1-2 2H3.5M6.5 6.5l-3 3 3 3" /></svg>
);
export const PlusIcon = () => (
  <svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" aria-hidden><path d="M6 1v10M1 6h10" /></svg>
);
export const MinusIcon = () => (
  <svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" aria-hidden><path d="M1 6h10" /></svg>
);

export function Logo({ url, name, size = 28 }: { url?: string; name: string; size?: number }) {
  const initials = name.split(/\s+/).map(w => w[0]).join('').slice(0, 2).toUpperCase();
  return url
    ? <img className="logo" src={url} alt="" width={size} height={size} loading="lazy" onError={e => { (e.target as HTMLImageElement).style.visibility = 'hidden'; }} />
    : <span className="logo initials" style={{ width: size, height: size }}>{initials}</span>;
}
