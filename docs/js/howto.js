// The tutorial: a one-time offer for new people, and the How to page in Settings.
import { clock, control, tv } from './player.js';

const PARTS = [
  [11.3, 'Put it on your iPhone', 'Open the link in Safari, tap Share (on newer iPhones it’s inside •••), then Add to Home Screen. Always open Shelfie from its icon.'],
  [28.2, 'Scan a figure', 'Tap the round button, take a photo and tap Find it. Tap the match, then add it. The first scan needs Wi‑Fi.'],
  [41.7, 'Use Sets instead', 'Open Sets, pick a series and tap the ones you own. Faded ones are still missing.'],
  [49.4, 'See what it’s worth', 'Collection adds up your shelf, using eBay asking prices as a guide.'],
  [54.9, 'Make your profile yours', 'Tap Edit profile for a picture, banner and shelf style. Hold a favorite and drag it to any spot.'],
  [64.6, 'Add friends', 'Ask whoever runs this Shelfie for an access code, then create your account. After that you can trade, plan gifts and see what friends find.'],
];
const FILE = 'video/how-to.mp4?v=2';
// No <track> in here: with one, iPhones on iOS 27 refuse to play the video at all. The words are shown under it instead.
const video = `${tv(`<video class="how" playsinline preload="none" poster="img/how-to.webp" aria-label="How to use Shelfie, 1 minute 29 seconds"><source src="${FILE}" type="video/mp4"></video>`, 89)}<div data-novideo role="alert" hidden><p class="err">The video could not play here.</p><a class="btn wide" data-safari href="x-safari-https://${location.host}${location.pathname}#help" hidden>Watch it in Safari</a><p class="soft small" data-why style="overflow-wrap:anywhere"></p></div><p class="soft small" data-getting role="status" style="text-align:center" hidden>Getting the video…</p>`;
const secs = (t) => t.split(':').reduce((a, n) => a * 60 + +n, 0);
export const cues = (vtt) => [...vtt.replace(/\r/g, '').matchAll(/([\d:.]+) --> ([\d:.]+).*\n([^]*?)(?=\n\n|\s*$)/g)].map((m) => [secs(m[1]), secs(m[2]), m[3].trim().replace(/\n/g, ' ')]);
let saved = ''; // the whole video, once it had to be downloaded
function wire(root, from) {
  const v = root.querySelector('video'), box = root.querySelector('[data-tv]'), sorry = root.querySelector('[data-novideo]'), wait = root.querySelector('[data-getting]');
  let at0 = 0, busy = false;
  // What the phone says went wrong, in small print, so a screenshot is enough to find the cause.
  const why = [], note = (s) => { if (why.length < 6) why.push(s); }, said = () => (v.error ? `${v.error.code} ${v.error.message}`.trim() : `none, network ${v.networkState}`);
  const blocked = (e) => note(`blocked by ${e.effectiveDirective} (${e.blockedURI})`); document.addEventListener('securitypolicyviolation', blocked);
  const fail = () => {
    tele.small(); sorry.hidden = false; box.hidden = true; root.querySelector('[data-safari]').hidden = !navigator.standalone;
    root.querySelector('[data-why]').textContent = `Details: ${why.join('; ')}; mp4 ${v.canPlayType('video/mp4; codecs="avc1.640028, mp4a.40.2"') || 'no'}; ${navigator.standalone ? 'app' : 'browser'}; ${(navigator.userAgent.match(/OS [\d_]+|Version\/[\d.]+/g) || []).join(' ')}`;
  };
  // If the phone can't stream the video, the whole file is downloaded and played from memory.
  const rescue = async () => {
    if (busy) return;
    if (v.src) { note(`copy: ${said()}`); fail(); return; }
    note(`stream: ${said()}`); busy = true; wait.hidden = false; sorry.hidden = true;
    try {
      if (!saved) { const r = await fetch(FILE), b = await r.arrayBuffer(); note(`download: ${r.status}, ${b.byteLength} bytes`); if (!r.ok) throw new Error('not found'); saved = URL.createObjectURL(new Blob([b], { type: 'video/mp4' })); }
      if (!v.isConnected) return;
      v.src = saved; v.load(); go(at0);
    } catch (e) { note(`download: ${e.message}`); fail(); } finally { busy = false; wait.hidden = true; }
  };
  const go = (at) => { if (at) { if (v.readyState) v.currentTime = at; else v.addEventListener('loadedmetadata', () => { v.currentTime = at; }, { once: true }); } v.play().catch(() => {}); };
  v.querySelector('source').onerror = rescue; v.onerror = () => { at0 = v.currentTime || at0; rescue(); }; v.onplaying = () => { sorry.hidden = true; };
  // What the voice is saying.
  const words = root.querySelector('[data-words]'); let lines = null;
  const say = () => { words.textContent = lines?.find(([a, b]) => v.currentTime >= a && v.currentTime < b)?.[2] || ''; };
  v.addEventListener('play', () => { words.hidden = false; if (!lines) { lines = []; fetch('video/how-to.vtt').then((r) => (r.ok ? r.text() : '')).then((t) => { lines = cues(t); say(); }).catch(() => { lines = null; }); } });
  v.addEventListener('timeupdate', say); v.addEventListener('seeked', say);
  // Starting has to happen right inside the tap, or iPhones refuse to play sound.
  const play = (at) => { if (at != null) at0 = at; if (busy) return; box.hidden = false; if (v.networkState === 3 || v.error) { why.length = 0; v.removeAttribute('src'); v.load(); } go(at); };
  const tele = control(box, play);
  root.querySelectorAll('[data-at]').forEach((b) => { b.onclick = () => { play(+b.dataset.at); v.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' }); }; });
  const start = root.querySelector('[data-watch]'); if (start) { start.onclick = () => play(from); v.addEventListener('play', () => { start.hidden = true; }); }
}
export function page(view) {
  view.innerHTML = `<a class="back" href="#settings">‹ Settings</a><h1>How to</h1><p class="soft">Watch it all, or tap a step to jump to it.</p>${video}<div class="steps">${PARTS.map(([at, t, text]) => `<button type="button" data-at="${at}"><b>${t}</b><i>${clock(at)}</i><small>${text}</small></button>`).join('')}</div>`;
  wire(view);
}
export function welcome(panel, sheet) {
  panel('New to Shelfie?', `<p>Watch this quick tutorial. It’s a minute and a half.</p>${video}<div class="save"><button type="button" class="btn wide" data-watch>Watch the tutorial</button><button type="button" class="btn alt wide" data-close style="margin-top:8px">Skip</button></div><p class="soft small" style="text-align:center;margin:4px 0 0">It’s always in Settings, under How to.</p>`);
  wire(sheet);
}
