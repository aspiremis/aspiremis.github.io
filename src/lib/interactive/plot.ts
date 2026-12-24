/**
 * Interactive figures — a small, dependency-free SVG plotting layer.
 * ------------------------------------------------------------------
 * Every explorer on the site draws through these four functions, so they all
 * share one look: 2px lines, hairline recessive grid, text in text tokens
 * (never the series colour), a legend for two or more series, a crosshair
 * tooltip on line plots, and a table view so no value is hover-only.
 *
 * Colours are CSS custom properties (`--viz-1` … `--viz-4`, defined in
 * global.css with separate light and dark steps), referenced by slot number.
 * A series keeps its slot whatever else is on the plot — colour follows the
 * entity, never its position in the list.
 *
 * Nothing here knows about electrical engineering. The widgets do the physics;
 * this file only draws.
 */

const SVG_NS = 'http://www.w3.org/2000/svg';

export type Slot = 1 | 2 | 3 | 4;

export interface Series {
  name: string;
  points: Array<[number, number]>;
  slot: Slot;
  /** Dashed = a reference or comparison curve, not the one being explored. */
  dashed?: boolean;
  /** Draw as separate dots (measured readings), not a line. */
  scatter?: boolean;
}

/** A shaded region, e.g. an equal-area criterion area. Closed polygon in data units. */
export interface Area {
  points: Array<[number, number]>;
  slot: Slot;
  label?: string;
}

export interface RefLine {
  axis: 'x' | 'y';
  value: number;
  label: string;
  /** Where along the line the label sits (y lines only). Default 'end'. */
  labelAt?: 'start' | 'middle' | 'end';
}

export interface Marker {
  x: number;
  y: number;
  slot: Slot;
  label?: string;
  /** Which side of the marker the label sits. Default: right unless near the right edge. */
  labelSide?: 'left' | 'right';
}

export interface LinePlotOptions {
  xLabel: string;
  yLabel: string;
  xDomain?: [number, number];
  yDomain?: [number, number];
  yScale?: 'linear' | 'log';
  xScale?: 'linear' | 'log';
  areas?: Area[];
  refLines?: RefLine[];
  markers?: Marker[];
  /** Shaded vertical band, e.g. the fault-on period. */
  band?: { from: number; to: number; label: string };
  /** Tooltip and table formatting, units included. */
  formatX?: (v: number) => string;
  formatY?: (v: number) => string;
  /**
   * Axis tick formatting. Defaults to a plain number at the precision the tick
   * step needs: the unit belongs in the axis title, not on every tick.
   */
  tickX?: (v: number) => string;
  tickY?: (v: number) => string;
  /** Hide the legend even with several series (when ends are labelled). */
  hideLegend?: boolean;
  /**
   * 'x' (default): a crosshair snaps to the nearest x and lists every series.
   * 'nearest': the tooltip reports the single nearest point — for curves that
   * fold back on themselves (a P–V nose) or scattered readings.
   */
  hover?: 'x' | 'nearest';
}

const W = 640;
const H = 340;
const M = { top: 18, right: 20, bottom: 46, left: 60 };

function el<K extends keyof SVGElementTagNameMap>(
  tag: K,
  attrs: Record<string, string | number> = {},
): SVGElementTagNameMap[K] {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, String(v));
  return node;
}

function clear(node: Element) {
  while (node.firstChild) node.removeChild(node.firstChild);
}

/** Round, readable tick positions: steps of 1, 2 or 5 × 10ⁿ. */
export function niceTicks(min: number, max: number, count = 5): number[] {
  if (!Number.isFinite(min) || !Number.isFinite(max)) return [];
  if (min === max) {
    const pad = Math.abs(min) * 0.1 || 1;
    min -= pad;
    max += pad;
  }
  const raw = (max - min) / count;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const norm = raw / mag;
  const step = (norm < 1.5 ? 1 : norm < 3 ? 2 : norm < 7 ? 5 : 10) * mag;
  const start = Math.ceil(min / step - 1e-9) * step;
  const ticks: number[] = [];
  for (let v = start; v <= max + step * 1e-9; v += step) ticks.push(Number(v.toPrecision(12)));
  return ticks;
}

/** Extend a domain outward to the nearest nice ticks so lines never touch the frame. */
function niceDomain(min: number, max: number): [number, number] {
  const ticks = niceTicks(min, max);
  if (ticks.length < 2) return [min, max];
  const step = ticks[1] - ticks[0];
  return [Math.min(ticks[0], Math.floor(min / step) * step), Math.max(ticks[ticks.length - 1], Math.ceil(max / step) * step)];
}

const SUP: Record<string, string> = { '-': '⁻', '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹' };
/** 10 to an integer power, written as 10⁻⁶ rather than 10^-6. */
export const pow10Label = (n: number) => `10${String(n).replace(/./g, (c) => SUP[c] ?? c)}`;

