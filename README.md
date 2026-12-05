# Flat Map Studio

Lets local event teams make their flat venue maps interactive in the Event App **without giving up their own map design**. Designers keep making the artwork; the studio links shapes on it to the event catalog and exports the JSON the app uses for "show me where it is".

```
designer's SVG ──┐
                 ├──► Flat Map Studio ──► flat-map.json + PNGs ──► Event App
catalog JSON  ───┘     (venues, levels,       (schema/flat-map.schema.json)
                        areas, assignments)
```

## Run it

```sh
npm install
npm run dev
```

Open http://localhost:5180 and click **Load example venue** to try it with a made-up venue and maps, and the World Tour New York sponsor feed.

Your work is saved as plain files in `workspace/` (git-ignored, because it holds client event data). To keep it under version control, point the studio at a separate private repo: `FMS_WORKSPACE=../event-maps npm run dev`.

## How it's organized

- **Venue:** levels, each with a base map and its permanent spaces (halls, rooms, restrooms, entrances, elevators). Set up once, reused by every event at the venue.
- **Event:** for any level, an event can upload its own map (typically the booth layout). Areas with the same code as a venue area take its kind and name. The event imports the catalog feed (e.g. sponsors) and assigns POIs to areas: one POI can have several booths (one is the main booth), one booth can hold several POIs.
- **Export:** renders every level to PNG, writes `flat-map.json`, and checks it against the schema.

Two ways of working on an event:

- **Assign POIs** (event ops): pick a sponsor, click its booth(s). Logos, search and a "not placed" filter show what's left.
- **Maps & shapes** (designers): upload or replace the event's maps, draw areas on image-only maps.

## Key decisions

- **SVG with named shapes** is the preferred map format: areas appear automatically, and replacing the map later keeps every assignment because shapes are matched by name. See [docs/svg-convention.md](docs/svg-convention.md) for the one rule designers follow. PNG/JPG still work, with hand-drawn areas.
- **Late changes are routine:** re-uploading a map shows what moved, appeared or disappeared before applying it, and flags sponsors whose booth disappeared.
- **The app gets raster images plus vector geometry.** The artwork shows exactly as designed on iOS and Android; the app draws highlights natively from the shapes. See [docs/app-integration.md](docs/app-integration.md).
- **The export only says where things are.** Sponsor names, descriptions and logos stay in the catalog. The studio's own names (venue, level and room names) are English only for now.
- **Coordinates are normalized** (0–1), so geometry fits any image size.

## Project layout

```
schema/flat-map.schema.json   the contract with the Event App (JSON Schema 2020-12)
src/                          the editor (React + TypeScript)
  svg.ts                      finds areas in SVGs, renders maps to PNG
  model.ts                    venue/event logic: resolving levels, diffs, assignments, POI import
  validate.ts                 checks run before export
  exporter.ts                 builds and validates the export
server/workspace.ts           local file API served by Vite (read/write workspace/)
examples/                     made-up maps, a sponsor feed (WT New York); generate.mjs rebuilds the maps
docs/                         designer convention and app integration notes
```

## Not in yet

- Click-to-fill (trace a region of a PNG into a polygon) and anchor realignment for revised PNGs
- Suggesting assignments from a previous event (POI ids are event-specific, so matching would be by name)
- Publishing to a hosted endpoint with a manifest; roles and review; multi-user hosting
- Sessions → rooms (works today via "Import POIs → Sessions" if the feed has ids and names, but there's no room suggestion yet)
- Connectors between levels for future routing
- Translations of venue, level and room names (the app supports 6 languages; names are English only for now)
