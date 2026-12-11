# Kelly Arena: plan

## Stack
Static site, vanilla JS ES modules, no build step, no dependencies. SVG for the track and charts. `node:test` for tests. Simulation in a Web Worker that only wraps `src/sim.js`. Fonts self-hosted woff2 (Alfa Slab One, Special Elite, Source Serif 4).

## Math core (src/)
- `rng.js`: splitmix32-seeded xoshiro128**, same as roulette-graveyard.
- `kelly.js`: `kellyFraction(p,b) = max(0,(bp-q)/b)`, `growth(f,p,b) = p ln(1+bf) + q ln(1-f)`, `zeroGrowthFraction` (the root of g above f*, by bisection), `allInSurvival(p,n) = p^n`, Beta helpers (`posteriorMean`, `posteriorSd`).
- `bettors.js`: each bettor maps state to a fraction of wealth to stake. Known-edge set: full / half / quarter Kelly, fixed 10%, all-in, fixed amount (a fixed dollar stake, so a shrinking fraction as wealth grows). Unknown-edge set: oracle Kelly, Kelly on the raw win rate, Kelly on the Beta posterior mean, half Kelly on it, Kelly on (posterior mean minus one posterior sd).
- `sim.js`: parallel worlds. Every world draws one coin flip per round and ALL bettors bet on that flip. Wealth is tracked as log-wealth (no overflow at big b and many rounds). A bettor is busted when wealth drops below 1% of the start, or hits 0. Busted bettors stop betting but still see flips. Records log-wealth at checkpoints for every world, the full path of world 0 (the race), bust rounds, and the posterior trace.
- `stats.js`: quantiles, per-bettor summaries (median log growth per round, SE, bust fraction).

## Acceptance tests (must be able to fail)
1. g(f): known values, maximum at f*, g(0)=0, g(zero-growth)=0, zero point close to 2f* for a small edge. Controls: a wrong formula (swap p and q) and a perturbed f* are detected.
2. Median log-growth vs g(f): for full, half, quarter Kelly and fixed 10%, simulated per-round log growth matches g(f). Tolerance = 4 x 1.2533 x SE(mean) + Delta/n, where the second term is the exact bound on median-vs-mean for a binomial (|k_median - np| < 1). Pinned seed. Controls: compare against g with p off by 0.05, against g(f*) for a bettor at 2f*, and 2x Kelly must come out near zero.
3. All-in: bust round equals the first losing flip in every world (exact), bust fraction at n rounds equals 1-p^n within 4 binomial SEs, goes to 1 as n grows. Controls: wrong p in the formula is rejected; a Kelly bettor does not match 1-p^n.
4. Everyone bets the same flip: in each world, wins/losses seen by two bettors are identical.
5. Beta updating: posterior mean after w wins in n flips is (a+w)/(a+b+n); calibration test draws p from the prior, simulates, and checks the next-flip win rate by w-bucket against the posterior mean. Control: the raw win rate fails the bucket test at w=0.
6. Estimation error hurts: with an unknown edge, raw-win-rate Kelly busts more often than posterior-mean Kelly, and oracle Kelly has higher mean log wealth than both, by a margin measured in paired SEs.

## UI (racetrack / betting slip)
Paper slip texture on a dark turf-and-rail page, stamped red numerals, an amber-on-black tote board, typewriter body for slip fields. One long page, no card grid.
1. Masthead and the betting slip: sliders for p, b, rounds, worlds, a mode switch (known edge / unknown edge), prior choice, and RUN.
2. Tote board: Kelly fraction, edge, zero-growth fraction, survivors, round.
3. The race: lanes per bettor, x = log-wealth with axis labelled in wealth multiples, play/pause/scrub, busted racers fall off the track and get a SCRATCHED stamp. World 0 of the batch.
4. The growth curve: g(f) with each bettor marked, zero-growth point, a draggable "try your own f" cursor.
5. Parallel worlds: median and 10-90% band of wealth by round per bettor, and a survivors chart with the exact 1-p^n line for all-in.
6. Unknown edge: posterior mean vs true p in the featured world, plus a results table comparing the five bettors.
7. Explain text between sections, each idea with something to poke.

## Deploy
`.github/workflows/pages.yml` copies index.html, assets, src, ui into `_site` and deploys it.

## Risks
- Overflow: log-wealth only.
- Median vs mean of log growth: handled with the exact binomial bound above.
- Worker transferable arrays: float64 with -Infinity is fine through structured clone.

## Amendments after advisor review
- `bustFrac` is a sim option. UI default 0.01 (down 99% counts as busted). The g(f) tests run with bustFrac = 0 (bust only at literal zero) and assert no fractional bettor went bust, because over-bettors cross a 1% floor in most worlds and would turn the median into -Infinity.
- Negative controls inject faults into the sim itself (flip probability p-0.005, payout 0.97 b, loss applied as ln(1-bf)) and the same harness must reject them. Sizes near the tolerance.
- Unknown-edge comparisons use bust rates, medians, and mean log wealth floored at ln(bustFrac). The page copy is set by running the comparison first (defaults and p=0.52). Kelly on the posterior mean is the log-optimal bet when p truly comes from the prior, so shrinkage only wins at a fixed p, or on drawdown and median metrics. Whatever the page claims gets pinned in a test.
- All-in 1-p^n check picks n so at least 50 survivors are expected. "Goes to 1" is tested separately (zero survivors at large n, Poisson bound).
- Drawdown fact: full Kelly touches x of its start with probability about x. Checked by simulation before it is stated; slider on the page.
- UI: prefers-reduced-motion jumps to final frame, 375px layout, relative paths only, worker via `new URL('../src/worker.js', import.meta.url)`, inline favicon.
- Deploy: workflow has workflow_dispatch; enable Pages after create, then trigger and watch the run.
- Screenshot: serve with python http.server, capture with headless Edge.
