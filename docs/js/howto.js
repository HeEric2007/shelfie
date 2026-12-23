// Two videos: how to use Shelfie, and what's new in it. Each is offered once, and both stay in Settings: one under How to, the other in the version history.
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
// Every version, newest first. For a new one, add it at the top, update the video above and raise NEWS: everyone is then told about it once.
export const VERSIONS = [
  { name: '1.0', date: 'December 23, 2026', text: 'Rooms, a photo booth, pets and more.', also: ['A guestbook on every profile', 'Gift swaps, where friends draw names', 'A figure of the day to vote on', 'Sets you can finish together with a friend', 'Favorites you can drag to any spot', 'Save to Photos for your pictures', 'An updated tutorial, under How to'] },
  { name: '0.9', date: 'December 22, 2026', text: 'Accounts, friends and a better scanner.', also: ['Profiles with a picture, banner and favorites', 'Friends, trades and gift plans', 'A Feed with photos, polls and comments', 'Shared shelves', 'Badges, birthday reminders and taste match', 'More accurate scans, and sharper figure pictures', 'Automatic price estimates from eBay', 'Dark mode, and pull down to refresh'] },
  { name: '0.5', date: 'December 21, 2026', text: 'The very first Shelfie.', also: ['Your collection, with every Smiski and Sonny Angel set', 'Scanning a figure with a photo', 'What your shelf is worth, with a graph'] },
];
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
const steps = (show) => `<p class="soft">Watch it all, or tap a part to jump to it.</p><div class="steps">${show.parts.map(([at, t, text]) => `<button type="button" data-at="${at}"><b>${t}</b><i>${clock(at)}</i><small>${text}</small></button>`).join('')}</div>`;
export function page(view) {
  view.innerHTML = `<a class="back" href="#settings">‹ Settings</a><h1>How to</h1>${video(SHOWS.how, 'help')}${steps(SHOWS.how)}<a class="note group how-card" href="#versions" style="margin-top:20px"><span class="play" aria-hidden="true"></span><span><b>What’s new</b><small>See what’s in version ${VERSIONS[0].name}</small></span><i aria-hidden="true">›</i></a>`;
  wire(view, SHOWS.how);
}
// The version history: the newest version with its video, then the ones before it.
export function versions(view) {
  const [now, ...before] = VERSIONS, list = (v) => `<ul>${v.also.map((s) => `<li>${s}</li>`).join('')}</ul>`;
  view.innerHTML = `<a class="back" href="#settings">‹ Settings</a><h1>Version history</h1><div class="ver"><h2>Version ${now.name}</h2><small>${now.date}</small></div>${video(SHOWS.new, 'versions')}${steps(SHOWS.new)}<div class="note log"><h2>Also in ${now.name}</h2>${list(now)}</div>${before.map((v) => `<div class="note log"><div class="ver"><h2>Version ${v.name}</h2><small>${v.date}</small></div><p>${v.text}</p>${list(v)}</div>`).join('')}`;
  wire(view, SHOWS.new);
}
const offer = (panel, sheet, show, title, text, hash, yes, no, where) => { panel(title, `<p>${text}</p>${video(show, hash)}<div class="save"><button type="button" class="btn wide" data-watch>${yes}</button><button type="button" class="btn alt wide" data-close style="margin-top:8px">${no}</button></div><p class="soft small" style="text-align:center;margin:4px 0 0">It’s always in Settings, under ${where}.</p>`); wire(sheet, show); };
export const welcome = (panel, sheet) => offer(panel, sheet, SHOWS.how, 'New to Shelfie?', 'Watch this quick tutorial. It’s a minute and a half.', 'help', 'Watch the tutorial', 'Skip', 'How to');
export const news = (panel, sheet) => offer(panel, sheet, SHOWS.new, `Shelfie ${VERSIONS[0].name} is here`, `${VERSIONS[0].text} Watch this video to see what’s new.`, 'versions', 'Watch what’s new', 'Not now', 'Version history');