export function formatNumber(v: number, digits = 3): string {
  if (!Number.isFinite(v)) return '—';
  const a = Math.abs(v);
  if (a !== 0 && (a < 1e-3 || a >= 1e6)) {
    const [m, e] = v.toExponential(1).split('e');
    return `${m}×${pow10Label(Number(e))}`;
  }
  return Number(v.toPrecision(digits)).toLocaleString('en-IN', { maximumFractionDigits: 6 });
}

/** A tick formatter with just the decimals that ticks spaced `step` apart need. */
export function tickFormatter(step: number): (v: number) => string {
  const decimals = step > 0 ? Math.max(0, Math.min(6, -Math.floor(Math.log10(step) + 1e-9))) : 0;
  return (v) => {
    const r = Math.abs(v) < step * 1e-6 ? 0 : v;
    return r.toLocaleString('en-IN', { minimumFractionDigits: decimals, maximumFractionDigits: decimals }).replace('-', '−');
  };
}

function textNode(x: number, y: number, text: string, cls: string, anchor = 'middle') {
  const t = el('text', { x, y, class: cls, 'text-anchor': anchor });
  t.textContent = text;
  return t;
}

/* ------------------------------------------------------------------ legend */

export function renderLegend(
  container: HTMLElement | null,
  items: Array<{ name: string; slot: Slot; dashed?: boolean; scatter?: boolean; kind?: 'line' | 'rect' | 'dot' }>,
) {
  if (!container) return;
  clear(container);
  if (items.length < 2) {
    container.hidden = true;
    return;
  }
  container.hidden = false;
  for (const item of items) {
    const row = document.createElement('span');
    row.className = 'viz-legend-item';
    const key = document.createElement('span');
    // The key matches the mark: a dot for scattered readings, a stroke for lines.
    const kind = item.kind ?? (item.scatter ? 'dot' : 'line');
    key.className = `viz-key viz-key-${kind}${item.dashed && kind === 'line' ? ' viz-key-dashed' : ''}`;
    key.style.setProperty('--key', `var(--viz-${item.slot})`);
    key.setAttribute('aria-hidden', 'true');
    const label = document.createElement('span');
    label.textContent = item.name;
    row.append(key, label);
    container.append(row);
  }
}

/* -------------------------------------------------------------- table view */

/**
 * Fills a <table> with up to `maxRows` rows sampled evenly across the series'
 * shared x values. Series that don't share x are listed separately per x.
 */
export function renderTable(
  table: HTMLTableElement | null,
  columns: string[],
  rows: Array<Array<string | number>>,
) {
  if (!table) return;
  clear(table);
  const thead = document.createElement('thead');
  const hr = document.createElement('tr');
  for (const c of columns) {
    const th = document.createElement('th');
    th.scope = 'col';
    th.textContent = c;
    hr.append(th);
  }
  thead.append(hr);
  const tbody = document.createElement('tbody');
  for (const r of rows) {
    const tr = document.createElement('tr');
    for (const v of r) {
      const td = document.createElement('td');
      td.textContent = typeof v === 'number' ? formatNumber(v, 4) : v;
      tr.append(td);
    }
    tbody.append(tr);
  }
  table.append(thead, tbody);
}

/** Sample series that share an x grid into table rows. */
export function seriesToRows(series: Series[], maxRows = 12): { columns: string[]; rows: Array<Array<string | number>> } {
  const base = series[0]?.points ?? [];
  const n = base.length;
  const idx = n <= maxRows ? base.map((_, i) => i) : Array.from({ length: maxRows }, (_, i) => Math.round((i * (n - 1)) / (maxRows - 1)));
  return {
    columns: ['x', ...series.map((s) => s.name)],
    rows: idx.map((i) => [base[i][0], ...series.map((s) => (s.points[i] ? s.points[i][1] : NaN))]),
  };
}

/* --------------------------------------------------------------- line plot */

/**
 * Draws a line plot into `svg` and wires a crosshair tooltip into `tooltip`
 * (an absolutely positioned element inside the same relative container).
 * Safe to call repeatedly — each call redraws from scratch.
 */
