// logs are log-wealth values, and busted bettors are -Infinity. Typed-array sort handles that.
export function quantile(sorted, q) {
  const pos = q * (sorted.length - 1);
  const lo = Math.floor(pos), hi = Math.ceil(pos);
  if (sorted[lo] === sorted[hi]) return sorted[lo];
  if (sorted[lo] === -Infinity) return -Infinity; // interpolating from -Infinity would give NaN
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo);
}

export function cpSlice(sim, bi, cpIndex) {
  return sim.logs[bi].slice(cpIndex * sim.worlds, (cpIndex + 1) * sim.worlds);
}

// Median and 10/90 percentile of log-wealth at every checkpoint, plus the fraction busted.
export function bandsFor(sim, bi) {
  return sim.checkpoints.map((round, k) => {
    const s = cpSlice(sim, bi, k).sort();
    let dead = 0;
    while (dead < s.length && s[dead] === -Infinity) dead++;
    return { round, q10: quantile(s, 0.1), median: quantile(s, 0.5), q90: quantile(s, 0.9), bust: dead / s.length };
  });
}

// Fraction of worlds busted by the end of round r.
export function bustFractionAt(sim, bi, r) {
  let n = 0;
  const br = sim.bustRound[bi];
  for (let w = 0; w < sim.worlds; w++) if (br[w] > 0 && br[w] <= r) n++;
  return n / sim.worlds;
}

// Per-round log growth at the end of the run, one number per world.
export function perRoundGrowth(sim, bi) {
  const last = cpSlice(sim, bi, sim.checkpoints.length - 1);
  return Array.from(last, (x) => x / sim.rounds);
}

export function mean(a) { let s = 0; for (const x of a) s += x; return s / a.length; }
export function sd(a) {
  const m = mean(a); let s = 0;
  for (const x of a) s += (x - m) * (x - m);
  return Math.sqrt(s / (a.length - 1));
}
export function se(a) { return sd(a) / Math.sqrt(a.length); }

// Mean with busted worlds floored at a value, so one -Infinity does not erase the average.
export function flooredMean(a, floor) { return mean(a.map((x) => Math.max(x, floor))); }

// The median of a sum of coin-flip logs differs from its mean by less than one win-vs-loss step
// (a binomial median is within 1 of np), so the median growth per round is within
// |ln(1+bf) - ln(1-f)| / n of g(f). That is the exact slack the median test is allowed.
export function medianSlack(f, b, rounds) {
  return Math.abs(Math.log1p(b * f) - Math.log1p(-f)) / rounds;
}
