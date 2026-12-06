import { useEffect, type ReactNode } from 'react';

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

export function SaveStatus({ status }: { status: string }) {
  const text = { saving: 'Saving…', saved: 'All Changes Saved', error: 'Could not save', loading: 'Loading…', missing: '' }[status] ?? '';
  return <span className={'save-status ' + status}>{text}</span>;
}

export function FileButton({ accept, onFile, children, className = '' }: { accept: string; onFile: (f: File) => void; children: ReactNode; className?: string }) {
  return (
    <label className={'btn ' + className}>
      {children}
      <input type="file" accept={accept} hidden onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) onFile(f); }} />
    </label>
  );
}

/** A POI logo centred in a white 44px tile, as in the POI list and details. */
export function LogoTile({ url, name, bordered = true }: { url?: string; name: string; bordered?: boolean }) {
  return <span className={'logo-tile' + (bordered ? ' bordered' : '')}><Logo url={url} name={name} size={32} /></span>;
}

// The designs use SF Symbols (xmark, plus, minus), which Apple licenses only for its own platforms,
// so these are drawn to match.
export const XIcon = ({ size = 12 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden><path d="M2 2l8 8M10 2l-8 8" /></svg>
);
export const PlusIcon = () => (
  <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden><path d="M8 1.5v13M1.5 8h13" /></svg>
);
export const MinusIcon = () => (
  <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden><path d="M1.5 8h13" /></svg>
);

export function Logo({ url, name, size = 28 }: { url?: string; name: string; size?: number }) {
  const initials = name.split(/\s+/).map(w => w[0]).join('').slice(0, 2).toUpperCase();
  return url
    ? <img className="logo" src={url} alt="" width={size} height={size} loading="lazy" onError={e => { (e.target as HTMLImageElement).style.visibility = 'hidden'; }} />
    : <span className="logo initials" style={{ width: size, height: size }}>{initials}</span>;
}
