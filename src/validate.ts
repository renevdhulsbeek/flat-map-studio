import type { EventDoc, Venue } from './types';
import { areaId } from './types';
import { allAreaIds, levelLabel, resolveLevel } from './model';

export type Severity = 'error' | 'warning';
export interface Issue {
  severity: Severity;
  message: string;
  /** Where to go to fix it. */
  levelId?: string;
  poiId?: string;
  areaId?: string;
  fix?: 'remove-orphans';
}

/** Checks an event before export. Errors block the export; warnings don't. */
export function validateEvent(venue: Venue, ev: EventDoc): Issue[] {
  const issues: Issue[] = [];
  const loc = venue.defaultLocale;

  if (!venue.levels.length) issues.push({ severity: 'error', message: 'The venue has no levels yet.' });

  for (const level of venue.levels) {
    const r = resolveLevel(venue, ev, level);
    const label = levelLabel(level, loc);
    if (!r.map) issues.push({ severity: 'error', message: `${label} has no map.`, levelId: level.id });
    const seen = new Set<string>();
    for (const a of r.areas) {
      if (seen.has(a.code)) issues.push({ severity: 'error', message: `${label}: two areas are called "${a.code}".`, levelId: level.id });
      seen.add(a.code);
      if (a.shape.length < 3) issues.push({ severity: 'error', message: `${label}: area "${a.code}" has no outline.`, levelId: level.id });
    }
    for (const locale of venue.locales) {
      if (!level.name[locale]) issues.push({ severity: 'warning', message: `${label} has no name in ${locale.toUpperCase()}.`, levelId: level.id });
    }
    const unnamedRooms = r.areas.filter(a => ['room', 'hall', 'stage'].includes(a.kind) && !a.name?.[loc]);
    if (unnamedRooms.length) {
      issues.push({ severity: 'warning', message: `${label}: ${unnamedRooms.length} room${unnamedRooms.length > 1 ? 's have' : ' has'} no name (${unnamedRooms.slice(0, 4).map(a => a.code).join(', ')}${unnamedRooms.length > 4 ? '…' : ''}).`, levelId: level.id });
    }
    const emptyBooths = r.areas.filter(a => a.kind === 'booth' && !ev.assignments.some(x => x.areaId === areaId(level.id, a.code)));
    if (emptyBooths.length) {
      issues.push({ severity: 'warning', message: `${label}: ${emptyBooths.length} booth${emptyBooths.length > 1 ? 's have' : ' has'} no POI (${emptyBooths.slice(0, 6).map(a => a.code).join(', ')}${emptyBooths.length > 6 ? '…' : ''}).`, levelId: level.id });
    }
  }

  for (const locale of venue.locales) {
    if (!venue.name[locale]) issues.push({ severity: 'warning', message: `The venue has no name in ${locale.toUpperCase()}.` });
  }

  const ids = allAreaIds(venue, ev);
  const poiIds = new Set(ev.pois.map(p => p.id));
  const orphanAreas = ev.assignments.filter(a => !ids.has(a.areaId));
  if (orphanAreas.length) {
    const names = [...new Set(orphanAreas.map(a => a.areaId.split('/')[1]))];
    issues.push({ severity: 'error', message: `${orphanAreas.length} assignment${orphanAreas.length > 1 ? 's point' : ' points'} to areas that are no longer on the map (${names.slice(0, 6).join(', ')}). Assign those POIs again, then remove these.`, fix: 'remove-orphans' });
  }
  const orphanPois = ev.assignments.filter(a => !poiIds.has(a.poiId));
  if (orphanPois.length) {
    issues.push({ severity: 'error', message: `${orphanPois.length} assignment${orphanPois.length > 1 ? 's belong' : ' belongs'} to POIs that are no longer in the catalog.`, fix: 'remove-orphans' });
  }

  const unmapped = ev.pois.filter(p => !ev.assignments.some(a => a.poiId === p.id));
  if (unmapped.length) {
    issues.push({ severity: 'warning', message: `${unmapped.length} of ${ev.pois.length} POIs have no place on the map yet.` });
  }
  if (!ev.pois.length) issues.push({ severity: 'warning', message: 'No POIs imported yet.' });

  return issues;
}
