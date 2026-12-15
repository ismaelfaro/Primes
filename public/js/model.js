// Geometry: where each prime lands for the current angle, how fast it moves as the angle changes,
// and how large the figure is.
//
// Positions come from a small table (one row per spiral segment, or per angle chunk in polar mode)
// rebuilt every frame. With WebGL the table is uploaded as a texture and the vertex shader places
// each point, so moving a million primes never goes through JavaScript. model() does the same work
// point by point on the CPU, for the 2D canvas fallback and for finding the prime under the cursor.
import {MAXN, P, seg, off, gap, NSEG} from './primes.js';
import {S} from './state.js';
import {RAD} from './util.js';

const cX = new Float64Array(NSEG), cY = new Float64Array(NSEG);     // corner where each segment starts
const dX = new Float64Array(NSEG), dY = new Float64Array(NSEG);     // direction of each segment
const vX = new Float64Array(NSEG), vY = new Float64Array(NSEG);     // velocity of each corner (d/dangle)
const eX = new Float64Array(NSEG), eY = new Float64Array(NSEG);     // velocity added per step along the segment
const cg = new Float64Array(256), sg = new Float64Array(256);       // rotation for each gap between primes
export const pos = new Float32Array(2 * MAXN);                      // model position of each prime (x, y)
export const zv = new Float32Array(MAXN);                           // speed of each prime as the angle changes
export const lineV = new Float32Array(2 * (NSEG + 2));              // vertices of the spiral path

/** Shared model status. `key` identifies the figure last built; `zMax` is the fastest speed in it. */
export const geo = {key: '', cpuKey: '', r2: 1, zMax: 1, tabDirty: true};
/** Model-space center and radius the view is framed on. */
export const fit = {cx: 0, cy: 0, R: 1, stale: true};

export const TW = 256, TH = 64;
const HALF = TW * (TH / 2) * 4;
export const tabData = new Float32Array(TW * TH * 4);

// Spiral corners, their directions, and the same differentiated with respect to the angle (velocity).
// The farthest and fastest points of a polyline are at its vertices, so those are enough for the maxima.
function ulamTables(count) {
  const a = S.angle.ulam * RAD, K = seg[count - 1];
  let x = 0, y = 0, vx = 0, vy = 0, r2 = 0, z2 = 0;
  for (let k = 0; k <= K; k++) {
    const c = Math.cos(k * a), s = Math.sin(k * a), L = (k >> 1) + 1;
    cX[k] = x; cY[k] = y; dX[k] = c; dY[k] = s;
    vX[k] = vx; vY[k] = vy; eX[k] = -k * s; eY[k] = k * c;
    const d = x * x + y * y, u = vx * vx + vy * vy;
    if (d > r2) r2 = d;
    if (u > z2) z2 = u;
    x += L * c; y += L * s; vx -= L * k * s; vy += L * k * c;
  }
  const t = off[count - 1], px = cX[K] + t * dX[K], py = cY[K] + t * dY[K], ux = vX[K] + t * eX[K], uy = vY[K] + t * eY[K];
  geo.r2 = Math.max(r2, px * px + py * py);
  geo.zMax = Math.sqrt(Math.max(z2, ux * ux + uy * uy)) || 1;
}
function polarBounds(count) {
  const n = P[count - 1], rl = S.radial === 'sqrt' ? Math.sqrt(n) : n;
  geo.r2 = rl * rl; geo.zMax = rl * n;          // in polar mode each point moves on a circle: speed is radius × n
}

/**
 * Builds the GPU table.
 * Ulam: row k = (corner, direction) and, half a texture below, (corner velocity, direction velocity).
 * Polar: n = 4096·a + b, so rotating by n·θ is rotating by a·(4096·θ) then b·θ; row i holds both rotations.
 */
export function tables(count) {
  if (S.mode === 'ulam') {
    ulamTables(count);
    const K = seg[count - 1];
    for (let k = 0, j = 0; k <= K; k++, j += 4) {
      tabData[j] = cX[k]; tabData[j + 1] = cY[k]; tabData[j + 2] = dX[k]; tabData[j + 3] = dY[k];
      tabData[HALF + j] = vX[k]; tabData[HALF + j + 1] = vY[k]; tabData[HALF + j + 2] = eX[k]; tabData[HALF + j + 3] = eY[k];
    }
  } else {
    const th = S.angle.polar * RAD;
    for (let i = 0, j = 0; i < 4096; i++, j += 4) {
      const hi = i * 4096 * th, lo = i * th;
      tabData[j] = Math.cos(hi); tabData[j + 1] = Math.sin(hi); tabData[j + 2] = Math.cos(lo); tabData[j + 3] = Math.sin(lo);
    }
    polarBounds(count);
  }
  geo.tabDirty = true;
}

