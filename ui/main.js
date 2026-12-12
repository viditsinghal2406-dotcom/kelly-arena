import { runReport } from '../src/report.js';
import { PRIORS } from '../src/bettors.js';
import { growth, posteriorMean, kellyFraction, zeroGrowthFraction } from '../src/kelly.js';
import { drawRace } from './race.js';
import { drawGrowth, drawWorlds, drawSurvivors, drawBelief } from './charts.js';
import { fmtMult, COLORS } from './svg.js';

const $ = (id) => document.getElementById(id);
const reduced = matchMedia('(prefers-reduced-motion: reduce)');

const state = { report: null, round: 0, playing: false, seed: 7, runId: 0 };

// ---- running the sim: in a worker when we can, on the main thread when we cannot ----
let worker = null;
try {
  worker = new Worker(new URL('../src/worker.js', import.meta.url), { type: 'module' });
} catch { worker = null; }

// Every request carries an id and waits in `pending`, so a slow run can never swallow a newer one.
const pending = new Map();
if (worker) {
  worker.onmessage = (e) => {
    const job = pending.get(e.data.id);
    if (job) { pending.delete(e.data.id); job.resolve(e.data); }
  };
  worker.onerror = () => {
    worker = null;
    for (const [id, job] of pending) job.resolve({ id, report: runReport(job.config) });
    pending.clear();
  };
}

function compute(config) {
  return new Promise((resolve) => {
    const id = ++state.runId;
    if (!worker) return resolve({ id, report: runReport(config) });
    pending.set(id, { resolve, config });
    worker.postMessage({ id, config });
  });
}

function readConfig() {
  return {
    mode: document.querySelector('input[name=mode]:checked').value,
    p: +$('p').value, b: +$('b').value, rounds: +$('rounds').value, worlds: +$('worlds').value,
    seed: state.seed, bustFrac: +$('bust').value, priorKey: $('prior').value,
  };
}

let timer = 0;
function schedule() { clearTimeout(timer); timer = setTimeout(run, 200); }

async function run() {
  const config = readConfig();
  $('p-out').textContent = config.p.toFixed(2);
  $('p2-out').textContent = config.p.toFixed(2);
  $('b-out').textContent = config.b.toFixed(1) + ' to 1';
  $('rounds-out').textContent = config.rounds;
  $('worlds-out').textContent = config.worlds.toLocaleString();
  $('prior-row').hidden = config.mode !== 'unknown';
  document.body.classList.toggle('unknown-mode', config.mode === 'unknown');
  document.body.classList.add('busy');
  const { id, report } = await compute(config);
  if (id !== state.runId) return;
  document.body.classList.remove('busy');
  state.report = report;
  $('scrub').max = report.rounds;
  state.round = reduced.matches ? report.rounds : 0;
  fillBandSelect(report);
  renderStatic();
  setRound(state.round);
  if (!reduced.matches) play();
}

function fillBandSelect(report) {
  const sel = $('band'), keep = sel.value;
  sel.replaceChildren(...report.rows.map((r) => Object.assign(new Option(r.label, r.id))));
  sel.value = report.rows.some((r) => r.id === keep) ? keep : report.rows[0].id;
}

// ---- tote board and everything that does not animate ----
const pct = (x, d = 1) => (x * 100).toFixed(d) + '%';

function renderTote(r) {
  const edge = r.p * (r.b + 1) - 1;
  $('t-edge').textContent = (edge >= 0 ? '+' : '') + pct(edge);
  $('t-kelly').textContent = pct(r.kelly);
  const g = growth(r.kelly, r.p, r.b);
  $('t-g').textContent = r.kelly > 0 ? pct(g, 2) : '0%';
  $('t-zero').textContent = r.zero ? pct(r.zero) : 'none';
  $('t-double').textContent = g > 0 ? Math.ceil(Math.LN2 / g) : 'never';
  $('tote-note').textContent = r.kelly > 0 ? '' :
    'No edge. At these odds the coin loses money on average, so Kelly says bet nothing, and every bettor with a nonzero bet is paying to play.';
}

function renderTable(r) {
  const known = r.mode === 'known';
  const head = `<tr><th></th><th>Racer</th><th>Bets</th><th>Median purse at the end</th><th>Scratched</th><th>Growth a round (sim)</th>${known ? '<th>g(f) says</th>' : ''}</tr>`;
  const rows = r.rows.map((x, i) => {
    const simG = x.medianLog === -Infinity ? 'scratched' : pct(x.medianLog / r.rounds, 2);
    let theory = '';
    if (known) {
      const f = x.markerF;
      theory = x.id === 'flat' ? 'varies' : x.id === 'allin' ? '\u2212\u221e' : pct(growth(f, r.p, r.b), 2);
    }
    const bets = x.id === 'flat' ? '$5 flat' : x.id === 'allin' ? '100%' : known ? pct(x.markerF) : (x.id === 'raw' || x.id === 'lower' || x.id === 'post' || x.id === 'posthalf' ? 'varies' : pct(x.markerF));
    return `<tr><td><span class="dot" style="background:${COLORS[x.id]}">${i + 1}</span></td><td>${x.label}</td><td>${bets}</td><td>${fmtMult(x.medianLog)}</td><td>${pct(x.bust, 1)}</td><td>${simG}</td>${known ? `<td>${theory}</td>` : ''}</tr>`;
  });
  $('results').innerHTML = head + rows.join('');
}

