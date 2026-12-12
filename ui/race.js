import { el, clear, scale, COLORS, fmtMult, powerTicks, tickLabel, toLog10 } from './svg.js';


// The track. x is log-wealth, so equal distances are equal multiples. Busted racers fall off.
export function drawRace(svg, report, round) {
  const width = Math.max(300, Math.floor(svg.parentElement.clientWidth));
  const rows = report.rows;
  // lanes squeeze together when the screen is short, so the whole field stays in view
  const LANE = Math.max(40, Math.min(54, Math.floor((innerHeight * 0.85 - 52) / rows.length)));
  const padL = 14, padR = 14, top = 10;
  const height = top + rows.length * LANE + 42;
  clear(svg, width, height);

  // Domain from everything finite any racer ever did in this world.
  let lo = Math.log(report.bustFrac), hi = 0;
  for (const r of rows) for (const v of r.path) if (v !== -Infinity) { if (v < lo) lo = v; if (v > hi) hi = v; }
  hi = Math.max(hi, 0.7);
  const x = scale(toLog10(lo) - 0.05, toLog10(hi) + 0.05, padL + 14, width - padR - 14);
  const trackBottom = top + rows.length * LANE;

  // Rail and finish tick marks
  for (const t of powerTicks(toLog10(lo), toLog10(hi))) {
    svg.append(el('line', { x1: x(t), x2: x(t), y1: top, y2: trackBottom, class: t === 0 ? 'start-line' : 'tick-line' }));
    svg.append(el('text', { x: x(t), y: trackBottom + 18, class: 'axis-label', 'text-anchor': 'middle' }, tickLabel(t)));
  }
  svg.append(el('text', { x: width / 2, y: trackBottom + 36, class: 'axis-note', 'text-anchor': 'middle' }, width < 520 ? 'log scale: equal gaps, equal multiples' : 'distance = log of wealth, so equal gaps are equal multiples'));

  rows.forEach((r, i) => {
    const y = top + i * LANE;
    const colour = COLORS[r.id];
    // find the last finite position at or before this round, and whether the racer is already busted
    let last = 0, gone = false;
    for (let k = 0; k <= round; k++) { const v = r.path[k]; if (v === -Infinity) { gone = true; break; } last = v; }
    const cx = x(toLog10(last));
    svg.append(el('text', { x: padL, y: y + 15, class: 'lane-name' }, `${i + 1}  ${r.label}`));
    svg.append(el('text', { x: width - padR, y: y + 15, class: 'lane-value', 'text-anchor': 'end' }, gone ? 'scratched' : fmtMult(last)));
    svg.append(el('line', { x1: padL, x2: width - padR, y1: y + 36, y2: y + 36, class: 'lane-line' }));
    const g = el('g', { transform: `translate(${cx},${gone ? y + 48 : y + 34}) rotate(${gone ? 28 : 0})`, class: gone ? 'racer fallen' : 'racer' });
    g.append(el('circle', { r: 11, fill: gone ? '#8b8576' : colour, stroke: '#231d14', 'stroke-width': 1.5 }));
    g.append(el('text', { y: 4.5, 'text-anchor': 'middle', class: 'racer-num' }, String(i + 1)));
    svg.append(g);
    if (gone) svg.append(el('text', { x: Math.min(cx + 18, width - 90), y: y + 30, class: 'stamp-svg' }, 'SCRATCHED'));
  });
}
