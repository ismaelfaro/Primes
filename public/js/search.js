// The "Prime search" tab: its own 2D canvas and animation loop, over the spiral. The views live in views.js.
import {$} from './util.js';
import {S, flags, touch} from './state.js';
import {dpr} from './renderer.js';
import {lab, resetLab, drawView} from './views.js';

const labEl = $('lab'), labC = $('labC'), lx = labC.getContext('2d');
const tabs = document.querySelectorAll('input[name=tab]');
let raf = 0, last = 0, shown = '';    // shown: the view last put on screen

export function labRestart() { resetLab(); syncLabUI(); }
export function labToggle() { lab.run = !lab.run; syncLabUI(); }
function syncLabUI() {
  $('labPlay').textContent = lab.run ? 'Pause' : 'Play';
  $('labColsRow').hidden = S.viz !== 'sieve';
  $('labCols').value = S.cols; $('labColsVal').textContent = S.cols;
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
  if (labC.width !== w || labC.height !== h) { labC.width = w; labC.height = h; lab.sv = null; }
  if (lab.run) lab.t += dt;
  drawView(lx, dpr, w, h, lab.run ? dt : 0);
  raf = requestAnimationFrame(labFrame);
}

for (const r of tabs) r.addEventListener('change', () => { S.tab = r.value; syncTab(); touch(); });
$('vizSel').addEventListener('change', e => { S.viz = shown = e.target.value; labRestart(); touch(); });
$('labPlay').addEventListener('click', labToggle);
$('labAgain').addEventListener('click', labRestart);
$('labCols').addEventListener('input', e => { S.cols = +e.target.value; labRestart(); touch(); });