function renderUnknown(r) {
  const prior = PRIORS[r.priorKey] || PRIORS.flat;
  const rowOf = (id) => r.rows.find((x) => x.id === id);
  const raw = rowOf('raw'), post = rowOf('post');
  $('unknown-read').textContent =
    `In these ${r.worlds.toLocaleString()} worlds the win-rate bettor is scratched in ${pct(raw.bust, 0)} of them, ` +
    `the posterior bettor in ${pct(post.bust, 0)}. In the chart, the thin red line is the raw win rate in the featured world, the thick green line is the posterior mean with the "${prior.label.split(':')[0]}" prior, and the dashed ink line is the true p.`;
}

function renderStatic() {
  const r = state.report;
  renderTote(r);
  renderTable(r);
  drawWorlds($('worlds-svg'), r, $('band').value);
  drawSurvivors($('survive-svg'), r);
  $('survive-key').innerHTML = r.rows.map((row, i) => `<span><span class="dot" style="background:${COLORS[row.id]}">${i + 1}</span> ${row.label}: ${pct(1 - row.bands.at(-1).bust, 0)} left</span>`).join(' ');
  if (r.mode === 'unknown') {
    drawBelief($('belief-svg'), r, posteriorMean, PRIORS[r.priorKey] || PRIORS.flat);
    renderUnknown(r);
  } else {
    $('belief-svg').replaceChildren();
    $('unknown-read').textContent = 'Switch the slip to "They have to guess p" to see this one run.';
  }
  const tf = $('tryf');
  tf.max = r.zero ? Math.min(1, r.zero * 1.35).toFixed(2) : 1;
  if (+tf.value > +tf.max) tf.value = tf.max;
  renderTry();
}

function renderTry() {
  const r = state.report;
  if (!r) return;
  const f = +$('tryf').value;
  const g = growth(f, r.p, r.b);
  const rel = r.kelly > 0 ? (f / r.kelly).toFixed(2) + 'x Kelly' : 'no edge';
  const end = g * r.rounds;
  const outcome = g === -Infinity ? 'You are scratched on the first loss.' :
    `After ${r.rounds} rounds the typical purse is ${fmtMult(end)}.`;
  $('try-read').textContent = `Betting ${pct(f)} of the purse each round (${rel}): growth ${g === -Infinity ? 'minus infinity' : pct(g, 2)} a round. ${outcome}`;
  drawGrowth($('growth-svg'), r, f);
}

// ---- race playback ----
function setRound(n) {
  state.round = Math.max(0, Math.min(state.report.rounds, n));
  $('scrub').value = Math.round(state.round);
  const k = Math.floor(state.round);
  $('round-out').textContent = `round ${k} of ${state.report.rounds}`;
  if (k === 0) $('flip-line').textContent = 'At the gate.';
  else {
    let wins = 0;
    for (let i = 0; i < k; i++) wins += state.report.flips0[i];
    $('flip-line').textContent = `Flip ${k}: ${state.report.flips0[k - 1] ? 'heads, the bet wins' : 'tails, the bet loses'}. So far ${wins} wins, ${k - wins} losses.`;
  }
  drawRace($('race-svg'), state.report, k);
}

let last = 0;
function tick(t) {
  if (!state.playing) return;
  const dt = (t - last) / 1000; last = t;
  setRound(state.round + dt * (state.report.rounds / 9));
  if (state.round >= state.report.rounds) return stop();
  requestAnimationFrame(tick);
}
function play() {
  if (reduced.matches) { setRound(state.report.rounds); return; } // no animation: jump to the finish
  if (state.round >= state.report.rounds) state.round = 0;
  state.playing = true; $('play').textContent = 'Pause';
  last = performance.now(); requestAnimationFrame(tick);
}
function stop() { state.playing = false; $('play').textContent = reduced.matches ? 'Jump to finish' : 'Play'; }

// ---- wiring ----
for (const key of Object.keys(PRIORS)) { $('prior').append(new Option(PRIORS[key].label, key)); $('prior2').append(new Option(PRIORS[key].label, key)); }
$('prior').value = 'flat'; $('prior2').value = 'flat';
// the section's own controls mirror the slip's
for (const [a, b] of [['p', 'p2'], ['prior', 'prior2']]) {
  $(a).addEventListener('input', () => { $(b).value = $(a).value; });
  $(b).addEventListener('input', () => { $(a).value = $(b).value; schedule(); });
}
$('to-unknown').addEventListener('click', () => { document.querySelector('input[name=mode][value=unknown]').click(); });
for (const id of ['p', 'b', 'rounds', 'worlds', 'bust', 'prior']) $(id).addEventListener('input', schedule);
for (const radio of document.querySelectorAll('input[name=mode]')) radio.addEventListener('change', schedule);
$('reroll').addEventListener('click', () => { state.seed += 1; schedule(); });
$('play').addEventListener('click', () => { if (state.playing) stop(); else play(); });
$('scrub').addEventListener('input', () => { stop(); setRound(+$('scrub').value); });
$('tryf').addEventListener('input', renderTry);
$('band').addEventListener('input', () => drawWorlds($('worlds-svg'), state.report, $('band').value));
if (reduced.matches) $('play').textContent = 'Jump to finish';

let resizeFrame = 0;
new ResizeObserver(() => {
  cancelAnimationFrame(resizeFrame);
  resizeFrame = requestAnimationFrame(() => {
    if (!state.report) return;
    setRound(state.round);
    renderStatic();
  });
}).observe(document.querySelector('main'));

run();
