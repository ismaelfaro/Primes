// The thirteen animated views of the "Prime search" tab: how primes are found, their hidden biases, and
// results from recent research. Each view draws one frame on a 2D context it is handed, so this module
// has no DOM and also loads in Node (tests).
import {fmtInt} from './util.js';
import {MAXN, P, gap} from './primes.js';
import {S} from './state.js';

const LABFONT = 'ui-monospace,"SF Mono","DejaVu Sans Mono",Menlo,Consolas,monospace';
const INKA = a => `rgba(243,238,228,${a})`;

/** Progress of the view on screen. t: seconds played; sv: sieve grid; gn/hist: gap histogram; hx: static helix controls; st: state of the other views. */
export const lab = {run: true, t: 0, sv: null, gn: 0, hist: new Uint32Array(160), hx: {k: 3, n: 60, tilt: 34, roll: 0.35, yaw: 0}, st: null};
export function resetLab() { lab.t = 0; lab.sv = null; lab.gn = 0; lab.hist.fill(0); lab.hx = {k: 3, n: 60, tilt: 34, roll: 0.35, yaw: 0}; lab.st = null; lab.run = true; }

let lx = null, dpr = 1;               // context and pixel ratio of the frame being drawn

/** Draws the current view (S.viz) on a w×h canvas; dt is the seconds elapsed, 0 while paused. */
export function drawView(ctx, ratio, w, h, dt) {
  lx = ctx; dpr = ratio;
  const box = {x: 36 * dpr, y: 96 * dpr, w: w - 72 * dpr, h: h - 96 * dpr - 92 * dpr};
  lx.clearRect(0, 0, w, h);
  lx.textBaseline = 'alphabetic';
  VIEWS[S.viz](box, dt);
}
function labTitle(box, title, sub, accent) {
  lx.textAlign = 'left';
  lx.font = `${11 * dpr}px ${LABFONT}`; lx.fillStyle = INKA(.55); lx.fillText(title, box.x, box.y - 30 * dpr);
  lx.font = `${15 * dpr}px ${LABFONT}`; lx.fillStyle = accent ? '#ffb347' : INKA(.92); lx.fillText(sub, box.x, box.y - 10 * dpr);
}

// --- Sieve of Eratosthenes: each prime strikes out its multiples; whatever is left standing is prime.
function labSieve(box, dt) {
  let v = lab.sv;
  if (!v) {
    const cols = S.cols, cell = Math.max(3 * dpr, Math.min(30 * dpr, Math.floor(box.w / cols)));
    const rows = Math.max(1, Math.floor(box.h / cell)), N = cols * rows;
    v = lab.sv = {cols, rows, cell, N, by: new Uint16Array(N + 1), at: new Float32Array(N + 1), pi: 0, m: 4, acc: 0, done: false, left: 0};
  }
  const {cols, cell, N, by, at} = v, now = lab.t;
  if (!v.done && dt > 0) {
    v.acc += dt * Math.max(40, N / 7);                       // the whole sieve in about seven seconds
    while (v.acc >= 1 && !v.done) {
      v.acc--;
      const p = P[v.pi];
      if (v.m > N) {                                         // next prime: the first number not struck out yet
        v.pi++;
        const q = P[v.pi];
        if (q * q > N) { v.done = true; let c = 0; for (let n = 2; n <= N; n++) if (!by[n]) c++; v.left = c; }
        else v.m = 2 * q;
        continue;
      }
      if (!by[v.m]) { by[v.m] = v.pi + 1; at[v.m] = now; } else v.acc += 0.6;   // numbers already struck out go by faster
      v.m += p;
    }
  }
  const p = P[v.pi], x0 = box.x + (box.w - cols * cell) / 2, pad = cell > 5 * dpr ? Math.max(1, cell * 0.08) : 0;
  for (let n = 1; n <= N; n++) {
    const cx = x0 + ((n - 1) % cols) * cell, cy = box.y + Math.floor((n - 1) / cols) * cell, b = by[n];
    if (b) {
      const f = Math.max(0, 1 - (now - at[n]) / 0.7);
      lx.fillStyle = `hsla(${(b * 47 + 150) % 360},70%,${52 + 30 * f}%,${0.2 + 0.8 * f})`;
    } else if (n === 1) lx.fillStyle = INKA(.08);
    else if (!v.done && n === p) lx.fillStyle = '#ffb347';
    else lx.fillStyle = INKA(v.done || n < p ? .95 : .42);   // confirmed prime, or still undecided
    lx.fillRect(cx + pad, cy + pad, cell - 2 * pad, cell - 2 * pad);
  }
  if (cell >= 20 * dpr) {
    lx.font = `${Math.round(cell * 0.34)}px ${LABFONT}`; lx.textAlign = 'center';
    for (let n = 1; n <= N; n++) {
      lx.fillStyle = by[n] ? INKA(.5) : '#0a0b10';
      if (n === 1) lx.fillStyle = INKA(.3);
      lx.fillText(n, x0 + ((n - 1) % cols + 0.5) * cell, box.y + (Math.floor((n - 1) / cols) + 0.66) * cell);
    }
  }
  labTitle(box, `SIEVE OF ERATOSTHENES · 1 to ${fmtInt(N)} · ${cols} columns`,
    v.done ? `done: ${fmtInt(v.left)} primes left standing` : `striking out the multiples of ${p}`, !v.done);
}

