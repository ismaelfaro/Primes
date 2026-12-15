// The control panel: wiring every input to the state and refreshing inputs from the state.
import {$, clamp, mod360, fmtInt, css} from './util.js';
import {MAXN, P} from './primes.js';
import {ACCENT, PAL} from './palette.js';
import {S, MODE, SPIN_MAX, ZMIN, ZMAX, DAY, DAYS_MIN, DAYS_MAX, sens, fmtAngle, touch, resetState} from './state.js';
import {fit} from './model.js';
import {gl, view, placeView, savePNG as saveCanvas} from './renderer.js';
import {wallNow, clockAnchor, resetClockDrawn} from './clock.js';
import {syncDiff} from './diffraction.js';
import {syncTab} from './search.js';

const panel = $('panel');
const angleRange = $('angle'), angleNum = $('angleNum'), fineRange = $('fine'), speedRange = $('speed');

/** refresh[id](force) pushes the state into that control. `force` updates a slider even while it is being dragged. */
export const refresh = {};

/* ---- angle ---- */
export function syncAngle(force) {
  if (force || !angleRange.matches(':active')) angleRange.value = S.angle[S.mode];
  if (document.activeElement !== angleNum) angleNum.value = fmtAngle();
  $('hudV').textContent = fmtAngle() + '°';
}
function syncSens() {
  $('fineVal').textContent = '±' + +(MODE[S.mode].fine / sens()).toPrecision(2) + '°';
  syncAngle();
}
function setAngle(v) { S.angle[S.mode] = mod360(v); if (S.clock) clockAnchor(); syncAngle(); touch(); }
/** Steps the angle by one unit (scaled to the current sensitivity). Shift ×10, Alt ÷10. */
export function nudge(sign, e) { setAngle(S.angle[S.mode] + sign * MODE[S.mode].step / sens() * (e.shiftKey ? 10 : 1) * (e.altKey ? 0.1 : 1)); }

angleRange.addEventListener('input', () => setAngle(parseFloat(angleRange.value)));
angleNum.addEventListener('focus', () => angleNum.select());
angleNum.addEventListener('change', () => {
  const v = parseFloat(angleNum.value.replace(',', '.'));
  if (Number.isFinite(v)) setAngle(v);
  angleNum.value = fmtAngle();
});
angleNum.addEventListener('keydown', e => {
  if (e.key === 'Enter') angleNum.blur();
  else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
    e.preventDefault(); nudge(e.key === 'ArrowUp' ? 1 : -1, e); angleNum.value = fmtAngle();
  }
});

// Fine tuning: offsets the angle from its value when the drag started, and springs back to center on release.
let fineBase = null;
fineRange.addEventListener('input', () => {
  if (fineBase === null) fineBase = S.angle[S.mode];
  setAngle(fineBase + parseFloat(fineRange.value) * MODE[S.mode].fine / sens());
});
fineRange.addEventListener('change', () => { fineBase = null; fineRange.value = 0; });

/* ---- animation ---- */
function fmtSpeed(v) {
  if (v >= 10) return v.toFixed(0);
  if (v >= 1) return v.toFixed(1);
  return v.toFixed(Math.min(10, Math.ceil(-Math.log10(v)) + 1));
}
function syncSpeed(force) {
  if (force || !speedRange.matches(':active')) speedRange.value = Math.log10(S.speed[S.mode]);
  $('speedVal').textContent = (S.dir < 0 ? '−' : '') + (S.clock ? +(360 / S.days).toPrecision(4) + ' °/day' : fmtSpeed(S.speed[S.mode]) + ' °/s');
  $('rev').classList.toggle('on', S.dir < 0);
  $('rev').setAttribute('aria-pressed', S.dir < 0);
}
speedRange.addEventListener('input', () => { S.speed[S.mode] = 10 ** parseFloat(speedRange.value); syncSpeed(); touch(); });
$('rev').addEventListener('click', () => { S.dir = -S.dir; if (S.clock) clockAnchor(); syncSpeed(); touch(); });

