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
  const text = { saving: 'Saving…', saved: 'All changes saved', error: 'Could not save', loading: 'Loading…', missing: '' }[status] ?? '';
  return <span className={'save-status ' + status}>{text}</span>;
}

/** One text field per locale. */
export function LocalizedInput({ value, locales, onChange, placeholder }: { value: Record<string, string> | undefined; locales: string[]; onChange: (v: Record<string, string>) => void; placeholder?: string }) {
  return (
    <div className="i18n">
      {locales.map(l => (
        <label key={l}>
          <span>{l.toUpperCase()}</span>
          <input
            value={value?.[l] ?? ''}
            placeholder={placeholder}
            onChange={e => {
              const next = { ...(value ?? {}) };
              if (e.target.value) next[l] = e.target.value; else delete next[l];
              onChange(next);
            }}
          />
        </label>
      ))}
    </div>
  );
}

export function FileButton({ accept, onFile, children, className = '' }: { accept: string; onFile: (f: File) => void; children: ReactNode; className?: string }) {
  return (
    <label className={'btn ' + className}>
      {children}
      <input type="file" accept={accept} hidden onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) onFile(f); }} />
    </label>
  );
}

export function Logo({ url, name, size = 28 }: { url?: string; name: string; size?: number }) {
  const initials = name.split(/\s+/).map(w => w[0]).join('').slice(0, 2).toUpperCase();
  return url
    ? <img className="logo" src={url} alt="" width={size} height={size} loading="lazy" onError={e => { (e.target as HTMLImageElement).style.visibility = 'hidden'; }} />
    : <span className="logo initials" style={{ width: size, height: size }}>{initials}</span>;
}
