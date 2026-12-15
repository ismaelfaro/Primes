// Drawing: WebGL, with the 2D canvas as a fallback. Also owns the viewport and the per-frame view transform.
import {$, TAU, RAD, css} from './util.js';
import {MAXN, P, seg, off} from './primes.js';
import {BG, INK, PAL, PALF, binsFor} from './palette.js';
import {S, flags} from './state.js';
import {pos, zv, lineV, geo, fit, tabData, TW, TH, tables, model, pathVerts, updateFit} from './model.js';
import {XU, VS_POINT_GPU, VS_POINT_CPU, FS_POINT, VS_FLAT, FS_FLAT} from './shaders.js';

const PERSPECTIVE = 0.35;          // the camera sits about three figure radii away
const RING = 160;                  // vertices of the circle that marks the floor in 3D
const refV = new Float32Array(3 * (RING + 2));

export let canvas = $('c');
export let gl = null;
let ctx = null, G = null, glOK = false;
let posDirty = true, zDirty = true, binKey = '';

function initGL() {
  const shader = (type, src) => {
    const s = gl.createShader(type);
    gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    return s;
  };
  const program = (vs, fs, attrs, unis) => {
    const p = gl.createProgram();
    gl.attachShader(p, shader(gl.VERTEX_SHADER, vs)); gl.attachShader(p, shader(gl.FRAGMENT_SHADER, fs));
    attrs.forEach((a, i) => { if (a) gl.bindAttribLocation(p, i, a); });
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    const u = {};
    for (const n of unis) u[n] = gl.getUniformLocation(p, n === 'u_pal' ? 'u_pal[0]' : n);
    return {p, u};
  };
  const buffer = (data, usage) => {
    const b = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, data, usage);
    return b;
  };
  const PU = [...XU, 'u_re', 'u_maxps', 'u_only', 'u_zn', 'u_gamma', 'u_h', 'u_zcol', 'u_pal', 'u_alpha', 'u_tab', 'u_polar', 'u_root'];
  // The fast path needs float textures readable from the vertex shader.
  let gpu = !!gl.getExtension('OES_texture_float') && gl.getParameter(gl.MAX_VERTEX_TEXTURE_IMAGE_UNITS) > 0, pt = null, tab = null;
  if (gpu) {
    try {
      pt = program(VS_POINT_GPU, FS_POINT, ['a_idx', 'a_bin'], PU);
      tab = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, tab);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, TW, TH, 0, gl.RGBA, gl.FLOAT, null);
      for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
      if (gl.getError() !== gl.NO_ERROR) throw new Error('float texture rejected');
    } catch (err) {
      console.warn('No GPU computation; positions are computed in JavaScript.', err);
      gpu = false; pt = null;
    }
  }
  if (!pt) pt = program(VS_POINT_CPU, FS_POINT, ['a_pos', 'a_bin', 'a_z'], PU);
  G = {   // attributes: 0 position (or table indices), 1 color bin, 2 speed
    gpu, pt, tab,
    flat: program(VS_FLAT, FS_FLAT, ['a_pos', null, 'a_z'], [...XU, 'u_h', 'u_color']),
    bin: buffer(MAXN, gl.DYNAMIC_DRAW),
    line: buffer(lineV.byteLength, gl.DYNAMIC_DRAW),
    ref: buffer(refV.byteLength, gl.DYNAMIC_DRAW),
    quad: buffer(new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW),
    maxPS: gl.getParameter(gl.ALIASED_POINT_SIZE_RANGE)[1]
  };
  if (gpu) {   // fixed indices of every prime: uploaded once
    const iu = new Uint16Array(2 * MAXN), ip = new Uint16Array(2 * MAXN);
    for (let i = 0, j = 0; i < MAXN; i++, j += 2) { iu[j] = seg[i]; iu[j + 1] = off[i]; ip[j] = P[i] >>> 12; ip[j + 1] = P[i] & 4095; }
    G.idxU = buffer(iu, gl.STATIC_DRAW); G.idxP = buffer(ip, gl.STATIC_DRAW);
  } else {
    G.pos = buffer(pos.byteLength, gl.DYNAMIC_DRAW); G.z = buffer(zv.byteLength, gl.DYNAMIC_DRAW);
  }
  gl.disable(gl.DEPTH_TEST);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
  gl.enableVertexAttribArray(0);
  posDirty = zDirty = geo.tabDirty = true; binKey = '';
}

