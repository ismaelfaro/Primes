// Application state, spiral modes, and the URL hash that mirrors the state (so a find can be bookmarked).
import {clamp, mod360} from './util.js';
import {MAXN, P, seg, SEG10K, P10K} from './primes.js';
import {COLORS} from './palette.js';

export const MODE = {
  ulam: {
    label: 'Turn at each corner', hud: 'TURN α', dec: 3, fine: 0.5, step: 0.01, speed: [-4, 1.3],
    hint: 'Integers run in a straight line and the path turns by α at each corner. At 90° it is the Ulam spiral.',
    presets: [[45, '45°'], [60, '60°'], [72, '72°'], [90, '90° Ulam'], [120, '120°'], [137.508, '137.5°'], [144, '144°']]
  },
  polar: {
    label: 'Angular step per integer', hud: 'STEP θ', dec: 5, fine: 0.004, step: 0.0001, speed: [-7.5, 0],
    hint: 'Each integer n sits at angle n·θ around the center. Tiny changes in θ reshape the whole figure.',
    presets: [[137.50776405, 'golden'], [57.29577951, '1 rad'], [12, '12°'], [60.005, '60.005°'], [90.01, '90.01°'], [180.02, '180.02°']]
  }
};

/** Views of the "Prime search" tab, in menu order (drawn in views.js). */
export const VIZ = ['sieve', 'count', 'gaps', 'race', 'digits', 'goldbach', 'zeta', 'crystal', 'satotate', 'gauss', 'partitions', 'progressions', 'helix'];

export const defaults = () => ({
  mode: 'ulam',
  angle: {ulam: 90, polar: 137.50776405},
  speed: {ulam: 0.05, polar: 0.0002},     // degrees per second
  dir: 1, playing: false, radial: 'sqrt',
  rot: 0, spin: 0, zoom: 1, autofit: true, anchor: true, panX: 0, panY: 0,
  size: 1.5, alpha: 1, count: 10000, color: 'uniform', trail: 0, dense: true, path: false, hud: true, title: true,
  diff: false,                            // diffraction spectrum (polar mode)
  tab: 'spiral', viz: 'sieve', cols: 30,  // visible tab and, in "Prime search", the view shown and the sieve's width
  ui: true,                               // controls visible
  d3: false, tilt: 60, height: 0.6, gamma: 1,
  clock: false, t0: 0, a0: 0, days: 360   // clock mode: start time (ms since epoch), angle at that time, days per turn
});

/** The single mutable state object. Never reassigned; use resetState() to restore defaults. */
export const S = defaults();
export const resetState = () => Object.assign(S, defaults());

export const ZMIN = 0.25, ZMAX = 256, SPIN_MAX = 60;
export const DAY = 86400000, DAYS_MIN = 1e-4, DAYS_MAX = 1e7;

// The more primes, the more sensitive the figure is to the angle: steps and decimals scale accordingly.
export const sens = () => S.mode === 'ulam' ? Math.max(1, seg[S.count - 1] / SEG10K) : Math.max(1, P[S.count - 1] / P10K);
export const decimals = () => MODE[S.mode].dec + Math.ceil(Math.log10(sens()) - 1e-9);
export const fmtAngle = () => S.angle[S.mode].toFixed(decimals());

/* ---- redraw flag and deferred hash write ---- */
export const flags = {dirty: true};
let hashTimer = 0;
/** Marks the frame for redraw and schedules a URL update. Call after every user change. */
export function touch() { flags.dirty = true; clearTimeout(hashTimer); hashTimer = setTimeout(writeHash, 400); }

/* ---- URL hash ---- */
// Color names used by earlier versions of the page, kept so old links still work.
const LEGACY_COLORS = {uno: 'uniform', orden: 'order', digito: 'digit', gemelos: 'twins', velocidad: 'speed'};
export const parseColor = v => COLORS.includes(v) ? v : LEGACY_COLORS[v];

