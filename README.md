# Kelly Arena

Six bettors bet on the same biased coin and race on log-wealth. One of them is Kelly. A second mode hides the coin's odds and makes the bettors learn them.

**Live:** https://viditsinghal2406-dotcom.github.io/kelly-arena/

![Kelly Arena after a finished race](docs/screenshot.png)

## Run it locally

No build, no dependencies. Module workers do not run from `file://`, so serve the folder:

```
python -m http.server 8000
# open http://localhost:8000/
npm test
```

Node 20 or later for the tests (`node:test`, no packages).

## The math

The coin wins with probability p and pays b to 1. Stake a fraction f of your purse. A win multiplies the purse by 1 + bf, a loss by 1 - f. After many rounds the purse is the product of those multipliers, so its log is a sum, and the long-run growth per round is g(f) = p ln(1 + bf) + (1 - p) ln(1 - f). Kelly is the f that maximizes it: f* = (bp - q) / b with q = 1 - p, or zero if that is negative. At small edges, g crosses zero at about 2f*. Past that you shrink on average even though every single bet had an edge.

The bettors are full, half and quarter Kelly, a fixed 10%, all-in, and a flat dollar amount. In each parallel world there is one flip per round and every bettor bets on it. Wealth is carried as a log so a hot streak cannot overflow. All-in is busted on its first loss, so it survives n rounds with probability exactly p^n. Everyone else is "scratched" when down by the chosen percentage (default 99%).

The unknown-edge mode puts a Beta(a, c) prior on p. After w wins in n flips, the posterior is Beta(a + w, c + n - w) with mean (a + w) / (a + c + n). Because g is linear in p, Kelly on the posterior mean is the log-optimal bet when the prior is honest. The comparison bettors are an oracle who knows p, Kelly on the raw win rate (no prior), half Kelly on the posterior, and Kelly on the posterior mean minus one posterior standard deviation.

Why greedy is fine: the flips arrive whether or not you bet, so bet size does not change what you learn. Betting the best guess each round is therefore optimal over many rounds too, as long as the prior is honest, meaning the coin really was drawn from it. A fixed coin like p = 0.52 is not a draw from a flat prior, so that guarantee does not apply to it.

What I measured in that mode, and pinned in tests: raw win-rate Kelly is busted in at least p of the worlds (p = 0.55, 100 flips), because one opening win makes the win rate 100% and it bets everything until the first loss. At p = 0.55 with a flat prior, the oracle beats the posterior bettor, which beats the raw one. At p = 0.52, b = 1, 100 flips, flat prior, half Kelly on the posterior beats full Kelly on it. I did not test the page's default settings, so the page does not claim that holds there. With the same flips at p = 0.52 and 500 flips, a confident wrong prior (60%) costs the posterior bettor against a flat one. A control checks that full Kelly beats half Kelly on the posterior at p = 0.6 over 1000 flips, so the harness does not just favour timid bettors.

## How it is tested

`npm test` runs 41 tests, all passing, in a few seconds. The ones that matter:

- Median per-round log growth for full, half and quarter Kelly and fixed 10% matches g(f). The tolerance is 4 x 1.2533 x the standard error of the mean growth (1.2533 is how much noisier a sample median is than a mean), plus an exact slack of |ln(1+bf) - ln(1-f)| / n for the gap between a binomial median and its mean. Seeds are pinned. The test also requires the tolerance to be under a fifth of the growth itself, so a noisy run cannot pass by being noisy.
- 2x Kelly lands near zero growth, and the computed zero-growth fraction lands at zero growth.
- All-in busts exactly on the first losing flip in all 20,000 worlds, and survival after 1, 3 and 8 rounds is p^n within 4 binomial SEs (n is chosen so at least 50 survivors are expected, since a normal band is not reliable for rare events). At 200 rounds the expected survivors are about 1e-40 and the test sees zero.
- Negative controls break the engine itself and the same harness has to reject it: the coin wins 0.003 too rarely or too often (about 2.3x the tolerance band), a payout 3% short (about 6x), and losses that cost b x f instead of f (about 10x). 2x Kelly measured against the full-Kelly growth must fail too. For the all-in survival check, the controls are a wrong p in the formula (0.65) and a coin off by 0.03 in either direction.
- Beta updating is checked by calibration: draw p from Beta(2,3), flip 3 times, and check the next flip's win rate by win count against the posterior mean. The raw win rate and a flat-prior update both fail it.
- Full Kelly is down 90% at some point in about 9 of 100 worlds (the rule of thumb is "about x"; I measure a bit under it), half Kelly almost never, and 2x Kelly nearly always.

## Sources

- J. L. Kelly Jr., "A New Interpretation of Information Rate", Bell System Technical Journal 35(4), 1956.
- E. O. Thorp, "The Kelly Criterion in Blackjack, Sports Betting, and the Stock Market", 2006, for the criterion and the fractional-Kelly discussion.

I did not fetch either to check page numbers, so I cite them for the idea only, not for any specific figure. Every number on the site comes from my own simulation or the formulas above.

## What I learned

I expected full Kelly to look reckless next to half Kelly, and in a long race it is the fastest one. It is also the one that spends a lot of the time deep in a hole, and about one world in ten sees it down 90%. The lopsided shape of g(f) is the real lesson: too little costs a little, too much costs a lot, and you never know p exactly, so the honest advice is to lean under. Also, my first draft of the unknown-edge story was wrong. Kelly on the posterior mean is not beaten by timid versions in expectation under an honest prior. It is beaten in a fixed world with a vague prior and few flips, which is a narrower claim, so the tests only pin the narrow one.

Limits: no minimum bet or rounding, no limits on the book, and the coin is assumed independent and identically distributed.

Educational simulation only. Not betting advice.