// --- Counting: the staircase π(x) against x / ln x and the logarithmic integral Li(x).
export function li(x) {                                             // li(x) = γ + ln ln x + Σ (ln x)^k / (k·k!)
  const L = Math.log(x); let sum = 0, term = 1;
  for (let k = 1; k < 90; k++) { term *= L / k; sum += term / k; }
  return 0.5772156649015329 + Math.log(L) + sum;
}
const LI2 = li(2);
export function primesUpTo(x) {                                     // π(x) by binary search in the table
  let lo = 0, hi = MAXN;
  while (lo < hi) { const mid = (lo + hi) >> 1; if (P[mid] <= x) lo = mid + 1; else hi = mid; }
  return lo;
}
function labCount(box) {
  const XMAX = P[MAXN - 1], X = Math.min(XMAX, 10 ** (1.3 + lab.t * 0.42)), top = primesUpTo(X) * 1.12 + 1;
  const px = x => box.x + x / X * box.w, py = y => box.y + box.h - y / top * box.h, K = Math.min(900, Math.round(box.w / dpr));
  lx.strokeStyle = INKA(.13); lx.lineWidth = dpr; lx.strokeRect(box.x, box.y, box.w, box.h);
  const curve = (f, color, width) => {
    lx.beginPath();
    for (let i = 0; i <= K; i++) { const x = 2 + (X - 2) * i / K, y = f(x); i ? lx.lineTo(px(x), py(y)) : lx.moveTo(px(x), py(y)); }
    lx.strokeStyle = color; lx.lineWidth = width * dpr; lx.stroke();
  };
  curve(x => x / Math.log(x), INKA(.4), 1.2);
  curve(x => li(x) - LI2, '#ffb347', 1.4);
  lx.beginPath(); lx.moveTo(px(2), py(0));                   // the staircase: one step per prime
  if (X < 4000) { let c = 0; for (let i = 0; P[i] <= X; i++) { lx.lineTo(px(P[i]), py(c)); c++; lx.lineTo(px(P[i]), py(c)); } lx.lineTo(px(X), py(c)); }
  else for (let i = 0; i <= K; i++) { const x = 2 + (X - 2) * i / K; lx.lineTo(px(x), py(primesUpTo(x))); }
  lx.strokeStyle = INKA(.95); lx.lineWidth = 1.6 * dpr; lx.stroke();
  const n = primesUpTo(X), a = X / Math.log(X), b = li(X) - LI2, pct = v => ((v - n) / n * 100).toFixed(2) + '%';
  labTitle(box, 'COUNTING THE PRIMES · how many primes up to x', `x = ${fmtInt(Math.round(X))}   π(x) = ${fmtInt(n)}`);
  lx.font = `${11.5 * dpr}px ${LABFONT}`; lx.textAlign = 'left';
  const rows = [[INKA(.95), `π(x), the true count`], [INKA(.55), `x / ln x = ${fmtInt(Math.round(a))}  (${pct(a)})`], ['#ffb347', `Li(x) = ${fmtInt(Math.round(b))}  (${pct(b)})`]];
  rows.forEach(([c, t], i) => { lx.fillStyle = c; lx.fillText(t, box.x + 16 * dpr, box.y + (24 + 18 * i) * dpr); });
}

// --- Gaps: how far it is from each prime to the next.
function labGaps(box) {
  const target = Math.min(MAXN, Math.round(10 ** (1.5 + lab.t * 0.5)));
  for (; lab.gn < target; lab.gn++) if (lab.gn > 0) lab.hist[Math.min(159, gap[lab.gn])]++;
  const GMAX = 72, nb = GMAX / 2, bw = box.w / nb; let best = 2, max = 1;
  for (let g = 2; g <= GMAX; g += 2) if (lab.hist[g] > max) { max = lab.hist[g]; best = g; }
  lx.font = `${10.5 * dpr}px ${LABFONT}`; lx.textAlign = 'center';
  for (let g = 2; g <= GMAX; g += 2) {
    const x = box.x + (g / 2 - 1) * bw, hh = lab.hist[g] / max * (box.h - 22 * dpr), six = g % 6 === 0;
    lx.fillStyle = six ? '#ffb347' : INKA(.55);
    lx.fillRect(x + bw * 0.14, box.y + box.h - 18 * dpr - hh, bw * 0.72, Math.max(hh, lab.hist[g] ? dpr : 0));
    if (six || bw > 26 * dpr) { lx.fillStyle = six ? '#ffb347' : INKA(.5); lx.fillText(g, x + bw / 2, box.y + box.h - 3 * dpr); }
  }
  labTitle(box, 'GAPS BETWEEN CONSECUTIVE PRIMES · amber = multiples of 6',
    `${fmtInt(lab.gn)} primes · most common gap: ${best}`);
}

// --- Race: primes of the form 4k+3 against 4k+1. They should be tied; 4k+3 is almost always ahead (Chebyshev's bias).
function labRace(box) {
  const st = lab.st || (lab.st = {n: 1, d: 0, path: [0], every: 500, lead3: 0});
  const target = Math.min(MAXN, Math.round(10 ** (2 + lab.t * 0.45)));
  for (; st.n < target; st.n++) {                            // 2 is left out: it belongs to neither team
    st.d += (P[st.n] & 3) === 3 ? 1 : -1;
    if (st.d > 0) st.lead3++;
    if (st.n % st.every === 0) st.path.push(st.d);
  }
  let m = 4; for (const v of st.path) m = Math.max(m, Math.abs(v)); m = Math.max(m, Math.abs(st.d)) * 1.15;
  const mid = box.y + box.h / 2, py = v => mid - v / m * box.h / 2, total = st.n / st.every;
  lx.fillStyle = INKA(.2); lx.fillRect(box.x, mid, box.w, dpr);
  lx.beginPath();
  st.path.forEach((v, i) => { const x = box.x + i / Math.max(1, total) * box.w; i ? lx.lineTo(x, py(v)) : lx.moveTo(x, py(v)); });
  lx.lineTo(box.x + box.w, py(st.d));
  lx.strokeStyle = '#ffb347'; lx.lineWidth = 1.5 * dpr; lx.stroke();
  lx.font = `${11 * dpr}px ${LABFONT}`; lx.textAlign = 'left'; lx.fillStyle = INKA(.5);
  lx.fillText('4k+3 ahead', box.x + 6 * dpr, box.y + 14 * dpr); lx.fillText('4k+1 ahead', box.x + 6 * dpr, box.y + box.h - 6 * dpr);
  labTitle(box, 'THE PRIME RACE · primes 4k+3 minus primes 4k+1',
    `${fmtInt(st.n)} primes · ${st.d >= 0 ? '4k+3 leads by ' + st.d : '4k+1 leads by ' + -st.d} · 4k+3 in front ${(st.lead3 / Math.max(1, st.n - 1) * 100).toFixed(1)}% of the time`);
}