function syncPlay() { $('play').setAttribute('aria-pressed', S.playing && !S.clock); }
export function togglePlay() { if (S.clock) return; S.playing = !S.playing; syncPlay(); touch(); }
$('play').addEventListener('click', togglePlay);

/* ---- angle tied to the clock ---- */
const daysEl = $('days'), startEl = $('start');
const fmtDays = () => String(+S.days.toPrecision(7));
const toLocal = ms => new Date(ms - new Date(ms).getTimezoneOffset() * 60000).toISOString().slice(0, 19);   // local time, as datetime-local expects
export function syncClock() {
  if (!S.clock) return;
  const e = (wallNow() - S.t0) / DAY;
  const txt = e >= 0 ? `Day ${e.toFixed(2)} of ${fmtDays()}` : 'Starts in ' + (e > -1 ? (-e * 24).toFixed(1) + ' hours' : (-e).toFixed(1) + ' days');
  if ($('clockInfo').textContent !== txt) $('clockInfo').textContent = txt;
}
function syncClockUI() {
  $('clockRows').hidden = !S.clock;
  $('play').disabled = speedRange.disabled = S.clock;
  resetClockDrawn();
  syncPlay(); syncSpeed(true); syncClock();
}
daysEl.addEventListener('focus', () => daysEl.select());
daysEl.addEventListener('change', () => {
  const v = parseFloat(daysEl.value.replace(',', '.'));
  if (Number.isFinite(v) && v > 0) { S.days = clamp(v, DAYS_MIN, DAYS_MAX); if (S.clock) clockAnchor(); syncSpeed(); syncClock(); touch(); }
  daysEl.value = fmtDays();
});
daysEl.addEventListener('keydown', e => { if (e.key === 'Enter') daysEl.blur(); });
refresh.days = () => { if (document.activeElement !== daysEl) daysEl.value = fmtDays(); };
// Changing the start date does move the figure: it means "it started then".
startEl.addEventListener('change', () => {
  const ms = new Date(startEl.value).getTime();
  if (Number.isFinite(ms)) { S.t0 = ms; syncClock(); touch(); }
});
startEl.addEventListener('keydown', e => { if (e.key === 'Enter') startEl.blur(); });
refresh.start = () => { if (document.activeElement !== startEl) startEl.value = toLocal(S.t0 || Date.now()); };
$('startNow').addEventListener('click', () => { S.t0 = Date.now(); clockAnchor(); refresh.start(); syncClock(); touch(); });

/* ---- generic sliders and checkboxes ---- */
// Each slider maps to a state value through toSlider/fromSlider; `text` formats the readout next to it.
function range(id, toSlider, fromSlider, text) {
  const el = $(id), out = $(id + 'Val');
  el.addEventListener('input', () => { fromSlider(parseFloat(el.value)); out.textContent = text(); touch(); });
  refresh[id] = force => { if (force || !el.matches(':active')) el.value = toSlider(); out.textContent = text(); };
}
range('rot', () => S.rot, v => { S.rot = mod360(v); }, () => S.rot.toFixed(1) + '°');
range('spin', () => Math.cbrt(S.spin / SPIN_MAX), v => { S.spin = Math.abs(v) < 0.04 ? 0 : SPIN_MAX * v ** 3; },
  () => S.spin === 0 ? 'off' : (S.spin < 0 ? '−' : '+') + Math.abs(S.spin).toFixed(Math.abs(S.spin) < 10 ? 2 : 1) + ' °/s');
range('zoom', () => Math.log2(S.zoom), v => zoomAt(view.cx, view.cy, 2 ** v / S.zoom, true),
  () => S.zoom.toFixed(S.zoom < 10 ? 2 : 0) + '×');
