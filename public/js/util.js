// Small shared helpers. No DOM access at import time, so this module also loads in Node (tests).

export const TAU = Math.PI * 2;
export const RAD = Math.PI / 180;

export const $ = id => document.getElementById(id);
export const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
export const mod360 = v => ((v % 360) + 360) % 360;
export const fmtInt = n => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',');

// Colors are [r, g, b, a] arrays with components in 0..1.
export const css = c => `rgba(${Math.round(c[0] * 255)},${Math.round(c[1] * 255)},${Math.round(c[2] * 255)},${c[3]})`;
export const hex = h => [parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255, 1];
export const hsl = (h, s, l) => {
  const a = s * Math.min(l, 1 - l);
  const f = n => { const k = (n + h / 30) % 12; return l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)); };
  return [f(0), f(8), f(4), 1];
};
