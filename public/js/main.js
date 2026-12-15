// Entry point: boot and the animation loop.
import {$, mod360} from './util.js';
import {S, flags, readHash} from './state.js';
import {fit} from './model.js';
import {gl, view, frameView, resize, render} from './renderer.js';
import {wallNow, clockAngle, clockMoved} from './clock.js';
import {refresh, syncAngle, syncClock, syncAll} from './controls.js';
import {afterRender, flushPick} from './pointer.js';
import {updateDiff} from './diffraction.js';
import './keyboard.js';

/* ---- loop ---- */
let settle = 0, last = performance.now(), clockInfoAt = 0;
function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000); last = now;
  let active = false;
  if (view.l !== view.tl || view.b !== view.tb) {          // follow the panel as it slides in or out
    const k = 1 - Math.exp(-dt * 11);
    view.l = Math.abs(view.tl - view.l) < 0.5 ? view.tl : view.l + (view.tl - view.l) * k;
    view.b = Math.abs(view.tb - view.b) < 0.5 ? view.tb : view.b + (view.tb - view.b) * k;
    frameView(); flags.dirty = true;
  }
  if (S.clock) {
    S.angle[S.mode] = clockAngle(wallNow());
    if (clockMoved(S.angle[S.mode])) { syncAngle(); active = true; }
    if (now - clockInfoAt > 500) { clockInfoAt = now; syncClock(); }
  } else if (S.playing) { S.angle[S.mode] = mod360(S.angle[S.mode] + S.dir * S.speed[S.mode] * dt); syncAngle(); active = true; }
  if (S.spin) { S.rot = mod360(S.rot + S.spin * dt); refresh.rot(); active = true; }
  if (active || flags.dirty) {
    flags.dirty = false; settle = S.trail > 0 ? 90 : 0;
    if (render(false)) { updateDiff(); afterRender(); }
  } else if (settle > 0) {                                  // let the trail fade out, then draw one clean frame
    settle--;
    if (render(settle === 0)) { updateDiff(); afterRender(); }
  }
  flushPick();
  requestAnimationFrame(frame);
}

/* ---- boot ---- */
// Without WebGL there is no 3D relief and no color by speed.
function sanitize() {
  if (!gl) { S.d3 = false; if (S.color === 'speed') S.color = 'uniform'; }
  if (S.clock && !S.t0) { S.t0 = Date.now(); S.a0 = S.angle[S.mode]; }   // clock enabled without a start date: start now
  if (S.clock) S.playing = false;   // in clock mode the date drives the angle, not the animation
}
if (!gl) { $('d3Section').hidden = true; $('color').querySelector('[value=speed]').remove(); }
readHash(true); sanitize();
addEventListener('resize', resize);
addEventListener('hashchange', () => { readHash(); sanitize(); fit.stale = true; syncAll(); flags.dirty = true; });
resize();
syncAll();
if (!S.ui) document.body.classList.add('idle');   // no controls: hide the button and cursor until the mouse moves
requestAnimationFrame(frame);