range('size', () => Math.log2(S.size), v => { S.size = 2 ** v; }, () => S.size.toFixed(S.size < 10 ? (S.size < 1 ? 2 : 1) : 0) + ' px');
range('alpha', () => S.alpha, v => { S.alpha = v; }, () => Math.round(S.alpha * 100) + '%');
const LOGN = Math.log(MAXN);
range('count', () => Math.log(S.count) / LOGN, v => setCount(Math.round(Math.exp(v * LOGN))), () => fmtInt(S.count));
range('trail', () => S.trail, v => { S.trail = v; }, () => S.trail === 0 ? 'off' : Math.round(S.trail * 100) + '%');
range('tilt', () => S.tilt, v => { S.tilt = v; }, () => S.tilt.toFixed(0) + '°');
range('height', () => S.height, v => { S.height = v; }, () => '×' + S.height.toFixed(2));
range('gamma', () => Math.log2(S.gamma), v => { S.gamma = 2 ** v; }, () => Math.abs(S.gamma - 1) < 0.01 ? 'linear' : 'γ ' + S.gamma.toFixed(2));

function setCount(n) { S.count = clamp(n, 1, MAXN); syncLegend(); syncHud(); syncSens(); }
for (const n of [1000, 10000, 100000, 1000000]) {
  const b = document.createElement('button');
  b.type = 'button'; b.className = 'chip'; b.textContent = fmtInt(n);
  b.addEventListener('click', () => { setCount(n); refresh.count(true); touch(); });
  $('counts').append(b);
}

function check(id, get, set) {
  const el = $(id);
  el.addEventListener('change', () => { set(el.checked); touch(); });
  refresh[id] = () => { el.checked = get(); };
}
check('autofit', () => S.autofit, v => { S.autofit = v; fit.stale = true; });
check('anchor', () => S.anchor, v => { S.anchor = v; fit.stale = true; });
check('dense', () => S.dense, v => { S.dense = v; });
check('d3', () => S.d3, v => { S.d3 = v; $('d3Rows').hidden = !v; });
check('path', () => S.path, v => { S.path = v; });
check('clock', () => S.clock, v => {
  S.clock = v;
  if (v) { S.playing = false; S.t0 = Date.now(); clockAnchor(); refresh.start(); }   // starts now, from the angle on screen
  syncClockUI();
});
check('hudOn', () => S.hud, v => { S.hud = v; document.body.classList.toggle('nohud', !v); });
check('diffOn', () => S.diff, v => { S.diff = v; syncDiff(); });
check('titleOn', () => S.title, v => { S.title = v; document.body.classList.toggle('notitle', !v); });
export function toggle3D() { if (!gl) return; S.d3 = !S.d3; refresh.d3(); $('d3Rows').hidden = !S.d3; touch(); }

/* ---- color, legend and readout ---- */
$('color').addEventListener('change', e => { S.color = e.target.value; syncLegend(); touch(); });
function syncLegend() {
  const el = $('legend'); el.textContent = '';
  const dot = (c, t) => {
    const s = document.createElement('span'), i = document.createElement('i');
    s.className = 'lg'; i.style.background = css(c); s.append(i, t); el.append(s);
  };
  if (S.color === 'digit') ['ends in 1', '3', '7', '9'].forEach((t, i) => dot(PAL.digit[i], t));
  else if (S.color === 'twins') { dot(ACCENT, 'twins'); dot(PAL.twins[0], 'others'); }
  else if (S.color === 'order' || S.color === 'speed') {
    const ramp = document.createElement('span'), byOrder = S.color === 'order';
    ramp.className = 'ramp'; ramp.style.background = `linear-gradient(90deg,${PAL[S.color].map(css).join(',')})`;
    el.append(byOrder ? '2' : 'slow', ramp, byOrder ? fmtInt(P[S.count - 1]) : 'fast');
  }
}
function syncHud() {
  $('hudS').textContent = S.count === 1 ? '1 prime · 2' : `${fmtInt(S.count)} primes · 2 to ${fmtInt(P[S.count - 1])}`;
}

/* ---- spiral mode ---- */
for (const r of document.querySelectorAll('input[name=mode]')) r.addEventListener('change', () => setMode(r.value));
for (const r of document.querySelectorAll('input[name=radial]')) r.addEventListener('change', () => { S.radial = r.value; fit.stale = true; touch(); });

