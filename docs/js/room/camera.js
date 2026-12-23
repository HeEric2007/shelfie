// The photo booth's camera. It shows your figures in the picture while you line it up, counts down, and takes a whole strip by itself.
// Nothing is recorded: a photo is only a still from the live view, and it stays in the app's memory.
import { app } from '../friends/core.js';
import { live, plan, prepare } from './shots.js';

export const hasCamera = () => !!navigator.mediaDevices?.getUserMedia;
const calm = matchMedia('(prefers-reduced-motion: reduce)'), wait = (ms) => new Promise((ok) => setTimeout(ok, ms)), BIG = 1800;
const why = (e) => (e.name === 'NotAllowedError' ? 'Shelfie isn’t allowed to use the camera. You can choose a photo instead.' : e.name === 'NotFoundError' || e.name === 'OverconstrainedError' ? 'No camera was found. You can choose a photo instead.' : 'The camera could not be opened. You can choose a photo instead.');
let front = null; // the side used last

// Calls took(cell, shot) for every photo. `cells` are the spots to fill, in order.
export async function camera(o, things, cells, took) {
  front ??= plan(o).cells.length > 1; await prepare(things);
  const d = document.createElement('dialog'), v = document.createElement('video'); let stream = null, on = true, busy = false, at = 0, timer = cells.length > 1; v.muted = true; v.playsInline = true; v.setAttribute('playsinline', '');
  d.className = 'cam'; d.setAttribute('aria-label', 'Camera');
  d.innerHTML = `<div class="camtop"><button type="button" data-cam="shut" aria-label="Close"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7l10 10M17 7L7 17"/></svg></button><span role="status">Starting the camera…</span></div><div class="lens"><canvas role="img" aria-label="What the camera sees"></canvas><b aria-live="assertive"></b><i></i></div><div class="camend"><button type="button" data-cam="timer"></button><button type="button" class="shoot" data-cam="go" aria-label="Take the photo" disabled><i></i></button><button type="button" data-cam="turn">Flip</button></div>`;
  const $ = (s) => d.querySelector(s), c = $('canvas'), say = (t) => { $('[role=status]').textContent = t; }, label = () => { $('[data-cam=timer]').textContent = timer ? 'Timer on' : 'Timer off'; $('[data-cam=timer]').setAttribute('aria-pressed', timer); if (!busy) say(cells.length > 1 ? `${cells.length - at} to take${timer ? ', one after another' : ''}` : ''); };
  const stop = () => { stream?.getTracks().forEach((t) => t.stop()); stream = null; };
  const shut = () => { if (!on) return; on = false; stop(); v.srcObject = null; removeEventListener('hashchange', shut); removeEventListener('resize', size); document.removeEventListener('visibilitychange', away); d.close(); d.remove(); };
  const away = () => { if (document.hidden) shut(); };
  const size = () => { const q = plan(o).cells[cells[Math.min(at, cells.length - 1)]], box = $('.lens').getBoundingClientRect(), k = Math.min(box.width / q.w, box.height / q.h), z = Math.min(2, devicePixelRatio || 1); c.style.width = `${q.w * k}px`; c.style.height = `${q.h * k}px`; c.width = Math.round(q.w * k * z); c.height = Math.round(q.h * k * z); };
  const now = () => ({ c: v, w: v.videoWidth, h: v.videoHeight, z: 1, px: 0, py: 0, flip: front });
  const start = async () => { stop(); $('.shoot').disabled = true; const s = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: front ? 'user' : 'environment', width: { ideal: 1920 }, height: { ideal: 1440 } } }); if (!on) { s.getTracks().forEach((t) => t.stop()); return; } stream = s; v.srcObject = s; await v.play(); $('.shoot').disabled = false; label(); };
  const loop = () => { if (!on) return; if (v.videoWidth && v.readyState > 1) live(c, o, now(), things, cells[Math.min(at, cells.length - 1)]); requestAnimationFrame(loop); };
  const still = () => { const s = now(), k = Math.min(1, BIG / Math.max(s.w, s.h)), out = document.createElement('canvas'); out.width = Math.round(s.w * k); out.height = Math.round(s.h * k); out.getContext('2d').drawImage(v, 0, 0, out.width, out.height); return { ...s, c: out, w: out.width, h: out.height }; };
  const go = async () => {
    if (busy || !stream) return; busy = true; d.classList.add('busy');
    while (on && at < cells.length) {
      if (cells.length > 1) say(`Photo ${at + 1} of ${cells.length}`);
      if (timer) for (const n of [3, 2, 1]) { $('.lens b').textContent = n; await wait(800); if (!on) return; } $('.lens b').textContent = '';
      took(cells[at], still()); if (!calm.matches) $('.lens i').animate([{ opacity: 0.95 }, { opacity: 0 }], { duration: 420, easing: 'ease-out' }); at++; if (at < cells.length) { await wait(700); size(); } if (!timer) break; // without the timer, every photo waits for a tap
    }
    if (on && at < cells.length) { busy = false; d.classList.remove('busy'); label(); } else if (on) { await wait(260); shut(); }
  };
  d.querySelectorAll('[data-cam]').forEach((b) => { b.onclick = async () => { const k = b.dataset.cam; if (k === 'shut') return shut(); if (k === 'go') return go(); if (busy) return; if (k === 'timer') { timer = !timer; label(); } else { front = !front; try { await start(); } catch (e) { front = !front; app.toast(why(e)); await start().catch(shut); } } }; });
  d.addEventListener('cancel', (e) => { e.preventDefault(); shut(); }); addEventListener('hashchange', shut); addEventListener('resize', size); document.addEventListener('visibilitychange', away);
  document.body.append(d); d.showModal(); size(); label(); say('Starting the camera…');
  try { await start(); loop(); } catch (e) { if (on) { shut(); app.toast(why(e)); } }
}
