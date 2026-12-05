// Talks to the local workspace server (server/workspace.ts).

export const wsUrl = (path: string) => '/ws/' + path.split('/').map(encodeURIComponent).join('/');

export async function list(dir: string): Promise<{ name: string; dir: boolean }[]> {
  const res = await fetch('/api/files?dir=' + encodeURIComponent(dir));
  return res.ok ? res.json() : [];
}

export async function readJson<T>(path: string): Promise<T | null> {
  const res = await fetch(wsUrl(path), { cache: 'no-store' });
  return res.ok ? res.json() : null;
}

export async function readText(path: string): Promise<string> {
  const res = await fetch(wsUrl(path), { cache: 'no-store' });
  if (!res.ok) throw new Error(`Could not read ${path}`);
  return res.text();
}

export async function writeFile(path: string, data: Blob | string): Promise<void> {
  const res = await fetch(wsUrl(path), { method: 'PUT', body: data });
  if (!res.ok) throw new Error(`Could not save ${path}`);
}

export const writeJson = (path: string, data: unknown) => writeFile(path, JSON.stringify(data, null, 2) + '\n');

export async function removeFile(path: string): Promise<void> {
  await fetch(wsUrl(path), { method: 'DELETE' });
}

export const venuePath = (venueId: string) => `venues/${venueId}/venue.json`;
export const eventDir = (venueId: string, eventId: string) => `venues/${venueId}/events/${eventId}`;
export const eventPath = (venueId: string, eventId: string) => `${eventDir(venueId, eventId)}/event.json`;
