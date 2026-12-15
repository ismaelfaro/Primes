// Mouse and touch on the canvas: pan, orbit, wheel zoom, and the tooltip for the prime under the cursor.
import {$, clamp, mod360, fmtInt} from './util.js';
import {P} from './primes.js';
import {S, touch} from './state.js';
import {pos, zv, pointOf, ensureCPU} from './model.js';
import {canvas, gl, T, dpr} from './renderer.js';
import {refresh, zoomAt, resetView} from './controls.js';

const tip = $('tip'), ring = $('ring');
let drag = null, hover = -1, pickAt = null;

const speedOf = i => pointOf(i).v * T.zn;                           // 0 still, 1 fastest
const heightOf = i => { if (!T.d3) return 0; const zn = speedOf(i); return (T.gamma === 1 ? zn : Math.pow(zn, T.gamma)) * T.h; };

function placeHover() {
  const p = pointOf(hover), x = (p.x - T.cx) / T.R, y = (p.y - T.cy) / T.R, z = heightOf(hover);
  const rx = x * T.cr - y * T.sr, ry = x * T.sr + y * T.cr, w = 1 - T.k * (z * T.ct - ry * T.st);
  const X = (T.ox + T.Rs * rx / w) / dpr + 'px', Y = (T.oy - T.Rs * (ry * T.ct + z * T.st) / w) / dpr + 'px';
  tip.style.left = ring.style.left = X; tip.style.top = ring.style.top = Y;
  ring.style.width = ring.style.height = Math.max(S.size / w + 8, 14) + 'px';
}
function setHover(i) {
  if (i === hover) return;
  hover = i;
  tip.hidden = ring.hidden = i < 0;
  if (i < 0) return;
  const b = document.createElement('b'); b.textContent = fmtInt(P[i]);
  tip.replaceChildren(b, ` · prime #${fmtInt(i + 1)}` + (T.needZ ? ` · speed ${Math.round(speedOf(i) * 100)}%` : ''));
  placeHover();
}
function pick(clientX, clientY) {
  if (S.playing || S.spin || drag) return setHover(-1);
  const X = clientX * dpr, Y = clientY * dpr, n = S.count;
  let best = -1;
  ensureCPU(T.needZ);
  if (!T.d3) {
    // flat view: map the cursor back into the model and search for the nearest prime there
    const u = (X - T.ox) / T.s, v = -(Y - T.oy) / T.s;
    const qx = T.cx + u * T.cr + v * T.sr, qy = T.cy - u * T.sr + v * T.cr;
    let bd = (9 * dpr / T.s) ** 2;
    for (let i = 0, j = 0; i < n; i++, j += 2) {
      const dx = pos[j] - qx, dy = pos[j + 1] - qy, d = dx * dx + dy * dy;
      if (d < bd) { bd = d; best = i; }
    }
  } else {
    // in 3D there is no inverse: project every point the way the shader does
    const {cx, cy, cr, sr, ct, st, k, ox, oy, Rs, zn, gamma, h} = T, inv = 1 / T.R;
    let bd = (9 * dpr) ** 2;
    for (let i = 0, j = 0; i < n; i++, j += 2) {
      const x = (pos[j] - cx) * inv, y = (pos[j + 1] - cy) * inv, rx = x * cr - y * sr, ry = x * sr + y * cr;
      const q = zv[i] * zn, z = (gamma === 1 ? q : Math.pow(q, gamma)) * h, w = 1 - k * (z * ct - ry * st);
      if (w < 0.05) continue;
      const dx = ox + Rs * rx / w - X, dy = oy - Rs * (ry * ct + z * st) / w - Y, d = dx * dx + dy * dy;
      if (d < bd) { bd = d; best = i; }
    }
  }
  setHover(best);
}

/** Called by the frame loop after each render: keeps the tooltip glued to its prime, or hides it. */
export function afterRender() {
  if (hover >= S.count || S.playing || S.spin) setHover(-1);
  else if (hover >= 0) placeHover();
}
/** Called once per frame: runs the hover search requested by the last mouse move (at most one per frame). */
export function flushPick() { if (pickAt) { pick(pickAt[0], pickAt[1]); pickAt = null; } }

canvas.addEventListener('pointerdown', e => {
  if (e.button !== 0) return;
  canvas.setPointerCapture(e.pointerId);
  drag = {orbit: !!gl && S.d3 && !e.shiftKey, x: e.clientX, y: e.clientY, px: S.panX, py: S.panY, rot: S.rot, tilt: S.tilt};
  canvas.classList.add('dragging'); setHover(-1);
});
canvas.addEventListener('pointermove', e => {
  if (!drag) { if (e.pointerType === 'mouse') pickAt = [e.clientX, e.clientY]; return; }
  const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
  if (drag.orbit) {                                 // in 3D dragging rotates the figure and changes the tilt
    S.rot = mod360(drag.rot + dx * 0.4); S.tilt = clamp(drag.tilt - dy * 0.3, 0, 90);
    refresh.rot(true); refresh.tilt(true);
  } else { S.panX = drag.px + dx; S.panY = drag.py + dy; }
  touch();
});
const endDrag = () => { drag = null; canvas.classList.remove('dragging'); };
canvas.addEventListener('pointerup', endDrag);
canvas.addEventListener('pointercancel', endDrag);
canvas.addEventListener('pointerleave', () => { pickAt = null; if (!drag) setHover(-1); });
canvas.addEventListener('wheel', e => { e.preventDefault(); zoomAt(e.clientX, e.clientY, Math.exp(-e.deltaY * 0.0015)); }, {passive: false});
canvas.addEventListener('dblclick', resetView);
