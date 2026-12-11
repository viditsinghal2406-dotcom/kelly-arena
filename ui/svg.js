const NS = 'http://www.w3.org/2000/svg';

export function el(tag, attrs = {}, text) {
  const node = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
  if (text !== undefined) node.textContent = text;
  return node;
}

export function clear(svg, width, height) {
  svg.replaceChildren();
  svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
  svg.setAttribute('width', width);
  svg.setAttribute('height', height);
}

export const scale = (d0, d1, r0, r1) => (v) => r0 + ((v - d0) / (d1 - d0)) * (r1 - r0);

export const COLORS = {
  full: '#1f6f3e', half: '#2a6f97', quarter: '#18898c', fixed10: '#c77d12', allin: '#b3231b', flat: '#6b5b45',
  oracle: '#2b2620', raw: '#b3231b', post: '#1f6f3e', posthalf: '#2a6f97', lower: '#c77d12',
};

const LN10 = Math.LN10;
export const toLog10 = (lnW) => lnW / LN10;

// "x3.2" or "x10^4.1" for a log-wealth, "scratched" when busted.
export function fmtMult(lnW) {
  if (lnW === -Infinity) return 'scratched';
  const v = Math.exp(lnW);
  if (v < 0.01) return '\u00d710^' + (lnW / LN10).toFixed(1);
  if (v < 10) return '\u00d7' + v.toFixed(2);
  if (v < 1000) return '\u00d7' + v.toFixed(0);
  return '\u00d710^' + (lnW / LN10).toFixed(1);
}

// Tick values (in log10 units) at whole powers of ten, at most ~maxTicks of them.
export function powerTicks(lo, hi, maxTicks = 6) {
  const step = Math.max(1, Math.ceil((hi - lo) / maxTicks));
  const ticks = [];
  for (let t = Math.ceil(lo / step) * step; t <= hi + 1e-9; t += step) ticks.push(t);
  return ticks;
}
export const tickLabel = (t) => (t === 0 ? 'start' : t > 0 ? '\u00d710^' + t : '\u00d710^' + t);
