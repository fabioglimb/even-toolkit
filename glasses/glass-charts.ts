/**
 * Glasses charts — bar, line, sparkline and ring charts drawn for the G2
 * display (576×288, 16 grey levels rendered as green, black = transparent).
 *
 * Each builder draws onto a canvas (default 576×100, the chart-page strip)
 * and `chartToTiles()` cuts it into image tiles ready for
 * `mainImageTiles` / `EvenHubBridge.sendImage`.
 *
 * Readability rules baked in:
 * - Series never rely on brightness alone: lines also differ by dash pattern
 *   and point marker, bars by fill pattern.
 * - Brightness levels are picked far apart, so they survive 4-bit quantization.
 * - Values and labels are drawn as text, not left to colour.
 */
import { IMAGE_TILES, type TileSlot } from './layout.js';
import { encodeTilesBatch } from './png-utils.js';

// ── Grey levels ──

/** CSS colour for one of the 16 display levels (0 = off/transparent, 15 = brightest). */
export function glassLevel(level: number): string {
  const l = Math.max(0, Math.min(15, Math.round(level)));
  const v = l * 17;
  return `rgb(${v},${v},${v})`;
}

/**
 * `count` brightness levels spread as far apart as possible, brightest first,
 * never using 0 (that is the transparent background) and keeping ≥ level 5
 * so thin strokes stay visible.
 */
export function seriesLevels(count: number): number[] {
  if (count <= 0) return [];
  if (count === 1) return [15];
  const lo = 5;
  const hi = 15;
  const out: number[] = [];
  for (let i = 0; i < count; i++) out.push(Math.round(hi - (i * (hi - lo)) / (count - 1)));
  return out;
}

const DASHES: number[][] = [[], [8, 4], [2, 3], [10, 3, 2, 3], [4, 4]];
export type GlassMarker = 'dot' | 'box' | 'tri' | 'cross' | 'none';
const MARKERS: GlassMarker[] = ['dot', 'box', 'tri', 'cross', 'none'];
export type GlassFill = 'solid' | 'stripes' | 'grid' | 'dots' | 'outline';
const FILLS: GlassFill[] = ['solid', 'stripes', 'grid', 'dots', 'outline'];

// ── Canvas setup ──

export interface GlassChartOptions {
  /** Draw on this canvas instead of creating one. */
  canvas?: HTMLCanvasElement;
  /** Default 576. */
  width?: number;
  /** Default 100 (the height of the chart-page image strip). */
  height?: number;
  /** Font for labels. Default '12px sans-serif'. */
  font?: string;
  /** Brightness level for axes and labels. Default 10. */
  labelLevel?: number;
  /** Optional title drawn top-left. */
  title?: string;
}

interface Ctx {
  canvas: HTMLCanvasElement;
  g: CanvasRenderingContext2D;
  w: number;
  h: number;
  font: string;
  labelLevel: number;
  fontPx: number;
}

function setup(opts: GlassChartOptions): Ctx {
  const w = opts.width ?? 576;
  const h = opts.height ?? 100;
  const canvas = opts.canvas ?? document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const g = canvas.getContext('2d');
  if (!g) throw new Error('Canvas 2D context not available');
  g.fillStyle = '#000';
  g.fillRect(0, 0, w, h);
  g.imageSmoothingEnabled = false;
  const font = opts.font ?? '12px sans-serif';
  const fontPx = Number(/(\d+)px/.exec(font)?.[1] ?? 12);
  g.font = font;
  g.textBaseline = 'top';
  const ctx = { canvas, g, w, h, font, labelLevel: opts.labelLevel ?? 10, fontPx };
  if (opts.title) {
    g.fillStyle = glassLevel(ctx.labelLevel);
    g.fillText(opts.title, 2, 1);
  }
  return ctx;
}

function compact(n: number): string {
  const a = Math.abs(n);
  if (a >= 1e9) return `${+(n / 1e9).toFixed(1)}B`;
  if (a >= 1e6) return `${+(n / 1e6).toFixed(1)}M`;
  if (a >= 1e4) return `${+(n / 1e3).toFixed(1)}k`;
  if (Number.isInteger(n)) return String(n);
  return String(+n.toFixed(a < 10 ? 2 : 1));
}

function textWidth(c: Ctx, s: string): number {
  return Math.ceil(c.g.measureText(s).width);
}

function fitText(c: Ctx, s: string, max: number): string {
  if (textWidth(c, s) <= max) return s;
  let out = s;
  while (out.length > 1 && textWidth(c, out + '…') > max) out = out.slice(0, -1);
  return out + '…';
}

function niceRange(values: number[], min?: number, max?: number): [number, number] {
  let lo = min ?? Math.min(0, ...values);
  let hi = max ?? Math.max(...values);
  if (!Number.isFinite(lo)) lo = 0;
  if (!Number.isFinite(hi) || hi === lo) hi = lo + 1;
  return [lo, hi];
}