export function renderLinePlot(
  svg: SVGSVGElement,
  series: Series[],
  options: LinePlotOptions,
  tooltip?: HTMLElement | null,
) {
  clear(svg);
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  const iw = W - M.left - M.right;
  const ih = H - M.top - M.bottom;
  const logY = options.yScale === 'log';
  const logX = options.xScale === 'log';

  const xs = series.flatMap((s) => s.points.map((p) => p[0])).filter((v) => Number.isFinite(v) && (!logX || v > 0));
  const ys = series.flatMap((s) => s.points.map((p) => p[1])).filter((v) => Number.isFinite(v) && (!logY || v > 0));
  for (const r of options.refLines ?? []) (r.axis === 'x' ? xs : ys).push(r.value);
  for (const m of options.markers ?? []) {
    xs.push(m.x);
    ys.push(m.y);
  }
  for (const a of options.areas ?? []) for (const [x, y] of a.points) {
    xs.push(x);
    ys.push(y);
  }

  const decades = (lo: number, hi: number): [number, number] => {
    const a = 10 ** Math.floor(Math.log10(Number.isFinite(lo) && lo > 0 ? lo : 1e-3));
    const b = 10 ** Math.ceil(Math.log10(Number.isFinite(hi) && hi > 0 ? hi : 1));
    return a === b ? [a, b * 10] : [a, b];
  };

  let [x0, x1] = options.xDomain ?? (logX ? decades(Math.min(...xs), Math.max(...xs)) : [Math.min(...xs), Math.max(...xs)]);
  if (!Number.isFinite(x0) || !Number.isFinite(x1)) [x0, x1] = [0, 1];
  if (x0 === x1) x1 = x0 + 1;

  let [y0, y1] = options.yDomain ?? (logY ? decades(Math.min(...ys), Math.max(...ys)) : niceDomain(Math.min(...ys), Math.max(...ys)));
  if (!Number.isFinite(y0) || !Number.isFinite(y1)) [y0, y1] = [0, 1];
  if (y0 === y1) y1 = y0 + 1;

  const lin = (v: number, a: number, b: number) => (v - a) / (b - a);
  const lg = (v: number, a: number, b: number) => (Math.log10(Math.max(v, a * 1e-3)) - Math.log10(a)) / (Math.log10(b) - Math.log10(a));
  const fxn = logX ? lg : lin;
  const fyn = logY ? lg : lin;
  const sx = (v: number) => M.left + fxn(v, x0, x1) * iw;
  const sy = (v: number) => M.top + ih - fyn(v, y0, y1) * ih;
  /** Inverse of sx, for the crosshair. */
  const ix = (px: number) => {
    const t = (px - M.left) / iw;
    return logX ? 10 ** (Math.log10(x0) + t * (Math.log10(x1) - Math.log10(x0))) : x0 + t * (x1 - x0);
  };
  const fx = options.formatX ?? ((v: number) => formatNumber(v));
  const fy = options.formatY ?? ((v: number) => formatNumber(v));
  const logTicks = (a: number, b: number) =>
    Array.from({ length: Math.round(Math.log10(b) - Math.log10(a)) + 1 }, (_, i) => a * 10 ** i);
  const logLabel = (t: number) => (t >= 0.01 && t <= 1e4 ? formatNumber(t) : pow10Label(Math.round(Math.log10(t))));

  // Clip so lines that leave a fixed domain don't draw over the axes.
  const clipId = `clip-${Math.random().toString(36).slice(2, 9)}`;
  const defs = el('defs');
  const clip = el('clipPath', { id: clipId });
  clip.append(el('rect', { x: M.left, y: M.top, width: iw, height: ih }));
  defs.append(clip);
  svg.append(defs);

  // Grid + ticks.
  const grid = el('g', { class: 'viz-grid' });
  const xTicks = logX ? logTicks(x0, x1) : niceTicks(x0, x1, 6).filter((t) => t >= x0 - 1e-9 && t <= x1 + 1e-9);
  const tx = options.tickX ?? tickFormatter(xTicks.length > 1 ? xTicks[1] - xTicks[0] : 1);
  for (const t of xTicks) {
    grid.append(el('line', { x1: sx(t), x2: sx(t), y1: M.top, y2: M.top + ih }));
    svg.append(textNode(sx(t), M.top + ih + 18, logX ? logLabel(t) : tx(t), 'viz-tick'));
  }
  const yTicks = logY ? logTicks(y0, y1) : niceTicks(y0, y1, 5).filter((t) => t >= y0 - 1e-9 && t <= y1 + 1e-9);
  const ty = options.tickY ?? tickFormatter(yTicks.length > 1 ? yTicks[1] - yTicks[0] : 1);
  for (const t of yTicks) {
    grid.append(el('line', { x1: M.left, x2: M.left + iw, y1: sy(t), y2: sy(t) }));
    svg.append(textNode(M.left - 8, sy(t) + 4, logY ? logLabel(t) : ty(t), 'viz-tick', 'end'));
  }
  svg.insertBefore(grid, svg.firstChild?.nextSibling ?? null);

  // Axis titles.
  svg.append(textNode(M.left + iw / 2, H - 8, options.xLabel, 'viz-axis-title'));
  const yt = textNode(0, 0, options.yLabel, 'viz-axis-title');
  yt.setAttribute('transform', `translate(14 ${M.top + ih / 2}) rotate(-90)`);
  svg.append(yt);

  const plot = el('g', { 'clip-path': `url(#${clipId})` });
  svg.append(plot);

  if (options.band) {
    const bx0 = sx(Math.max(options.band.from, x0));
    const bx1 = sx(Math.min(options.band.to, x1));
    if (bx1 > bx0) {
      plot.append(el('rect', { x: bx0, y: M.top, width: bx1 - bx0, height: ih, class: 'viz-band' }));
      svg.append(textNode((bx0 + bx1) / 2, M.top + 14, options.band.label, 'viz-ref-label'));
    }
  }

  // Shaded areas: series hue at ~12% — a wash, never a block.
  for (const a of options.areas ?? []) {
    if (a.points.length < 3) continue;
    const d = a.points.map((p, i) => `${i ? 'L' : 'M'}${sx(p[0]).toFixed(2)},${sy(p[1]).toFixed(2)}`).join('') + 'Z';
    plot.append(el('path', { d, class: 'viz-area', style: `fill: var(--viz-${a.slot})` }));
    if (a.label) {
      const cx = a.points.reduce((t, p) => t + p[0], 0) / a.points.length;
      const cy = a.points.reduce((t, p) => t + p[1], 0) / a.points.length;
      svg.append(textNode(sx(cx), sy(cy) + 4, a.label, 'viz-mark-label'));
    }
  }

  // Reference lines: 1.5px dashed, secondary ink, labelled with name and number.
  for (const r of options.refLines ?? []) {
    if (r.axis === 'y') {
      if (r.value < y0 || r.value > y1) continue;
      plot.append(el('line', { x1: M.left, x2: M.left + iw, y1: sy(r.value), y2: sy(r.value), class: 'viz-ref' }));
      const at = r.labelAt ?? 'end';
      const lx = at === 'start' ? M.left + 4 : at === 'middle' ? M.left + iw / 2 : M.left + iw - 4;
      svg.append(textNode(lx, sy(r.value) - 6, r.label, 'viz-ref-label', at));
    } else {
      if (r.value < x0 || r.value > x1) continue;
      plot.append(el('line', { x1: sx(r.value), x2: sx(r.value), y1: M.top, y2: M.top + ih, class: 'viz-ref' }));
      svg.append(textNode(sx(r.value) + 4, M.top + 12, r.label, 'viz-ref-label', 'start'));
    }
  }

  // Series.
  for (const s of series) {
    const pts = s.points.filter((p) => Number.isFinite(p[0]) && Number.isFinite(p[1]) && (!logY || p[1] > 0) && (!logX || p[0] > 0));
    if (s.scatter) {
      for (const p of pts) plot.append(el('circle', { cx: sx(p[0]), cy: sy(p[1]), r: 4, class: 'viz-marker', style: `fill: var(--viz-${s.slot})` }));
      continue;
    }
    if (pts.length < 2) continue;
    const d = pts.map((p, i) => `${i ? 'L' : 'M'}${sx(p[0]).toFixed(2)},${sy(p[1]).toFixed(2)}`).join('');
    plot.append(
      el('path', {
        d,
        class: `viz-line${s.dashed ? ' viz-line-dashed' : ''}`,
        style: `stroke: var(--viz-${s.slot})`,
      }),
    );
  }

  // Markers: ≥8px, 2px surface ring, label in text ink.
  for (const m of options.markers ?? []) {
    if (m.x < x0 || m.x > x1 || m.y < y0 || m.y > y1) continue;
    svg.append(el('circle', { cx: sx(m.x), cy: sy(m.y), r: 5, class: 'viz-marker', style: `fill: var(--viz-${m.slot})` }));
    if (m.label) {
      const right = m.labelSide ? m.labelSide === 'right' : sx(m.x) < M.left + iw * 0.75;
      svg.append(textNode(sx(m.x) + (right ? 9 : -9), sy(m.y) - 9, m.label, 'viz-mark-label', right ? 'start' : 'end'));
    }
  }

  // Frame.
  svg.append(el('rect', { x: M.left, y: M.top, width: iw, height: ih, class: 'viz-frame' }));

  if (tooltip && options.hover === 'nearest') wireNearest(svg, series, { sx, sy, fx, fy, logY, logX }, tooltip);
  else if (tooltip) wireCrosshair(svg, series, { sx, sy, ix, iw, ih, fx, fy, logY }, tooltip);
}

