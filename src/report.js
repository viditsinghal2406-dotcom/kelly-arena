import { simulate } from './sim.js';
import { KNOWN_BETTORS, UNKNOWN_BETTORS, PRIORS } from './bettors.js';
import { bandsFor, cpSlice, quantile, flooredMean } from './stats.js';
import { kellyFraction, zeroGrowthFraction } from './kelly.js';

// Everything the page needs from one run, as plain data that can cross the worker boundary.
export function runReport({ mode, p, b, rounds, worlds, seed, bustFrac, priorKey }) {
  const unknown = mode === 'unknown';
  const bettors = unknown ? UNKNOWN_BETTORS : KNOWN_BETTORS;
  const prior = PRIORS[priorKey] || PRIORS.flat;
  const n = Math.min(100, rounds);
  const checkpoints = [...new Set(Array.from({ length: n + 1 }, (_, i) => Math.round((i * rounds) / n)))];
  const sim = simulate({ p, b, rounds, worlds, seed, bettors, prior, bustFrac, checkpoints });

  let wins0 = 0;
  for (const x of sim.flips0) wins0 += x;
  const floor = Math.log(bustFrac);
  const last = checkpoints.length - 1;
  const rows = bettors.map((bt, i) => {
    const end = cpSlice(sim, i, last);
    const sorted = Float64Array.from(end).sort();
    const startCtx = { p, b, logW: 0, wins: 0, flips: 0, prior };
    const endCtx = { p, b, logW: Math.max(sim.path[i][rounds], floor), wins: wins0, flips: rounds, prior };
    return {
      id: bt.id, label: bt.label,
      markerF: unknown ? bt.fraction(endCtx) : bt.fraction(startCtx),
      medianLog: quantile(sorted, 0.5),
      meanLogFloored: flooredMean(Array.from(end), floor),
      bust: sim.bustRound[i].reduce((s, r) => s + (r > 0 ? 1 : 0), 0) / worlds,
      bands: bandsFor(sim, i),
      path: sim.path[i],
    };
  });
  return {
    mode, p, b, rounds, worlds, seed, bustFrac, priorKey, checkpoints, rows,
    flips0: sim.flips0, wins0,
    kelly: kellyFraction(p, b), zero: zeroGrowthFraction(p, b),
  };
}
