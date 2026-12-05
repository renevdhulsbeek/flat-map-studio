# Using the export in the Event App

What the app gets, how to read it, and how the [sf-flat-map](../../sf-flat-map) prototype could adopt it.

## The files

For each event, the studio writes to `workspace/venues/<venue>/events/<event>/export/`:

```
flat-map.json          the map data (schema: flat-map.schema.json)
flat-map.schema.json   the schema it was checked against
L1-2048w.png           each level's artwork, 2048 and 4096 px wide
L1-4096w.png
…
```

Image paths in the JSON are relative to `flat-map.json`.

## Reading it

- **Coordinates are normalized.** `x` and `y` go from 0 to 1 across the map image's width and height, starting top-left. To place a point on screen: `screenX = x * renderedWidth`, `screenY = y * renderedHeight`. This works for any rendition and any zoom level.
- **The app owns names.** A POI in the export is only an id plus where it is. Names, logos, descriptions and translations still come from the catalog feed, matched by `pois[].id`.
- **Localized strings** (venue, level and room names) are objects keyed by locale. Use the attendee's locale, else `defaultLocale`.
- **Which level first:** `defaultLevelId`. Levels are listed top floor first.

### "Show me where it is"

```js
const poi = data.pois.find(p => p.id === sponsor.id);         // no entry = no location
const [levelId] = poi.primaryAreaId.split('/');
const level = data.levels.find(l => l.id === levelId);
const area = level.areas.find(a => a.id === poi.primaryAreaId);
// 1. switch to `level`
// 2. zoom to fit area.bounds
// 3. highlight area.shape (a closed polygon) and drop a pin at area.label
// Other booths of the same sponsor: poi.areaIds
```

Booth taps work the other way round: hit-test the tap against `area.shape` (smallest area first, so a booth wins over the hall around it) and list `area.poiIds`.

### Caching

`revision` goes up with every export. Fetch a small manifest or the JSON's headers, compare revisions, and keep the last good copy on the device: conference Wi-Fi is unreliable.

## Versioning

`schemaVersion` follows semver. The app should accept any `1.x.x` and ignore fields it doesn't know. A breaking change becomes `2.0.0`.

## Adopting it in sf-flat-map (later, on a branch)

The prototype keeps its own `data/event.json` for now; nothing in this repo touches it. When you want to try the real thing:

1. Copy an export folder into `sf-flat-map/data/maps/<event>/`.
2. In `index.html`, load `flat-map.json` next to `event.json` and look up each booth's area by sponsor id, replacing the hard-coded `booth` and `level` fields.
3. In `<flat-map>`: drop the fixed `aspect-ratio: 370 / 271` and the `.crop` percentages, and size the map from `map.width / map.height`. Draw an SVG overlay with `viewBox="0 0 1 1"` and `preserveAspectRatio="none"` on top of the image for the selected booth's `shape`. This is the "selected booth isn't highlighted on the map yet" item in its README.
