import { useCallback, useEffect, useRef, useState } from 'react';
import { readJson, writeJson } from './api';

/** Loads a JSON file from the workspace and saves every change back, shortly after it's made. */
export function useDoc<T>(path: string | null) {
  const [data, setState] = useState<T | null>(null);
  const [status, setStatus] = useState<'loading' | 'missing' | 'saved' | 'saving' | 'error'>('loading');
  const timer = useRef<number | undefined>(undefined);
  const latest = useRef<T | null>(null);

  useEffect(() => {
    if (!path) return;
    let live = true;
    setStatus('loading');
    readJson<T>(path).then(d => {
      if (!live) return;
      latest.current = d;
      setState(d);
      setStatus(d ? 'saved' : 'missing');
    });
    return () => { live = false; };
  }, [path]);

  const flush = useCallback(async () => {
    window.clearTimeout(timer.current);
    if (!path || !latest.current) return;
    try { await writeJson(path, latest.current); setStatus('saved'); } catch { setStatus('error'); }
  }, [path]);

  const update = useCallback((fn: (d: T) => T) => {
    setState(prev => {
      if (!prev) return prev;
      const next = fn(prev);
      latest.current = next;
      return next;
    });
    setStatus('saving');
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(flush, 400);
  }, [flush]);

  // Don't lose the last edit when leaving the page.
  useEffect(() => () => { if (timer.current) void flush(); }, [flush]);

  return { data, update, status, flush };
}
