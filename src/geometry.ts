import type { Pt } from './types';

export function bounds(shape: Pt[]): [number, number, number, number] {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [x, y] of shape) {
    if (x < x0) x0 = x; if (y < y0) y0 = y;
    if (x > x1) x1 = x; if (y > y1) y1 = y;
  }
  return [x0, y0, x1, y1];
}

export function inside([x, y]: Pt, shape: Pt[]): boolean {
  let hit = false;
  for (let i = 0, j = shape.length - 1; i < shape.length; j = i++) {
    const [xi, yi] = shape[i], [xj, yj] = shape[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) hit = !hit;
  }
  return hit;
}

function area(shape: Pt[]): number {
  let a = 0;
  for (let i = 0, j = shape.length - 1; i < shape.length; j = i++) a += (shape[j][0] + shape[i][0]) * (shape[j][1] - shape[i][1]);
  return a / 2;
}

/** A point inside the shape for a pin: the centroid, or for odd shapes (L, U) where the centroid
 *  falls outside, the middle of the widest horizontal span across the shape. */
export function labelPoint(shape: Pt[]): Pt {
  const a = area(shape);
  if (Math.abs(a) > 1e-12) {
    let cx = 0, cy = 0;
    for (let i = 0, j = shape.length - 1; i < shape.length; j = i++) {
      const f = shape[j][0] * shape[i][1] - shape[i][0] * shape[j][1];
      cx += (shape[j][0] + shape[i][0]) * f;
      cy += (shape[j][1] + shape[i][1]) * f;
    }
    const c: Pt = [cx / (6 * -a), cy / (6 * -a)];
    if (inside(c, shape)) return c;
  }
  const [x0, y0, x1, y1] = bounds(shape);
  let best: Pt = [(x0 + x1) / 2, (y0 + y1) / 2], bestW = -1;
  for (let k = 1; k < 20; k++) {
    const y = y0 + ((y1 - y0) * k) / 20;
    const xs: number[] = [];
    for (let i = 0, j = shape.length - 1; i < shape.length; j = i++) {
      const [xi, yi] = shape[i], [xj, yj] = shape[j];
      if ((yi > y) !== (yj > y)) xs.push(((xj - xi) * (y - yi)) / (yj - yi) + xi);
    }
    xs.sort((p, q) => p - q);
    for (let i = 0; i + 1 < xs.length; i += 2) {
      if (xs[i + 1] - xs[i] > bestW) { bestW = xs[i + 1] - xs[i]; best = [(xs[i] + xs[i + 1]) / 2, y]; }
    }
  }
  return best;
}

/** Ramer–Douglas–Peucker: drop points that stray less than `tol` from a straight line. */
export function simplify(pts: Pt[], tol: number): Pt[] {
  if (pts.length < 4) return pts;
  const keep = new Uint8Array(pts.length);
  keep[0] = keep[pts.length - 1] = 1;
  const stack: [number, number][] = [[0, pts.length - 1]];
  while (stack.length) {
    const [s, e] = stack.pop()!;
    const [ax, ay] = pts[s], [bx, by] = pts[e];
    const len = Math.hypot(bx - ax, by - ay) || 1;
    let maxD = 0, idx = -1;
    for (let i = s + 1; i < e; i++) {
      const d = Math.abs((bx - ax) * (ay - pts[i][1]) - (ax - pts[i][0]) * (by - ay)) / len;
      if (d > maxD) { maxD = d; idx = i; }
    }
    if (maxD > tol && idx > 0) { keep[idx] = 1; stack.push([s, idx], [idx, e]); }
  }
  return pts.filter((_, i) => keep[i]);
}

export const round = (n: number) => Math.round(n * 1e5) / 1e5;
export const roundPt = ([x, y]: Pt): Pt => [round(x), round(y)];
export const clamp01 = (n: number) => Math.min(1, Math.max(0, n));

/** Same shape within a small tolerance (moved less than ~0.1% of the map). */
export function sameShape(a: Pt[], b: Pt[]): boolean {
  const ba = bounds(a), bb = bounds(b);
  return ba.every((v, i) => Math.abs(v - bb[i]) < 0.001);
}
