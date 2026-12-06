// Copies the example venue from the workspace into public/demo/, so a production build (the
// Vercel deploy) can show it read-only. Run it after changing the example: npm run snapshot-demo
//
// Only the venue and event JSON and the map files they point to are copied; old map versions and
// exports stay behind. public/demo/index.json lists every folder, standing in for /api/files.

import fs from 'node:fs/promises';
import path from 'node:path';

const VENUES = ['example-expo'];
const root = path.resolve(process.env.FMS_WORKSPACE ?? 'workspace');
const out = path.resolve('public/demo');

const files = new Set();
for (const venue of VENUES) {
  const venueJson = `venues/${venue}/venue.json`;
  files.add(venueJson);
  const eventsDir = path.join(root, `venues/${venue}/events`);
  for (const e of await fs.readdir(eventsDir, { withFileTypes: true }).catch(() => [])) {
    if (e.isDirectory()) files.add(`venues/${venue}/events/${e.name}/event.json`);
  }
}
// Add every file a JSON document points to ("file": "venues/...").
for (const f of [...files]) {
  const text = await fs.readFile(path.join(root, f), 'utf8');
  for (const m of text.matchAll(/"file":\s*"([^"]+)"/g)) files.add(m[1]);
}

await fs.rm(out, { recursive: true, force: true });
const index = {};
for (const f of [...files].sort()) {
  await fs.mkdir(path.join(out, path.dirname(f)), { recursive: true });
  await fs.copyFile(path.join(root, f), path.join(out, f));
  // Register the file and each of its folders with their parent folder.
  const parts = f.split('/');
  for (let i = 0; i < parts.length; i++) {
    const dir = parts.slice(0, i).join('/');
    const entry = { name: parts[i], dir: i < parts.length - 1 };
    const list = (index[dir] ??= []);
    if (!list.some(x => x.name === entry.name)) list.push(entry);
  }
}
await fs.writeFile(path.join(out, 'index.json'), JSON.stringify(index, null, 2) + '\n');
console.log(`Copied ${files.size} files to ${path.relative(process.cwd(), out)}`);