// --- Last digits: which final digit follows which among consecutive primes. Chance would give 25% in every cell.
function labDigits(box) {
  const st = lab.st || (lab.st = {n: 4, c: new Uint32Array(16)}), IDX = {1: 0, 3: 1, 7: 2, 9: 3}, D = [1, 3, 7, 9];
  const target = Math.min(MAXN, Math.round(10 ** (1.5 + lab.t * 0.5)));
  for (; st.n < target; st.n++) st.c[IDX[P[st.n - 1] % 10] * 4 + IDX[P[st.n] % 10]]++;   // from 7 → 11 onward
  const side = Math.min(box.w, box.h) - 40 * dpr, cell = side / 4, x0 = box.x + (box.w - side) / 2 + 20 * dpr, y0 = box.y + 30 * dpr;
  lx.textAlign = 'center';
  for (let a = 0; a < 4; a++) {
    let row = 0; for (let b = 0; b < 4; b++) row += st.c[a * 4 + b];
    for (let b = 0; b < 4; b++) {
      const f = row ? st.c[a * 4 + b] / row : 0, k = Math.min(1, f / 0.4);
      lx.fillStyle = a === b ? `rgba(255,179,71,${0.12 + 0.88 * k})` : INKA(0.06 + 0.8 * k);
      lx.fillRect(x0 + b * cell + 2 * dpr, y0 + a * cell + 2 * dpr, cell - 4 * dpr, cell - 4 * dpr);
      lx.fillStyle = k > 0.55 ? '#0a0b10' : INKA(.9); lx.font = `${Math.round(cell * 0.2)}px ${LABFONT}`;
      lx.fillText((f * 100).toFixed(1) + '%', x0 + (b + 0.5) * cell, y0 + (a + 0.57) * cell);
    }
    lx.fillStyle = INKA(.6); lx.font = `${13 * dpr}px ${LABFONT}`;
    lx.fillText(D[a], x0 - 16 * dpr, y0 + (a + 0.55) * cell); lx.fillText(D[a], x0 + (a + 0.5) * cell, y0 - 10 * dpr);
  }
  lx.font = `${10.5 * dpr}px ${LABFONT}`; lx.fillStyle = INKA(.45); lx.textAlign = 'left';
  lx.fillText('rows: last digit of a prime · columns: last digit of the next prime · amber: the digit repeats', box.x, y0 + side + 20 * dpr);
  labTitle(box, 'LAST DIGITS OF CONSECUTIVE PRIMES · chance would give 25% everywhere', `${fmtInt(st.n)} primes · repeats are the rarest`);
}

// --- Goldbach's comet: in how many ways each even number is a sum of two primes.
function labGoldbach(box, dt) {
  const NG = 40000;
  const st = lab.st || (lab.st = {n: 4, g: new Uint16Array(NG / 2 + 1), is: (() => { const b = new Uint8Array(NG + 1); for (let i = 0; P[i] <= NG; i++) b[P[i]] = 1; return b; })(), max: 1, acc: 0});
  st.acc += dt * 2600;
  for (; st.acc >= 1 && st.n <= NG; st.acc--, st.n += 2) {
    let c = 0; const n = st.n;
    for (let i = 0; P[i] <= n / 2; i++) if (st.is[n - P[i]]) c++;
    st.g[n / 2] = c; if (c > st.max) st.max = c;
  }
  const last = Math.max(6, st.n - 2), sz = Math.max(1, 1.6 * dpr);
  for (let pass = 0; pass < 3; pass++) {                     // three families: not multiples of 3, multiples of 3, multiples of 30
    lx.fillStyle = [INKA(.6), '#ffb347', '#7fd4ff'][pass];
    for (let n = 4; n <= last; n += 2) {
      const k = n % 30 === 0 ? 2 : n % 3 === 0 ? 1 : 0;
      if (k === pass) lx.fillRect(box.x + n / last * box.w - sz / 2, box.y + box.h - st.g[n / 2] / (st.max * 1.05) * box.h - sz / 2, sz, sz);
    }
  }
  lx.font = `${11 * dpr}px ${LABFONT}`; lx.textAlign = 'left';
  [[INKA(.7), 'not a multiple of 3'], ['#ffb347', 'multiple of 3'], ['#7fd4ff', 'multiple of 30']].forEach(([c, t], i) => { lx.fillStyle = c; lx.fillText(t, box.x + 12 * dpr, box.y + (18 + 16 * i) * dpr); });
  labTitle(box, "GOLDBACH'S COMET · ways to write each even number as a sum of two primes",
    `even numbers up to ${fmtInt(last)} · ${fmtInt(last)} = p + q in ${st.g[last / 2]} ways`);
}

