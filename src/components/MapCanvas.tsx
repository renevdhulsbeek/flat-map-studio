// The map: the designer's artwork with the areas drawn on top. Scroll or pinch to zoom, drag to
// pan, click an area to select it. In a drawing mode, drag out a rectangle or click the corners of
// a polygon (click the first corner or press Enter to close it, Escape to cancel).

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import type { Pt } from '../types';
import { bounds, clamp01, roundPt } from '../geometry';
import { MinusIcon, PlusIcon } from './ui';
import fitLeft from '../assets/fit-arrow-left.svg';
import fitRight from '../assets/fit-arrow-right.svg';

export interface MapArea {
  key: string;
  code: string;
  shape: Pt[];
  label: Pt;
  /** Belongs to the POI being assigned. */
  highlight?: boolean;
  selected?: boolean;
  /** Has POIs. */
  filled?: boolean;
  /** Comes from the venue rather than the event. */
  inherited?: boolean;
  muted?: boolean;
  /** Text for the label above the area (e.g. the sponsors placed there), shown on hover. */
  tooltip?: string;
  /** Keep the label showing without hover. */
  pinTooltip?: boolean;
}

export type DrawMode = 'select' | 'rect' | 'polygon';

interface Props {
  src?: string;
  width: number;
  height: number;
  background?: string;
  areas: MapArea[];
  mode?: DrawMode;
  showAreas?: boolean;
  showCodes?: boolean;
  onAreaClick?: (key: string, e: { shiftKey: boolean }) => void;
  onBackgroundClick?: () => void;
  onDraw?: (shape: Pt[]) => void;
  /** Change to zoom to an area. */
  /** Zooms to the shape; with `zoom: false`, goes back to 100% instead (the shape is just highlighted). */
  focus?: { shape: Pt[]; n: number; zoom?: boolean } | null;
  /** Shown centred under the map, next to the zoom controls. */
  footer?: ReactNode;
}

const PAD = 24;

// Tooltip box height and pointer size (1 = the design's pointer: 28px wide, tip 8px below the box).
const TIP_BOX = 21, TIP_SCALE = 0.7;
const TIP_HEIGHT = Math.ceil(TIP_BOX + 8.22 * TIP_SCALE);

/**
 * Outline of the sponsor label: a box with 4px corners and the design's pointer, scaled by
 * TIP_SCALE and centred under it, drawn as one path so there are no seams. `w` is the label's width.
 */
function tooltipPath(w: number): string {
  const r = 4, h = TIP_BOX, k = TIP_SCALE, f = (n: number) => +n.toFixed(2);
  // The pointer is drawn in the design's coordinates (tip at x = 13.5, joining the box at y = 5),
  // then scaled around that join and moved under the centre.
  const X = (n: number) => f(w / 2 + (n - 13.5) * k), Y = (n: number) => f(h + (n - 5) * k);
  return [
    `M${r} 0H${w - r}A${r} ${r} 0 0 1 ${w} ${r}V${h - r}A${r} ${r} 0 0 1 ${w - r} ${h}`,
    `H${X(25.0925)}C${X(22.8074)} ${Y(5)} ${X(20.6314)} ${Y(5.97718)} ${X(19.1133)} ${Y(7.68509)}`,
    `L${X(14.9948)} ${Y(12.3183)}C${X(14.1992)} ${Y(13.2134)} ${X(12.8008)} ${Y(13.2134)} ${X(12.0052)} ${Y(12.3183)}`,
    `L${X(7.88675)} ${Y(7.68509)}C${X(6.36861)} ${Y(5.97718)} ${X(4.19257)} ${Y(5)} ${X(1.90747)} ${Y(5)}`,
    `H${r}A${r} ${r} 0 0 1 0 ${h - r}V${r}A${r} ${r} 0 0 1 ${r} 0Z`,
  ].join('');
}

/** Sponsor label above an area; its width follows the text. */
function MapTooltip({ x, y, text }: { x: number; y: number; text: string }) {
  const el = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(0);
  useLayoutEffect(() => { if (el.current) setW(el.current.offsetWidth); }, [text]);
  return (
    <div ref={el} className="map-tooltip" style={{ left: x, top: y, height: TIP_HEIGHT, visibility: w ? undefined : 'hidden' }}>
      {w > 0 && <svg className="tip-shape" width={w} height={TIP_HEIGHT} viewBox={`0 0 ${w} ${TIP_HEIGHT}`} aria-hidden><path d={tooltipPath(w)} /></svg>}
      <span className="tip-label">{text}</span>
    </div>
  );
}

