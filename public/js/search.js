// The "Prime search" tab: its own 2D canvas and animation loop, over the spiral. The views live in views.js.
import {$, clamp} from './util.js';
import {S, flags, touch} from './state.js';
import {dpr} from './renderer.js';
import {lab, resetLab, drawView} from './views.js';

const labEl = $('lab'), labC = $('labC'), lx = labC.getContext('2d');
const tabs = document.querySelectorAll('input[name=tab]');
let raf = 0, last = 0, shown = '', hxDirty = true;    // shown: the view last put on screen

export function labRestart() { resetLab(); hxDirty = true; syncLabUI(); }
export function labToggle() { if (S.viz === 'helix') return; lab.run = !lab.run; syncLabUI(); }
function syncLabUI() {
  const isHelix = S.viz === 'helix';
  $('labPlay').hidden = isHelix;
  $('labPlay').textContent = lab.run ? 'Pause' : 'Play';
  $('labAgain').textContent = isHelix ? 'Reset' : 'Restart';
  $('labColsRow').hidden = S.viz !== 'sieve';
  $('labCols').value = S.cols; $('labColsVal').textContent = S.cols;
  $('labHxKRow').hidden = $('labHxNRow').hidden = $('labHxTiltRow').hidden = $('labHxYawRow').hidden = !isHelix;
  $('labHxK').value = lab.hx.k; $('labHxKVal').textContent = lab.hx.k;
  $('labHxN').value = lab.hx.n; $('labHxNVal').textContent = lab.hx.n;
  $('labHxTilt').value = Math.round(lab.hx.tilt); $('labHxTiltVal').textContent = Math.round(lab.hx.tilt) + '°';
  const yaw = lab.hx.yaw;
  $('labHxYaw').value = yaw; $('labHxYawVal').textContent = yaw === 0 ? 'side' : yaw === 90 ? 'end' : yaw + '°';
  labC.style.cursor = isHelix ? 'grab' : 'default';
  $('vizSel').value = S.viz;
}
/** Shows or hides the tab to match S.tab; restarts the view if the state now asks for a different one. */
export function syncTab() {
  for (const r of tabs) r.checked = r.value === S.tab;
  const on = S.tab === 'search', stale = shown !== S.viz || (lab.sv && lab.sv.cols !== S.cols);
  shown = S.viz;
  if (on === !labEl.hidden) { if (on && stale) labRestart(); syncLabUI(); return; }
  labEl.hidden = !on; syncLabUI();
  cancelAnimationFrame(raf);
  if (on) { labRestart(); last = performance.now(); raf = requestAnimationFrame(labFrame); }
  else flags.dirty = true;
}

function labFrame(now) {
  if (labEl.hidden) return;
  const dt = Math.max(0, Math.min(0.1, (now - last) / 1000)); last = now;   // the first frame can carry an earlier timestamp
  const w = Math.round(innerWidth * dpr), h = Math.round(innerHeight * dpr);
  const resized = labC.width !== w || labC.height !== h;
  if (resized) { labC.width = w; labC.height = h; lab.sv = null; hxDirty = true; }
  if (S.viz === 'helix') {
    if (hxDirty) { drawView(lx, dpr, w, h, 0); hxDirty = false; }
  } else {
    if (lab.run) lab.t += dt;
    drawView(lx, dpr, w, h, lab.run ? dt : 0);
  }
  raf = requestAnimationFrame(labFrame);
}

// Drag on canvas in helix view to tilt (horizontal) and roll (vertical) the 3D helices statically.
let drag = null;
labC.addEventListener('pointerdown', e => {
  if (S.viz !== 'helix' || e.button !== 0) return;
  drag = {x: e.clientX, y: e.clientY, tilt: lab.hx.tilt, roll: lab.hx.roll};
  labC.setPointerCapture(e.pointerId);
  labC.style.cursor = 'grabbing';
});
labC.addEventListener('pointermove', e => {
  if (!drag) return;
  lab.hx.tilt = clamp(drag.tilt + (e.clientX - drag.x) * 0.25, 0, 90);
  lab.hx.roll = drag.roll + (e.clientY - drag.y) * 0.012;
  hxDirty = true; syncLabUI();
});
const endDrag = () => { if (!drag) return; drag = null; labC.style.cursor = S.viz === 'helix' ? 'grab' : 'default'; };
labC.addEventListener('pointerup', endDrag);
labC.addEventListener('pointercancel', endDrag);

for (const r of tabs) r.addEventListener('change', () => { S.tab = r.value; syncTab(); touch(); });
$('vizSel').addEventListener('change', e => { S.viz = shown = e.target.value; labRestart(); touch(); });
$('labPlay').addEventListener('click', labToggle);
$('labAgain').addEventListener('click', labRestart);
$('labCols').addEventListener('input', e => { S.cols = +e.target.value; labRestart(); touch(); });
$('labHxK').addEventListener('input', e => { lab.hx.k = +e.target.value; hxDirty = true; syncLabUI(); });
$('labHxN').addEventListener('input', e => { lab.hx.n = +e.target.value; hxDirty = true; syncLabUI(); });
$('labHxYaw').addEventListener('input', e => { lab.hx.yaw = +e.target.value; hxDirty = true; syncLabUI(); });
$('labHxTilt').addEventListener('input', e => { lab.hx.tilt = +e.target.value; hxDirty = true; syncLabUI(); });
