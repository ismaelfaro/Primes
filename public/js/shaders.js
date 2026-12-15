// GLSL (WebGL 1) sources.
import {NB} from './palette.js';
import {TW, TH} from './model.js';

// Model to screen. In the flat view tilt, height and perspective are zero and only a rotation with
// scale remains; with the 3D relief, each point's height is its speed.
const XFORM = `
uniform vec2 u_c; uniform float u_inv; uniform vec2 u_rot; uniform vec2 u_tilt; uniform float u_k;
uniform vec2 u_s; uniform vec2 u_o; uniform float u_raw;
vec3 place(vec2 p, float z) {                        // xy: screen position; z: perspective factor
  if (u_raw > 0.5) return vec3(p, 1.0);
  vec2 q = (p - u_c) * u_inv;
  vec2 r = vec2(q.x * u_rot.x - q.y * u_rot.y, q.x * u_rot.y + q.y * u_rot.x);
  float w = 1.0 - u_k * (z * u_tilt.x - r.y * u_tilt.y);
  if (w < 0.05) return vec3(4.0, 4.0, 1.0);           // too close to the camera: off screen
  return vec3(u_o + u_s * vec2(r.x, r.y * u_tilt.x + z * u_tilt.y) / w, w);
}`;
/** Uniforms shared by every program that uses place(). */
export const XU = ['u_c', 'u_inv', 'u_rot', 'u_tilt', 'u_k', 'u_s', 'u_o', 'u_raw'];

// From (position, relative speed, color bin) to the on-screen point: shared by both variants.
const POINT = `${XFORM}
uniform float u_re; uniform float u_maxps; uniform float u_only; uniform float u_zn; uniform float u_gamma; uniform float u_h; uniform float u_zcol;
uniform vec4 u_pal[${NB}]; varying vec4 v_col; varying vec2 v_sz;
void emit(vec2 pos, float speed, float bin) {
  float zn = clamp(speed, 0.0, 1.0);                  // 0 still, 1 fastest
  if (zn > 0.0) zn = pow(zn, u_gamma);
  vec3 p = place(pos, zn * u_h);
  gl_Position = (u_only < 0.0 || abs(bin - u_only) < 0.5) ? vec4(p.xy, 0.0, 1.0) : vec4(4.0, 4.0, 0.0, 1.0);
  float rad = u_re / p.z;                             // nearer points look bigger
  float size = min(2.0 * rad + 1.5, u_maxps);
  gl_PointSize = size;
  v_sz = vec2(min(rad, (size - 1.5) * 0.5), size);
  v_col = u_pal[int(u_zcol > 0.5 ? min(zn * ${NB}.0, ${NB - 1}.0) : bin + 0.5)];
}`;

// Fast variant: each prime carries two fixed indices and its position is computed here from the table.
export const VS_POINT_GPU = `attribute vec2 a_idx; attribute float a_bin;${POINT}
uniform highp sampler2D u_tab; uniform float u_polar; uniform float u_root;
vec4 tab(float i, float row) {
  float y = floor(i / ${TW}.0);
  return texture2D(u_tab, vec2((i - y * ${TW}.0 + 0.5) / ${TW}.0, (y + row + 0.5) / ${TH}.0));
}
void main() {
  if (u_polar > 0.5) {                                // a_idx = (n / 4096, n % 4096)
    vec4 hi = tab(a_idx.x, 0.0), lo = tab(a_idx.y, 0.0);
    float n = a_idx.x * 4096.0 + a_idx.y, r = u_root > 0.5 ? sqrt(n) : n;
    emit(r * vec2(hi.x * lo.z - hi.y * lo.w, hi.y * lo.z + hi.x * lo.w), r * u_zn * n, a_bin);
  } else {                                            // a_idx = (segment, distance from its corner)
    vec4 A = tab(a_idx.x, 0.0), B = tab(a_idx.x, ${TH / 2}.0);
    emit(A.xy + a_idx.y * A.zw, length((B.xy + a_idx.y * B.zw) * u_zn), a_bin);
  }
}`;

// Fallback variant: position and speed arrive precomputed from JavaScript.
export const VS_POINT_CPU = `attribute vec2 a_pos; attribute float a_bin; attribute float a_z;${POINT}
void main() { emit(a_pos, a_z * u_zn, a_bin); }`;

export const FS_POINT = `precision mediump float;
uniform float u_alpha; varying vec4 v_col; varying vec2 v_sz;
void main() {
  float d = length(gl_PointCoord - 0.5) * v_sz.y;     // distance to the point center, in pixels
  gl_FragColor = vec4(v_col.rgb, v_col.a * u_alpha * clamp(v_sz.x - d + 0.5, 0.0, 1.0));
}`;

// Lines and full-screen quads (path, 3D floor ring, trail fade).
export const VS_FLAT = `attribute vec2 a_pos; attribute float a_z;${XFORM}
uniform float u_h;
void main() { gl_Position = vec4(place(a_pos, a_z * u_h).xy, 0.0, 1.0); }`;
export const FS_FLAT = `precision mediump float; uniform vec4 u_color; void main() { gl_FragColor = u_color; }`;
