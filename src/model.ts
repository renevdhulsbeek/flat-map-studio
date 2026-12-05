import type { Area, Assignment, EventDoc, EventLevel, I18n, Level, MapAsset, Poi, PoiType, Venue } from './types';
import { areaId } from './types';
import { sameShape } from './geometry';

export const slug = (s: string) =>
  s.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');

export const t = (s: I18n | undefined, locale: string, fallback = '') => (s && (s[locale] || Object.values(s)[0])) || fallback;

export const levelLabel = (l: Level, locale: string) => t(l.name, locale, `Level ${l.number}`);

/** What a level looks like for an event: the event's own map and areas when it has a map override;
 *  otherwise the venue's base map with its permanent areas, plus any areas drawn for the event.
 *  Areas in an event map that share a code with a venue area take the venue area's kind and name. */
export interface ResolvedLevel {
  level: Level;
  map?: MapAsset;
  overridden: boolean;
  areas: (Area & { scope: 'venue' | 'event' })[];
}

export function resolveLevel(venue: Venue, ev: EventDoc | null, level: Level): ResolvedLevel {
  const el: EventLevel | undefined = ev?.levels[level.id];
  const venueByCode = new Map(level.areas.map(a => [a.code, a]));
  if (el?.map) {
    return {
      level, map: el.map, overridden: true,
      areas: el.areas.map(a => {
        const v = venueByCode.get(a.code);
        return { ...a, kind: v && a.kind === 'booth' ? v.kind : a.kind, name: a.name ?? v?.name, scope: 'event' as const };
      }),
    };
  }
  const eventCodes = new Set((el?.areas ?? []).map(a => a.code));
  return {
    level, map: level.map, overridden: false,
    areas: [
      ...level.areas.filter(a => !eventCodes.has(a.code)).map(a => ({ ...a, scope: 'venue' as const })),
      ...(el?.areas ?? []).map(a => ({ ...a, scope: 'event' as const })),
    ],
  };
}

export function allAreaIds(venue: Venue, ev: EventDoc): Set<string> {
  const ids = new Set<string>();
  for (const l of venue.levels) for (const a of resolveLevel(venue, ev, l).areas) ids.add(areaId(l.id, a.code));
  return ids;
}

// ---- re-upload change report -------------------------------------------------------------------

export interface AreaDiff {
  unchanged: string[];
  moved: string[];
  added: string[];
  removed: { code: string; pois: number }[];
}

export function diffAreas(before: Area[], after: Area[], levelId: string, assignments: Assignment[]): AreaDiff {
  const old = new Map(before.filter(a => a.origin === 'svg').map(a => [a.code, a]));
  const d: AreaDiff = { unchanged: [], moved: [], added: [], removed: [] };
  for (const a of after) {
    const o = old.get(a.code);
    if (!o) d.added.push(a.code);
    else (sameShape(o.shape, a.shape) ? d.unchanged : d.moved).push(a.code);
    old.delete(a.code);
  }
  for (const code of old.keys()) {
    d.removed.push({ code, pois: assignments.filter(x => x.areaId === areaId(levelId, code)).length });
  }
  return d;
}

/** New SVG areas replace the old SVG areas; drawn areas stay. Kind and name edits made in the
 *  editor carry over to the shape with the same code. */
export function mergeAreas(before: Area[], scanned: Area[]): Area[] {
  const old = new Map(before.map(a => [a.code, a]));
  const merged = scanned.map(a => {
    const o = old.get(a.code);
    return o ? { ...a, kind: o.kind, name: o.name } : a;
  });
  const codes = new Set(merged.map(a => a.code));
  return [...merged, ...before.filter(a => a.origin === 'drawn' && !codes.has(a.code))];
}

// ---- POI import --------------------------------------------------------------------------------

/** Finds the list of items in a catalog feed: the file itself, or its first array of objects with ids. */
export function findItems(data: unknown): Record<string, unknown>[] {
  if (Array.isArray(data)) return data.filter(x => x && typeof x === 'object') as Record<string, unknown>[];
  if (data && typeof data === 'object') {
    for (const v of Object.values(data)) {
      const items = findItems(v);
      if (items.length && items.every(i => 'id' in i)) return items;
    }
  }
  return [];
}

export function parsePois(data: unknown, type: PoiType): Poi[] {
  return findItems(data)
    .filter(i => i.id != null && (i.name != null || i.title != null))
    .map(i => ({
      id: String(i.id),
      type,
      name: String(i.name ?? i.title),
      tier: typeof i.tier === 'string' ? i.tier : undefined,
      logoUrl: typeof i.logoUrl === 'string' ? i.logoUrl : undefined,
      taxonomyTermIds: Array.isArray(i.taxonomyTermIds) ? i.taxonomyTermIds.map(String) : undefined,
    }));
}

export interface PoiDiff { added: Poi[]; removed: (Poi & { assigned: number })[]; renamed: { from: string; to: string }[]; kept: number }

export function diffPois(current: Poi[], incoming: Poi[], type: PoiType, assignments: Assignment[]): PoiDiff {
  const cur = new Map(current.filter(p => p.type === type).map(p => [p.id, p]));
  const d: PoiDiff = { added: [], removed: [], renamed: [], kept: 0 };
  for (const p of incoming) {
    const c = cur.get(p.id);
    if (!c) d.added.push(p);
    else { d.kept++; if (c.name !== p.name) d.renamed.push({ from: c.name, to: p.name }); }
    cur.delete(p.id);
  }
  for (const p of cur.values()) d.removed.push({ ...p, assigned: assignments.filter(a => a.poiId === p.id).length });
  return d;
}

// ---- assignments -------------------------------------------------------------------------------

export function toggleAssignment(list: Assignment[], poiId: string, aId: string): Assignment[] {
  const exists = list.some(a => a.poiId === poiId && a.areaId === aId);
  const next = exists ? list.filter(a => !(a.poiId === poiId && a.areaId === aId)) : [...list, { poiId, areaId: aId }];
  return fixPrimary(next, poiId);
}

export function setPrimary(list: Assignment[], poiId: string, aId: string): Assignment[] {
  return list.map(a => (a.poiId === poiId ? { ...a, primary: a.areaId === aId } : a));
}

/** Every POI with areas has exactly one primary area. */
export function fixPrimary(list: Assignment[], poiId: string): Assignment[] {
  const mine = list.filter(a => a.poiId === poiId);
  if (!mine.length || mine.filter(a => a.primary).length === 1) return list;
  const first = mine.find(a => a.primary) ?? mine[0];
  return list.map(a => (a.poiId === poiId ? { ...a, primary: a === first } : a));
}

export function renameAreaInAssignments(list: Assignment[], from: string, to: string): Assignment[] {
  return list.map(a => (a.areaId === from ? { ...a, areaId: to } : a));
}

export function newEvent(venue: Venue, id: string, name: string, copyFrom?: EventDoc | null): EventDoc {
  return {
    id, name, venueId: venue.id,
    defaultLevelId: copyFrom?.defaultLevelId,
    levels: copyFrom ? structuredClone(copyFrom.levels) : {},
    pois: [], poiSources: [], assignments: [], revision: 0,
  };
}