function fillPattern(c: Ctx, kind: GlassFill, x: number, y: number, w: number, h: number, level: number): void {
  const { g } = c;
  const col = glassLevel(level);
  g.save();
  g.beginPath();
  g.rect(x, y, w, h);
  g.clip();
  g.fillStyle = col;
  g.strokeStyle = col;
  g.lineWidth = 1;
  if (kind === 'solid') {
    g.fillRect(x, y, w, h);
  } else if (kind === 'stripes') {
    for (let i = -h; i < w; i += 4) {
      g.beginPath();
      g.moveTo(x + i, y + h);
      g.lineTo(x + i + h, y);
      g.stroke();
    }
  } else if (kind === 'grid') {
    for (let i = 0; i < w; i += 4) g.fillRect(x + i, y, 1, h);
    for (let j = 0; j < h; j += 4) g.fillRect(x, y + j, w, 1);
  } else if (kind === 'dots') {
    for (let i = 1; i < w; i += 3) for (let j = 1; j < h; j += 3) g.fillRect(x + i, y + j, 1, 1);
  }
  g.restore();
  g.strokeStyle = col;
  g.lineWidth = 1;
  g.strokeRect(x + 0.5, y + 0.5, Math.max(0, w - 1), Math.max(0, h - 1));
}

function drawMarker(c: Ctx, kind: GlassMarker, x: number, y: number, level: number): void {
  const { g } = c;
  g.fillStyle = glassLevel(level);
  g.strokeStyle = glassLevel(level);
  g.lineWidth = 1;
  switch (kind) {
    case 'dot':
      g.beginPath();
      g.arc(x, y, 2.5, 0, Math.PI * 2);
      g.fill();
      break;
    case 'box':
      g.fillRect(x - 2, y - 2, 5, 5);
      break;
    case 'tri':
      g.beginPath();
      g.moveTo(x, y - 3);
      g.lineTo(x + 3, y + 2);
      g.lineTo(x - 3, y + 2);
      g.closePath();
      g.fill();
      break;
    case 'cross':
      g.beginPath();
      g.moveTo(x - 3, y - 3); g.lineTo(x + 3, y + 3);
      g.moveTo(x + 3, y - 3); g.lineTo(x - 3, y + 3);
      g.stroke();
      break;
    default:
      break;
  }
}

// ── Bar chart ──

export interface GlassBar {
  label: string;
  value: number;
}

export interface GlassBarChartOptions extends GlassChartOptions {
  /** Axis max; default the largest value. */
  max?: number;
  /** Draw the value above each bar. Default true. */
  showValues?: boolean;
  /** Bar brightness. Default 13. */
  level?: number;
  /** Index of a bar to emphasize (brightest + outlined). */
  highlight?: number;
  /** Value formatter. Default compact numbers (1.2k, 3.4M). */
  format?: (value: number) => string;
}

/** Vertical bars with labels under each bar and values above. */
export function drawGlassBarChart(bars: GlassBar[], opts: GlassBarChartOptions = {}): HTMLCanvasElement {
  const c = setup(opts);
  const { g } = c;
  const fmt = opts.format ?? compact;
  const top = (opts.title ? c.fontPx + 3 : 0) + (opts.showValues === false ? 2 : c.fontPx + 2);
  const bottom = c.h - c.fontPx - 3;
  const [lo, hi] = niceRange(bars.map((b) => b.value), Math.min(0, ...bars.map((b) => b.value)), opts.max);
  const n = Math.max(1, bars.length);
  const slot = c.w / n;
  const barW = Math.max(2, Math.floor(slot * 0.62));
  const scale = (v: number) => bottom - ((v - lo) / (hi - lo)) * (bottom - top);
  const zeroY = scale(Math.max(lo, 0));
  const level = opts.level ?? 13;

  bars.forEach((b, i) => {
    const x = Math.round(i * slot + (slot - barW) / 2);
    const y = scale(b.value);
    const yTop = Math.min(y, zeroY);
    const hBar = Math.max(1, Math.abs(zeroY - y));
    const strong = opts.highlight === i;
    fillPattern(c, 'solid', x, Math.round(yTop), barW, Math.round(hBar), strong ? 15 : level - (opts.highlight !== undefined ? 4 : 0));
    g.fillStyle = glassLevel(c.labelLevel);
    if (opts.showValues !== false) {
      const t = fitText(c, fmt(b.value), slot - 2);
      g.fillText(t, Math.round(i * slot + (slot - textWidth(c, t)) / 2), Math.max(0, Math.round(yTop) - c.fontPx - 1));
    }
    const label = fitText(c, b.label, slot - 2);
    g.fillText(label, Math.round(i * slot + (slot - textWidth(c, label)) / 2), bottom + 2);
  });
  g.fillStyle = glassLevel(Math.max(3, c.labelLevel - 4));
  g.fillRect(0, Math.round(zeroY), c.w, 1);
  return c.canvas;
}