try {
  gl = canvas.getContext('webgl', {alpha: false, antialias: false, depth: false, stencil: false, preserveDrawingBuffer: true});
  if (gl) { initGL(); glOK = true; }
} catch (err) {
  console.warn('WebGL not available; drawing with the 2D canvas.', err);
  gl = null;
  const fresh = canvas.cloneNode(false);      // a canvas that had a WebGL context cannot give a 2D one
  canvas.replaceWith(fresh); canvas = fresh;
}
if (gl) {
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); glOK = false; });
  canvas.addEventListener('webglcontextrestored', () => { initGL(); glOK = true; flags.dirty = true; });
} else {
  ctx = canvas.getContext('2d', {alpha: false});
}
/** Who computes positions: 'gpu' (vertex shader), 'webgl' (JavaScript + WebGL) or '2d' (canvas fallback). */
canvas.dataset.engine = !gl ? '2d' : G.gpu ? 'gpu' : 'webgl';

/* ---- viewport ---- */
export let W = 1, H = 1, dpr = 1;     // canvas size in device pixels, and the pixel ratio
export function resize() {
  dpr = Math.min(window.devicePixelRatio || 1, 2);
  W = canvas.width = Math.max(1, Math.round(innerWidth * dpr));
  H = canvas.height = Math.max(1, Math.round(innerHeight * dpr));
  placeView(true);
  flags.dirty = true;
}

// The figure is centered in the area the controls leave free; with them hidden it fills the screen.
/** l/b: current left/bottom inset; tl/tb: target insets (eased toward in the frame loop). CSS px. */
export const view = {l: 0, b: 0, tl: 0, tb: 0, cx: 0, cy: 0, min: 1};
const panel = $('panel');
const narrow = matchMedia('(max-width:620px)');
const calm = matchMedia('(prefers-reduced-motion:reduce)');
export function placeView(snap) {
  view.tl = view.tb = 0;
  if (!document.body.classList.contains('bare')) {
    if (narrow.matches) view.tb = innerHeight - panel.offsetTop;
    else if (innerWidth - panel.offsetLeft - panel.offsetWidth >= 260) view.tl = panel.offsetLeft + panel.offsetWidth;
  }
  if (snap || calm.matches) { view.l = view.tl; view.b = view.tb; }
  frameView();
}
export function frameView() {
  const w = innerWidth - view.l, h = innerHeight - view.b;
  view.cx = view.l + w / 2; view.cy = h / 2; view.min = Math.max(1, Math.min(w, h));
}

/** View transform of the last frame: used for drawing and for finding the prime under the cursor. */
export const T = {s: 1, R: 1, Rs: 1, cr: 1, sr: 0, ct: 1, st: 0, k: 0, h: 0, zn: 0, gamma: 1, ox: 0, oy: 0, cx: 0, cy: 0, d3: false, needZ: false};
const fadeAlpha = () => 0.06 + 0.94 * (1 - S.trail) ** 2;       // trails come from not fully erasing the previous frame

// With very many points the image would burn out to white: each point gets more transparent in
// proportion to how packed they are, and regains opacity when zooming in.
function attenuation(count, r) {
  if (!S.dense) return 1;
  const a = Math.min(r, 0.75 * dpr), density = count * a * a / (T.Rs * T.Rs * Math.max(T.ct, 0.3));
  return Math.min(1, 0.45 / density);
}

function setView(u) {
  gl.uniform1f(u.u_raw, 0);
  gl.uniform2f(u.u_c, T.cx, T.cy); gl.uniform1f(u.u_inv, 1 / T.R);
  gl.uniform2f(u.u_rot, T.cr, T.sr); gl.uniform2f(u.u_tilt, T.ct, T.st); gl.uniform1f(u.u_k, T.k);
  gl.uniform2f(u.u_s, T.Rs * 2 / W, T.Rs * 2 / H);
  gl.uniform2f(u.u_o, (T.ox - W / 2) * 2 / W, -(T.oy - H / 2) * 2 / H);
}

