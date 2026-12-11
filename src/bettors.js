import { kellyFraction, posteriorMean, posteriorSd } from './kelly.js';

// A bettor answers one question: what fraction of my wealth do I stake this round?
// ctx = { p, b, logW, wins, flips, prior }. Wealth starts at 1, so logW = 0 at the gate.
// p is only read by bettors who are allowed to know it.

const clamp01 = (x) => Math.min(1, Math.max(0, x));
const FIXED_AMOUNT = 0.05; // 5% of the starting purse, in dollars of a $100 purse: $5 a round

export const KNOWN_BETTORS = [
  { id: 'full',    label: 'Full Kelly',    fraction: (c) => kellyFraction(c.p, c.b) },
  { id: 'half',    label: 'Half Kelly',    fraction: (c) => kellyFraction(c.p, c.b) / 2 },
  { id: 'quarter', label: 'Quarter Kelly', fraction: (c) => kellyFraction(c.p, c.b) / 4 },
  { id: 'fixed10', label: 'Fixed 10%',     fraction: () => 0.1 },
  { id: 'allin',   label: 'All-in',        fraction: () => 1 },
  // A fixed dollar stake: as the purse grows, it is a shrinking slice of it.
  { id: 'flat',    label: 'Flat $5',       fraction: (c) => clamp01(FIXED_AMOUNT * Math.exp(-c.logW)) },
];

const rawWinRate = (c) => (c.flips === 0 ? 0.5 : c.wins / c.flips);

export const UNKNOWN_BETTORS = [
  { id: 'oracle', label: 'Knows p (oracle)',      fraction: (c) => kellyFraction(c.p, c.b) },
  { id: 'raw',    label: 'Kelly on win rate',     fraction: (c) => kellyFraction(rawWinRate(c), c.b) },
  { id: 'post',   label: 'Kelly on posterior',    fraction: (c) => kellyFraction(posteriorMean(c.prior, c.wins, c.flips), c.b) },
  { id: 'posthalf', label: 'Half Kelly on posterior', fraction: (c) => kellyFraction(posteriorMean(c.prior, c.wins, c.flips), c.b) / 2 },
  { id: 'lower',  label: 'Kelly on posterior minus 1 sd',
    fraction: (c) => kellyFraction(posteriorMean(c.prior, c.wins, c.flips) - posteriorSd(c.prior, c.wins, c.flips), c.b) },
];

export const PRIORS = {
  flat:    { a: 1,  b: 1,  label: 'Flat: Beta(1,1), I know nothing' },
  doubtful:{ a: 20, b: 20, label: 'Doubtful: Beta(20,20), I suspect it is fair' },
  cocky:   { a: 60, b: 40, label: 'Cocky: Beta(60,40), I am sure it is 60%' },
};
