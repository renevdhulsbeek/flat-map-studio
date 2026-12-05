# Map files: one naming rule for designers

Design the map exactly as you like: layout, colors, illustration, typography. The studio never changes your artwork. The Event App shows it as you exported it and only draws its own highlight on top when an attendee looks for something.

To make that possible, the studio needs to know **which shape is which booth or room**. That's the only thing asked of you.

## The rule

Give every booth, room or facility shape a **name with a prefix**:

| Name in your design tool | Becomes |
|---|---|
| `booth-A12` (or `area-A12`) | Booth **A12** |
| `room-305` | Room **305** |
| `hall-B` | Hall **B** |
| `stage-main` | Stage **main** |
| `lounge-partner`, `food-cafe` | Lounge, food & drink |
| `restroom-W1` | Restroom |
| `entrance-north` | Entrance |
| `elevator-E1`, `stairs-S1`, `escalator-X1` | Getting between levels |
| `info-desk`, `first-aid-1` | Information, first aid |
| `other-…` | Anything else |

What comes after the prefix is the **code**: use what's printed on the map (the booth number, the room number). Codes must be unique per level.

**Shortcut for booths:** put all booth shapes in one layer or group called `areas`, and name each shape just by its code (`A12`). Shapes in that layer count as booths unless their name has another prefix.

A named **group** works too, for booths made of several shapes. The studio uses the group's outline.

## How it works in each tool

- **Figma:** rename the layer (double-click its name). Export the frame as SVG with **"Include id attribute"** switched on.
- **Illustrator:** rename the object or sublayer in the Layers panel. Export with *File → Export → Export As… → SVG*, with **Object IDs: Layer Names**.
- **Inkscape:** set the object's label or ID in *Object Properties*.

## Before you export

1. **Convert text to outlines.** Fonts don't travel with the file and may render differently.
2. **Don't reuse names.** Two shapes called `booth-A12` → only the first one counts, and the studio warns you.
3. **Keep the artboard the same size between versions.** Then everything stays lined up.

## Late changes are fine

Moved a booth, resized a room, added a booth the morning of the event? Export the SVG again and upload it. The studio matches shapes **by name**, so sponsors stay attached to their booths wherever they moved. It shows a summary of what changed (moved, new, removed) before anything is replaced, and flags booths that disappeared while a sponsor was still assigned to them.

## PNG, JPG and PDF

Image files work, but the studio can't see shapes in them, so someone has to draw every area by hand, and draw them again whenever the image changes. For PDFs, open them in Illustrator (or similar) and export SVG.