export function setMode(m) {
  S.mode = m; S.panX = S.panY = 0; S.zoom = 1; fit.stale = true;
  if (S.clock) clockAnchor();
  syncAll(); touch();
}
/** Pushes the whole state into the UI (on boot, mode change, hash change and reset). */
export function syncAll() {
  const M = MODE[S.mode];
  for (const r of document.querySelectorAll('input[name=mode]')) r.checked = r.value === S.mode;
  for (const r of document.querySelectorAll('input[name=radial]')) r.checked = r.value === S.radial;
  $('angleLabel').textContent = M.label;
  $('modeHint').textContent = M.hint;
  $('hudK').textContent = M.hud;
  $('radialRow').hidden = S.mode !== 'polar';
  $('pathRow').hidden = S.mode !== 'ulam';
  syncDiff(); syncTab();
  $('anchorRow').hidden = S.mode !== 'ulam';
  $('d3Rows').hidden = !S.d3;
  speedRange.min = M.speed[0]; speedRange.max = M.speed[1];
  const box = $('presets'); box.textContent = '';
  for (const [v, t] of M.presets) {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'chip'; b.textContent = t;
    b.addEventListener('click', () => setAngle(v));
    box.append(b);
  }
  syncAngle(true); syncSens(); syncSpeed(true); syncPlay();
  syncClockUI();
  for (const k in refresh) refresh[k](true);
  $('color').value = S.color;
  syncLegend(); syncHud();
  document.body.classList.toggle('nohud', !S.hud);
  document.body.classList.toggle('notitle', !S.title);
  applyPanel(true);
}

/* ---- view ---- */
/** Zooms by factor f keeping the screen point (x, y) (CSS px) fixed. */
export function zoomAt(x, y, f, fromSlider) {
  const z = clamp(S.zoom * f, ZMIN, ZMAX), k = z / S.zoom;
  const ox = x - view.cx, oy = y - view.cy;
  S.panX = ox - (ox - S.panX) * k; S.panY = oy - (oy - S.panY) * k; S.zoom = z;
  if (!fromSlider) { refresh.zoom(); touch(); }
}
export function resetView() {
  S.panX = S.panY = 0; S.zoom = 1; S.rot = 0; S.spin = 0; S.tilt = 60; S.autofit = true; fit.stale = true;
  refresh.zoom(true); refresh.rot(true); refresh.spin(true); refresh.tilt(true); refresh.autofit(); touch();
}

/* ---- panel visibility, fullscreen, export ---- */
function applyPanel(snap) {      // reflects S.ui (also settable from the URL) on the page
  const bare = !S.ui;
  if (document.body.classList.contains('bare') === bare && panel.inert === bare) return;
  document.body.classList.toggle('bare', bare);
  panel.inert = bare;
  if (bare && panel.contains(document.activeElement)) document.activeElement.blur();
  placeView(snap);
}
export function togglePanel() { S.ui = !S.ui; applyPanel(false); wake(); touch(); }
export function toggleFullscreen() {
  if (document.fullscreenElement) document.exitFullscreen();
  else if (document.documentElement.requestFullscreen) document.documentElement.requestFullscreen().catch(() => {});
}
export const savePNG = () => saveCanvas(`primes-${S.mode}-${fmtAngle()}.png`);

$('fs').addEventListener('click', toggleFullscreen);
$('hide').addEventListener('click', togglePanel);
$('reveal').addEventListener('click', togglePanel);
$('png').addEventListener('click', savePNG);
$('reset').addEventListener('click', resetView);
$('resetAll').addEventListener('click', () => { resetState(); fit.stale = true; syncAll(); touch(); });

// After using a control with the mouse, release focus so the keyboard keeps driving the spiral.
document.addEventListener('pointerup', () => requestAnimationFrame(() => {
  const el = document.activeElement;
  if (el && (el.tagName === 'BUTTON' || (el.tagName === 'INPUT' && el.type !== 'text' && el.type !== 'datetime-local'))) el.blur();
}));

// With the controls hidden, the cursor disappears when it stops moving.
let idleTimer = 0;
function wake() {
  document.body.classList.remove('idle');
  clearTimeout(idleTimer);
  idleTimer = setTimeout(() => document.body.classList.add('idle'), 2500);
}
addEventListener('pointermove', wake);
