// Tests for the DOM-free modules: prime data, spiral geometry and URL state.
// Run with: npm test
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {MAXN, P, seg, off, gap} from '../public/js/primes.js';
import {S, VIZ, resetState, stateToHash, hashToState, parseColor} from '../public/js/state.js';
import {pos, model, pointOf} from '../public/js/model.js';
import {binsFor, NB} from '../public/js/palette.js';
import {lab, resetLab, drawView, VIEWS, li, primesUpTo, onoValue} from '../public/js/views.js';

test('sieve yields the first million primes', () => {
  assert.equal(P.length, MAXN);
  assert.deepEqual([...P.slice(0, 10)], [2, 3, 5, 7, 11, 13, 17, 19, 23, 29]);
  assert.equal(P[999], 7919);            // 1,000th prime
  assert.equal(P[MAXN - 1], 15485863);   // 1,000,000th prime
});

test('segment and offset reconstruct each prime', () => {
  // Segment k has length floor(k/2)+1 and starts at integer 1 + sum of previous lengths.
  const starts = [1];
  for (let k = 0; k <= seg[MAXN - 1]; k++) starts.push(starts[k] + (k >> 1) + 1);
  for (let i = 0; i < MAXN; i += 997) assert.equal(starts[seg[i]] + off[i], P[i]);
  for (let i = 1; i < MAXN; i += 997) assert.equal(gap[i], P[i] - P[i - 1]);
});

test('Ulam mode at 90° gives the classic square spiral', () => {
  resetState();
  S.mode = 'ulam'; S.angle.ulam = 90;
  model(4, false);
  const at = i => [Math.round(pos[2 * i]), Math.round(pos[2 * i + 1])];
  assert.deepEqual(at(0), [1, 0]);    // 2
  assert.deepEqual(at(1), [1, 1]);    // 3
  assert.deepEqual(at(2), [-1, 1]);   // 5
  assert.deepEqual(at(3), [-1, -1]);  // 7
});

test('polar incremental rotation matches direct computation', () => {
  resetState();
  S.mode = 'polar'; S.angle.polar = 137.50776405; S.radial = 'sqrt';
  const n = 50000;
  model(n, false);
  for (let i = 0; i < n; i += 101) {
    const p = pointOf(i);
    assert.ok(Math.abs(p.x - pos[2 * i]) < 1e-2 && Math.abs(p.y - pos[2 * i + 1]) < 1e-2, `prime #${i + 1}`);
  }
});

test('URL hash round-trips and omits defaults', () => {
  resetState();
  assert.equal(stateToHash(), '');
  S.mode = 'polar'; S.count = 123456; S.color = 'twins'; S.d3 = true;
  const h = stateToHash();
  resetState();
  hashToState('#' + h);
  assert.equal(S.mode, 'polar');
  assert.equal(S.count, 123456);
  assert.equal(S.color, 'twins');
  assert.equal(S.d3, true);
  resetState();
});

test('hash values are clamped and legacy color names accepted', () => {
  resetState();
  hashToState('n=99999999&z=1e9&col=gemelos&m=bogus');
  assert.equal(S.count, MAXN);
  assert.equal(S.zoom, 256);
  assert.equal(S.color, 'twins');
  assert.equal(S.mode, 'ulam');
  assert.equal(parseColor('velocidad'), 'speed');
  assert.equal(parseColor('nope'), undefined);
  resetState();
});

test('"clean" hides the controls and readout', () => {
  resetState();
  hashToState('clean');
  assert.equal(S.ui, false);
  assert.equal(S.hud, false);
  resetState();
});

test('order bins span the whole palette', () => {
  const b = binsFor('order', 1000);
  assert.equal(b[0], 0);
  assert.equal(b[999], NB - 1);
});

test('tab, view, sieve width and diffraction are kept in the URL', () => {
  resetState();
  hashToState('tab=search&viz=zeta&cols=999&df=1');
  assert.deepEqual([S.tab, S.viz, S.cols, S.diff], ['search', 'zeta', 210, true]);
  assert.equal(stateToHash(), 'df=1&tab=search&viz=zeta&cols=210');
  resetState();
  hashToState('tab=bogus&viz=bogus');
  assert.deepEqual([S.tab, S.viz], ['spiral', 'sieve']);
  resetState();
});

test('prime counts and the logarithmic integral', () => {
  assert.equal(primesUpTo(100), 25);
  assert.equal(primesUpTo(1e6), 78498);
  assert.ok(Math.abs(li(1e6) - 78627.549) < 1e-2);
});

test('the partition formula vanishes exactly at the primes', () => {
  const primes = new Set(P.slice(0, 100));
  for (let n = 2; n <= 400; n++) assert.equal(onoValue(n) === 0, primes.has(n), `n = ${n}`);
});

test('every Prime search view draws from start to finish', () => {
  assert.deepEqual(Object.keys(VIEWS), VIZ);
  let fills = 0;
  const ctx = new Proxy({}, {get: (t, k) => k in t ? t[k] : () => { if (k === 'fillRect' || k === 'stroke') fills++; }, set: (t, k, v) => { t[k] = v; return true; }});
  resetState();
  for (const viz of VIZ) {
    S.viz = viz; resetLab(); fills = 0;
    for (let i = 0; i < 100; i++) { lab.t += 0.1; drawView(ctx, 1, 1200, 800, 0.1); }
    assert.ok(fills > 0, viz);
  }
  for (const yaw of [45, 90]) {               // helix view seen from an angle and straight down the axis
    S.viz = 'helix'; resetLab(); lab.hx.yaw = yaw; fills = 0;
    drawView(ctx, 1, 1200, 800, 0);
    assert.ok(fills > 0, `helix at ${yaw}°`);
  }
  resetLab(); resetState();
});
