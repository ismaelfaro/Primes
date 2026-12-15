// Diffraction spectrum of the polar figure, drawn as a bar chart over the spiral.
//
// The primes act as a slit: A_m = |Σ e^{i·m·p·θ}| / N is the amplitude of order m of the polar figure.
// It is 1 when all points fall on m evenly spread directions and ≈ 1/√N when there is no order.
// At θ = 360°·a/q the orders that are multiples of q light up: these are the Bragg peaks of the primes.
import {$, RAD} from './util.js';
import {P} from './primes.js';
import {S} from './state.js';
import {view, dpr} from './renderer.js';

const DM = 64, DN = 2048, dAmp = new Float32Array(DM + 1), dRe = new Float64Array(DM + 1), dIm = new Float64Array(DM + 1);
const diffEl = $('diff'), dctx = diffEl.getContext('2d');
let diffKey = '';
function diffract(count) {
  // Only the DN outermost primes are used: that is the region the eye reads, and it gives the peak a width
  // (≈ 360° / range covered) that lets it be seen growing as the angle approaches the resonance.
  const th = S.angle.polar * RAD;
  dRe.fill(0); dIm.fill(0);
  let used = 0;
  for (let i = Math.max(0, count - DN); i < count; i++, used++) {
    const a = P[i] * th, c = Math.cos(a), s = Math.sin(a);
    let c0 = 1, s0 = 0, c1 = c, s1 = s;
    for (let m = 1; m <= DM; m++) {                  // cos(m·a) and sin(m·a) by recurrence
      dRe[m] += c1; dIm[m] += s1;
      const c2 = 2 * c * c1 - c0, s2 = 2 * c * s1 - s0;
      c0 = c1; s0 = s1; c1 = c2; s1 = s2;
    }
  }
  for (let m = 1; m <= DM; m++) dAmp[m] = Math.hypot(dRe[m], dIm[m]) / used;
  return used;
}
/** Called by the frame loop after each render: redraws the spectrum only if something it shows has changed. */
export function updateDiff() {
  if (!S.diff || S.mode !== 'polar') return;
  const key = `${S.angle.polar}|${S.count}|${view.l}|${view.b}|${innerWidth}|${dpr}`;   // the chart's width follows the window's
  if (key !== diffKey) { diffKey = key; drawDiff(S.count); }
}
function drawDiff(count) {
  const used = diffract(count), noise = 1 / Math.sqrt(used);
  diffEl.style.left = (view.l + 24) + 'px'; diffEl.style.bottom = (view.b + 18) + 'px';
  const w = Math.round(diffEl.clientWidth * dpr), h = Math.round(diffEl.clientHeight * dpr);
  if (diffEl.width !== w || diffEl.height !== h) { diffEl.width = w; diffEl.height = h; }
  const g = dctx, u = dpr, top = 30 * u, base = h - 16 * u, bw = w / DM, y = v => base - Math.sqrt(v) * (base - top);
  g.clearRect(0, 0, w, h);
  let best = 1;
  for (let m = 2; m <= DM; m++) if (dAmp[m] > dAmp[best] + 1e-6) best = m;
  for (let m = 1; m <= DM; m++) {
    const lit = dAmp[m] > 4 * noise;
    g.fillStyle = lit ? 'rgb(255,179,71)' : 'rgba(243,238,228,.38)';
    const x = (m - 1) * bw, yy = y(Math.min(1, dAmp[m]));
    g.fillRect(x + bw * 0.18, yy, Math.max(1, bw * 0.64), Math.max(u, base - yy));
  }
  g.fillStyle = 'rgba(243,238,228,.22)'; g.fillRect(0, y(noise), w, u);          // noise floor: 1/√N
  g.font = `${10.5 * u}px ui-monospace,SFMono-Regular,Menlo,Consolas,monospace`; g.textBaseline = 'alphabetic';
  g.fillStyle = 'rgba(243,238,228,.55)';
  g.textAlign = 'left'; g.fillText('DIFFRACTION · order m', 0, 11 * u);
  for (const m of [1, 8, 16, 24, 32, 40, 48, 56, 64]) { g.textAlign = 'center'; g.fillText(m, (m - 0.5) * bw, h - 3 * u); }
  g.textAlign = 'right'; g.fillStyle = dAmp[best] > 4 * noise ? 'rgb(255,179,71)' : 'rgba(243,238,228,.55)';
  g.fillText(dAmp[best] > 4 * noise ? `peak m = ${best} · ${Math.round(dAmp[best] * 100)}%` : 'no order', w, 11 * u);
}
/** Shows or hides the overlay and its checkbox (polar mode only), and forces a redraw. */
export function syncDiff() {
  $('diffRow').hidden = S.mode !== 'polar';
  diffEl.hidden = !(S.diff && S.mode === 'polar'); diffKey = '';
}