function wireCrosshair(
  svg: SVGSVGElement,
  series: Series[],
  s: { sx: (v: number) => number; sy: (v: number) => number; ix: (px: number) => number; iw: number; ih: number; fx: (v: number) => string; fy: (v: number) => string; logY: boolean },
  tooltip: HTMLElement,
) {
  const visible = series.filter((x) => x.points.length > 0);
  // The crosshair snaps to the first line series' x positions; measured dots report their own x.
  const lines = visible.filter((x) => !x.scatter);
  const lead = (lines.length ? lines : visible).reduce((a, b) => (b.points.length > a.points.length ? b : a));
  if (!visible.length) return;
  const hair = el('line', { y1: M.top, y2: M.top + s.ih, class: 'viz-crosshair', visibility: 'hidden' });
  const dots = visible.map((x) => {
    const c = el('circle', { r: 4, class: 'viz-marker', style: `fill: var(--viz-${x.slot})`, visibility: 'hidden' });
    return c;
  });
  const hit = el('rect', { x: M.left, y: M.top, width: s.iw, height: s.ih, fill: 'transparent', class: 'viz-hit' });
  svg.append(hair, ...dots, hit);
  svg.setAttribute('tabindex', '0');

  const xsRef = lead.points.map((p) => p[0]);
  let current = -1;

  const nearest = (pts: Array<[number, number]>, x: number) => {
    let best = 0;
    let bd = Infinity;
    for (let i = 0; i < pts.length; i++) {
      const d = Math.abs(pts[i][0] - x);
      if (d < bd) {
        bd = d;
        best = i;
      }
    }
    return best;
  };

  const show = (x: number) => {
    hair.setAttribute('x1', String(s.sx(x)));
    hair.setAttribute('x2', String(s.sx(x)));
    hair.setAttribute('visibility', 'visible');
    clear(tooltip);
    const head = document.createElement('p');
    head.className = 'viz-tip-head';
    head.textContent = s.fx(x);
    tooltip.append(head);
    visible.forEach((ser, k) => {
      const p = ser.points[nearest(ser.points, x)];
      const ok = p && Number.isFinite(p[1]) && (!s.logY || p[1] > 0);
      dots[k].setAttribute('visibility', ok ? 'visible' : 'hidden');
      if (ok) {
        dots[k].setAttribute('cx', String(s.sx(p[0])));
        dots[k].setAttribute('cy', String(s.sy(p[1])));
      }
      const row = document.createElement('p');
      row.className = 'viz-tip-row';
      const key = document.createElement('span');
      key.className = `viz-key viz-key-line${ser.dashed ? ' viz-key-dashed' : ''}`;
      key.style.setProperty('--key', `var(--viz-${ser.slot})`);
      const val = document.createElement('strong');
      val.textContent = ok ? s.fy(p[1]) : '—';
      const name = document.createElement('span');
      name.textContent = ser.scatter && ok ? `${ser.name} (at ${s.fx(p[0])})` : ser.name;
      row.append(key, val, name);
      tooltip.append(row);
    });
    tooltip.hidden = false;
    const left = (s.sx(x) / W) * 100;
    tooltip.style.left = `${left}%`;
    tooltip.style.transform = left > 60 ? 'translateX(calc(-100% - 12px))' : 'translateX(12px)';
  };
  const hide = () => {
    hair.setAttribute('visibility', 'hidden');
    dots.forEach((d) => d.setAttribute('visibility', 'hidden'));
    tooltip.hidden = true;
  };

  hit.addEventListener('pointermove', (ev) => {
    const box = svg.getBoundingClientRect();
    const px = ((ev.clientX - box.left) / box.width) * W;
    current = nearest(lead.points, s.ix(px));
    show(xsRef[current]);
  });
  hit.addEventListener('pointerleave', hide);
  svg.addEventListener('blur', hide);
  svg.addEventListener('keydown', (ev) => {
    if (ev.key !== 'ArrowLeft' && ev.key !== 'ArrowRight') return;
    ev.preventDefault();
    const step = Math.max(1, Math.round(xsRef.length / 40));
    current = current < 0 ? 0 : Math.min(xsRef.length - 1, Math.max(0, current + (ev.key === 'ArrowRight' ? step : -step)));
    show(xsRef[current]);
  });
}

