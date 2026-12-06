// Talks to the local workspace server (server/workspace.ts).
//
// A production build has no workspace server (it only runs inside `npm run dev`), so it runs as a
// demo: it reads the snapshot in public/demo/ (see scripts/snapshot-demo.mjs) and keeps every
// change in memory, so edits work until the page reloads and nothing is saved.

export const DEMO = import.meta.env.PROD;

const encode = (path: string) => path.split('/').map(encodeURIComponent).join('/');

/** Demo changes: a written file, or null for a deleted one. */
const changes = new Map<string, Blob | null>();
const blobUrls = new Map<Blob, string>();
let demoIndex: Promise<Record<string, { name: string; dir: boolean }[]>> | null = null;

export function wsUrl(path: string): string {
  if (!DEMO) return '/ws/' + encode(path);
  const changed = changes.get(path);
  if (changed) {
    if (!blobUrls.has(changed)) blobUrls.set(changed, URL.createObjectURL(changed));
    return blobUrls.get(changed)!;
  }
  return '/demo/' + encode(path);
}

async function fetchFile(path: string): Promise<Response | null> {
  if (DEMO && changes.has(path)) {
    const blob = changes.get(path);
    return blob ? new Response(blob) : null;
  }
  const res = await fetch(wsUrl(path), { cache: 'no-store' });
  // A static host may answer a missing file with the app's index.html.
  if (!res.ok || (DEMO && path.endsWith('.json') && res.headers.get('content-type')?.includes('text/html'))) return null;
  return res;
}

export async function list(dir: string): Promise<{ name: string; dir: boolean }[]> {
  if (!DEMO) {
    const res = await fetch('/api/files?dir=' + encodeURIComponent(dir));
    return res.ok ? res.json() : [];
  }
  demoIndex ??= fetch('/demo/index.json').then(r => (r.ok ? r.json() : {})).catch(() => ({}));
  const entries = new Map(((await demoIndex)[dir] ?? []).map(e => [e.name, e]));
  const prefix = dir ? dir + '/' : '';
  for (const [path, blob] of changes) {
    if (!path.startsWith(prefix)) continue;
    const [name, ...rest] = path.slice(prefix.length).split('/');
    if (blob) entries.set(name, { name, dir: rest.length > 0 });
    else if (rest.length === 0) entries.delete(name);
  }
  return [...entries.values()];
}

export async function readJson<T>(path: string): Promise<T | null> {
  const res = await fetchFile(path);
  return res ? res.json() : null;
}

export async function readText(path: string): Promise<string> {
  const res = await fetchFile(path);
  if (!res) throw new Error(`Could not read ${path}`);
  return res.text();
}

export async function writeFile(path: string, data: Blob | string): Promise<void> {
  if (DEMO) { changes.set(path, typeof data === 'string' ? new Blob([data]) : data); return; }
  const res = await fetch(wsUrl(path), { method: 'PUT', body: data });
  if (!res.ok) throw new Error(`Could not save ${path}`);
}

export const writeJson = (path: string, data: unknown) => writeFile(path, JSON.stringify(data, null, 2) + '\n');

export async function removeFile(path: string): Promise<void> {
  if (DEMO) { changes.set(path, null); return; }
  await fetch(wsUrl(path), { method: 'DELETE' });
}

export const venuePath = (venueId: string) => `venues/${venueId}/venue.json`;
export const eventDir = (venueId: string, eventId: string) => `venues/${venueId}/events/${eventId}`;
export const eventPath = (venueId: string, eventId: string) => `${eventDir(venueId, eventId)}/event.json`;
