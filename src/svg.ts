// Reads areas out of a designer's SVG, following the naming convention in docs/svg-convention.md:
//
//   - Any shape or group whose id starts with a kind prefix becomes an area:
//       area-A12, booth-A12  → booth "A12"
//       room-305, hall-B, stage-main, lounge-…, food-…, restroom-…, entrance-…, elevator-…,
//       stairs-…, escalator-…, info-…, first-aid-…, other-…
//   - Every shape or group directly inside a layer named "areas" becomes an area too; its id is
//     the code and it's a booth unless the id has a kind prefix.
//
// Illustrator writes layer and object names as ids, Figma writes layer names as ids, and Inkscape
// keeps them in inkscape:label; all three work.

import type { Area, AreaKind, Pt } from './types';
import { AREA_KINDS } from './types';
import { clamp01, labelPoint, roundPt, simplify } from './geometry';

export interface SvgScan {
  width: number;
  height: number;
  areas: Area[];
  problems: string[];
}

const SHAPES = new Set(['path', 'rect', 'polygon', 'polyline', 'circle', 'ellipse', 'line', 'g', 'use']);
const PREFIX = new Map<string, AreaKind>([['area', 'booth'], ...AREA_KINDS.map(k => [k, k] as [string, AreaKind])]);

/** Illustrator escapes characters in names (`_x2D_` for "-") and adds `_1_` to repeated names. */
function cleanName(raw: string): string {
  return raw
    .replace(/_x([0-9A-F]{2})_/gi, (_, h) => String.fromCharCode(parseInt(h, 16)))
    .replace(/_\d+_$/, '')
    .trim();
}

function nameOf(el: Element): string {
  return cleanName(el.getAttribute('inkscape:label') ?? el.getAttribute('data-name') ?? el.getAttribute('id') ?? '');
}

function parseName(name: string, inAreasLayer: boolean): { kind: AreaKind; code: string } | null {
  // Longest prefix first, so "first-aid-1" isn't read as "first" + "aid-1".
  const lower = name.toLowerCase();
  for (const [prefix, kind] of [...PREFIX].sort((a, b) => b[0].length - a[0].length)) {
    if (lower.startsWith(prefix) && /[-_ ]/.test(name[prefix.length] ?? '') && name.length > prefix.length + 1) {
      return { kind, code: name.slice(prefix.length + 1).trim() };
    }
  }
  if (inAreasLayer && name) return { kind: 'booth', code: name };
  return null;
}

export function svgSize(svg: SVGSVGElement): { x: number; y: number; width: number; height: number } {
  const vb = svg.getAttribute('viewBox')?.trim().split(/[\s,]+/).map(Number);
  if (vb && vb.length === 4 && vb.every(Number.isFinite) && vb[2] > 0 && vb[3] > 0) {
    return { x: vb[0], y: vb[1], width: vb[2], height: vb[3] };
  }
  const w = parseFloat(svg.getAttribute('width') ?? ''), h = parseFloat(svg.getAttribute('height') ?? '');
  if (w > 0 && h > 0) return { x: 0, y: 0, width: w, height: h };
  throw new Error('The SVG has no viewBox or width and height, so its size is unknown.');
}

/** Outline of one element in root (viewBox) coordinates. */
function outline(el: SVGGraphicsElement, toRoot: DOMMatrix, tol: number): Pt[] {
  const ctm = el.getCTM();
  const m = ctm ? toRoot.multiply(ctm) : toRoot;
  const tf = (x: number, y: number): Pt => { const p = new DOMPoint(x, y).matrixTransform(m); return [p.x, p.y]; };
  const tag = el.tagName.toLowerCase();

  // Square corners: the four corners. Rounded ones (round booths) are traced like any other shape below.
  if (tag === 'rect' && !(el as SVGRectElement).rx.baseVal.value && !(el as SVGRectElement).ry.baseVal.value) {
    const r = el as SVGRectElement;
    const x = r.x.baseVal.value, y = r.y.baseVal.value, w = r.width.baseVal.value, h = r.height.baseVal.value;
    return [tf(x, y), tf(x + w, y), tf(x + w, y + h), tf(x, y + h)];
  }
  if (tag === 'polygon' || tag === 'polyline') {
    return Array.from((el as SVGPolygonElement).points).map(p => tf(p.x, p.y));
  }
  if (el instanceof SVGGeometryElement) {
    const len = el.getTotalLength();
    const n = Math.min(400, Math.max(24, Math.ceil(len / (tol * 2))));
    const pts: Pt[] = [];
    for (let i = 0; i < n; i++) { const p = el.getPointAtLength((len * i) / n); pts.push(tf(p.x, p.y)); }
    return simplify(pts, tol);
  }
  // Groups and <use>: the bounding box.
  const b = el.getBBox();
  return [tf(b.x, b.y), tf(b.x + b.width, b.y), tf(b.x + b.width, b.y + b.height), tf(b.x, b.y + b.height)];
}