// --- Zeros: the sum of waves cos(t·ln p), one per prime, spikes right at the zeros of the Riemann zeta function.
const ZEROS = [14.1347, 21.0220, 25.0109, 30.4249, 32.9351, 37.5862, 40.9187, 43.3271, 48.0052, 49.7738, 52.9703, 56.4462, 59.3470];
function labZeta(box, dt) {
  const K = 720, TMAX = 62, NP = 6000;
  const st = lab.st || (lab.st = {n: 0, f: new Float64Array(K + 1), acc: 0});
  st.acc += dt * Math.max(8, st.n * 0.6);
  for (; st.acc >= 1 && st.n < NP; st.acc--, st.n++) {
    const L = Math.log(P[st.n]), w = L / Math.sqrt(P[st.n]);
    for (let i = 0; i <= K; i++) st.f[i] -= w * Math.cos(i / K * TMAX * L);
  }
  let m = 1e-9; for (let i = Math.round(K * 5 / TMAX); i <= K; i++) m = Math.max(m, Math.abs(st.f[i]));
  const px = t => box.x + t / TMAX * box.w, base = box.y + box.h * 0.62, py = v => base - Math.max(-0.6, Math.min(1.6, v / m)) * box.h * 0.36;
  lx.font = `${10 * dpr}px ${LABFONT}`; lx.textAlign = 'center';
  for (const z of ZEROS) { lx.fillStyle = 'rgba(255,179,71,.35)'; lx.fillRect(px(z), box.y + 8 * dpr, dpr, box.h - 8 * dpr); lx.fillStyle = '#ffb347'; lx.fillText(z.toFixed(2), px(z), box.y + 4 * dpr); }
  lx.fillStyle = INKA(.2); lx.fillRect(box.x, base, box.w, dpr);
  lx.beginPath(); for (let i = 0; i <= K; i++) { const x = px(i / K * TMAX), y = py(st.f[i]); i ? lx.lineTo(x, y) : lx.moveTo(x, y); }
  lx.strokeStyle = INKA(.95); lx.lineWidth = 1.4 * dpr; lx.stroke();
  labTitle(box, 'THE MUSIC OF THE PRIMES · one wave per prime, −ln p/√p · cos(t·ln p), added up',
    st.n ? `${fmtInt(st.n)} primes added (up to ${fmtInt(P[st.n - 1])}) · amber lines: zeros of the Riemann zeta function` : 'starting…');
}

// Small lookup table: is n prime? (n ≤ 120,000)
const SMALL = 120000, isSmallPrime = (() => { const b = new Uint8Array(SMALL + 1); for (let i = 0; P[i] <= SMALL; i++) b[P[i]] = 1; return b; })();

// --- Crystal (Torquato, Zhang and de Courcy-Ireland, 2018): the primes as atoms on a line. Their diffraction
// pattern S(k) = |Σ e^{ikp}|² / N has peaks at k = 2π·a/q, like a crystal, of height N/φ(q)² (q squarefree).
function labCrystal(box, dt) {
  const K = 1260, NP = 30000;      // k/2π = i/2520: the grid contains exactly the fractions with q = 2…10, 14, 15, 30
  const st = lab.st || (lab.st = {n: 1, re: new Float64Array(K + 1), im: new Float64Array(K + 1), acc: 0});
  st.acc += dt * Math.max(10, st.n * 0.7);
  for (; st.acc >= 1 && st.n < NP; st.acc--, st.n++) {
    const pr = P[st.n];
    for (let i = 1; i <= K; i++) { const a = Math.PI * i / K * pr; st.re[i] += Math.cos(a); st.im[i] += Math.sin(a); }
  }
  const n = st.n - 1 || 1, px = f => box.x + f * 2 * box.w, base = box.y + box.h - 22 * dpr, py = v => base - Math.sqrt(Math.min(1, v)) * (base - box.y - 16 * dpr);
  lx.font = `${10.5 * dpr}px ${LABFONT}`; lx.textAlign = 'center';
  for (const [a, q] of [[1, 2], [1, 3], [1, 6], [1, 5], [2, 5], [1, 10], [3, 10], [1, 7], [2, 7], [3, 7], [1, 14], [3, 14], [5, 14], [1, 15], [2, 15], [4, 15], [7, 15], [1, 30], [7, 30], [11, 30], [13, 30]]) {
    lx.fillStyle = 'rgba(255,179,71,.22)'; lx.fillRect(px(a / q), box.y + 14 * dpr, dpr, base - box.y - 14 * dpr);
    if (q <= 10) { lx.fillStyle = '#ffb347'; lx.fillText(`${a}/${q}`, px(a / q), box.y + 8 * dpr); }
  }
  lx.beginPath(); lx.moveTo(px(0), base);
  for (let i = 1; i <= K; i++) lx.lineTo(px(i / K / 2), py((st.re[i] ** 2 + st.im[i] ** 2) / (n * n)));
  lx.strokeStyle = INKA(.95); lx.lineWidth = 1.2 * dpr; lx.stroke();
  lx.fillStyle = INKA(.5); lx.fillText('wavenumber k / 2π', box.x + box.w / 2, box.y + box.h - 4 * dpr);
  labTitle(box, 'PRIMES AS A CRYSTAL · diffraction pattern of the primes on a line (Torquato et al., 2018)',
    `${fmtInt(n)} primes · sharp peaks at every fraction a/q: order like a crystal's`);
}

// --- Sato–Tate (proved in 2008–2011 by Taylor, Harris, Clozel, Shepherd-Barron, Barnet-Lamb and Geraghty):
// for an elliptic curve, the "error" a_p in counting its points modulo p, divided by 2√p, follows a semicircle.
function labSatoTate(box, dt) {
  const NB = 41, PMAX = 30000;
  const st = lab.st || (lab.st = {i: 1, h: new Uint32Array(NB), n: 0, acc: 0, qr: new Int8Array(PMAX + 1), last: 0, ap: 0});
  st.acc += dt * 500000;
  while (st.acc > 0 && P[st.i] <= PMAX) {
    const p = P[st.i++]; st.acc -= 2 * p;
    if (p === 23) continue;                                   // bad reduction of y² = x³ − x + 1
    const qr = st.qr; qr.fill(-1, 0, p); qr[0] = 0;
    for (let x = 1; x <= (p - 1) / 2; x++) qr[x * x % p] = 1;
    let a = 0;
    for (let x = 0; x < p; x++) a -= qr[((x * x % p * x - x + 1) % p + p) % p];
    st.h[Math.min(NB - 1, Math.floor((a / (2 * Math.sqrt(p)) + 1) / 2 * NB))]++; st.n++; st.last = p; st.ap = a;
  }
  const bw = box.w / NB, base = box.y + box.h - 22 * dpr, H = base - box.y - 10 * dpr, top = 0.72;     // maximum density 2/π ≈ 0.64
  for (let b = 0; b < NB; b++) {
    const d = st.n ? st.h[b] / st.n * NB / 2 : 0, hh = Math.min(1, d / top) * H;
    lx.fillStyle = INKA(.5); lx.fillRect(box.x + b * bw + bw * 0.1, base - hh, bw * 0.8, hh);
  }
  lx.beginPath();
  for (let i = 0; i <= 200; i++) { const x = -1 + i / 100, y = base - (2 / Math.PI) * Math.sqrt(1 - x * x) / top * H; i ? lx.lineTo(box.x + i / 200 * box.w, y) : lx.moveTo(box.x, y); }
  lx.strokeStyle = '#ffb347'; lx.lineWidth = 1.6 * dpr; lx.stroke();
  lx.font = `${10.5 * dpr}px ${LABFONT}`; lx.fillStyle = INKA(.5); lx.textAlign = 'center';
  [-1, -0.5, 0, 0.5, 1].forEach(v => lx.fillText(v, box.x + (v + 1) / 2 * box.w, box.y + box.h - 4 * dpr));
  labTitle(box, 'SATO–TATE · points of y² = x³ − x + 1 modulo each prime p: there are p + 1 − aₚ · histogram of aₚ / 2√p',
    `${fmtInt(st.n)} primes · last: p = ${fmtInt(st.last)}, aₚ = ${st.ap} · amber: the predicted semicircle`);
}

