// One place for everything that makes the app look like yours: its colors first, then the way to the pet, the room and the profile.
import { app } from './friends/core.js';

const look = globalThis.look, sheet = document.querySelector('#sheet');
const dot = (o) => { const p = look.palette(o); return `<i class="dye" style="background:linear-gradient(135deg,${p.edge} 50%,${look.clean(o).m === 'light' ? p.hi : p.glow} 50%)"><i style="background:${p.cherry}"></i></i>`; };
const icon = (d) => `<span class="ic" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="${d}"/></svg></span>`;
const MORE = [
  ['#pet/wear', 'Your pet', 'Clothes, a home, toys and tricks', 'M12 20c-3.300 0-5.500-1.500-5.500-3.700 0-2.600 2.700-5 5.500-5s5.500 2.400 5.500 5c0 2.200-2.200 3.700-5.500 3.700zM5.200 11.500v-1M9.400 7V5.800M14.600 7V5.800M18.800 11.500v-1'],
  ['#room', 'Your room', 'Wallpaper, floor, lights and things to put in it', 'M4 20V9l8-5 8 5v11zM4 15h16M10 20v-5'],
  ['profile', 'Your profile', 'Picture, banner and shelf style', 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM5 20c.500-4 3.500-6 7-6s6.500 2 7 6'],
];
const slide = (k, name, max, step, track) => `<label>${name}<input type="range" class="hue" data-tune="${k}" min="0" max="${max}" step="${step}" value="${look.now[k]}" style="--track:${track}"></label>`;
const rainbow = `linear-gradient(90deg,${Array.from({ length: 13 }, (_, i) => look.palette({ t: 'own', m: 'dark', h: 0, c: 0, a: i * 30 }).cherry).join()})`;

export function open(repaint) {
  app.panel('Customize', `<div class="seg" role="group" aria-label="Brightness">${Object.entries(look.MODES).map(([k, t]) => `<button type="button" data-mode="${k}">${t}</button>`).join('')}</div>
    <h2>Colors</h2><div class="dyes">${Object.entries(look.THEMES).map(([k, [name]]) => `<button type="button" data-dye="${k}"><span></span><b>${name}</b></button>`).join('')}<button type="button" data-dye="own"><span></span><b>Make your own</b></button></div>
    <div id="mix" hidden>${slide('h', 'Background', 360, 1, rainbow)}${slide('c', 'Background strength', 1.5, 0.05, 'linear-gradient(90deg,#8a8a8a,var(--cherry))')}${slide('a', 'Buttons', 360, 1, rainbow)}</div>
    <h2>More to make yours</h2><div class="more2">${MORE.map(([to, name, what, d]) => `<button type="button" class="note group" data-to="${to}">${icon(d)}<span><b>${name}</b><small>${what}</small></span><i aria-hidden="true">›</i></button>`).join('')}</div>`);
  const all = (s) => sheet.querySelectorAll(s), mix = sheet.querySelector('#mix'), was = look.now, started = look.first;
  const draw = () => {
    const { t, m } = look.now; all('[data-mode]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.mode === m));
    all('[data-dye]').forEach((b) => { b.setAttribute('aria-pressed', b.dataset.dye === t); b.firstElementChild.innerHTML = dot({ ...look.now, t: b.dataset.dye }); }); mix.hidden = t !== 'own';
  };
  const put = (o) => { repaint(look.set(o)); draw(); };
  all('[data-mode]').forEach((b) => { b.onclick = () => put({ m: b.dataset.mode }); });
  all('[data-dye]').forEach((b) => { b.onclick = () => { const mine = b.dataset.dye === 'own' && look.now.t !== 'own'; put({ t: b.dataset.dye }); if (mine) mix.scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' }); }; });
  all('[data-tune]').forEach((r) => { r.oninput = () => put({ [r.dataset.tune]: Number(r.value) }); });
  all('[data-to]').forEach((b) => { b.onclick = () => { app.close(); if (b.dataset.to !== 'profile') { location.hash = b.dataset.to; return; } const edit = () => setTimeout(app.editProfile); if (location.hash === '#profile') edit(); else { addEventListener('hashchange', edit, { once: true }); location.hash = '#profile'; } }; }); // a new page closes the sheet first
  // iPhones read the color behind the clock once, when the app opens. So after a change, the Home Screen app quietly opens again.
  sheet.addEventListener('close', () => {
    if (JSON.stringify(was) === JSON.stringify(look.now) || !navigator.standalone || look.palette(look.now).edge === started) return;
    setTimeout(() => { if (sheet.open) return; try { sessionStorage.setItem('updated', '1'); } catch { /* the opening animation plays */ } location.reload(); }, 60);
  }, { once: true });
  draw();
}