export function scanSvg(text: string): SvgScan {
  const doc = new DOMParser().parseFromString(text, 'image/svg+xml');
  if (doc.querySelector('parsererror')) throw new Error("This file isn't valid SVG.");
  const parsed = doc.documentElement as unknown as SVGSVGElement;
  const size = svgSize(parsed);

  // Lay it out off-screen so the browser can measure shapes and resolve transforms.
  const host = document.createElement('div');
  host.style.cssText = 'position:fixed;left:-100000px;top:0;visibility:hidden;pointer-events:none';
  const svg = document.importNode(parsed, true) as SVGSVGElement;
  svg.setAttribute('width', String(size.width));
  svg.setAttribute('height', String(size.height));
  host.append(svg);
  document.body.append(host);

  const problems: string[] = [];
  const areas: Area[] = [];
  try {
    // From the outer <svg>'s viewport back to viewBox units.
    const toRoot = new DOMMatrix().translate(size.x, size.y);
    const tol = Math.max(size.width, size.height) / 2000;
    const seen = new Map<string, number>();
    const taken = new Set<Element>();

    const layers = Array.from(svg.querySelectorAll('g')).filter(g => nameOf(g).toLowerCase() === 'areas');
    const candidates: { el: Element; inLayer: boolean }[] = [];
    for (const layer of layers) for (const child of Array.from(layer.children)) candidates.push({ el: child, inLayer: true });
    for (const el of Array.from(svg.querySelectorAll('[id],[data-name]'))) candidates.push({ el, inLayer: false });

    for (const { el, inLayer } of candidates) {
      if (taken.has(el) || !SHAPES.has(el.tagName.toLowerCase())) continue;
      if (layers.includes(el as SVGGElement)) continue;
      // Skip shapes inside an area group that's already counted.
      if (!inLayer && Array.from(taken).some(t => t.contains(el))) continue;
      const parsedName = parseName(nameOf(el), inLayer);
      if (!parsedName) continue;
      taken.add(el);

      const raw = outline(el as SVGGraphicsElement, toRoot, tol);
      if (raw.length < 3) { problems.push(`"${parsedName.code}" has no outline (a line or an empty group).`); continue; }
      const shape = raw.map(([x, y]) => roundPt([clamp01((x - size.x) / size.width), clamp01((y - size.y) / size.height)]));
      const count = (seen.get(parsedName.code) ?? 0) + 1;
      seen.set(parsedName.code, count);
      if (count > 1) { problems.push(`"${parsedName.code}" is used for ${count} shapes. Only the first one is kept: give each shape its own name.`); continue; }
      areas.push({ code: parsedName.code, kind: parsedName.kind, shape, label: roundPt(labelPoint(shape)), origin: 'svg' });
    }

    if (!areas.length) {
      problems.push('No areas found. Name each booth or room shape with a prefix such as "booth-A12" or "room-305", or put them in a layer called "areas".');
    }
    const texts = svg.querySelectorAll('text').length;
    if (texts) problems.push(`The map has ${texts} live text element${texts > 1 ? 's' : ''}. Fonts may not survive the export to images: convert text to outlines before exporting the SVG.`);
  } finally {
    host.remove();
  }
  areas.sort((a, b) => a.code.localeCompare(b.code, undefined, { numeric: true }));
  return { width: size.width, height: size.height, areas, problems };
}

/** Draws an image (SVG or raster) at a given width into a PNG. */
export async function rasterize(src: string, width: number, height: number, background?: string): Promise<Blob> {
  const img = new Image();
  img.decoding = 'async';
  img.src = src;
  await img.decode();
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(width);
  canvas.height = Math.round(height);
  const ctx = canvas.getContext('2d')!;
  if (background) { ctx.fillStyle = background; ctx.fillRect(0, 0, canvas.width, canvas.height); }
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  return new Promise((res, rej) => canvas.toBlob(b => (b ? res(b) : rej(new Error('Could not render the map image.'))), 'image/png'));
}

export async function imageSize(src: string): Promise<{ width: number; height: number }> {
  const img = new Image();
  img.src = src;
  await img.decode();
  return { width: img.naturalWidth, height: img.naturalHeight };
}
