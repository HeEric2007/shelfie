// The tutorial: a one-time offer for new people, and the How to page in Settings.
const PARTS = [
  [11.3, 'Put it on your iPhone', 'Open the link in Safari, tap Share (on newer iPhones it’s inside •••), then Add to Home Screen. Always open Shelfie from its icon.'],
  [28.2, 'Scan a figure', 'Tap the round button, take a photo and tap Find it. Tap the match, then add it. The first scan needs Wi‑Fi.'],
  [41.7, 'Use Sets instead', 'Open Sets, pick a series and tap the ones you own. Faded ones are still missing.'],
  [49.4, 'See what it’s worth', 'Collection adds up your shelf, using eBay asking prices as a guide.'],
  [54.9, 'Make your profile yours', 'Tap Edit profile for a picture, banner and shelf style. Hold a favorite and drag it to move it.'],
  [64.6, 'Add friends', 'Ask whoever runs this Shelfie for an access code, then create your account. After that you can trade, plan gifts and see what friends find.'],
];
const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const FILE = 'video/how-to.mp4?v=2';
const video = `<video class="how" controls playsinline preload="none" poster="img/how-to.webp" aria-label="How to use Shelfie, 1 minute 29 seconds"><source src="${FILE}" type="video/mp4"><track kind="captions" srclang="en" label="English" src="video/how-to.vtt"></video><p class="err" data-novideo role="alert" hidden>The video could not load. Check your connection, then tap play again.</p><p class="soft small" data-getting role="status" style="text-align:center" hidden>Getting the video…</p>`;
let saved = ''; // the whole video, once it had to be downloaded
function wire(root, from) {
  const v = root.querySelector('video'), sorry = root.querySelector('[data-novideo]'), wait = root.querySelector('[data-getting]');
  let at0 = 0, busy = false;
  // Some iPhones refuse to stream a video inside a Home Screen app. Then the whole file is downloaded and played from memory.
  const rescue = async () => {
    if (busy) return;
    if (v.src) { sorry.hidden = false; return; }
    busy = true; wait.hidden = false; sorry.hidden = true;
    try {
      if (!saved) { const r = await fetch(FILE); if (!r.ok) throw new Error('no video'); saved = URL.createObjectURL(new Blob([await r.arrayBuffer()], { type: 'video/mp4' })); }
      if (!v.isConnected) return;
      v.src = saved; v.load(); go(at0);
    } catch { sorry.hidden = false; } finally { busy = false; wait.hidden = true; }
  };
  const go = (at) => { if (at) { if (v.readyState) v.currentTime = at; else v.addEventListener('loadedmetadata', () => { v.currentTime = at; }, { once: true }); } v.play().catch(() => {}); };
  v.querySelector('source').onerror = rescue; v.onerror = () => { at0 = v.currentTime || at0; rescue(); }; v.onplaying = () => { sorry.hidden = true; };
  // Starting has to happen right inside the tap, or iPhones refuse to play sound.
  const play = (at) => { if (at != null) at0 = at; if (busy) return; if (v.networkState === 3 || v.error) { v.removeAttribute('src'); v.load(); } go(at); };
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
