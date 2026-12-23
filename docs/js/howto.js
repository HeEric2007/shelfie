// Two videos: how to use Shelfie, and what's new in it. Each is offered once, and both stay on the How to page in Settings.
import { clock, control, tv } from './player.js';

const SHOWS = {
  how: {
    name: 'How to use it', file: 'video/how-to.mp4?v=3', words: 'video/how-to.vtt', poster: 'img/how-to.webp?v=3', secs: 95, said: 'How to use Shelfie, 1 minute 35 seconds', parts: [
      [11.2, 'Put it on your iPhone', 'Open the link in Safari, tap Share (on newer iPhones it’s inside •••), then Add to Home Screen. Always open Shelfie from its icon.'],
      [28, 'Scan a figure', 'Tap the round button, take a photo and tap Find it. Tap the match, then add it. The first scan needs Wi‑Fi.'],
      [42.4, 'Use Sets instead', 'Open Sets, pick a series and tap the ones you own. Faded ones are still missing.'],
      [50.2, 'See what it’s worth', 'Collection adds up your shelf, using eBay asking prices as a guide.'],
      [55.6, 'Make your profile yours', 'Tap Edit profile for a picture, banner and shelf style. Hold a favorite and drag it to any spot.'],
      [65, 'Add friends', 'Ask whoever runs this Shelfie for an access code, then create your account. After that you can trade, plan gifts and see what friends find.'],
      [81, 'More to play with', 'Rooms, the photo booth and pets. The What’s new video shows them all.'],
    ],
  },
  new: {
    name: 'What’s new', file: 'video/whats-new.mp4?v=1', words: 'video/whats-new.vtt', poster: 'img/whats-new.webp?v=1', secs: 89, said: 'What’s new in Shelfie, 1 minute 29 seconds', parts: [
      [4.3, 'Decorate your room', 'Profile, then My room. Drag anything to move it. Tap it, then pull its corner or use the sliders to resize and tilt it.'],
      [19, 'Visit a friend’s room', 'If they let friends in, there’s a Visit room button on their profile.'],
      [22.4, 'Turn the lights off', 'At the top of your room. Your Smiski glow, and your Sonny Angels fall asleep.'],
      [30.7, 'Photo booth', 'Profile, then Photo booth. Put your figures in a photo, or take a strip of three or four.'],
      [48.3, 'Share card', 'Profile, then Share card. Make a picture of your room, favorites or a set, then share it or save it.'],
      [56.1, 'Pick a pet', 'On the home page. Any figure you own can move in, and it changes with the time of day and the season.'],
      [68.2, 'New shelf styles', 'Profile, then Edit profile. There are 12 new ones, and 10 more shelf colors for your room.'],
      [72.9, 'Easier scanning', 'The frame finds the figure by itself, and lookalikes are shown side by side.'],
      [79.2, 'Set progress', 'Every set has a bar that fills up as you find more.'],
    ],
  },
};
// Raise this with each new "What's new" video, and everyone is offered it once.
export const NEWS = 1;
// No <track> in here: with one, iPhones on iOS 27 refuse to play the video at all. The words are shown under it instead.
const video = ({ file, poster, secs: n, said }, hash) => `${tv(`<video class="how" playsinline preload="none" poster="${poster}" aria-label="${said}"><source src="${file}" type="video/mp4"></video>`, n)}<div data-novideo role="alert" hidden><p class="err">The video could not play here.</p><a class="btn wide" data-safari href="x-safari-https://${location.host}${location.pathname}#${hash}" hidden>Watch it in Safari</a><p class="soft small" data-why style="overflow-wrap:anywhere"></p></div><p class="soft small" data-getting role="status" style="text-align:center" hidden>Getting the video…</p>`;
const secs = (t) => t.split(':').reduce((a, n) => a * 60 + +n, 0);
export const cues = (vtt) => [...vtt.replace(/\r/g, '').matchAll(/([\d:.]+) --> ([\d:.]+).*\n([^]*?)(?=\n\n|\s*$)/g)].map((m) => [secs(m[1]), secs(m[2]), m[3].trim().replace(/\n/g, ' ')]);
const saved = {}; // a whole video, once it had to be downloaded
function wire(root, show, from) {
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
      if (!saved[show.file]) { const r = await fetch(show.file), b = await r.arrayBuffer(); note(`download: ${r.status}, ${b.byteLength} bytes`); if (!r.ok) throw new Error('not found'); saved[show.file] = URL.createObjectURL(new Blob([b], { type: 'video/mp4' })); }
      if (!v.isConnected) return;
      v.src = saved[show.file]; v.load(); go(at0);
    } catch (e) { note(`download: ${e.message}`); fail(); } finally { busy = false; wait.hidden = true; }
  };
  const go = (at) => { if (at) { if (v.readyState) v.currentTime = at; else v.addEventListener('loadedmetadata', () => { v.currentTime = at; }, { once: true }); } v.play().catch(() => {}); };
  v.querySelector('source').onerror = rescue; v.onerror = () => { at0 = v.currentTime || at0; rescue(); }; v.onplaying = () => { sorry.hidden = true; };
  // What the voice is saying.
  const words = root.querySelector('[data-words]'); let lines = null;
  const say = () => { words.textContent = lines?.find(([a, b]) => v.currentTime >= a && v.currentTime < b)?.[2] || ''; };
  v.addEventListener('play', () => { words.hidden = false; if (!lines) { lines = []; fetch(show.words).then((r) => (r.ok ? r.text() : '')).then((t) => { lines = cues(t); say(); }).catch(() => { lines = null; }); } });
  v.addEventListener('timeupdate', say); v.addEventListener('seeked', say);
  // Starting has to happen right inside the tap, or iPhones refuse to play sound.
  const play = (at) => { if (at != null) at0 = at; if (busy) return; box.hidden = false; if (v.networkState === 3 || v.error) { why.length = 0; v.removeAttribute('src'); v.load(); } go(at); };
  const tele = control(box, play);
  root.querySelectorAll('[data-at]').forEach((b) => { b.onclick = () => { play(+b.dataset.at); v.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' }); }; });
  const start = root.querySelector('[data-watch]'); if (start) { start.onclick = () => play(from); v.addEventListener('play', () => { start.hidden = true; }); }
}
export function page(view, id) {
  const now = id === 'new' ? 'new' : 'how', show = SHOWS[now];
  view.innerHTML = `<a class="back" href="#settings">‹ Settings</a><h1>How to</h1><div class="seg" role="group" aria-label="Video">${Object.entries(SHOWS).map(([k, v]) => `<button type="button" data-show="${k}" aria-pressed="${k === now}">${v.name}</button>`).join('')}</div>${video(show, now === 'new' ? 'help/new' : 'help')}<p class="soft">Watch it all, or tap a part to jump to it.</p><div class="steps">${show.parts.map(([at, t, text]) => `<button type="button" data-at="${at}"><b>${t}</b><i>${clock(at)}</i><small>${text}</small></button>`).join('')}</div>`;
  wire(view, show);
  view.querySelectorAll('[data-show]').forEach((b) => { b.onclick = () => { if (b.dataset.show === now) return; history.replaceState(null, '', b.dataset.show === 'new' ? '#help/new' : '#help'); page(view, b.dataset.show); view.querySelector(`[data-show=${b.dataset.show}]`).focus({ preventScroll: true }); }; });
}
const offer = (panel, sheet, show, title, text, hash, yes, no) => { panel(title, `<p>${text}</p>${video(show, hash)}<div class="save"><button type="button" class="btn wide" data-watch>${yes}</button><button type="button" class="btn alt wide" data-close style="margin-top:8px">${no}</button></div><p class="soft small" style="text-align:center;margin:4px 0 0">It’s always in Settings, under How to.</p>`); wire(sheet, show); };
export const welcome = (panel, sheet) => offer(panel, sheet, SHOWS.how, 'New to Shelfie?', 'Watch this quick tutorial. It’s a minute and a half.', 'help', 'Watch the tutorial', 'Skip');
export const news = (panel, sheet) => offer(panel, sheet, SHOWS.new, 'What’s new', 'Rooms, a photo booth, pets and more, in a minute and a half.', 'help/new', 'See what’s new', 'Not now');
