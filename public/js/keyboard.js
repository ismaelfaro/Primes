// Keyboard shortcuts (listed in the panel under "Keyboard and mouse shortcuts").
import {clamp, mod360} from './util.js';
import {S, touch} from './state.js';
import {view} from './renderer.js';
import {
  refresh, nudge, togglePlay, setMode, toggle3D, togglePanel, toggleFullscreen, savePNG, resetView, zoomAt
} from './controls.js';
import {labToggle, labRestart} from './search.js';

addEventListener('keydown', e => {
  if (e.metaKey || e.ctrlKey) return;
  const t = e.target, tag = t.tagName;
  if (tag === 'SELECT' || (tag === 'INPUT' && (t.type === 'text' || t.type === 'datetime-local'))) return;
  const adjustable = tag === 'INPUT' && (t.type === 'range' || t.type === 'radio');     // arrows belong to the control
  const pressable = tag === 'BUTTON' || tag === 'SUMMARY' || (tag === 'INPUT' && (t.type === 'checkbox' || t.type === 'radio'));   // so does Space
  const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
  if (S.tab === 'search' && key !== 'h' && key !== 'f') {      // in "Prime search" only pause and restart apply
    if (key === ' ' && !pressable) { e.preventDefault(); labToggle(); }
    else if (key === 'r') labRestart();
    return;
  }
  switch (key) {
    case ' ': if (pressable) return; e.preventDefault(); togglePlay(); break;
    case 'ArrowLeft': case 'ArrowRight':
      if (adjustable) return; e.preventDefault(); nudge(key === 'ArrowRight' ? 1 : -1, e); break;
    case 'ArrowUp': case 'ArrowDown':
      if (adjustable) return; e.preventDefault();
      S.size = clamp(S.size * (key === 'ArrowUp' ? 1.1 : 1 / 1.1), 0.25, 48.5); refresh.size(true); touch(); break;
    case 'q': case 'e':
      S.rot = mod360(S.rot + (key === 'q' ? 1 : -1) * (e.shiftKey ? 10 : 1)); refresh.rot(true); touch(); break;
    case '+': case '=': zoomAt(view.cx, view.cy, 1.15); break;
    case '-': case '_': zoomAt(view.cx, view.cy, 1 / 1.15); break;
    case 'm': setMode(S.mode === 'ulam' ? 'polar' : 'ulam'); break;
    case '3': toggle3D(); break;
    case 'h': togglePanel(); break;
    case 'f': toggleFullscreen(); break;
    case 's': savePNG(); break;
    case 'r': resetView(); break;
  }
});
