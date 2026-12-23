// A list of every set to choose one from, with a search. Sets you have started come first.
import { app, on } from './core.js';

export function pickSet(title, note, done) {
  const n = (s) => s.figs.filter((f) => app.owned(f.id)).length, all = app.catalog.map((s) => ({ s, n: n(s) })).sort((a, b) => (b.n > 0 && b.n < b.s.figs.length) - (a.n > 0 && a.n < a.s.figs.length));
  app.panel(title, `${note ? `<p class="soft">${note}</p>` : ''}<label>Find a set<input type="search" id="setq" placeholder="marine, bed series…" autocomplete="off"></label><div id="setl"></div><div style="height:26px"></div>`);
  const q = document.querySelector('#setq'), box = document.querySelector('#setl');
  const draw = () => {
    const w = q.value.toLowerCase().trim().split(/\s+/).filter(Boolean), l = all.filter(({ s }) => w.every((x) => `${s.name} ${s.brand === 'smiski' ? 'smiski' : 'sonny angel'}`.toLowerCase().includes(x)));
    box.innerHTML = l.length ? `<div class="setgrid">${l.slice(0, 40).map(({ s, n: have }) => `<button type="button" class="series" data-takeset="${s.id}"><span class="setpic">${s.pic ? `<img src="${app.setPic(s)}" alt="" loading="lazy" decoding="async">` : ''}</span><b>${app.esc(s.name)}</b><small>You have ${have} of ${s.figs.length}</small></button>`).join('')}</div>${l.length > 40 ? '<p class="soft small">Search to see more.</p>' : ''}` : '<p class="soft">No set by that name.</p>';
    on(box, '[data-takeset]', (b, d) => done(app.setOf(d.takeset)));
  };
  q.oninput = draw; draw();
}
