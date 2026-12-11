import test from 'node:test';
import assert from 'node:assert/strict';
import { simulate } from '../src/sim.js';
import { growth, kellyFraction, zeroGrowthFraction, allInSurvival } from '../src/kelly.js';
import { KNOWN_BETTORS } from '../src/bettors.js';
import { perRoundGrowth, quantile, se, medianSlack, bustFractionAt } from '../src/stats.js';

const byId = Object.fromEntries(KNOWN_BETTORS.map((x) => [x.id, x]));
const fixed = (id, f) => ({ id, label: id, fraction: () => f });

const P = 0.6, B = 1, ROUNDS = 2000, WORLDS = 5000, SEED = 77;
const KELLY = kellyFraction(P, B); // 0.2

// Median per-round log growth vs g(f). Tolerance:
//   4 x 1.2533 x SE(mean growth)   (the sample median of a near-normal has 1.2533 x the SE of the mean)
//   + medianSlack                  (exact: binomial median is within 1 of np)
// and the band has to be much tighter than the growth itself, or a noisy run could pass by being noisy.
function check(sim, bi, f, { p = P, b = B } = {}) {
  const g = perRoundGrowth(sim, bi);
  const sorted = Float64Array.from(g).sort();
  const median = quantile(sorted, 0.5);
  const tol = 4 * 1.2533 * se(g) + medianSlack(f, b, sim.rounds);
  const target = growth(f, p, b);
  return { median, target, tol, diff: median - target, within: Math.abs(median - target) < tol };
}

const bettors = [byId.full, byId.half, byId.quarter, byId.fixed10, fixed('double', 2 * KELLY), fixed('zero', zeroGrowthFraction(P, B))];
const fractions = [KELLY, KELLY / 2, KELLY / 4, 0.1, 2 * KELLY, zeroGrowthFraction(P, B)];
const sim = simulate({ p: P, b: B, rounds: ROUNDS, worlds: WORLDS, seed: SEED, bettors, bustFrac: 0 });

for (let i = 0; i < 4; i++) {
  test(`median log-growth of ${bettors[i].label} matches g(f)`, () => {
    const r = check(sim, i, fractions[i]);
    assert.ok(r.tol < Math.abs(r.target) / 5, `band ${r.tol} too wide for growth ${r.target}`);
    assert.ok(r.within, `median ${r.median} target ${r.target} tol ${r.tol}`);
    assert.ok(sim.bustRound[i].every((x) => x === 0), 'a fractional bettor went bust, run is censored');
  });
}

test('2x Kelly grows about nothing, and exactly zero growth sits at the zero-growth fraction', () => {
  const double = check(sim, 4, 2 * KELLY);
  assert.ok(double.within, `2x Kelly: ${double.median} vs ${double.target}`);
  assert.ok(Math.abs(double.target) < growth(KELLY, P, B) / 5, 'g(2 f*) is not small compared to g(f*)');
  const zero = check(sim, 5, fractions[5]);
  assert.ok(zero.within && Math.abs(zero.median) < zero.tol, `zero point median ${zero.median}`);
});

test('full Kelly beats every other fraction in the same worlds, by more than the noise', () => {
  const gFull = perRoundGrowth(sim, 0);
  for (const i of [1, 2, 3, 4]) {
    const g = perRoundGrowth(sim, i);
    const d = gFull.map((x, k) => x - g[k]);
    const m = d.reduce((s, x) => s + x, 0) / d.length;
    assert.ok(m / se(d) > 4, `fraction ${fractions[i]}: paired z ${m / se(d)}`);
  }
});

test('everyone saw the same flips: final log-wealth is fixed by the win count', () => {
  for (const i of [0, 1, 2, 3, 4]) {
    const f = fractions[i];
    for (let w = 0; w < 200; w++) {
      const wins = sim.winsTotal[w];
      const expected = wins * Math.log1p(B * f) + (ROUNDS - wins) * Math.log1p(-f);
      assert.ok(Math.abs(sim.logs[i][sim.worlds + w] - expected) < 1e-8, `bettor ${i} world ${w}`);
    }
  }
});

// Negative controls: break the ENGINE, then the same harness must reject it.
function faulty(faults, p = P, b = B, f = (p * b - (1 - p)) / b) {
  const s = simulate({ p, b, rounds: ROUNDS, worlds: WORLDS, seed: SEED, bettors: [fixed('k', f)], bustFrac: 0, faults });
  return check(s, 0, f, { p, b });
}
test('control: the harness passes a clean engine at these parameters', () => {
  assert.ok(faulty({}).within);
});
test('control: coin that wins 0.3 points too rarely is rejected', () => {
  assert.equal(faulty({ pShift: -0.003 }).within, false);
});
test('control: coin that wins 0.3 points too often is rejected', () => {
  assert.equal(faulty({ pShift: 0.003 }).within, false);
});
test('control: payout 3% short is rejected', () => {
  assert.equal(faulty({ payoutScale: 0.97 }).within, false);
});
test('control: losses costing b*f instead of f are rejected (b = 1.05)', () => {
  assert.ok(faulty({}, 0.6, 1.05).within);
  assert.equal(faulty({ lossAsBf: true }, 0.6, 1.05).within, false);
});
test('control: 2x Kelly measured against the full-Kelly growth is rejected', () => {
  assert.equal(check(sim, 4, KELLY).within, false);
});

// All-in: a bust is exactly the first loss, so survival to round n is p^n.
const ALLIN = { p: P, b: B, rounds: 200, worlds: 20000, seed: 5, bettors: [byId.allin, byId.full] };
const allin = simulate({ ...ALLIN, bustFrac: 0.01 });

test('all-in: busts exactly on the first losing flip, in every world', () => {
  for (let w = 0; w < allin.worlds; w++) assert.equal(allin.bustRound[0][w], allin.firstLoss[w]);
});

function survivalWithin(sim, n, p) {
  const alive = 1 - bustFractionAt(sim, 0, n);
  const expect = allInSurvival(p, n);
  const seBin = Math.sqrt(expect * (1 - expect) / sim.worlds);
  return { alive, expect, within: Math.abs(alive - expect) < 4 * seBin, expectedSurvivors: expect * sim.worlds };
}
for (const n of [1, 3, 8]) {
  test(`all-in: survival after ${n} rounds is p^n = ${(allInSurvival(P, n)).toFixed(4)}`, () => {
    const r = survivalWithin(allin, n, P);
    assert.ok(r.expectedSurvivors >= 50, 'too few expected survivors for a normal band');
    assert.ok(r.within, `alive ${r.alive}, expected ${r.expect}`);
  });
}
test('control: all-in survival is rejected against the wrong p, and against a coin that is off by 0.03', () => {
  assert.equal(survivalWithin(allin, 8, 0.65).within, false);
  const off = simulate({ ...ALLIN, bustFrac: 0.01, faults: { pShift: 0.03 } });
  assert.equal(survivalWithin(off, 8, P).within, false);
  const offDown = simulate({ ...ALLIN, bustFrac: 0.01, faults: { pShift: -0.03 } });
  assert.equal(survivalWithin(offDown, 8, P).within, false);
});
test('control: a Kelly bettor does not follow 1 - p^n', () => {
  const kellyBust = bustFractionAt(allin, 1, 8);
  assert.ok(Math.abs(kellyBust - (1 - allInSurvival(P, 8))) > 0.5);
});
test('all-in: by 200 rounds everyone is busted (expected survivors W p^200 is about 1e-40)', () => {
  assert.equal(bustFractionAt(allin, 0, 200), 1);
  assert.ok(allin.worlds * allInSurvival(P, 200) < 1e-30);
});
