// Every friend feature, in the order they appear on a page. Each one can fill in any of these places:
//   page: the Friends page.  friend: someone's profile.  act: buttons at the top of it.  mine: my own profile.
//   set: a set's page.  sheet: an open figure.  wire, wireSheet: hook up the buttons.  sync: after each sync.
import * as compare from './compare.js';
import * as race from './race.js';
import * as note from './note.js';
import * as badge from './badge.js';
import * as trade from './trade.js';
import * as gift from './gift.js';
import * as unbox from './unbox.js';
import * as feed from './feed.js';

const all = [compare, race, note, badge, trade, gift, unbox, feed];
export const draw = (place, ...a) => all.map((f) => f[place]?.(...a) ?? '').join('');
export const wire = (root, p) => { for (const f of all) f.wire?.(root, p); };
export const wireSheet = (root, i) => { for (const f of all) f.wireSheet?.(root, i); };
export const sync = async () => { for (const f of all) await f.sync?.(); };
