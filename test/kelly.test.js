import test from 'node:test';
import assert from 'node:assert/strict';
import { kellyFraction, growth, zeroGrowthFraction, allInSurvival, posteriorMean } from '../src/kelly.js';

const close = (a, b, eps = 1e-12) => assert.ok(Math.abs(a - b) < eps, `${a} vs ${b}`);

test('kelly fraction: (bp - q) / b', () => {
  close(kellyFraction(0.6, 1), 0.2);
  close(kellyFraction(0.5, 2), 0.25);
  assert.equal(kellyFraction(0.5, 1), 0);   // fair coin, even money: no edge
  assert.equal(kellyFraction(0.4, 1), 0);   // negative edge: bet nothing
});

test('growth: hand-computed value and g(0) = 0', () => {
  close(growth(0.2, 0.6, 1), 0.6 * Math.log(1.2) + 0.4 * Math.log(0.8));
  assert.equal(growth(0, 0.6, 1), 0);
  assert.equal(growth(1, 0.6, 1), -Infinity);
});

function argmax(fn) {
  let best = 0, bestF = 0;
  for (let i = 0; i < 1000; i++) { const f = i / 1000; const v = fn(f); if (v > best) { best = v; bestF = f; } }
  return bestF;
}

test('g(f) peaks at Kelly, and the grid search finds the same peak', () => {
  for (const [p, b] of [[0.6, 1], [0.55, 2], [0.3, 5], [0.9, 0.2]]) {
    assert.ok(Math.abs(argmax((f) => growth(f, p, b)) - kellyFraction(p, b)) < 0.0015, `p=${p} b=${b}`);
  }
});

test('control: g with p and q swapped does not peak at Kelly', () => {
  const wrong = (f) => 0.4 * Math.log1p(f) + 0.6 * Math.log1p(-f); // p and q swapped
  assert.ok(Math.abs(argmax(wrong) - 0.2) > 0.05 || argmax(wrong) === 0);
});

test('zero-growth fraction is a root of g, above Kelly, about 2x Kelly for a small edge', () => {
  const f0 = zeroGrowthFraction(0.6, 1);
  assert.ok(Math.abs(growth(f0, 0.6, 1)) < 1e-12);
  assert.ok(f0 > kellyFraction(0.6, 1));
  const small = zeroGrowthFraction(0.51, 1);
  assert.ok(Math.abs(small / (2 * kellyFraction(0.51, 1)) - 1) < 0.02, `ratio ${small / 0.04}`);
  assert.equal(zeroGrowthFraction(0.5, 1), null);
});

test('all-in survival is p^n', () => {
  close(allInSurvival(0.6, 3), 0.216);
  assert.ok(allInSurvival(0.99, 1000) < 5e-5);
});

test('posterior mean is (a + wins) / (a + b + flips)', () => {
  close(posteriorMean({ a: 2, b: 3 }, 4, 10), 6 / 15);
  close(posteriorMean({ a: 1, b: 1 }, 0, 0), 0.5);
});

import { quantile } from '../src/stats.js';
test('quantile: -Infinity (busted) neighbours do not produce NaN', () => {
  const s = Float64Array.from([-Infinity, 1, 2, 3]);
  assert.equal(quantile(s, 0.2), -Infinity);   // between -Infinity and 1
  assert.equal(quantile(s, 0), -Infinity);
  assert.equal(quantile(s, 1), 3);
  close(quantile(s, 0.5), 1.5);
});