// --- Gaussian primes: a + bi is prime if a² + b² is (or if it lies on an axis and is a prime 4k+3).
// Green and Sawhney (2024) proved there are infinitely many with a prime and b twice a prime: shown in amber.
function labGauss(box) {
  const R = Math.min(240, Math.round(8 + lab.t * 18)), cell = Math.min(box.w, box.h) / (2 * R + 1);
  const x0 = box.x + box.w / 2, y0 = box.y + box.h / 2, pad = cell > 4 * dpr ? cell * 0.1 : 0; let np = 0, ng = 0;
  const pr = v => v >= 0 && v <= SMALL && isSmallPrime[v] === 1;
  for (let a = -R; a <= R; a++) for (let b = -R; b <= R; b++) {
    const A = Math.abs(a), B = Math.abs(b);
    const g = A && B ? pr(A * A + B * B) : pr(A + B) && ((A + B) & 3) === 3;
    if (!g) continue; np++;
    const gs = A && B && ((pr(A) && B % 2 === 0 && pr(B / 2)) || (pr(B) && A % 2 === 0 && pr(A / 2)));
    if (gs) ng++;
    lx.fillStyle = gs ? '#ffb347' : INKA(.6);
    lx.fillRect(x0 + (a - 0.5) * cell + pad, y0 - (b + 0.5) * cell + pad, Math.max(dpr, cell - 2 * pad), Math.max(dpr, cell - 2 * pad));
  }
  labTitle(box, 'GAUSSIAN PRIMES · primes among the complex numbers a + bi · amber: a prime and b twice a prime (Green & Sawhney, 2024)',
    `|a|, |b| ≤ ${R} · ${fmtInt(np)} Gaussian primes · ${fmtInt(ng)} of the form p² + 4q²`);
}

// --- Partitions (Craig, van Ittersum and Ono, 2024): n is prime if and only if
// (3n³ − 13n² + 18n − 8)·M₁(n) + (12n² − 120n + 212)·M₂(n) − 960·M₃(n) = 0, where Mₐ are MacMahon's partition functions.
export function onoValue(n) {
  let s1 = 0, s3 = 0, s5 = 0;
  for (let d = 1; d <= n; d++) if (n % d === 0) { s1 += d; s3 += d ** 3; s5 += d ** 5; }
  const M2 = ((1 - 2 * n) * s1 + s3) / 8, M3 = ((40 * n * n - 100 * n + 37) * s1 - 10 * (3 * n - 5) * s3 + 3 * s5) / 1920;
  return (3 * n ** 3 - 13 * n * n + 18 * n - 8) * s1 + (12 * n * n - 120 * n + 212) * M2 - 960 * M3;
}
function labPartitions(box) {
  const NMAX = 400, st = lab.st || (lab.st = {v: (() => { const v = new Float64Array(NMAX + 1); for (let n = 2; n <= NMAX; n++) v[n] = onoValue(n); return v; })()});
  const N = Math.min(NMAX, Math.round(12 + lab.t * 28)), bw = box.w / (N - 1), base = box.y + box.h - 26 * dpr, H = base - box.y - 8 * dpr;
  const top = Math.log10(1 + st.v[N % 2 ? N - 1 : N] * 3 + 1e4);
  lx.font = `${10 * dpr}px ${LABFONT}`; lx.textAlign = 'center'; let primes = 0;
  for (let n = 2; n <= N; n++) {
    const x = box.x + (n - 2) * bw, v = st.v[n];
    if (v === 0) {
      primes++; lx.fillStyle = '#ffb347'; lx.fillRect(x + bw * 0.1, base, Math.max(dpr, bw * 0.8), 6 * dpr);
      if (bw > 15 * dpr) lx.fillText(n, x + bw / 2, base + 20 * dpr);
    } else { const hh = Math.min(1, Math.log10(1 + v) / top) * H; lx.fillStyle = INKA(.5); lx.fillRect(x + bw * 0.1, base - hh, Math.max(dpr, bw * 0.8), hh); }
  }
  labTitle(box, 'PARTITIONS DETECT THE PRIMES · a formula built from integer partitions is zero exactly at the primes (Craig, van Ittersum & Ono, 2024)',
    `n = 2 to ${N} · the bar vanishes ${primes} times, once per prime · height on a log scale`);
}