function wireNearest(
  svg: SVGSVGElement,
  series: Series[],
  s: { sx: (v: number) => number; sy: (v: number) => number; fx: (v: number) => string; fy: (v: number) => string; logY: boolean; logX: boolean },
  tooltip: HTMLElement,
) {
  const pts: Array<{ px: number; py: number; x: number; y: number; ser: Series }> = [];
  for (const ser of series)
    for (const [x, y] of ser.points)
      if (Number.isFinite(x) && Number.isFinite(y) && (!s.logY || y > 0) && (!s.logX || x > 0))
        pts.push({ px: s.sx(x), py: s.sy(y), x, y, ser });
  if (!pts.length) return;
  const dot = el('circle', { r: 5, class: 'viz-marker', visibility: 'hidden' });
  const hit = el('rect', { x: 0, y: 0, width: W, height: H, fill: 'transparent', class: 'viz-hit' });
  svg.append(dot, hit);
  svg.setAttribute('tabindex', '0');
  let current = -1;
  const show = (i: number) => {
    const p = pts[i];
    dot.setAttribute('cx', String(p.px));
    dot.setAttribute('cy', String(p.py));
    dot.setAttribute('style', `fill: var(--viz-${p.ser.slot})`);
    dot.setAttribute('visibility', 'visible');
    clear(tooltip);
    const head = document.createElement('p');
    head.className = 'viz-tip-head';
    head.textContent = p.ser.name;
    const row = document.createElement('p');
    row.className = 'viz-tip-row';
    const key = document.createElement('span');
    key.className = `viz-key viz-key-line${p.ser.dashed ? ' viz-key-dashed' : ''}`;
    key.style.setProperty('--key', `var(--viz-${p.ser.slot})`);
    const val = document.createElement('strong');
    val.textContent = s.fy(p.y);
    const at = document.createElement('span');
    at.textContent = `at ${s.fx(p.x)}`;
    row.append(key, val, at);
    tooltip.append(head, row);
    tooltip.hidden = false;
    const left = (p.px / W) * 100;
    tooltip.style.left = `${left}%`;
    tooltip.style.transform = left > 60 ? 'translateX(calc(-100% - 12px))' : 'translateX(12px)';
  };
  const hide = () => {
    dot.setAttribute('visibility', 'hidden');
    tooltip.hidden = true;
  };
  hit.addEventListener('pointermove', (ev) => {
    const box = svg.getBoundingClientRect();
    const px = ((ev.clientX - box.left) / box.width) * W;
    const py = ((ev.clientY - box.top) / box.height) * H;
    let best = -1;
    let bd = 40 * 40; // only within ~40 viewBox units of a point
    pts.forEach((p, i) => {
      const dd = (p.px - px) ** 2 + (p.py - py) ** 2;
      if (dd < bd) {
        bd = dd;
        best = i;
      }
    });
    if (best < 0) hide();
    else {
      current = best;
      show(best);
    }
  });
  hit.addEventListener('pointerleave', hide);
  svg.addEventListener('blur', hide);
  // Keyboard: step through points in x order.
  const order = pts.map((_, i) => i).sort((a, b) => pts[a].px - pts[b].px);
  svg.addEventListener('keydown', (ev) => {
    if (ev.key !== 'ArrowLeft' && ev.key !== 'ArrowRight') return;
    ev.preventDefault();
    const pos = current < 0 ? -1 : order.indexOf(current);
    const next = Math.min(order.length - 1, Math.max(0, pos + (ev.key === 'ArrowRight' ? 1 : -1)));
    current = order[next];
    show(current);
  });
}

