import { tickLabel, el, clear, scale, COLORS, powerTicks, toLog10 } from './svg.js';
import { growth } from '../src/kelly.js';

const widthOf = (svg) => Math.max(300, Math.floor(svg.parentElement.clientWidth));
// Width sets the ideal height; a narrow chart still gets `min`, a short screen caps it.
const heightOf = (width, ratio, min, max) => Math.round(Math.min(max, Math.max(min, width * ratio), Math.max(220, innerHeight * 0.82)));

function axes(svg, { x, y, left, right, top, bottom, xTicks, yTicks, xFmt, yFmt, xTitle, yTitle }) {
  for (const t of yTicks) {
    svg.append(el('line', { x1: left, x2: right, y1: y(t), y2: y(t), class: t === 0 ? 'zero-line' : 'tick-line' }));
    svg.append(el('text', { x: left - 6, y: y(t) + 4, class: 'axis-label', 'text-anchor': 'end' }, yFmt(t)));
  }
  for (const t of xTicks) svg.append(el('text', { x: x(t), y: bottom + 16, class: 'axis-label', 'text-anchor': 'middle' }, xFmt(t)));
  svg.append(el('text', { x: (left + right) / 2, y: bottom + 34, class: 'axis-note', 'text-anchor': 'middle' }, xTitle));
  svg.append(el('text', { x: 12, y: top - 16, class: 'axis-note' }, yTitle));
}

// g(f) with every bettor marked on it.
export function drawGrowth(svg, report, tryF) {
  const width = widthOf(svg), height = heightOf(width, 0.62, 340, 380);
  clear(svg, width, height);
  const { p, b } = report;
  const left = 54, right = width - 16, top = 36, bottom = height - 44;
  const gMax = Math.max(growth(report.kelly, p, b), 0.002);
  const yMin = -Math.max(gMax * 1.6, 0.01), yMax = gMax * (width < 500 ? 1.9 : 1.25); // headroom for stacked markers on a phone
  const xMax = report.zero ? Math.min(1, report.zero * 1.35) : 1;
  const x = scale(0, xMax, left, right), y = scale(yMin, yMax, bottom, top);
  const yTicks = [-gMax, 0, gMax].map((v) => Math.round(v * 1e4) / 1e4);
  axes(svg, { x, y, left, right, top, bottom, xTicks: [0, 0.25, 0.5, 0.75, 1], yTicks,
    xFmt: (t) => Math.round(t * 100) + '%', yFmt: (t) => (t * 100).toFixed(2) + '%',
    xTitle: 'fraction of purse bet each round (f)', yTitle: 'growth per round, g(f) = p ln(1+bf) + (1-p) ln(1-f)' });
  let d = '';
  for (let i = 0; i <= 400; i++) {
    const f = Math.min((i / 400) * xMax, 0.9999);
    const g = growth(f, p, b);
    if (g < yMin) { d += `L${x(f)},${bottom} `; break; }
    d += `${i === 0 ? 'M' : 'L'}${x(f)},${y(g)} `;
  }
  svg.append(el('path', { d, class: 'g-curve' }));
  if (report.zero) {
    svg.append(el('circle', { cx: x(report.zero), cy: y(0), r: 5, class: 'zero-dot' }));
    svg.append(el('text', { x: x(report.zero) + (x(report.zero) + 120 > right ? -10 : 10), y: y(0) + (x(report.zero) + 120 > right ? 18 : -8), class: 'axis-label', 'text-anchor': x(report.zero) + 120 > right ? 'end' : 'start' }, 'growth hits zero'));
  }
  if (tryF !== null) {
    const g = growth(tryF, p, b);
    svg.append(el('line', { x1: x(tryF), x2: x(tryF), y1: top, y2: bottom, class: 'try-line' }));
    svg.append(el('circle', { cx: x(tryF), cy: g < yMin ? bottom : y(g), r: 6, class: 'try-dot' }));
  }
  // Markers sit on the curve. Close neighbours get lifted up a step on a thin leader so numbers do not stack.
  // Anything past the right edge or below the plot is listed in the corner instead.
  const placed = [], offList = [];
  report.rows.forEach((r, i) => {
    const f = Math.min(r.markerF, 1);
    const g = growth(f, p, b);
    if (g < yMin || f > xMax) { offList.push(`${i + 1} ${r.label}`); return; }
    placed.push({ i, r, px: x(f), py: y(g) });
  });
  placed.sort((a, b2) => a.px - b2.px);
  placed.forEach((m, k) => {
    let level = 0;
    for (let q = 0; q < k; q++) if (Math.abs(placed[q].px - m.px) < 22) level = Math.max(level, placed[q].level + 1);
    m.level = level;
    const lift = level * 22;
    if (lift) svg.append(el('line', { x1: m.px, x2: m.px, y1: m.py, y2: m.py - lift, stroke: '#231d14', 'stroke-width': 1 }));
    const gm = el('g', { transform: `translate(${m.px},${m.py - lift})` });
    gm.append(el('circle', { r: 9, fill: COLORS[m.r.id], stroke: '#231d14', 'stroke-width': 1.5 }));
    gm.append(el('text', { y: 4, 'text-anchor': 'middle', class: 'racer-num' }, String(m.i + 1)));
    svg.append(gm);
  });
  offList.forEach((label, k) => {
    svg.append(el('text', { x: right, y: top + 12 + k * 16, class: 'axis-label', 'text-anchor': 'end' }, `${label}: off the chart`));
  });
}