// --- Progressions (Green and Tao, 2004): there are arithmetic progressions of primes of any length.
const PROGS = [[3, 2, 3], [5, 6, 5], [7, 30, 6], [7, 150, 7], [199, 210, 10]];   // [first prime, step, length]
const PROG_HUES = ['#7fd4ff', '#9be28a', '#f08fc0', '#c9a6ff', '#ffb347'];
function labProgressions(box, dt) {
  // Each progression has its own row and stays on screen; the shared scale grows to fit the longest one.
  const st = lab.st || (lab.st = {xm: 12});
  const k = Math.min(PROGS.length - 1, Math.floor(lab.t / 4)), end = PROGS[k][0] + PROGS[k][1] * (PROGS[k][2] - 1);
  st.xm += (end * 1.08 - st.xm) * Math.min(1, dt * 3);
  const XM = st.xm, px = v => box.x + v / XM * box.w, rowH = box.h / PROGS.length;
  lx.font = `${11 * dpr}px ${LABFONT}`;
  for (let r = 0; r <= k; r++) {
    const [a, d, len] = PROGS[r], y = box.y + rowH * (r + 0.72), col = PROG_HUES[r];
    const shown = r < k ? len : Math.min(len, 1 + Math.floor((lab.t - k * 4) * 3.2));
    lx.fillStyle = INKA(.13); lx.fillRect(box.x, y, box.w, dpr);
    lx.fillStyle = INKA(.32);
    for (let i = 0; P[i] <= XM; i++) lx.fillRect(px(P[i]) - dpr / 2, y - 4 * dpr, dpr, 8 * dpr);
    lx.strokeStyle = col; lx.lineWidth = 1.5 * dpr; lx.textAlign = 'center';
    let lastLabel = -1e9;
    for (let j = 0; j < shown; j++) {
      const v = a + j * d, x = px(v);
      if (j) { const rad = (x - px(v - d)) / 2; lx.beginPath(); lx.ellipse(x - rad, y, rad, Math.min(rad, rowH * 0.5), 0, Math.PI, 0); lx.stroke(); }
      lx.fillStyle = col; lx.beginPath(); lx.arc(x, y, 3.5 * dpr, 0, 7); lx.fill();
      if (x - lastLabel > 30 * dpr) { lx.fillText(v, x, y + 18 * dpr); lastLabel = x; }
    }
    lx.textAlign = 'right'; lx.fillStyle = col;
    lx.fillText(`${len} primes, ${d} apart`, box.x + box.w, y - rowH * 0.5);
  }
  const [a, d, len] = PROGS[k];
  labTitle(box, 'PRIMES IN ARITHMETIC PROGRESSION · equally spaced primes exist at every length (Green & Tao, 2004)',
    `${len} primes in a row, ${d} apart, starting at ${a}`);
}