// ── Line chart ──

export interface GlassSeries {
  label?: string;
  values: number[];
}

export interface GlassLineChartOptions extends GlassChartOptions {
  min?: number;
  max?: number;
  /** Labels under the first and last points (e.g. dates). */
  xLabels?: [string, string];
  /** Draw "label last-value" at the right end of each line. Default true. */
  endLabels?: boolean;
  /** Min/max values on the left axis. Default true. */
  axisLabels?: boolean;
  format?: (value: number) => string;
}

/** One or more lines; each series has its own brightness, dash pattern and marker. */
export function drawGlassLineChart(series: GlassSeries[], opts: GlassLineChartOptions = {}): HTMLCanvasElement {
  const c = setup(opts);
  const { g } = c;
  const fmt = opts.format ?? compact;
  const all = series.flatMap((s) => s.values).filter(Number.isFinite);
  const [lo, hi] = niceRange(all, opts.min ?? Math.min(...all), opts.max);
  const levels = seriesLevels(series.length);
  const endLabels = opts.endLabels !== false;

  const axisLabels = opts.axisLabels !== false;
  const axisLeft = axisLabels ? Math.max(textWidth(c, fmt(hi)), textWidth(c, fmt(lo))) + 4 : 2;
  const right = endLabels
    ? Math.min(Math.floor(c.w * 0.4), Math.max(0, ...series.map((s) => textWidth(c, `${s.label ?? ''} ${fmt(s.values[s.values.length - 1] ?? 0)}`.trim()))) + 6)
    : 4;
  const top = (opts.title ? c.fontPx + 3 : 0) + Math.ceil(c.fontPx / 2);
  const bottom = c.h - (opts.xLabels ? c.fontPx + 3 : Math.ceil(c.fontPx / 2));
  const plotW = Math.max(10, c.w - axisLeft - right);
  const sx = (i: number, len: number) => axisLeft + (len <= 1 ? plotW / 2 : (i / (len - 1)) * plotW);
  const sy = (v: number) => bottom - ((v - lo) / (hi - lo)) * (bottom - top);

  // axis labels + baseline
  if (axisLabels) {
    g.fillStyle = glassLevel(c.labelLevel);
    g.fillText(fmt(hi), 0, Math.round(sy(hi) - c.fontPx / 2));
    g.fillText(fmt(lo), 0, Math.round(sy(lo) - c.fontPx / 2));
  }
  g.fillStyle = glassLevel(Math.max(3, c.labelLevel - 6));
  g.fillRect(axisLeft, Math.round(bottom), plotW, 1);
  if (opts.xLabels) {
    g.fillStyle = glassLevel(c.labelLevel);
    g.fillText(opts.xLabels[0], axisLeft, bottom + 3);
    g.fillText(opts.xLabels[1], axisLeft + plotW - textWidth(c, opts.xLabels[1]), bottom + 3);
  }

  const ends: Array<{ y: number; text: string; level: number }> = [];
  series.forEach((s, si) => {
    const level = levels[si]!;
    const len = s.values.length;
    g.strokeStyle = glassLevel(level);
    g.lineWidth = si === 0 ? 2 : 1.5;
    g.setLineDash(DASHES[si % DASHES.length]!);
    g.beginPath();
    s.values.forEach((v, i) => {
      const x = sx(i, len);
      const y = sy(v);
      if (i === 0) g.moveTo(x, y); else g.lineTo(x, y);
    });
    g.stroke();
    g.setLineDash([]);
    const marker = MARKERS[si % MARKERS.length]!;
    const step = Math.max(1, Math.ceil(len / 12));
    s.values.forEach((v, i) => {
      if (i % step === 0 || i === len - 1) drawMarker(c, marker, sx(i, len), sy(v), level);
    });
    if (endLabels && len > 0) {
      const last = s.values[len - 1]!;
      ends.push({ y: sy(last), text: `${s.label ?? ''} ${fmt(last)}`.trim(), level });
    }
  });

  // end labels, nudged apart so they never overlap
  ends.sort((a, b) => a.y - b.y);
  let prev = -Infinity;
  for (const e of ends) {
    const y = Math.max(e.y - c.fontPx / 2, prev + c.fontPx + 1);
    prev = Math.min(y, c.h - c.fontPx);
    g.fillStyle = glassLevel(Math.max(e.level, c.labelLevel));
    g.fillText(fitText(c, e.text, right - 4), axisLeft + plotW + 4, Math.round(prev));
  }
  return c.canvas;
}