/** Big areas (halls) are drawn first, so the booths inside them stay clickable. */
const boxArea = (shape: Pt[]) => { const [x0, y0, x1, y1] = bounds(shape); return (x1 - x0) * (y1 - y0); };

export function MapCanvas({ src, width, height, background, areas, mode = 'select', showAreas = true, showCodes = true, onAreaClick, onBackgroundClick, onDraw, focus, footer }: Props) {
  const outer = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState({ w: 0, h: 0 });
  const [view, setView] = useState({ s: 1, x: 0, y: 0 });
  const [draft, setDraft] = useState<Pt[] | null>(null);
  const [hover, setHover] = useState<Pt | null>(null);
  const [hoverKey, setHoverKey] = useState<string | null>(null);
  const drag = useRef<{ x: number; y: number; vx: number; vy: number; moved: boolean; start?: Pt; target?: string } | null>(null);

  // Size of the map at 100%: fit inside the viewport.
  const fit = (() => {
    if (!box.w || !box.h) return { w: 0, h: 0 };
    const k = Math.min((box.w - 2 * PAD) / width, (box.h - 2 * PAD) / height);
    return { w: width * k, h: height * k };
  })();

  useLayoutEffect(() => {
    const el = outer.current!;
    const ro = new ResizeObserver(() => setBox({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const reset = useCallback(() => setView({ s: 1, x: 0, y: 0 }), []);
  useEffect(reset, [src, reset]);

  useEffect(() => {
    if (!focus || !fit.w) return;
    if (focus.zoom === false) { reset(); return; }
    const [x0, y0, x1, y1] = bounds(focus.shape);
    const s = Math.min(6, Math.max(1, 0.35 / Math.max(x1 - x0, (y1 - y0) * (height / width), 0.01)));
    const cx = ((x0 + x1) / 2 - 0.5) * fit.w, cy = ((y0 + y1) / 2 - 0.5) * fit.h;
    setView({ s, x: -cx * s, y: -cy * s });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focus?.n]);

  useEffect(() => { setDraft(null); }, [mode]);

  useEffect(() => {
    if (mode !== 'polygon') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDraft(null);
      if (e.key === 'Enter' && draft && draft.length >= 3) { onDraw?.(draft.map(roundPt)); setDraft(null); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mode, draft, onDraw]);

  const toMap = (e: { clientX: number; clientY: number }): Pt => {
    const r = inner.current!.getBoundingClientRect();
    return [clamp01((e.clientX - r.left) / r.width), clamp01((e.clientY - r.top) / r.height)];
  };

  const onWheel = (e: React.WheelEvent) => {
    const r = outer.current!.getBoundingClientRect();
    const px = e.clientX - r.left - r.width / 2, py = e.clientY - r.top - r.height / 2;
    const k = Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.002));
    setView(v => {
      const s = Math.min(12, Math.max(0.5, v.s * k));
      const f = s / v.s;
      return { s, x: px - (px - v.x) * f, y: py - (py - v.y) * f };
    });
  };

  const onPointerDown = (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    const target = (e.target as Element).closest('[data-key]')?.getAttribute('data-key') ?? undefined;
    drag.current = { x: e.clientX, y: e.clientY, vx: view.x, vy: view.y, moved: false, start: mode === 'rect' ? toMap(e) : undefined, target };
  };

  const onPointerMove = (e: React.PointerEvent) => {
    if (mode !== 'select') setHover(toMap(e));
    const d = drag.current;
    const over = mode === 'select' && !d?.moved ? (e.target as Element).closest('[data-key]')?.getAttribute('data-key') ?? null : null;
    if (over !== hoverKey) setHoverKey(over);
    if (!d) return;
    if (!d.moved && Math.hypot(e.clientX - d.x, e.clientY - d.y) > 4) d.moved = true;
    if (!d.moved) return;
    if (mode === 'rect' && d.start) {
      const [x0, y0] = d.start, [x1, y1] = toMap(e);
      setDraft([[x0, y0], [x1, y0], [x1, y1], [x0, y1]]);
    } else if (mode !== 'rect') {
      setView(v => ({ ...v, x: d.vx + e.clientX - d.x, y: d.vy + e.clientY - d.y }));
    }
  };

  const onPointerUp = (e: React.PointerEvent) => {
    const d = drag.current;
    drag.current = null;
    if (!d) return;
    if (mode === 'rect') {
      if (d.moved && draft) {
        const [x0, y0, x1, y1] = bounds(draft);
        if (x1 - x0 > 0.002 && y1 - y0 > 0.002) onDraw?.(draft.map(roundPt));
      }
      setDraft(null);
      return;
    }
    if (d.moved) return;
    if (mode === 'polygon') {
      const p = toMap(e);
      if (draft && draft.length >= 3) {
        const r = inner.current!.getBoundingClientRect();
        const [fx, fy] = draft[0];
        if (Math.hypot((fx - p[0]) * r.width, (fy - p[1]) * r.height) < 10) { onDraw?.(draft.map(roundPt)); setDraft(null); return; }
      }
      setDraft([...(draft ?? []), p]);
      return;
    }
    if (d.target) onAreaClick?.(d.target, { shiftKey: e.shiftKey });
    else onBackgroundClick?.();
  };

  const pts = (shape: Pt[]) => shape.map(([x, y]) => `${x * width},${y * height}`).join(' ');
  const unit = Math.max(width, height) / 1000;
  const cursor = mode === 'select' ? (drag.current?.moved ? 'grabbing' : 'grab') : 'crosshair';

  // Labels sit 24px (on screen) above the centre of their area, at screen size, so they stay readable at any zoom.
  const tips = showAreas && fit.w ? areas.filter(a => a.tooltip && (a.pinTooltip || a.key === hoverKey)).map(a => {
    const [x0, y0, x1, y1] = bounds(a.shape);
    return {
      key: a.key, text: a.tooltip!,
      x: box.w / 2 + view.x + ((x0 + x1) / 2 - 0.5) * fit.w * view.s,
      y: box.h / 2 + view.y + ((y0 + y1) / 2 - 0.5) * fit.h * view.s,
    };
  }) : [];

  return (
    <div className="map-wrap">
    <div className="map-canvas" ref={outer} onWheel={onWheel} onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerLeave={() => { setHover(null); setHoverKey(null); }} style={{ cursor }}>
      <div
        ref={inner}
        className="map-inner"
        style={{
          width: fit.w, height: fit.h, background,
          left: (box.w - fit.w) / 2, top: (box.h - fit.h) / 2,
          transform: `translate(${view.x}px, ${view.y}px) scale(${view.s})`,
        }}
      >
        {src ? <img src={src} alt="" draggable={false} /> : <div className="map-empty">No map yet</div>}
        <svg viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none">
          {showAreas && [...areas].sort((p, q) => boxArea(q.shape) - boxArea(p.shape)).map(a => {
            const [x0, y0, x1, y1] = bounds(a.shape);
            const fs = Math.min((x1 - x0) * width / Math.max(a.code.length * 0.62, 1.5), (y1 - y0) * height * 0.45, unit * 18);
            return (
              <g key={a.key} data-key={a.key} className={['area', a.highlight && 'hl', a.selected && 'sel', a.filled && 'filled', a.inherited && 'inherited', a.muted && 'muted'].filter(Boolean).join(' ')}>
                {!a.tooltip && <title>{a.code}</title>}
                <polygon points={pts(a.shape)} />
                {showCodes && fs > unit * 2.5 && <text x={a.label[0] * width} y={a.label[1] * height} fontSize={fs}>{a.code}</text>}
              </g>
            );
          })}
          {draft && (
            <polygon className="draft" points={pts(mode === 'polygon' && hover ? [...draft, hover] : draft)} />
          )}
          {draft && mode === 'polygon' && draft.map(([x, y], i) => (
            <circle key={i} className="draft-pt" cx={x * width} cy={y * height} r={unit * (i === 0 ? 5 : 3)} />
          ))}
        </svg>
      </div>
      {tips.map(t => <MapTooltip key={t.key} x={t.x} y={t.y} text={t.text} />)}
      {mode === 'polygon' && <div className="map-hint">{draft ? 'Click the first corner or press Enter to finish · Esc cancels' : 'Click to place corners'}</div>}
      {mode === 'rect' && <div className="map-hint">Drag to draw a rectangle</div>}
    </div>
    <div className="map-footer">
      <div className="map-footer-center">{footer}</div>
      <div className="map-zoom">
        <button onClick={() => setView(v => ({ s: Math.max(0.5, v.s / 1.4), x: v.x / 1.4, y: v.y / 1.4 }))} aria-label="Zoom out" title="Zoom out"><MinusIcon /></button>
        <button onClick={reset} aria-label="Fit map" title="Fit map">
          {/* "Fit map" from the design: two arrows pointing inwards, turned 45°. */}
          <span className="fit-icon" aria-hidden><img className="fit-r" src={fitRight} alt="" /><img className="fit-l" src={fitLeft} alt="" /></span>
        </button>
        <button onClick={() => setView(v => ({ s: Math.min(12, v.s * 1.4), x: v.x * 1.4, y: v.y * 1.4 }))} aria-label="Zoom in" title="Zoom in"><PlusIcon /></button>
      </div>
    </div>
    </div>
  );
}