const num = (v, a, b, set) => { const x = parseFloat(v); if (Number.isFinite(x)) set(clamp(x, a, b)); };
const FIELDS = [   // [hash key, read from state, write to state]
  ['m',    () => S.mode,                     v => { if (MODE[v]) S.mode = v; }],
  ['au',   () => +S.angle.ulam.toFixed(7),   v => num(v, 0, 360, x => S.angle.ulam = mod360(x))],
  ['ap',   () => +S.angle.polar.toFixed(10), v => num(v, 0, 360, x => S.angle.polar = mod360(x))],
  ['su',   () => +S.speed.ulam.toPrecision(3),  v => num(v, 1e-4, 20, x => S.speed.ulam = x)],
  ['sp',   () => +S.speed.polar.toPrecision(3), v => num(v, 3e-8, 1, x => S.speed.polar = x)],
  ['d',    () => S.dir,                      v => { S.dir = v === '-1' ? -1 : 1; }],
  ['play', () => S.playing ? 1 : 0,          v => { S.playing = v === '1'; }],
  ['rad',  () => S.radial,                   v => { if (v === 'sqrt' || v === 'lin') S.radial = v; }],
  ['rot',  () => +S.rot.toFixed(2),          v => num(v, 0, 360, x => S.rot = mod360(x))],
  ['spin', () => +S.spin.toFixed(2),         v => num(v, -SPIN_MAX, SPIN_MAX, x => S.spin = x)],
  ['z',    () => +S.zoom.toFixed(4),         v => num(v, ZMIN, ZMAX, x => S.zoom = x)],
  ['px',   () => Math.round(S.panX),         v => num(v, -1e6, 1e6, x => S.panX = x)],
  ['py',   () => Math.round(S.panY),         v => num(v, -1e6, 1e6, x => S.panY = x)],
  ['fit',  () => S.autofit ? 1 : 0,          v => { S.autofit = v !== '0'; }],
  ['c',    () => S.anchor ? 1 : 0,           v => { S.anchor = v !== '0'; }],
  ['sz',   () => +S.size.toFixed(2),         v => num(v, 0.25, 48.5, x => S.size = x)],
  ['al',   () => +S.alpha.toFixed(2),        v => num(v, 0.05, 1, x => S.alpha = x)],
  ['n',    () => S.count,                    v => num(v, 1, MAXN, x => S.count = Math.round(x))],
  ['col',  () => S.color,                    v => { const c = parseColor(v); if (c) S.color = c; }],
  ['tr',   () => +S.trail.toFixed(2),        v => num(v, 0, 1, x => S.trail = x)],
  ['att',  () => S.dense ? 1 : 0,            v => { S.dense = v !== '0'; }],
  ['path', () => S.path ? 1 : 0,             v => { S.path = v === '1'; }],
  ['hud',  () => S.hud ? 1 : 0,              v => { S.hud = v !== '0'; }],
  ['ttl',  () => S.title ? 1 : 0,            v => { S.title = v !== '0'; }],
  ['df',   () => S.diff ? 1 : 0,             v => { S.diff = v === '1'; }],
  ['tab',  () => S.tab,                      v => { if (v === 'spiral' || v === 'search') S.tab = v; }],
  ['viz',  () => S.viz,                      v => { if (VIZ.includes(v)) S.viz = v; }],
  ['cols', () => S.cols,                     v => num(v, 6, 210, x => S.cols = Math.round(x))],
  ['ui',   () => S.ui ? 1 : 0,               v => { S.ui = v !== '0'; }],
  ['v3',   () => S.d3 ? 1 : 0,               v => { S.d3 = v === '1'; }],
  ['tilt', () => +S.tilt.toFixed(1),         v => num(v, 0, 90, x => S.tilt = x)],
  ['h',    () => +S.height.toFixed(2),       v => num(v, 0, 2, x => S.height = x)],
  ['g',    () => +S.gamma.toFixed(2),        v => num(v, 0.25, 4, x => S.gamma = x)],
  ['ck',   () => S.clock ? 1 : 0,            v => { S.clock = v === '1'; }],
  ['t0',   () => Math.round(S.t0),           v => num(v, 0, 1e14, x => S.t0 = x)],
  ['a0',   () => +S.a0.toFixed(10),          v => num(v, 0, 360, x => S.a0 = mod360(x))],
  ['days', () => +S.days.toPrecision(7),     v => num(v, DAYS_MIN, DAYS_MAX, x => S.days = x)]
];
const BASE = Object.fromEntries(FIELDS.map(([k, get]) => [k, String(get())]));   // default values are left out of the URL

/** Serializes the state into a hash string (without '#'), omitting default values. */
export function stateToHash() {
  const q = [];
  for (const [k, get] of FIELDS) { const v = String(get()); if (v !== BASE[k]) q.push(k + '=' + encodeURIComponent(v)); }
  return q.join('&');
}
/** Applies a hash string (with or without '#') onto the state. */
export function hashToState(hash) {
  const q = new URLSearchParams(hash.replace(/^#/, ''));
  if (cleanIn(q)) { S.ui = false; S.hud = false; }
  for (const [k, , set] of FIELDS) if (q.has(k)) set(q.get(k));
}

function writeHash() {
  const h = stateToHash();
  try { history.replaceState(null, '', h ? '#' + h : location.pathname + location.search); } catch (e) { /* restricted on file:// */ }
}
// "clean" is a shortcut for showing the piece: no controls and no angle readout (same as ui=0&hud=0).
// Works in the hash, alone or combined (#clean&n=1000000), and as ?clean on page load.
const cleanIn = p => p.has('clean') && p.get('clean') !== '0';
export function readHash(boot) {
  if (boot && cleanIn(new URLSearchParams(location.search))) { S.ui = false; S.hud = false; }
  hashToState(location.hash);
}
