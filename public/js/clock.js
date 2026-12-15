// Clock mode: the angle as a function of the real date and time.
// The angle is not accumulated frame by frame but derived from the wall clock, so reloading the page,
// suspending the computer or opening it on another screen does not change where it is.
import {mod360, RAD} from './util.js';
import {S, DAY, fmtAngle} from './state.js';
import {geo} from './model.js';
import {T} from './renderer.js';

let wallOff = Date.now() - performance.now();
/** Wall-clock time with sub-millisecond resolution; re-syncs if the system clock jumps (sleep, DST). */
export function wallNow() {
  const p = performance.now(), d = Date.now();
  if (Math.abs(d - (p + wallOff)) > 50) wallOff = d - p;
  return p + wallOff;
}
/** Turns completed since the start time; before the start date it waits at the starting angle. */
export const clockTurns = now => Math.max(0, now - S.t0) / (S.days * DAY);
export const clockAngle = now => mod360(S.a0 + S.dir * 360 * clockTurns(now));
/**
 * After a manual change (angle, direction, duration, spiral) the starting angle is corrected so the
 * figure continues from where it is: no jump and the start date is kept.
 */
export function clockAnchor() { S.a0 = mod360(S.angle[S.mode] - S.dir * 360 * clockTurns(wallNow())); }

// At one degree per day almost nothing changes between frames: redraw only once the fastest point
// has moved a fraction of a pixel or the on-screen number changes.
let drawn = NaN, text = '';
export function resetClockDrawn() { drawn = NaN; }
export function clockMoved(a) {
  let d = Math.abs(a - drawn);
  if (d > 180) d = 360 - d;
  const txt = fmtAngle();
  if (d * RAD * geo.zMax * T.s <= 0.04 && txt === text) return false;
  drawn = a; text = txt;
  return true;
}