/** Fills pos[] (and zv[] when wantZ) for the first `count` primes on the CPU. */
export function model(count, wantZ) {
  if (S.mode === 'ulam') {
    ulamTables(count);
    for (let i = 0, j = 0; i < count; i++, j += 2) {
      const k = seg[i], t = off[i];
      pos[j] = cX[k] + t * dX[k]; pos[j + 1] = cY[k] + t * dY[k];
      if (wantZ) { const ux = vX[k] + t * eX[k], uy = vY[k] + t * eY[k]; zv[i] = Math.sqrt(ux * ux + uy * uy); }
    }
  } else {
    const th = S.angle.polar * RAD, root = S.radial === 'sqrt';
    for (let g = 0; g < 256; g++) { cg[g] = Math.cos(g * th); sg[g] = Math.sin(g * th); }
    let c = 1, s = 0;
    for (let i = 0, j = 0; i < count; i++, j += 2) {
      const n = P[i];
      if ((i & 1023) === 0) { c = Math.cos(n * th); s = Math.sin(n * th); }   // exact value every 1024 primes: error never accumulates
      else { const g = gap[i], c2 = c * cg[g] - s * sg[g]; s = s * cg[g] + c * sg[g]; c = c2; }   // in between, rotate from the previous prime
      const r = root ? Math.sqrt(n) : n;
      pos[j] = r * c; pos[j + 1] = r * s;
      if (wantZ) zv[i] = r * n;
    }
    polarBounds(count);
  }
}
/** pos[] and zv[] are only rebuilt when someone needs them and the figure has changed. */
export function ensureCPU(wantZ) { if (geo.cpuKey !== geo.key) { model(S.count, wantZ); geo.cpuKey = geo.key; } }

/** A single prime, computed directly: model position and speed. Reuses one object. */
const one = {x: 0, y: 0, v: 0};
export function pointOf(i) {
  if (S.mode === 'ulam') {
    const k = seg[i], t = off[i];
    one.x = cX[k] + t * dX[k]; one.y = cY[k] + t * dY[k];
    one.v = Math.hypot(vX[k] + t * eX[k], vY[k] + t * eY[k]);
  } else {
    const n = P[i], a = n * S.angle.polar * RAD, r = S.radial === 'sqrt' ? Math.sqrt(n) : n;
    one.x = r * Math.cos(a); one.y = r * Math.sin(a); one.v = r * n;
  }
  return one;
}

/** Path corners plus, at the end, the last prime. Returns the vertex count. */
export function pathVerts(count) {
  const K = seg[count - 1], t = off[count - 1];
  for (let k = 0; k <= K; k++) { lineV[2 * k] = cX[k]; lineV[2 * k + 1] = cY[k]; }
  lineV[2 * K + 2] = cX[K] + t * dX[K]; lineV[2 * K + 3] = cY[K] + t * dY[K];
  return K + 2;
}

export function updateFit(count) {
  if (S.mode === 'polar' || S.anchor) { fit.cx = 0; fit.cy = 0; fit.R = Math.max(Math.sqrt(geo.r2), 1); return; }
  // not pinned: center the path, which drifts as the angle changes
  const e = 2 * pathVerts(count);
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity, r2 = 0;
  for (let j = 0; j < e; j += 2) {
    const x = lineV[j], y = lineV[j + 1];
    if (x < x0) x0 = x; if (x > x1) x1 = x;
    if (y < y0) y0 = y; if (y > y1) y1 = y;
  }
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  for (let j = 0; j < e; j += 2) {
    const dx = lineV[j] - cx, dy = lineV[j + 1] - cy, d = dx * dx + dy * dy;
    if (d > r2) r2 = d;
  }
  fit.cx = cx; fit.cy = cy; fit.R = Math.max(Math.sqrt(r2), 1);
}
