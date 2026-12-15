// Color schemes. Each prime gets a "bin" (palette index); the speed scheme is colored in the shader instead.
import {MAXN, P, gap} from './primes.js';
import {hex, hsl, mod360} from './util.js';

export const NB = 24;                 // steps of the gradient palettes
export const BG = [5 / 255, 6 / 255, 10 / 255];
export const INK = [243 / 255, 238 / 255, 228 / 255, 1];
export const ACCENT = [1, 179 / 255, 71 / 255, 1];

const ramp = f => Array.from({length: NB}, (_, i) => f(i / (NB - 1)));

export const PAL = {
  uniform: [INK],
  order: ramp(t => hsl(mod360(42 - 202 * t), 0.88, 0.64 + 0.03 * t)),
  digit: [hex('#ffb347'), hex('#5cc8ff'), hex('#ff6289'), hex('#b4ef9c'), INK],
  twins: [[INK[0], INK[1], INK[2], 0.34], ACCENT],
  speed: ramp(t => hsl(mod360(200 + 202 * t), 0.88, 0.58 + 0.1 * t))    // cold (slow) to warm (fast)
};
export const COLORS = Object.keys(PAL);

/** Palettes flattened for the shader uniform (NB colors × 4 floats each). */
export const PALF = {};
for (const k in PAL) { PALF[k] = new Float32Array(NB * 4); PAL[k].forEach((c, i) => PALF[k].set(c, i * 4)); }

const BIN = {uniform: new Uint8Array(MAXN), order: new Uint8Array(MAXN), digit: new Uint8Array(MAXN), twins: new Uint8Array(MAXN)};
BIN.speed = BIN.uniform;              // the shader picks the color from the speed
for (let i = 0; i < MAXN; i++) {
  const d = P[i] % 10;
  BIN.digit[i] = d === 1 ? 0 : d === 3 ? 1 : d === 7 ? 2 : d === 9 ? 3 : 4;
  if (i && gap[i] === 2) BIN.twins[i] = BIN.twins[i - 1] = 1;
}

// "By order" spreads the gradient over however many primes are shown, so it depends on the count.
let orderCount = 0;
export function binsFor(color, count) {
  if (color !== 'order') return BIN[color];
  if (orderCount !== count) {
    const b = BIN.order;
    for (let i = 0; i < count; i++) b[i] = (i * NB / count) | 0;
    orderCount = count;
  }
  return BIN.order;
}