/* ------------------------------------------------------------ phasor plane */

export interface Phasor {
  re: number;
  im: number;
  slot: Slot;
  label?: string;
  /** Tail position; defaults to the origin (for tip-to-tail sums). */
  from?: [number, number];
  dashed?: boolean;
}

export interface Circle {
  cx: number;
  cy: number;
  r: number;
  slot?: Slot;
  label?: string;
  /** Where on the circle the label sits, in degrees from the +x axis. Default: the top. */
  labelAngle?: number;
  dashed?: boolean;
}

export interface PlanePoint {
  x: number;
  y: number;
  slot: Slot;
  label?: string;
}

export interface PlaneOptions {
  xLabel: string;
  yLabel: string;
  /** Half-width of the view; auto from content if omitted. */
  extent?: number;
  /** Centre of the view, default origin. */
  centre?: [number, number];
  circles?: Circle[];
  points?: PlanePoint[];
  /** Straight segments, e.g. a line impedance locus. */
  /** `side`: which side of the line its label sits on, 1 = right of the direction of travel (default), −1 = left. */
  segments?: Array<{ from: [number, number]; to: [number, number]; slot?: Slot; label?: string; dashed?: boolean; side?: 1 | -1 }>;
}

/**
 * An equal-aspect complex plane: phasor diagrams (Re/Im) or impedance
 * diagrams (R/X). Square viewBox so a circle is a circle and angles are true.
 */