// Median wealth in every parallel world (and a 10-90% band for one chosen bettor).
export function drawWorlds(svg, report, bandId) {
  const width = widthOf(svg), height = heightOf(width, 0.7, 280, 380);
  clear(svg, width, height);
  const left = 54, right = width - 14, top = 36, bottom = height - 44;
  const floor = toLog10(Math.log(report.bustFrac));
  let lo = floor, hi = 0.3;
  for (const r of report.rows) for (const k of r.bands) {
    for (const v of [k.median, k.q90]) if (v !== -Infinity) hi = Math.max(hi, toLog10(v));
  }
  const clip = (v) => (v === -Infinity ? lo : Math.max(lo, toLog10(v)));
  const x = scale(0, report.rounds, left, right), y = scale(lo, hi, bottom, top);
  axes(svg, { x, y, left, right, top, bottom,
    xTicks: [0, 0.25, 0.5, 0.75, 1].map((t) => Math.round(t * report.rounds)),
    yTicks: powerTicks(lo, hi, 5), xFmt: (t) => t, yFmt: tickLabel,
    xTitle: `rounds (${report.worlds.toLocaleString()} parallel worlds)`, yTitle: 'median wealth' });
  const band = report.rows.find((r) => r.id === bandId);
  if (band) {
    const up = band.bands.map((k) => `${x(k.round)},${y(clip(k.q90))}`);
    const dn = band.bands.map((k) => `${x(k.round)},${y(clip(k.q10))}`).reverse();
    svg.append(el('polygon', { points: up.concat(dn).join(' '), fill: COLORS[band.id], opacity: 0.16 }));
  }
  report.rows.forEach((r, i) => {
    const pts = r.bands.map((k) => `${x(k.round)},${y(clip(k.median))}`).join(' ');
    svg.append(el('polyline', { points: pts, fill: 'none', stroke: COLORS[r.id], 'stroke-width': r.id === bandId ? 3 : 2, 'stroke-linejoin': 'round' }));
    const lastK = r.bands[r.bands.length - 1];
    const gm = el('g', { transform: `translate(${right - 2},${y(clip(lastK.median))})` });
    gm.append(el('circle', { r: 8, fill: COLORS[r.id], stroke: '#231d14', 'stroke-width': 1.2 }));
    gm.append(el('text', { y: 3.5, 'text-anchor': 'middle', class: 'racer-num small' }, String(i + 1)));
    svg.append(gm);
  });
}

// Share of worlds still running, with the exact p^n for the all-in bettor.
export function drawSurvivors(svg, report) {
  const width = widthOf(svg), height = heightOf(width, 0.6, 260, 340);
  clear(svg, width, height);
  const left = 54, right = width - 14, top = 36, bottom = height - 44;
  const x = scale(0, report.rounds, left, right), y = scale(0, 1, bottom, top);
  axes(svg, { x, y, left, right, top, bottom,
    xTicks: [0, 0.25, 0.5, 0.75, 1].map((t) => Math.round(t * report.rounds)),
    yTicks: [0, 0.5, 1], xFmt: (t) => t, yFmt: (t) => Math.round(t * 100) + '%',
    xTitle: 'rounds', yTitle: `worlds not yet down ${Math.round((1 - report.bustFrac) * 1000) / 10}%` });
  report.rows.forEach((r) => {
    const pts = r.bands.map((k) => `${x(k.round)},${y(1 - k.bust)}`).join(' ');
    svg.append(el('polyline', { points: pts, fill: 'none', stroke: COLORS[r.id], 'stroke-width': 2 }));
  });
  if (report.rows.some((r) => r.id === 'allin')) {
    const pts = report.checkpoints.map((n) => `${x(n)},${y(Math.pow(report.p, n))}`).join(' ');
    svg.append(el('polyline', { points: pts, fill: 'none', stroke: '#231d14', 'stroke-width': 1.5, 'stroke-dasharray': '4 4' }));
    svg.append(el('text', { x: right - 4, y: y(0.5) , class: 'axis-label', 'text-anchor': 'end' }, 'dashed: exactly pⁿ'));
  }
}

// Posterior mean over the featured world's flips, against the true p.
export function drawBelief(svg, report, posteriorMean, prior) {
  const width = widthOf(svg), height = heightOf(width, 0.55, 240, 300);
  clear(svg, width, height);
  const left = 44, right = width - 14, top = 36, bottom = height - 44;
  const x = scale(0, report.rounds, left, right), y = scale(0.3, 0.9, bottom, top);
  axes(svg, { x, y, left, right, top, bottom,
    xTicks: [0, 0.25, 0.5, 0.75, 1].map((t) => Math.round(t * report.rounds)),
    yTicks: [0.4, 0.5, 0.6, 0.7, 0.8], xFmt: (t) => t, yFmt: (t) => t.toFixed(1),
    xTitle: 'flips seen', yTitle: 'what the posterior thinks p is' });
  svg.append(el('line', { x1: left, x2: right, y1: y(report.p), y2: y(report.p), stroke: '#231d14', 'stroke-width': 1.5, 'stroke-dasharray': '5 4' }));
  svg.append(el('text', { x: left + 4, y: y(report.p) + 14, class: 'axis-label', 'text-anchor': 'start' }, `true p = ${report.p}`));
  let wins = 0, raw = '', post = '';
  for (let n = 0; n <= report.rounds; n++) {
    if (n > 0) wins += report.flips0[n - 1];
    const rawV = n === 0 ? 0.5 : wins / n;
    raw += `${x(n)},${y(Math.min(0.9, Math.max(0.3, rawV)))} `;
    post += `${x(n)},${y(Math.min(0.9, Math.max(0.3, posteriorMean(prior, wins, n))))} `;
  }
  svg.append(el('polyline', { points: raw, fill: 'none', stroke: '#b3231b', 'stroke-width': 1.2, opacity: 0.7 }));
  svg.append(el('polyline', { points: post, fill: 'none', stroke: '#1f6f3e', 'stroke-width': 2.5 }));
}
