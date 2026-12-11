// Coin wins with probability p and pays b-to-1 net. Stake a fraction f of wealth.
// Win: wealth x (1 + b f). Lose: wealth x (1 - f).

export function kellyFraction(p, b) {
  const q = 1 - p;
  return Math.max(0, (b * p - q) / b);
}

// Expected log growth per round. This is the number Kelly maximizes.
export function growth(f, p, b) {
  if (f >= 1) return p >= 1 ? Math.log1p(b) : -Infinity;
  return p * Math.log1p(b * f) + (1 - p) * Math.log1p(-f);
}

// Past Kelly, growth falls and crosses zero. Bisect for that crossing in (f*, 1).
// Returns null when there is no edge (f* = 0), because growth never turns positive.
export function zeroGrowthFraction(p, b) {
  const fStar = kellyFraction(p, b);
  if (fStar <= 0) return null;
  let lo = fStar, hi = 1 - 1e-15;
  for (let i = 0; i < 200; i++) {
    const mid = (lo + hi) / 2;
    if (growth(mid, p, b) > 0) lo = mid; else hi = mid;
  }
  return (lo + hi) / 2;
}

// All-in survives n rounds only by winning every flip.
export function allInSurvival(p, n) { return Math.pow(p, n); }

// Beta(a, b) belief about p, after `wins` in `flips`.
export function posteriorParams(prior, wins, flips) {
  return { a: prior.a + wins, b: prior.b + flips - wins };
}
export function posteriorMean(prior, wins, flips) {
  const { a, b } = posteriorParams(prior, wins, flips);
  return a / (a + b);
}
export function posteriorSd(prior, wins, flips) {
  const { a, b } = posteriorParams(prior, wins, flips);
  return Math.sqrt((a * b) / ((a + b) * (a + b) * (a + b + 1)));
}