export function renderPlane(svg: SVGSVGElement, phasors: Phasor[], options: PlaneOptions) {
  clear(svg);
  const S = 360;
  const pad = 34;
  svg.setAttribute('viewBox', `0 0 ${S} ${S}`);
  const [cxv, cyv] = options.centre ?? [0, 0];

  let extent = options.extent ?? 0;
  if (!extent) {
    const vals: number[] = [];
    for (const p of phasors) {
      const [fx, fy] = p.from ?? [0, 0];
      vals.push(Math.abs(fx - cxv), Math.abs(fy - cyv), Math.abs(fx + p.re - cxv), Math.abs(fy + p.im - cyv));
    }
    for (const c of options.circles ?? []) vals.push(Math.abs(c.cx - cxv) + c.r, Math.abs(c.cy - cyv) + c.r);
    for (const p of options.points ?? []) vals.push(Math.abs(p.x - cxv), Math.abs(p.y - cyv));
    for (const g of options.segments ?? []) vals.push(...[g.from, g.to].flatMap(([x, y]) => [Math.abs(x - cxv), Math.abs(y - cyv)]));
    extent = Math.max(...vals, 1e-6) * 1.15;
  }
  const scale = (S / 2 - pad) / extent;
  const px = (x: number) => S / 2 + (x - cxv) * scale;
  const py = (y: number) => S / 2 - (y - cyv) * scale;

  const id = Math.random().toString(36).slice(2, 9);
  const defs = el('defs');
  for (const slot of [1, 2, 3, 4] as Slot[]) {
    const marker = el('marker', {
      id: `arrow-${id}-${slot}`,
      viewBox: '0 0 10 10',
      refX: 9,
      refY: 5,
      markerWidth: 7,
      markerHeight: 7,
      orient: 'auto-start-reverse',
    });
    marker.append(el('path', { d: 'M0,0 L10,5 L0,10 z', style: `fill: var(--viz-${slot})` }));
    defs.append(marker);
  }
  svg.append(defs);

  // Grid: ticks at nice spacing, axes through the origin when it is in view.
  const grid = el('g', { class: 'viz-grid' });
  const ticks = niceTicks(-extent, extent, 6);
  for (const t of ticks) {
    grid.append(el('line', { x1: px(cxv + t), x2: px(cxv + t), y1: pad / 2, y2: S - pad / 2 }));
    grid.append(el('line', { y1: py(cyv + t), y2: py(cyv + t), x1: pad / 2, x2: S - pad / 2 }));
  }
  svg.append(grid);
  const ax = el('g', { class: 'viz-axis' });
  if (Math.abs(cyv) <= extent) ax.append(el('line', { x1: pad / 2, x2: S - pad / 2, y1: py(0), y2: py(0) }));
  if (Math.abs(cxv) <= extent) ax.append(el('line', { y1: pad / 2, y2: S - pad / 2, x1: px(0), x2: px(0) }));
  svg.append(ax);
  svg.append(textNode(S - pad / 2, py(0) - 6 < 12 ? 12 : py(0) - 6, options.xLabel, 'viz-axis-title', 'end'));
  svg.append(textNode(px(0) + 6 > S - 40 ? S - 40 : px(0) + 6, pad / 2 + 4, options.yLabel, 'viz-axis-title', 'start'));

  for (const c of options.circles ?? []) {
    svg.append(
      el('circle', {
        cx: px(c.cx),
        cy: py(c.cy),
        r: Math.max(0, c.r * scale),
        class: `viz-circle${c.dashed ? ' viz-line-dashed' : ''}`,
        style: c.slot ? `stroke: var(--viz-${c.slot}); fill: color-mix(in srgb, var(--viz-${c.slot}) 7%, transparent)` : '',
      }),
    );
    if (c.label && c.labelAngle === undefined) svg.append(textNode(px(c.cx), py(c.cy + c.r) - 6, c.label, 'viz-mark-label'));
    else if (c.label) {
      const a = (c.labelAngle! * Math.PI) / 180;
      const [ux, uy] = [Math.cos(a), Math.sin(a)];
      const anchor = ux < -0.3 ? 'end' : ux > 0.3 ? 'start' : 'middle';
      // On the circle, nudged 6px outward; +4 drops the baseline to centre the text vertically.
      svg.append(textNode(px(c.cx + c.r * ux) + 6 * ux, py(c.cy + c.r * uy) - 6 * uy + 4, c.label, 'viz-mark-label', anchor));
    }
  }

  for (const g of options.segments ?? []) {
    svg.append(
      el('line', {
        x1: px(g.from[0]),
        y1: py(g.from[1]),
        x2: px(g.to[0]),
        y2: py(g.to[1]),
        class: `viz-line${g.dashed ? ' viz-line-dashed' : ''}`,
        style: g.slot ? `stroke: var(--viz-${g.slot})` : 'stroke: var(--fg-subtle)',
      }),
    );
    if (g.label) {
      // Label at the midpoint, pushed off the line (right of travel unless side = −1).
      const x1 = px(g.from[0]);
      const y1 = py(g.from[1]);
      const x2 = px(g.to[0]);
      const y2 = py(g.to[1]);
      const len = Math.hypot(x2 - x1, y2 - y1) || 1;
      const nx = -(y2 - y1) / len;
      const ny = (x2 - x1) / len;
      const k = 13 * (g.side ?? 1);
      svg.append(textNode((x1 + x2) / 2 + nx * k, (y1 + y2) / 2 + ny * k + 4, g.label, 'viz-mark-label'));
    }
  }

  for (const p of phasors) {
    const [fx, fy] = p.from ?? [0, 0];
    const x2 = px(fx + p.re);
    const y2 = py(fy + p.im);
    const tiny = Math.hypot(p.re, p.im) * scale < 3;
    if (!tiny) {
      svg.append(
        el('line', {
          x1: px(fx),
          y1: py(fy),
          x2,
          y2,
          class: `viz-phasor${p.dashed ? ' viz-line-dashed' : ''}`,
          style: `stroke: var(--viz-${p.slot})`,
          'marker-end': `url(#arrow-${id}-${p.slot})`,
        }),
      );
    }
    if (p.label) {
      const ang = Math.atan2(p.im, p.re);
      svg.append(textNode(x2 + Math.cos(ang) * 12, y2 - Math.sin(ang) * 12 + 4, p.label, 'viz-mark-label'));
    }
  }

  for (const p of options.points ?? []) {
    svg.append(el('circle', { cx: px(p.x), cy: py(p.y), r: 5, class: 'viz-marker', style: `fill: var(--viz-${p.slot})` }));
    if (p.label) {
      // Flip to the left near the right edge so the label stays in the box.
      const right = px(p.x) < S * 0.78;
      svg.append(textNode(px(p.x) + (right ? 9 : -9), py(p.y) - 8, p.label, 'viz-mark-label', right ? 'start' : 'end'));
    }
  }
}

