import test from 'node:test';
import assert from 'node:assert/strict';
import { makeRng } from '../src/rng.js';
import { simulate } from '../src/sim.js';
import { posteriorMean } from '../src/kelly.js';
import { UNKNOWN_BETTORS, PRIORS } from '../src/bettors.js';
import { cpSlice, bustFractionAt, flooredMean, mean, se } from '../src/stats.js';

// Beta(a, b) with whole-number a, b: Gamma(k) is the sum of k exponentials.
function betaInt(rng, a, b) {
  const gamma = (k) => { let s = 0; for (let i = 0; i < k; i++) s -= Math.log(1 - rng.float()); return s; };
  const x = gamma(a), y = gamma(b);
  return x / (x + y);
}

// If the prior is right, then among worlds that showed w wins in n flips, the next flip wins
// with probability equal to the posterior mean. That is what "posterior" means.
function calibration(estimator, prior = { a: 2, b: 3 }, n = 3, trials = 200000, seed = 11) {
  const rng = makeRng(seed);
  const wins = new Float64Array(n + 1), count = new Float64Array(n + 1);
  for (let t = 0; t < trials; t++) {
    const p = betaInt(rng, prior.a, prior.b);
    let w = 0;
    for (let i = 0; i < n; i++) if (rng.float() < p) w++;
    count[w]++;
    if (rng.float() < p) wins[w]++;
  }
  let worstZ = 0;
  for (let w = 0; w <= n; w++) {
    const est = estimator(w, n, prior);
    const seBin = Math.sqrt(est * (1 - est) / count[w]);
    worstZ = Math.max(worstZ, Math.abs(wins[w] / count[w] - est) / seBin);
  }
  return worstZ;
}

test('beta update: next-flip win rate by win count matches the posterior mean', () => {
  assert.ok(calibration((w, n, prior) => posteriorMean(prior, w, n)) < 4);
});
test('control: the raw win rate fails the same calibration test', () => {
  assert.ok(calibration((w, n) => (w === 0 ? 0.01 : w === n ? 0.99 : w / n)) > 4);
});
test('control: ignoring the prior (flat posterior mean) fails when the prior is Beta(2,3)', () => {
  assert.ok(calibration((w, n) => (w + 1) / (n + 2)) > 4);
});

// ----- Estimation error costs money -----
const floor = Math.log(0.01);
function run(p, rounds, prior, worlds = 4000) {
  return simulate({ p, b: 1, rounds, worlds, seed: 3, bettors: UNKNOWN_BETTORS, prior, bustFrac: 0.01 });
}
const idx = Object.fromEntries(UNKNOWN_BETTORS.map((x, i) => [x.id, i]));
function pairedZ(sim, i, j) { // mean (flooredLog_i - flooredLog_j) / SE, same worlds
  const a = Array.from(cpSlice(sim, i, 1), (x) => Math.max(x, floor));
  const b = Array.from(cpSlice(sim, j, 1), (x) => Math.max(x, floor));
  const d = a.map((x, k) => x - b[k]);
  return mean(d) / se(d);
}

test('unknown edge, p = 0.55, flat prior, 100 flips: raw win-rate Kelly busts in over a third of worlds, Bayes Kelly in none', () => {
  const s = run(0.55, 100, PRIORS.flat);
  assert.ok(bustFractionAt(s, idx.raw, 100) > 0.33);
  assert.equal(bustFractionAt(s, idx.post, 100), 0);
});
test('unknown edge: knowing p beats estimating it, in the same worlds, by many standard errors', () => {
  const s = run(0.55, 100, PRIORS.flat);
  assert.ok(pairedZ(s, idx.oracle, idx.post) > 4);
  assert.ok(pairedZ(s, idx.post, idx.raw) > 4);
});
test('unknown edge, p = 0.52, flat prior, 100 flips: half Kelly on the posterior beats full (fixed p, vague prior)', () => {
  const s = run(0.52, 100, PRIORS.flat);
  assert.ok(pairedZ(s, idx.posthalf, idx.post) > 4);
});
test('unknown edge, p = 0.52, cocky prior (sure it is 60%): even the posterior mean is hurt, oracle wins by far', () => {
  const s = run(0.52, 500, PRIORS.cocky);
  assert.ok(pairedZ(s, idx.oracle, idx.post) > 4);
  assert.ok(mean(Array.from(cpSlice(s, idx.post, 1), (x) => Math.max(x, floor))) < mean(Array.from(cpSlice(s, idx.oracle, 1), (x) => Math.max(x, floor))));
});
test('control: the comparison cannot tell a bettor from itself', () => {
  const s = run(0.55, 100, PRIORS.flat);
  assert.equal(pairedZ(s, idx.post, idx.post) || 0, 0);
  // Two different seeds of the same bettor: z should be small, not a large systematic gap.
  const t = simulate({ p: 0.55, b: 1, rounds: 100, worlds: 4000, seed: 4, bettors: UNKNOWN_BETTORS, prior: PRIORS.flat, bustFrac: 0.01 });
  const diff = mean(Array.from(cpSlice(s, idx.post, 1), (x) => Math.max(x, floor))) - mean(Array.from(cpSlice(t, idx.post, 1), (x) => Math.max(x, floor)));
  const noise = Math.hypot(se(Array.from(cpSlice(s, idx.post, 1), (x) => Math.max(x, floor))), se(Array.from(cpSlice(t, idx.post, 1), (x) => Math.max(x, floor))));
  assert.ok(Math.abs(diff) < 4 * noise);
});

// ----- Drawdown: full Kelly touches x of its starting purse with probability about x -----
test('drawdown: full Kelly goes down 90% at some point in about 9 worlds in 100; half Kelly almost never', () => {
  const kelly = (c) => ({ id: 'k', label: 'k', fraction: () => c * 0.2 });
  const full = simulate({ p: 0.6, b: 1, rounds: 3000, worlds: 6000, seed: 9, bettors: [kelly(1)], bustFrac: 0.1 });
  const half = simulate({ p: 0.6, b: 1, rounds: 3000, worlds: 6000, seed: 9, bettors: [kelly(0.5)], bustFrac: 0.1 });
  const hit = bustFractionAt(full, 0, 3000);
  assert.ok(hit > 0.08 * 0.9 && hit < 0.1 + 4 * Math.sqrt(0.1 * 0.9 / 6000), `full hit ${hit}`);
  assert.ok(bustFractionAt(half, 0, 3000) < 0.01);
  const double = simulate({ p: 0.6, b: 1, rounds: 3000, worlds: 1000, seed: 9, bettors: [kelly(2)], bustFrac: 0.1 });
  assert.ok(bustFractionAt(double, 0, 3000) > 0.9, `double ${bustFractionAt(double, 0, 3000)}`);
});
