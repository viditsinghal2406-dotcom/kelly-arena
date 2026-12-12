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

const compact = new Intl.NumberFormat('en', { notation: 'compact', compactDisplay: 'long', maximumSignificantDigits: 2 });
export const superscript = (n) => String(n).replace(/[-0-9]/g, (c) => (c === '-' ? '\u207b' : '\u2070\u00b9\u00b2\u00b3\u2074\u2075\u2076\u2077\u2078\u2079'[c]));

// A wealth multiple a person can read, from a log-wealth; "scratched" when busted.
export function fmtMult(lnW) {
  if (lnW === -Infinity) return 'scratched';
  const v = Math.exp(lnW);
  if (v < 0.000001) return 'under \u00d70.000001';
  if (v < 0.01) return '\u00d7' + v.toPrecision(1);
  if (v < 10) return '\u00d7' + v.toFixed(2);
  if (v < 1000) return '\u00d7' + v.toFixed(0);
  if (v < 1e15) return '\u00d7' + compact.format(v);
  return '\u00d710' + superscript(Math.round(lnW / LN10));
}

// Tick values (in log10 units) at whole powers of ten, at most ~maxTicks of them.
export function powerTicks(lo, hi, maxTicks = 6) {
  const step = Math.max(1, Math.ceil((hi - lo) / maxTicks));
  const ticks = [];
  for (let t = Math.ceil(lo / step) * step; t <= hi + 1e-9; t += step) ticks.push(t);
  return ticks;
}
export const tickLabel = (t) => (t === 0 ? 'start' : '\u00d710' + superscript(t));
