// A tiny local file API, served by the Vite dev server, so the editor can keep its work as plain
// files in a folder (the "workspace"). Nothing here runs in production; when the tool moves to a
// hosted backend, these four routes are what it has to provide.
//
//   GET    /api/files?dir=<path>     list a folder: [{ name, dir }]
//   GET    /ws/<path>                read a file
//   PUT    /ws/<path>                write a file (creates folders)
//   DELETE /ws/<path>                delete a file
//
// Paths are relative to the workspace folder (FMS_WORKSPACE, default ./workspace) and can't leave it.

import fs from 'node:fs/promises';
import path from 'node:path';
import type { Plugin } from 'vite';
import type { IncomingMessage, ServerResponse } from 'node:http';

const TYPES: Record<string, string> = {
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
};

export function workspaceServer(): Plugin {
  const root = path.resolve(process.env.FMS_WORKSPACE ?? 'workspace');

  function resolve(rel: string): string | null {
    const full = path.resolve(root, decodeURIComponent(rel).replace(/^\/+/, ''));
    return full === root || full.startsWith(root + path.sep) ? full : null;
  }

  async function body(req: IncomingMessage): Promise<Buffer> {
    const chunks: Buffer[] = [];
    for await (const c of req) chunks.push(c as Buffer);
    return Buffer.concat(chunks);
  }

  function send(res: ServerResponse, status: number, data: unknown, type = 'application/json') {
    res.statusCode = status;
    res.setHeader('Content-Type', type);
    res.setHeader('Cache-Control', 'no-store');
    res.end(type === 'application/json' && !Buffer.isBuffer(data) ? JSON.stringify(data) : data);
  }

  return {
    name: 'flat-map-studio-workspace',
    async configureServer(server) {
      await fs.mkdir(root, { recursive: true });
      server.config.logger.info(`  Workspace: ${root}`);

      server.middlewares.use(async (req, res, next) => {
        const url = new URL(req.url ?? '/', 'http://local');
        try {
          if (url.pathname === '/api/files' && req.method === 'GET') {
            const dir = resolve(url.searchParams.get('dir') ?? '');
            if (!dir) return send(res, 400, { error: 'Bad path' });
            const entries = await fs.readdir(dir, { withFileTypes: true }).catch(() => []);
            return send(res, 200, entries
              .filter(e => !e.name.startsWith('.'))
              .map(e => ({ name: e.name, dir: e.isDirectory() })));
          }

          if (!url.pathname.startsWith('/ws/')) return next();
          const file = resolve(url.pathname.slice(4));
          if (!file) return send(res, 400, { error: 'Bad path' });

          if (req.method === 'GET') {
            const data = await fs.readFile(file).catch(() => null);
            if (!data) return send(res, 404, { error: 'Not found' });
            return send(res, 200, data, TYPES[path.extname(file).toLowerCase()] ?? 'application/octet-stream');
          }
          if (req.method === 'PUT') {
            await fs.mkdir(path.dirname(file), { recursive: true });
            await fs.writeFile(file, await body(req));
            return send(res, 200, { ok: true });
          }
          if (req.method === 'DELETE') {
            await fs.rm(file, { force: true });
            return send(res, 200, { ok: true });
          }
          return send(res, 405, { error: 'Method not allowed' });
        } catch (err) {
          return send(res, 500, { error: String(err) });
        }
      });
    },
  };
}