function drawGL(count, r, clean) {
  const {pt, flat} = G, fade = !clean && S.trail > 0;
  gl.viewport(0, 0, W, H);
  if (!fade) { gl.clearColor(BG[0], BG[1], BG[2], 1); gl.clear(gl.COLOR_BUFFER_BIT); }

  gl.useProgram(flat.p);
  gl.disableVertexAttribArray(1); gl.disableVertexAttribArray(2); gl.vertexAttrib1f(2, 0);
  if (fade) {
    gl.uniform1f(flat.u.u_raw, 1);
    gl.uniform4f(flat.u.u_color, BG[0], BG[1], BG[2], fadeAlpha());
    gl.bindBuffer(gl.ARRAY_BUFFER, G.quad); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
  setView(flat.u); gl.uniform1f(flat.u.u_h, T.h);
  if (T.d3) {                                       // the floor (zero speed) and the height axis
    for (let i = 0; i < RING; i++) {
      const a = i / RING * TAU;
      refV[3 * i] = T.cx + T.R * Math.cos(a); refV[3 * i + 1] = T.cy + T.R * Math.sin(a); refV[3 * i + 2] = 0;
    }
    refV.set([T.cx, T.cy, 0, T.cx, T.cy, 1], 3 * RING);
    gl.bindBuffer(gl.ARRAY_BUFFER, G.ref); gl.bufferSubData(gl.ARRAY_BUFFER, 0, refV);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 12, 0);
    gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 1, gl.FLOAT, false, 12, 8);
    gl.uniform4f(flat.u.u_color, INK[0], INK[1], INK[2], 0.22);
    gl.drawArrays(gl.LINE_LOOP, 0, RING); gl.drawArrays(gl.LINES, RING, 2);
    gl.disableVertexAttribArray(2); gl.vertexAttrib1f(2, 0);
  }
  if (S.mode === 'ulam' && S.path) {                // the path stays on the floor, like a map under the points
    const n = pathVerts(count);
    gl.uniform4f(flat.u.u_color, INK[0], INK[1], INK[2], 0.2);
    gl.bindBuffer(gl.ARRAY_BUFFER, G.line);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, lineV.subarray(0, 2 * n));
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.drawArrays(gl.LINE_STRIP, 0, n);
  }

  gl.useProgram(pt.p);
  if (G.gpu) {
    gl.bindTexture(gl.TEXTURE_2D, G.tab);
    if (geo.tabDirty) { gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, TW, TH, gl.RGBA, gl.FLOAT, tabData); geo.tabDirty = false; }
    gl.uniform1i(pt.u.u_tab, 0);
    gl.uniform1f(pt.u.u_polar, S.mode === 'polar' ? 1 : 0); gl.uniform1f(pt.u.u_root, S.radial === 'sqrt' ? 1 : 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, S.mode === 'ulam' ? G.idxU : G.idxP);
    gl.vertexAttribPointer(0, 2, gl.UNSIGNED_SHORT, false, 0, 0);
  } else {
    gl.bindBuffer(gl.ARRAY_BUFFER, G.pos);
    if (posDirty) { gl.bufferSubData(gl.ARRAY_BUFFER, 0, pos.subarray(0, 2 * count)); posDirty = false; }
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    if (T.needZ) {
      gl.bindBuffer(gl.ARRAY_BUFFER, G.z);
      if (zDirty) { gl.bufferSubData(gl.ARRAY_BUFFER, 0, zv.subarray(0, count)); zDirty = false; }
      gl.enableVertexAttribArray(2);
      gl.vertexAttribPointer(2, 1, gl.FLOAT, false, 0, 0);
    }
  }
  gl.bindBuffer(gl.ARRAY_BUFFER, G.bin);
  const bins = binsFor(S.color, count), bk = S.color === 'order' ? 'order' + count : S.color;
  if (bk !== binKey) { gl.bufferSubData(gl.ARRAY_BUFFER, 0, S.color === 'order' ? bins.subarray(0, count) : bins); binKey = bk; }
  gl.enableVertexAttribArray(1);
  gl.vertexAttribPointer(1, 1, gl.UNSIGNED_BYTE, false, 0, 0);

  // Below one pixel a point cannot shrink further: it is drawn one pixel wide and faded by the equivalent amount.
  const re = Math.max(r, 0.5);
  setView(pt.u);
  gl.uniform1f(pt.u.u_h, T.h); gl.uniform1f(pt.u.u_zn, T.needZ ? T.zn : 0); gl.uniform1f(pt.u.u_gamma, T.gamma);
  gl.uniform1f(pt.u.u_zcol, S.color === 'speed' ? 1 : 0);
  gl.uniform1f(pt.u.u_re, re); gl.uniform1f(pt.u.u_maxps, G.maxPS);
  gl.uniform1f(pt.u.u_alpha, S.alpha * attenuation(count, r) * (r < 0.5 ? 4 * r * r : 1));
  gl.uniform4fv(pt.u.u_pal, PALF[S.color]);
  if (S.color === 'twins') {                        // two passes so twin primes always end up on top
    gl.uniform1f(pt.u.u_only, 0); gl.drawArrays(gl.POINTS, 0, count);
    gl.uniform1f(pt.u.u_only, 1); gl.drawArrays(gl.POINTS, 0, count);
  } else {
    gl.uniform1f(pt.u.u_only, -1); gl.drawArrays(gl.POINTS, 0, count);
  }
}