// --- Prime helix interference: static 3D circular helices around the number line, one per prime p.
// Each helix has constant radius and pierces the exact integer multiples of p (2p, 3p, 4p, ...).
// Beneath the helices, their wave interference drops to 0 at every hit composite and peaks at every
// "hole" (integers missed by all active helices). Below p_next^2 every hole is guaranteed to be a new prime.
const HELIX_COLS = ['#5ec8ff', '#7ee081', '#c792ff', '#4be3d6', '#f48fb1', '#8ea8ff', '#a8e063', '#e89df5'];
function labHelix(box) {
  const {k: K, n: N, tilt, roll} = lab.hx;
  const active = P.slice(0, K), pNext = P[K], horizon = pNext * pNext;
  const px = v => box.x + ((v - 1) / (N - 1)) * box.w, unit = box.w / (N - 1);

  // Split vertically: top = 3D helices around the number line, bottom = interference & hole detector.
  const y0 = box.y + box.h * 0.33, hTop = box.h * 0.27;
  const iTop = box.y + box.h * 0.65, iBot = box.y + box.h - 52 * dpr, iH = Math.max(40 * dpr, iBot - iTop);
  const tiltRad = tilt * Math.PI / 180, sx = 0.54 * Math.sin(tiltRad), sy = 0.2 * Math.sin(tiltRad);
  const cR = Math.cos(roll), sR = Math.sin(roll);

  // Classify every integer 1..N as active seed prime, hit composite, guaranteed prime hole, or slip-through composite hole.
  const holes = [];
  let nGuaranteed = 0, nSlip = 0, firstSlip = 0;
  for (let n = 2; n <= N; n++) {
    let hit = false;
    for (let i = 0; i < K; i++) if (n > active[i] && n % active[i] === 0) { hit = true; break; }
    if (!hit && n > active[K - 1]) {
      const prime = isSmallPrime[n] === 1;
      holes.push({n, prime, safe: n < horizon});
      if (n < horizon) nGuaranteed++;
      else if (!prime) { nSlip++; if (!firstSlip) firstSlip = n; }
    }
  }

  // 3D point for helix i (prime p) at continuous value x >= p.
  // Tangent circular helix (y = R sin θ, z = R(cos θ − 1)) passes through (kp, 0, 0) for every multiple kp
  // regardless of 3D tilt or roll, while maintaining constant radius (a true 3D corkscrew, never pinched).
  // The camera turns around the vertical by `yaw`: 0° looks at the number line from the side, 90° looks down it
  // from the end at 1, in perspective, so every turn of every helix shows as a circle through the axis.
  const radiusOf = i => hTop * Math.min(0.84, 0.25 + 0.085 * i);
  const ya = (lab.hx.yaw || 0) * Math.PI / 180, cY = Math.cos(ya), sY = Math.sin(ya), wEnd = sY * sY;
  const Lh = box.w / 2, cx = box.x + Lh, Dc = box.w * 0.32;
  // Looking down the axis the circles would be small: they are enlarged to fill the upper panel, centered on it.
  // The biggest circle runs from the axis to 2R in the direction set by the roll, so the axis sits off center.
  const Rmax = radiusOf(K - 1), fill = Math.max(1, ((iTop - 6 * dpr - box.y) / 2 - 8 * dpr) / Rmax), t = wEnd * wEnd;
  const mag = 1 + (fill - 1) * t, ax = cx + (cx - Rmax * fill * cR - cx) * t, ay = y0 + ((box.y + iTop) / 2 + Rmax * fill * sR - y0) * t;
  // Model point (x along the axis, yr up, zr toward the side viewer) → [screen x, screen y, scale, nearness along the axis −1…1].
  const view3 = (x, yr, zr) => {
    const X = (x - 1) * unit - Lh, zs = zr * cY, s = 1 / (1 + sY * ((X + Lh) * sY + zr * cY) / Dc);
    return [ax + (X * cY - zr * sY + sx * zs) * s * mag, ay + (-yr - sy * zs) * s * mag, s, 1 - 2 * (X + Lh) / box.w];
  };
  const project = (x, p, R) => {
    const th = 2 * Math.PI * (x - p) / p, yL = R * Math.sin(th), zL = R * (Math.cos(th) - 1);
    const q = view3(x, yL * cR - zL * sR, yL * sR + zL * cR);
    q.push(Math.cos(th));                                    // depth around the axis: −1 behind it, 1 in front
    return q;
  };

  // --- Vertical hole beams & horizon marker (behind everything so helices and curves stay crisp).
  // Each beam joins the hole on the number line, wherever the camera puts it, to the same number in the panel below.
  const beamA = 1 - 0.75 * sY;
  if (horizon <= N) {
    const [hx, hy] = view3(horizon, 0, 0), right = hx > box.x + box.w * 0.8;
    lx.save();
    lx.setLineDash([4 * dpr, 4 * dpr]);
    lx.strokeStyle = 'rgba(255,107,122,0.45)'; lx.lineWidth = dpr;
    lx.beginPath(); lx.moveTo(hx, box.y + 4 * dpr); lx.lineTo(hx, hy); lx.lineTo(px(horizon), iBot); lx.stroke();
    lx.setLineDash([]);
    lx.font = `${10 * dpr}px ${LABFONT}`; lx.textAlign = right ? 'right' : 'left';
    lx.fillStyle = 'rgba(255,107,122,0.85)';
    lx.fillText(`horizon ${pNext}² = ${horizon}`, hx + (right ? -6 : 6) * dpr, box.y + 14 * dpr);
    lx.restore();
  }
  for (const h of holes) {
    const [x, y] = view3(h.n, 0, 0);
    lx.strokeStyle = h.prime ? `rgba(255,179,71,${0.22 * beamA})` : `rgba(255,107,122,${0.34 * beamA})`;
    lx.lineWidth = dpr;
    lx.beginPath(); lx.moveTo(x, y); lx.lineTo(px(h.n), iBot); lx.stroke();
  }

  // --- 3D Helices and the number line: every piece sorted far to near, then drawn in that order.
  // From the side, "far" means behind the axis; looking down it, it means farther along it.
  const segs = [];
  for (let i = K - 1; i >= 0; i--) {
    const p = active[i], R = radiusOf(i), total = Math.max(36, Math.ceil((N - p) / p * 36));
    let a = project(p, p, R);
    for (let k = 1; k <= total; k++) {
      const b = project(p + (N - p) * k / total, p, R), u = (a[4] + b[4]) / 2;
      segs.push({a, b, i, key: u * (1 - wEnd) + (a[3] + b[3]) / 2 * wEnd});
      a = b;
    }
  }
  for (let n = 1; n < N; n++) {
    const a = view3(n, 0, 0), b = view3(n + 1, 0, 0);
    segs.push({a, b, i: -1, key: (a[3] + b[3]) / 2 * wEnd});
  }
  segs.sort((p, q) => p.key - q.key);

  lx.save(); lx.beginPath(); lx.rect(box.x - 24 * dpr, box.y, box.w + 48 * dpr, iTop - box.y - 6 * dpr); lx.clip();
  lx.lineCap = 'round'; lx.lineJoin = 'round';
  for (const {a, b, i, key: v} of segs) {
    const sc = Math.sqrt((a[2] + b[2]) / 2);                 // thinner in the distance
    lx.beginPath(); lx.moveTo(a[0], a[1]); lx.lineTo(b[0], b[1]);
    if (i < 0) {                                             // number line rod, with a tick at each integer
      lx.globalAlpha = 1; lx.strokeStyle = INKA(.38); lx.lineWidth = 1.5 * dpr * sc; lx.stroke();
      lx.fillStyle = INKA(.24); lx.fillRect(a[0] - 0.5 * dpr, a[1] - 3.5 * dpr * sc, dpr, 7 * dpr * sc);
      continue;
    }
    lx.strokeStyle = HELIX_COLS[i % HELIX_COLS.length];
    if (v >= 0) {
      lx.globalAlpha = 0.72 + 0.28 * v;
      lx.lineWidth = (1.8 + 1.5 * v) * dpr * sc;
      lx.stroke();
      if (v > 0.35) {                                        // subtle specular core on nearest front ridge
        lx.strokeStyle = '#ffffff';
        lx.globalAlpha = 0.22 * (v - 0.35) / 0.65;
        lx.lineWidth = 0.85 * dpr * sc;
        lx.stroke();
      }
    } else {
      lx.globalAlpha = 0.16 + 0.22 * (1 + v);
      lx.lineWidth = (0.95 + 0.5 * (1 + v)) * dpr * sc;
      lx.stroke();
    }
  }
  lx.globalAlpha = 1;

  // Markers on the number line: composite hits (small colored dots), active seed primes (ringed), and detected holes (gold / coral).
  // Looking down the axis they all pile up at its center, so they fade there.
  const dot = n => { const q = view3(n, 0, 0); return [q[0], q[1], 0.45 + 0.55 * q[2]]; };
  lx.globalAlpha = 1 - 0.65 * wEnd * wEnd;
  for (let i = 0; i < K; i++) {
    const p = active[i];
    lx.fillStyle = HELIX_COLS[i % HELIX_COLS.length];
    for (let m = 2 * p; m <= N; m += p) {
      const [x, y, r] = dot(m);
      lx.beginPath(); lx.arc(x, y, 2.3 * dpr * r, 0, 7); lx.fill();
    }
    const [x, y, r] = dot(p);                                // seed prime p itself (launch point of its helix)
    lx.beginPath(); lx.arc(x, y, 4.2 * dpr * r, 0, 7); lx.fill();
    lx.strokeStyle = '#05060a'; lx.lineWidth = 1.4 * dpr * r; lx.stroke();
  }
  for (const h of holes) {
    const [x, y, r] = dot(h.n);
    if (h.prime) {
      lx.fillStyle = '#ffb347';
      lx.beginPath(); lx.arc(x, y, 4.4 * dpr * r, 0, 7); lx.fill();
      lx.strokeStyle = 'rgba(255,179,71,0.45)'; lx.lineWidth = 2.2 * dpr * r;
      lx.beginPath(); lx.arc(x, y, 7.2 * dpr * r, 0, 7); lx.stroke();
    } else {
      lx.strokeStyle = '#ff6b7a'; lx.lineWidth = 2 * dpr * r;
      lx.beginPath(); lx.arc(x, y, 5.2 * dpr * r, 0, 7); lx.stroke();
    }
  }
  lx.globalAlpha = 1;
  lx.restore();

  // --- Bottom panel: Interference signal & hole detection
  lx.strokeStyle = INKA(.18); lx.lineWidth = dpr;
  lx.beginPath(); lx.moveTo(box.x, iBot); lx.lineTo(box.x + box.w, iBot); lx.stroke();
  lx.font = `${10 * dpr}px ${LABFONT}`; lx.textAlign = 'left';
  lx.fillStyle = INKA(.55);
  lx.fillText('INTERFERENCE  ·  gold = hole detector Π|sin(πx/p)|^(1/k)   ·   blue = additive wave Σ cos(2πx/p)', box.x, iTop - 8 * dpr);

  const samples = Math.min(1800, Math.max(400, Math.round(box.w / dpr * 1.5)));
  // 1) Additive wave interference (peaks where multiple helices constructively hit composites)
  lx.beginPath();
  for (let s = 0; s <= samples; s++) {
    const x = 1 + (N - 1) * s / samples;
    let sum = 0;
    for (let i = 0; i < K; i++) sum += 0.5 * (1 + Math.cos(2 * Math.PI * x / active[i]));
    const y = iBot - (sum / K) * iH * 0.82;
    s ? lx.lineTo(px(x), y) : lx.moveTo(px(x), y);
  }
  lx.strokeStyle = 'rgba(127,212,255,0.34)'; lx.lineWidth = 1.2 * dpr; lx.stroke();

  // 2) Multiplicative hole-interference curve: identically 0 at every hit composite, bright peaks at holes
  const holeVal = x => {
    let prod = 1;
    for (let i = 0; i < K; i++) { const s = Math.sin(Math.PI * x / active[i]); prod *= s * s; }
    return prod ** (1 / K);
  };
  lx.beginPath(); lx.moveTo(box.x, iBot);
  for (let s = 0; s <= samples; s++) {
    const x = 1 + (N - 1) * s / samples;
    lx.lineTo(px(x), iBot - holeVal(x) * iH);
  }
  lx.lineTo(box.x + box.w, iBot); lx.closePath();
  lx.fillStyle = 'rgba(255,179,71,0.14)'; lx.fill();
  lx.beginPath();
  for (let s = 0; s <= samples; s++) {
    const x = 1 + (N - 1) * s / samples;
    const y = iBot - holeVal(x) * iH;
    s ? lx.lineTo(px(x), y) : lx.moveTo(px(x), y);
  }
  lx.strokeStyle = '#ffb347'; lx.lineWidth = 1.6 * dpr; lx.stroke();

  // Mark every integer hole peak & label cleanly without overlap
  lx.font = `${10.5 * dpr}px ${LABFONT}`; lx.textAlign = 'center';
  let lastLbl = -1e9;
  for (const h of holes) {
    const x = px(h.n), y = iBot - holeVal(h.n) * iH;
    lx.fillStyle = h.prime ? '#ffb347' : '#ff6b7a';
    lx.beginPath(); lx.arc(x, y, 3.2 * dpr, 0, 7); lx.fill();
    if (x - lastLbl > 20 * dpr) {
      lx.fillText(h.n, x, iBot + 15 * dpr);
      lastLbl = x;
    }
  }
  // Also label active seed primes along the bottom axis in their helix colors
  let lastSeed = -1e9;
  for (let i = 0; i < K; i++) {
    const x = px(active[i]);
    if (x - lastSeed > 14 * dpr) {
      lx.fillStyle = HELIX_COLS[i % HELIX_COLS.length];
      lx.fillText(active[i], x, iBot + 15 * dpr);
      lastSeed = x;
    }
  }

  // Legend (top-right): active prime helices
  lx.font = `${11 * dpr}px ${LABFONT}`; lx.textAlign = 'right';
  for (let i = 0; i < K; i++) {
    lx.fillStyle = HELIX_COLS[i % HELIX_COLS.length];
    lx.fillText(`helix p = ${active[i]}`, box.x + box.w, box.y + (14 + 16 * i) * dpr);
  }

  const slipNote = nSlip
    ? ` · ${nSlip} slip-through${nSlip > 1 ? 's' : ''} (${firstSlip})`
    : ` · 0 slip-throughs`;
  labTitle(box,
    'PRIME HELIX INTERFERENCE · each prime launches a 3D helix hitting its multiples; untouched holes reveal new primes',
    `helices ${active.join(', ')} · ${nGuaranteed} guaranteed primes (< ${pNext}² = ${horizon})${slipNote}`);
}

/** Keys match VIZ in state.js. */
export const VIEWS = {
  sieve: labSieve, count: labCount, gaps: labGaps, race: labRace, digits: labDigits, goldbach: labGoldbach,
  zeta: labZeta, crystal: labCrystal, satotate: labSatoTate, gauss: labGauss, partitions: labPartitions, progressions: labProgressions,
  helix: labHelix
};