/* -------------------------------------------------------------- bar chart */

/** Single-series column chart, e.g. a harmonic spectrum. Value on each cap. */
export function renderBars(
  svg: SVGSVGElement,
  bars: Array<{ label: string; value: number }>,
  options: { yLabel: string; slot?: Slot; format?: (v: number) => string; yMax?: number; limit?: { value: number; label: string } },
) {
  clear(svg);
  const Hb = 220;
  svg.setAttribute('viewBox', `0 0 ${W} ${Hb}`);
  const m = { top: 22, right: 16, bottom: 34, left: 60 };
  const iw = W - m.left - m.right;
  const ih = Hb - m.top - m.bottom;
  const max = options.yMax ?? Math.max(...bars.map((b) => b.value), options.limit?.value ?? 0, 1e-9);
  const [, y1] = niceDomain(0, max);
  const sy = (v: number) => m.top + ih - (v / y1) * ih;
  const fmt = options.format ?? ((v: number) => formatNumber(v));
  const grid = el('g', { class: 'viz-grid' });
  const bt = niceTicks(0, y1, 4);
  const tf = tickFormatter(bt.length > 1 ? bt[1] - bt[0] : 1);
  for (const t of bt) {
    grid.append(el('line', { x1: m.left, x2: m.left + iw, y1: sy(t), y2: sy(t) }));
    svg.append(textNode(m.left - 8, sy(t) + 4, tf(t), 'viz-tick', 'end'));
  }
  svg.append(grid);
  const band = iw / bars.length;
  const bw = Math.min(24, band * 0.6);
  bars.forEach((b, i) => {
    const x = m.left + band * i + band / 2;
    const h = Math.max(0, sy(0) - sy(b.value));
    if (h > 0) {
      // 4px rounded data-end, square at the baseline.
      const r = Math.min(4, h, bw / 2);
      const top = sy(b.value);
      const d = `M${x - bw / 2},${sy(0)} V${top + r} Q${x - bw / 2},${top} ${x - bw / 2 + r},${top} H${x + bw / 2 - r} Q${x + bw / 2},${top} ${x + bw / 2},${top + r} V${sy(0)} Z`;
      const bar = el('path', { d, style: `fill: var(--viz-${options.slot ?? 1})`, class: 'viz-bar' });
      const title = el('title');
      title.textContent = `${b.label}: ${fmt(b.value)}`;
      bar.append(title);
      svg.append(bar);
    }
    svg.append(textNode(x, sy(0) + 16, b.label, 'viz-tick'));
    if (b.value > 0) svg.append(textNode(x, sy(b.value) - 6, fmt(b.value), 'viz-mark-label'));
  });
  svg.append(el('line', { x1: m.left, x2: m.left + iw, y1: sy(0), y2: sy(0), class: 'viz-baseline' }));
  if (options.limit) {
    svg.append(el('line', { x1: m.left, x2: m.left + iw, y1: sy(options.limit.value), y2: sy(options.limit.value), class: 'viz-ref' }));
    svg.append(textNode(m.left + iw - 4, sy(options.limit.value) - 6, options.limit.label, 'viz-ref-label', 'end'));
  }
  const yt = textNode(0, 0, options.yLabel, 'viz-axis-title');
  yt.setAttribute('transform', `translate(14 ${m.top + ih / 2}) rotate(-90)`);
  svg.append(yt);
}