function draw2D(count, r, clean) {
  const fade = !clean && S.trail > 0, {s, cr, sr, ox, oy, cx, cy} = T;
  ctx.globalAlpha = 1;
  ctx.fillStyle = css([BG[0], BG[1], BG[2], fade ? fadeAlpha() : 1]);
  ctx.fillRect(0, 0, W, H);
  if (S.mode === 'ulam' && S.path) {
    const n = pathVerts(count);
    ctx.beginPath();
    for (let k = 0; k < n; k++) {
      const x = lineV[2 * k] - cx, y = lineV[2 * k + 1] - cy;
      ctx.lineTo(ox + s * (x * cr - y * sr), oy - s * (x * sr + y * cr));
    }
    ctx.strokeStyle = css([INK[0], INK[1], INK[2], 0.2]); ctx.lineWidth = dpr; ctx.stroke();
  }
  const square = r < 1.3, pal = PAL[S.color], bins = binsFor(S.color, count), paths = pal.map(() => new Path2D());
  for (let i = 0, j = 0; i < count; i++, j += 2) {
    const x = pos[j] - cx, y = pos[j + 1] - cy, X = ox + s * (x * cr - y * sr), Y = oy - s * (x * sr + y * cr);
    if (X < -r || X > W + r || Y < -r || Y > H + r) continue;
    const p = paths[bins[i]];
    if (square) p.rect(X - r, Y - r, 2 * r, 2 * r);
    else { p.moveTo(X + r, Y); p.arc(X, Y, r, 0, TAU); }
  }
  ctx.globalAlpha = S.alpha;
  for (let b = 0; b < pal.length; b++) { ctx.fillStyle = css(pal[b]); ctx.fill(paths[b]); }
  ctx.globalAlpha = 1;
}

/** Draws one frame. `clean` skips the trail fade. Returns false if nothing could be drawn (lost context). */
export function render(clean) {
  if (gl && !glOK) return false;
  const count = S.count, d3 = !!gl && S.d3, wantZ = d3 || (!!gl && S.color === 'speed');
  const key = `${S.mode}|${S.angle[S.mode]}|${S.mode === 'polar' ? S.radial : ''}|${count}|${wantZ}`;
  const changed = key !== geo.key;
  if (changed) {                                    // panning or rotating the view recomputes nothing
    if (gl && G.gpu) tables(count);
    else { model(count, wantZ); geo.cpuKey = key; posDirty = zDirty = true; }
    geo.key = key;
  }
  if ((changed && S.autofit) || fit.stale) { updateFit(count); fit.stale = false; }
  if (S.mode === 'polar' || S.anchor) { fit.cx = 0; fit.cy = 0; }

  const tilt = d3 ? S.tilt * RAD : 0;
  T.R = fit.R; T.Rs = 0.47 * view.min * dpr * S.zoom; T.s = T.Rs / fit.R;
  T.cr = Math.cos(S.rot * RAD); T.sr = Math.sin(S.rot * RAD);
  T.ct = Math.cos(tilt); T.st = Math.sin(tilt);
  T.k = d3 ? PERSPECTIVE : 0; T.h = d3 ? S.height : 0; T.zn = 1 / geo.zMax; T.gamma = S.gamma;
  T.ox = (view.cx + S.panX) * dpr; T.oy = (view.cy + S.panY) * dpr;
  T.cx = fit.cx; T.cy = fit.cy; T.d3 = d3; T.needZ = wantZ;

  (gl ? drawGL : draw2D)(count, Math.max(0.05, S.size * dpr / 2), clean);
  return true;
}

/** Saves the current frame as a PNG download. */
export function savePNG(name) {
  canvas.toBlob(blob => {
    if (!blob) return;
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }, 'image/png');
}
