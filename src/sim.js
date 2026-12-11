import { makeRng } from './rng.js';

// Parallel worlds. In each world one coin flip per round, and every bettor bets on that same flip.
// Wealth is tracked as log-wealth so a long hot streak cannot overflow.
// A bettor is busted when log-wealth falls to ln(bustFrac) or below (bustFrac = 0: only literal zero).
// A busted bettor stops betting but still watches the flips.
//
// faults is for the tests: it breaks the engine on purpose so the harness has to notice.
//   pShift: coin really wins with p + pShift.   payoutScale: really pays b * payoutScale.
//   lossAsBf: a loss costs b*f of wealth instead of f.
export function simulate({
  p, b, rounds, worlds, seed = 1, bettors, prior = { a: 1, b: 1 },
  bustFrac = 0.01, checkpoints, faults = {},
}) {
  const rng = makeRng(seed);
  const nb = bettors.length;
  const cps = checkpoints || [0, rounds];
  const floor = bustFrac > 0 ? Math.log(bustFrac) : -Infinity;
  const pTrue = p + (faults.pShift || 0);
  const bPay = b * (faults.payoutScale || 1);

  const logs = Array.from({ length: nb }, () => new Float64Array(cps.length * worlds)); // [bettor][cp*worlds + world]
  const bustRound = Array.from({ length: nb }, () => new Int32Array(worlds)); // 0 = never
  const winsTotal = new Int32Array(worlds);
  const firstLoss = new Int32Array(worlds); // 0 = never lost
  const path = Array.from({ length: nb }, () => new Float64Array(rounds + 1)); // world 0, the race
  const flips0 = new Uint8Array(rounds);
  const logW = new Float64Array(nb);
  const busted = new Uint8Array(nb);

  for (let w = 0; w < worlds; w++) {
    logW.fill(0); busted.fill(0);
    let wins = 0, cp = 0;
    if (cps[0] === 0) { for (let i = 0; i < nb; i++) logs[i][w] = 0; cp = 1; }
    if (w === 0) for (let i = 0; i < nb; i++) path[i][0] = 0;
    for (let r = 1; r <= rounds; r++) {
      const win = rng.float() < pTrue;
      const ctx = { p, b, logW: 0, wins, flips: r - 1, prior };
      for (let i = 0; i < nb; i++) {
        if (busted[i]) continue;
        ctx.logW = logW[i];
        const f = bettors[i].fraction(ctx);
        if (win) logW[i] += Math.log1p(bPay * f);
        else logW[i] += Math.log1p(-(faults.lossAsBf ? Math.min(1, b * f) : f));
        if (logW[i] <= floor) { logW[i] = -Infinity; busted[i] = 1; bustRound[i][w] = r; }
      }
      if (win) wins++; else if (firstLoss[w] === 0) firstLoss[w] = r;
      if (w === 0) {
        flips0[r - 1] = win ? 1 : 0;
        for (let i = 0; i < nb; i++) path[i][r] = logW[i];
      }
      if (cp < cps.length && cps[cp] === r) {
        for (let i = 0; i < nb; i++) logs[i][cp * worlds + w] = logW[i];
        cp++;
      }
    }
    winsTotal[w] = wins;
  }
  return {
    rounds, worlds, bettors: bettors.map((x) => ({ id: x.id, label: x.label })),
    checkpoints: cps, logs, bustRound, winsTotal, firstLoss, path, flips0,
  };
}