/** A label-free trend line; the last point is marked and its value written at the end. */
export function drawGlassSparkline(values: number[], opts: GlassChartOptions & { format?: (v: number) => string } = {}): HTMLCanvasElement {
  return drawGlassLineChart([{ values }], { height: 32, width: 160, endLabels: true, axisLabels: false, ...opts });
}

// ── Ring (donut / progress) ──

export interface GlassRingSegment {
  label: string;
  value: number;
}

export interface GlassRingOptions extends GlassChartOptions {
  /** Text in the middle (e.g. "72%"). */
  centerText?: string;
  /** Ring thickness in px. Default 10. */
  thickness?: number;
  /** Draw a legend with label + percentage on the right. Default true when there are 2+ segments. */
  legend?: boolean;
}

/**
 * Ring chart. Pass a number 0–1 for a progress ring, or segments for a donut.
 * Segments alternate fill patterns and are separated by gaps, so they read
 * without relying on brightness.
 */
export function drawGlassRing(data: number | GlassRingSegment[], opts: GlassRingOptions = {}): HTMLCanvasElement {
  const c = setup({ width: 200, height: 100, ...opts });
  const { g } = c;
  const segments: GlassRingSegment[] = typeof data === 'number'
    ? [{ label: '', value: Math.max(0, Math.min(1, data)) }, { label: '', value: 1 - Math.max(0, Math.min(1, data)) }]
    : data.filter((s) => s.value > 0);
  const isProgress = typeof data === 'number';
  const total = segments.reduce((a, s) => a + s.value, 0) || 1;
  const thickness = opts.thickness ?? 10;
  const r = Math.floor(Math.min(c.h, c.w) / 2) - 2;
  const cx = r + 2;
  const cy = Math.floor(c.h / 2);
  const levels = seriesLevels(segments.length);
  const gap = segments.length > 1 && !isProgress ? 0.05 : 0;

  let angle = -Math.PI / 2;
  segments.forEach((s, i) => {
    const sweep = (s.value / total) * Math.PI * 2;
    const start = angle + gap / 2;
    const end = angle + sweep - gap / 2;
    angle += sweep;
    if (end <= start) return;
    const track = isProgress && i === 1;
    g.beginPath();
    g.arc(cx, cy, r, start, end);
    g.arc(cx, cy, r - thickness, end, start, true);
    g.closePath();
    if (track) {
      g.strokeStyle = glassLevel(3);
      g.lineWidth = 1;
      g.stroke();
      return;
    }
    const fill = FILLS[i % FILLS.length]!;
    g.save();
    g.clip();
    fillPattern(c, fill, cx - r, cy - r, r * 2, r * 2, isProgress ? 15 : levels[i]!);
    g.restore();
  });

  const center = opts.centerText ?? (isProgress ? `${Math.round((segments[0]!.value) * 100)}%` : undefined);
  if (center) {
    g.fillStyle = glassLevel(15);
    const t = fitText(c, center, (r - thickness) * 2 - 4);
    g.fillText(t, Math.round(cx - textWidth(c, t) / 2), Math.round(cy - c.fontPx / 2));
  }

  const legend = opts.legend ?? (!isProgress && segments.length > 1);
  if (legend) {
    const x0 = cx + r + 8;
    const rowH = c.fontPx + 3;
    segments.slice(0, Math.floor(c.h / rowH)).forEach((s, i) => {
      const y = 2 + i * rowH;
      fillPattern(c, FILLS[i % FILLS.length]!, x0, y + 1, c.fontPx - 2, c.fontPx - 2, levels[i]!);
      g.fillStyle = glassLevel(c.labelLevel);
      const pct = Math.round((s.value / total) * 100);
      g.fillText(fitText(c, `${s.label} ${pct}%`, c.w - x0 - c.fontPx - 2), x0 + c.fontPx + 2, y);
    });
  }
  return c.canvas;
}

// ── Tiles ──

export interface GlassChartTile {
  id: number;
  name: string;
  bytes: Uint8Array;
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * Cut a chart canvas into image tiles (default: the 3-tile chart strip,
 * 576×100 at the top). The result matches `UseGlassesConfig.mainImageTiles`,
 * or send each with `hub.sendImage(tile.id, tile.name, tile.bytes)`.
 */
export function chartToTiles(canvas: HTMLCanvasElement, slots: TileSlot[] = IMAGE_TILES): GlassChartTile[] {
  return slots.map((slot) => {
    const [enc] = encodeTilesBatch(canvas, [{ crop: slot.crop, name: slot.name }], slot.w, slot.h);
    return { id: slot.id, name: slot.name, bytes: enc!.bytes, x: slot.x, y: slot.y, w: slot.w, h: slot.h };
  });
}
