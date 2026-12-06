// Creates a sample venue and event from the files in examples/, so there's something to try the
// tool on. The venue and maps are made up; the sponsors are the World Tour New York catalog feed.

import type { EventDoc, Venue } from './types';
import { eventPath, venuePath, writeJson } from './api';
import { newEvent, parsePois } from './model';
import { prepareUpload } from './components/MapUpload';

async function fetchFile(name: string, type: string): Promise<File> {
  const res = await fetch(`/examples/${name}`);
  if (!res.ok) throw new Error(`Missing examples/${name}`);
  return new File([await res.blob()], name, { type });
}

export async function loadExample(): Promise<string> {
  const venue: Venue = {
    id: 'example-expo',
    name: 'Javits Center',
    levels: [
      { id: 'L2', number: 2, name: 'Meeting Rooms', areas: [] },
      { id: 'L1', number: 1, name: 'Exhibition Hall', areas: [] },
    ],
  };
  for (const level of venue.levels) {
    // Level 1's base map is the hall with rooms 200-205; the event uses the same artwork for its booths.
    const file = await fetchFile(level.number === 1 ? 'event-level-1-hall-a.svg' : `venue-level-${level.number}.svg`, 'image/svg+xml');
    const up = await prepareUpload(file, `venues/${venue.id}`, level.id, [], []);
    level.map = up.asset;
    level.areas = up.areas;
  }
  // Names for the meeting rooms.
  for (const a of venue.levels[0].areas) if (a.kind === 'room') a.name = `Room ${a.code}`;
  for (const a of venue.levels[1].areas) if (a.kind === 'room') a.name = `Room ${a.code}`;
  await writeJson(venuePath(venue.id), venue);

  const ev: EventDoc = newEvent(venue, 'wtnyc26dec', 'WT New York');
  const booths = await prepareUpload(await fetchFile('event-level-1-hall-a.svg', 'image/svg+xml'), `venues/${venue.id}/events/${ev.id}`, 'L1', [], []);
  for (const a of booths.areas) if (a.kind === 'room') a.name = `Room ${a.code}`;
  ev.levels.L1 = { map: booths.asset, areas: booths.areas };
  ev.defaultLevelId = 'L1';

  const feed = await (await fetch('/examples/sponsors.json')).json();
  ev.pois = parsePois(feed, 'sponsor');
  ev.poiSources = [{ type: 'sponsor', fileName: 'sponsors.json', importedAt: new Date().toISOString(), count: ev.pois.length }];
  // Place a few sponsors so the map isn't empty; one has two booths.
  const place: [number, string, boolean?][] = [[0, '200A', true], [0, '200B'], [1, '200C', true], [2, '201A', true], [3, '203B', true], [4, '204A', true], [4, '204B']];
  ev.assignments = place.map(([i, code, primary]) => ({ poiId: ev.pois[i].id, areaId: `L1/${code}`, primary: primary ?? false }));
  await writeJson(eventPath(venue.id, ev.id), ev);
  return `/venue/${venue.id}/event/${ev.id}`;
}
