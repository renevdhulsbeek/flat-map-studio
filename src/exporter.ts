// Builds the file the Event App reads (schema/flat-map.schema.json), renders each level's map
// to PNGs, checks the result against the schema and writes it all to the event's export folder.

import Ajv2020 from 'ajv/dist/2020';
import addFormats from 'ajv-formats';
import schema from '../schema/flat-map.schema.json';
import type { EventDoc, Venue } from './types';
import { areaId } from './types';
import { bounds, round } from './geometry';
import { resolveLevel } from './model';
import { eventDir, writeFile, writeJson, wsUrl } from './api';
import { rasterize } from './svg';

export const SCHEMA_VERSION = '1.0.0';
/** Widths of the PNG renditions, in pixels. Raster uploads never get scaled up. */
const WIDTHS = [2048, 4096];

const ajv = new Ajv2020({ allErrors: true, strict: false });
addFormats(ajv);
const check = ajv.compile(schema);

export function schemaErrors(data: unknown): string[] {
  return check(data) ? [] : (check.errors ?? []).map(e => `${e.instancePath || '(root)'} ${e.message}`);
}

export function buildExport(venue: Venue, ev: EventDoc, images: Record<string, { src: string; width: number; height: number }[]>) {
  const pois = ev.pois
    .map(p => {
      const mine = ev.assignments.filter(a => a.poiId === p.id);
      if (!mine.length) return null;
      return { id: p.id, type: p.type, areaIds: mine.map(a => a.areaId), primaryAreaId: (mine.find(a => a.primary) ?? mine[0]).areaId };
    })
    .filter(Boolean);

  const levels = venue.levels.map(level => {
    const r = resolveLevel(venue, ev, level);
    const map = r.map!;
    return {
      id: level.id,
      number: level.number,
      name: level.name,
      map: {
        width: map.width,
        height: map.height,
        ...(map.background ? { background: map.background } : {}),
        images: images[level.id] ?? [],
      },
      areas: r.areas.map(a => {
        const id = areaId(level.id, a.code);
        const poiIds = ev.assignments.filter(x => x.areaId === id).map(x => x.poiId);
        return {
          id, code: a.code, kind: a.kind,
          ...(a.name && Object.keys(a.name).length ? { name: a.name } : {}),
          shape: a.shape,
          label: a.label,
          bounds: bounds(a.shape).map(round),
          ...(poiIds.length ? { poiIds } : {}),
        };
      }),
    };
  });

  return {
    $schema: './flat-map.schema.json',
    schemaVersion: SCHEMA_VERSION,
    generatedAt: new Date().toISOString(),
    revision: ev.revision + 1,
    event: { id: ev.id, name: ev.name },
    venue: { id: venue.id, name: venue.name },
    locales: venue.locales,
    defaultLocale: venue.defaultLocale,
    defaultLevelId: ev.defaultLevelId && venue.levels.some(l => l.id === ev.defaultLevelId) ? ev.defaultLevelId : venue.levels[0]?.id,
    levels,
    pois,
  };
}

export async function runExport(venue: Venue, ev: EventDoc, onStep: (msg: string) => void) {
  const dir = `${eventDir(venue.id, ev.id)}/export`;
  const images: Record<string, { src: string; width: number; height: number }[]> = {};

  for (const level of venue.levels) {
    const map = resolveLevel(venue, ev, level).map;
    if (!map) continue;
    onStep(`Rendering ${level.id}…`);
    const ratio = map.height / map.width;
    const widths = map.format === 'svg' ? WIDTHS : [...WIDTHS.filter(w => w < map.width), map.width];
    images[level.id] = [];
    for (const w of [...new Set(widths)]) {
      const h = Math.round(w * ratio);
      const blob = await rasterize(wsUrl(map.file), w, h, map.background);
      const name = `${level.id}-${w}w.png`;
      await writeFile(`${dir}/${name}`, blob);
      images[level.id].push({ src: name, width: w, height: h });
    }
  }

  const data = buildExport(venue, ev, images);
  const errors = schemaErrors(data);
  if (errors.length) throw new Error('The export does not match the schema:\n' + errors.slice(0, 10).join('\n'));

  onStep('Writing files…');
  await writeJson(`${dir}/flat-map.json`, data);
  await writeJson(`${dir}/flat-map.schema.json`, schema);
  return { data, dir };
}
