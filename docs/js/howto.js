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
      [81, 'More to play with', 'Rooms, the photo booth and pets. The videos in Version history show them all.'],
    ],
  },
  new: {
    name: 'What’s new', file: 'video/whats-new-1-2.mp4?v=1', words: 'video/whats-new-1-2.vtt', poster: 'img/whats-new-1-2.webp?v=1', secs: 59, said: 'What’s new in Shelfie, 59 seconds', parts: [
      [4.8, 'Colors', 'Tap Customize on the home page. There are 18, or make your own, and each comes in Light, Dim and Dark.'],
      [10, 'Store mode', 'In Sets, tap I’m at the store and pick the set. You’ll see your chance of a new one, and if a box is worth it.'],
      [15.1, 'My pulls', 'Tap I bought one after you open a box. Every box is saved, and only you can see them.'],
      [20.3, 'Add several at once', 'Open a set, tap Add several at once, then tap every figure you have.'],
      [24.7, 'Search your collection', 'The search box in Collection looks through names, sets, tags and notes.'],
      [28.7, 'Tags', 'Tap + Tags in Collection. To put one on your profile, tap Show a tag as its own shelf under Favorites.'],
      [35.3, 'Most wanted', 'Open a figure on your wishlist and mark it. You can pick up to five, and friends see them first.'],
      [39.7, 'Price watch', 'Also on a wishlist figure. Type the price you want, and the home page tells you when it drops.'],
      [45.1, 'Biggest movers', 'In Collection, for this week or this month.'],
      [48.7, 'Sold or traded', 'Open a figure you own and tap Sold or traded. They’re all listed under Sold in Collection.'],
    ],
  },
  pets: {
    name: 'What came in 1.1', file: 'video/whats-new-1-1.mp4?v=1', words: 'video/whats-new-1-1.vtt', poster: 'img/whats-new-1-1.webp?v=1', secs: 57, said: 'What came in Shelfie 1.1, 57 seconds', parts: [
      [4.2, 'Snacks', 'Tap the cookie on the home page, then tap a snack or drag it to your pet. Every pet has a favorite.'],
      [11.3, 'Friendship', 'Saying hi and giving snacks bring you closer. There are 10 levels, and they never go down.'],
      [15.6, 'Clothes and badges', 'Tap your pet’s name on the home page, then Clothes. Badges unlock more to wear.'],
      [21.3, 'Places and toys', 'Under Place. New ones open up as you get closer.'],
      [25.5, 'Tricks', 'Your pet learns them as you get closer, and shows them when you tap it.'],
      [29.1, 'A best friend', 'Also under Place. A second figure moves in, and the two of them talk.'],
      [33.5, 'Hide and seek', 'Some days your pet hides on another tab. You can turn this off on its page.'],
      [38.8, 'Visits', 'Send your pet to a friend, or give theirs a snack. This needs an account, and it’s off until you turn it on.'],
      [48.2, 'Diary', 'Your best moments together, on your pet’s page.'],
    ],
  },
  first: {
    name: 'What came in 1.0', file: 'video/whats-new.mp4?v=1', words: 'video/whats-new.vtt', poster: 'img/whats-new.webp?v=1', secs: 89, said: 'What came in Shelfie 1.0, 1 minute 29 seconds', parts: [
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
// Every version, newest first. For a new one, add it at the top, add its video above and raise NEWS: everyone is then told about it once.
export const VERSIONS = [
  { name: '1.2', date: 'December 24, 2026', show: SHOWS.new, text: 'New colors, store mode, tags and more.', also: ['A starter pet for everyone', 'One tap to see only duplicates or figures up for trade', 'What your friends want, right in store mode', 'Trades that find the new figure with a photo', 'Sold figures you can put back with one tap', 'A home page that counts your whole shelf', 'Small fixes all over the app'] },
  { name: '1.1', date: 'December 23, 2026', show: SHOWS.pets, text: 'Pets can do a lot more now.', also: ['Nine new badges', 'A picture of your pet that stays in view while you dress it', 'Smaller price histories that match on all your devices', 'Scans keep going if one photo fails', 'Less battery use on the home page', 'Small fixes all over the app'] },
  { name: '1.0', date: 'December 23, 2026', show: SHOWS.first, text: 'Rooms, a photo booth, pets and more.', also: ['A guestbook on every profile', 'Gift swaps, where friends draw names', 'A figure of the day to vote on', 'Sets you can finish together with a friend', 'Favorites you can drag to any spot', 'Save to Photos for your pictures', 'An updated tutorial, under How to'] },
  { name: '0.9', date: 'December 22, 2026', text: 'Accounts, friends and a better scanner.', also: ['Profiles with a picture, banner and favorites', 'Friends, trades and gift plans', 'A Feed with photos, polls and comments', 'Shared shelves', 'Badges, birthday reminders and taste match', 'More accurate scans, and sharper figure pictures', 'Automatic price estimates from eBay', 'Dark mode, and pull down to refresh'] },
  { name: '0.5', date: 'December 21, 2026', text: 'The very first Shelfie.', also: ['Your collection, with every Smiski and Sonny Angel set', 'Scanning a figure with a photo', 'What your shelf is worth, with a graph'] },
];
export const NEWS = 3;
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
// The version history: the newest version with its video, then the ones before it. An older version that has a video gets its own page.
export function versions(view, name) {
  const now = VERSIONS.find((v) => v.name === name && v.show) || VERSIONS[0], past = now !== VERSIONS[0], hash = past ? `versions/${now.name}` : 'versions';
  const list = (v) => `<ul>${v.also.map((s) => `<li>${s}</li>`).join('')}</ul>`, head = (v) => `<div class="ver"><h2>Version ${v.name}</h2><small>${v.date}</small></div>`;
  view.innerHTML = `<a class="back" href="#${past ? 'versions' : 'settings'}">‹ ${past ? 'Version history' : 'Settings'}</a><h1>${past ? `Version ${now.name}` : 'Version history'}</h1>${past ? '' : head(now)}${video(now.show, hash)}${steps(now.show)}<div class="note log"><h2>Also in ${now.name}</h2>${list(now)}</div>${past ? '' : VERSIONS.slice(1).map((v) => `<div class="note log">${head(v)}<p>${v.text}</p>${list(v)}${v.show ? `<a class="btn alt wide" href="#versions/${v.name}" style="margin-top:12px">Watch the ${v.name} video</a>` : ''}</div>`).join('')}`;
  wire(view, now.show);
}
const offer = (panel, sheet, show, title, text, hash, yes, no, where) => { panel(title, `<p>${text}</p>${video(show, hash)}<div class="save"><button type="button" class="btn wide" data-watch>${yes}</button><button type="button" class="btn alt wide" data-close style="margin-top:8px">${no}</button></div><p class="soft small" style="text-align:center;margin:4px 0 0">It’s always in Settings, under ${where}.</p>`); wire(sheet, show); };
export const welcome = (panel, sheet) => offer(panel, sheet, SHOWS.how, 'New to Shelfie?', 'Watch this quick tutorial. It’s a minute and a half.', 'help', 'Watch the tutorial', 'Skip', 'How to');
export const news = (panel, sheet) => offer(panel, sheet, SHOWS.new, `Shelfie ${VERSIONS[0].name} is here`, `${VERSIONS[0].text} Watch this video to see what’s new.`, 'versions', 'Watch what’s new', 'Not now', 'Version history');
