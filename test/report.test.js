import test from 'node:test';
import assert from 'node:assert/strict';
import { runReport } from '../src/report.js';
import { growth } from '../src/kelly.js';
import { medianSlack } from '../src/stats.js';

const base = { p: 0.6, b: 1, rounds: 400, worlds: 1500, seed: 5, bustFrac: 0.01, priorKey: 'flat' };

test('report: what the table shows matches g(f) for the proportional bettors', () => {
  const r = runReport({ ...base, mode: 'known' });
  for (const id of ['full', 'half', 'quarter', 'fixed10']) {
    const row = r.rows.find((x) => x.id === id);
    const simG = row.medianLog / r.rounds, theory = growth(row.markerF, r.p, r.b);
    // Per-world growth is a binomial count of wins times a fixed gap, so its SD is known exactly.
    const f = row.markerF, gap = Math.abs(Math.log1p(r.b * f) - Math.log1p(-f));
    const seMean = (gap * Math.sqrt(r.p * (1 - r.p) / r.rounds)) / Math.sqrt(r.worlds);
    const tol = 4 * 1.2533 * seMean + medianSlack(f, r.b, r.rounds);
    assert.ok(Math.abs(simG - theory) < tol, `${id}: ${simG} vs ${theory}, tol ${tol}`);
  }
  assert.equal(r.rows.find((x) => x.id === 'allin').bust, 1);
});

test('report: the race path is -Infinity from the bust round on and flips match the path', () => {
  const r = runReport({ ...base, mode: 'known' });
  const allin = r.rows.find((x) => x.id === 'allin').path;
  const firstLoss = r.flips0.indexOf(0) + 1;
  assert.ok(allin[firstLoss] === -Infinity && (firstLoss === 1 || allin[firstLoss - 1] > -Infinity));
});

test('report: unknown mode returns the five estimating bettors', () => {
  const r = runReport({ ...base, p: 0.55, mode: 'unknown' });
  assert.deepEqual(r.rows.map((x) => x.id), ['oracle', 'raw', 'post', 'posthalf', 'lower']);
});
