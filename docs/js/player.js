// Shelfie's own video buttons, so the tutorial looks the same on every phone and computer.
const icon = (d, fill) => `<svg viewBox="0 0 24 24" aria-hidden="true"${fill ? ' class="solid"' : ''}>${d}</svg>`;
const PLAY = icon('<path d="M8 5.200v13.600a1 1 0 0 0 1.500.860l11-6.800a1 1 0 0 0 0-1.720l-11-6.800A1 1 0 0 0 8 5.200z"/>', 1), PAUSE = icon('<rect x="6" y="5" width="4.200" height="14" rx="1.400"/><rect x="13.800" y="5" width="4.200" height="14" rx="1.400"/>', 1);
const LOUD = icon('<path d="M4 9.500v5h3.500L12 18.500v-13L7.500 9.500z"/><path d="M15.500 9a4.200 4.200 0 0 1 0 6M18 6.500a7.800 7.800 0 0 1 0 11"/>'), HUSH = icon('<path d="M4 9.500v5h3.500L12 18.500v-13L7.500 9.500z"/><path d="M16 9.500l5 5M21 9.500l-5 5"/>');
const GROW = icon('<path d="M14 4h6v6M20 4l-7 7M10 20H4v-6M4 20l7-7"/>'), SHRINK = icon('<path d="M20 10h-6V4M14 10l7-7M4 14h6v6M10 14l-7 7"/>');
const skip = (back) => icon(`<g${back ? '' : ' transform="matrix(-1 0 0 1 24 0)"'}><path d="M5.500 7.500A8.500 8.500 0 1 1 3.500 13M5.500 3v4.700h4.700"/></g><text x="12.200" y="16.200">10</text>`);
export const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

export const tv = (video, length) => `<div class="tv" data-tv><div class="screen">${video}<div class="ctl">
  <button type="button" data-full aria-label="Full screen">${GROW}</button><button type="button" data-mute aria-label="Mute">${LOUD}</button>
  <button type="button" data-back aria-label="Back 10 seconds">${skip(1)}</button><button type="button" data-play aria-label="Play">${PLAY}</button><button type="button" data-fwd aria-label="Forward 10 seconds">${skip()}</button>
  <div class="seek"><i data-now>0:00</i><input type="range" min="0" max="${length}" step="0.1" value="0" aria-label="Place in the video" aria-valuetext="0:00"><i>${clock(length)}</i></div></div></div><p class="words" data-words hidden></p></div>`;

// start(seconds) begins playing, from that place if one is given.
export function control(box, start) {
  const $ = (s) => box.querySelector(s), v = $('video'), full = $('[data-full]'), mute = $('[data-mute]'), play = $('[data-play]'), bar = $('input'), now = $('[data-now]');
  let timer = 0, held = false, touch = false;
  const wake = () => { box.classList.remove('idle'); clearTimeout(timer); timer = setTimeout(() => { if (!v.paused && !held && !box.querySelector('.ctl :focus-visible')) box.classList.add('idle'); }, 2600); };
  const draw = () => { const t = held ? +bar.value : v.currentTime; if (!held) bar.value = t; now.textContent = clock(t); bar.style.setProperty('--at', `${t / bar.max * 100}%`); bar.setAttribute('aria-valuetext', clock(t)); };
  const state = () => { play.innerHTML = v.paused ? PLAY : PAUSE; play.setAttribute('aria-label', v.paused ? 'Play' : 'Pause'); wake(); };
  const toggle = () => (v.paused ? start() : v.pause());
  const to = (t) => { t = Math.max(0, Math.min(+bar.max - 0.2, t)); if (v.readyState) v.currentTime = t; else start(t); };
  play.onclick = toggle; $('[data-back]').onclick = () => { to(v.currentTime - 10); wake(); }; $('[data-fwd]').onclick = () => { to(v.currentTime + 10); wake(); };
  mute.onclick = () => { v.muted = !v.muted; wake(); };
  v.addEventListener('volumechange', () => { mute.innerHTML = v.muted ? HUSH : LOUD; mute.setAttribute('aria-label', v.muted ? 'Unmute' : 'Mute'); });
  bar.oninput = () => { held = true; draw(); if (v.readyState && !v.seeking) v.currentTime = +bar.value; }; bar.onchange = () => { held = false; to(+bar.value); wake(); };
  for (const e of ['play', 'pause', 'ended']) v.addEventListener(e, state);
  v.addEventListener('timeupdate', draw); v.addEventListener('seeked', draw); v.addEventListener('loadedmetadata', () => { if (v.duration > 1 && v.duration < 1e5) bar.max = v.duration; });
  const busy = (on) => () => box.classList.toggle('busy', on && !v.paused); v.addEventListener('play', () => { box.classList.add('on'); busy(v.readyState < 3)(); }); v.addEventListener('waiting', busy(true)); for (const e of ['playing', 'canplay', 'pause', 'error']) v.addEventListener(e, busy(false));
  // A tap on the picture shows or hides the buttons. A mouse click plays or pauses.
  const screen = $('.screen'); screen.addEventListener('pointerdown', (e) => { touch = e.pointerType !== 'mouse'; }); screen.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse') wake(); }); box.addEventListener('focusin', wake);
  screen.addEventListener('click', (e) => { if (e.target.closest('button, input')) return; if (!touch) toggle(); else if (v.paused) start(); else if (box.classList.contains('idle')) wake(); else box.classList.add('idle'); });
  // iPhones only let their own player go full screen, so there Shelfie's fills the app instead, above everything else.
  const own = /iPhone|iPod/.test(navigator.userAgent) || !box.requestFullscreen;
  const sized = (big) => { box.classList.toggle('big', big); full.innerHTML = big ? SHRINK : GROW; full.setAttribute('aria-label', big ? 'Exit full screen' : 'Full screen'); wake(); };
  const size = (big) => {
    if (!own) return void (big ? box.requestFullscreen() : document.exitFullscreen()).catch(() => {});
    if (big) { box.popover = 'manual'; sized(true); box.showPopover?.(); } else { if (box.matches(':popover-open')) box.hidePopover(); box.removeAttribute('popover'); sized(false); }
  };
  full.onclick = () => size(!box.classList.contains('big')); box.addEventListener('fullscreenchange', () => sized(document.fullscreenElement === box));
  box.addEventListener('keydown', (e) => { if (e.key === 'Escape' && own && box.classList.contains('big')) { e.preventDefault(); e.stopPropagation(); size(false); } });
  return { small: () => { if (box.classList.contains('big')) size(false); } };
}
