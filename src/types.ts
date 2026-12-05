// The editor's own data model, saved as JSON files in the workspace:
//
//   venues/<venueId>/venue.json               Venue: levels, base maps, permanent areas
//   venues/<venueId>/maps/…                   uploaded base map files
//   venues/<venueId>/events/<eventId>/event.json   Event: map overrides, booth areas, POIs, assignments
//   venues/<venueId>/events/<eventId>/maps/…  uploaded event map files
//   venues/<venueId>/events/<eventId>/export/ what the Event App gets (see schema/flat-map.schema.json)
//
// Geometry is normalized to the map image: x and y from 0 to 1.

export type I18n = Record<string, string>;
export type Pt = [number, number];

export const AREA_KINDS = [
  'booth', 'room', 'hall', 'stage', 'lounge', 'food', 'restroom', 'entrance',
  'elevator', 'stairs', 'escalator', 'info', 'first-aid', 'other',
] as const;
export type AreaKind = (typeof AREA_KINDS)[number];

export interface Area {
  /** The designer's name for the shape, e.g. "A12" or "305". Unique per level. */
  code: string;
  kind: AreaKind;
  /** Only for areas with a name of their own (rooms, halls). Booths are named by their POIs. */
  name?: I18n;
  shape: Pt[];
  label: Pt;
  /** "svg": found in the uploaded SVG, replaced on re-upload. "drawn": drawn in the editor. */
  origin: 'svg' | 'drawn';
}

export interface MapAsset {
  /** Path in the workspace. */
  file: string;
  format: 'svg' | 'png' | 'jpg' | 'webp';
  width: number;
  height: number;
  originalName: string;
  uploadedAt: string;
  background?: string;
}

export interface Level {
  id: string;
  number: number;
  name: I18n;
  map?: MapAsset;
  areas: Area[];
}

export interface Venue {
  id: string;
  name: I18n;
  locales: string[];
  defaultLocale: string;
  /** Top floor first. */
  levels: Level[];
}

export interface EventLevel {
  /** When set, replaces the venue's base map for this event. */
  map?: MapAsset;
  areas: Area[];
}

export type PoiType = 'sponsor' | 'session' | 'other';

export interface Poi {
  id: string;
  type: PoiType;
  name: string;
  tier?: string;
  logoUrl?: string;
  taxonomyTermIds?: string[];
}

export interface Assignment {
  poiId: string;
  /** `${levelId}/${code}` */
  areaId: string;
  primary?: boolean;
}

export interface EventDoc {
  id: string;
  name: string;
  venueId: string;
  defaultLevelId?: string;
  levels: Record<string, EventLevel>;
  pois: Poi[];
  poiSources: { type: PoiType; fileName: string; importedAt: string; count: number }[];
  assignments: Assignment[];
  revision: number;
  lastExport?: { at: string; revision: number };
}

export const areaId = (levelId: string, code: string) => `${levelId}/${code}`;
