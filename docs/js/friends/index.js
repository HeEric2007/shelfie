// Every friend feature, in the order they appear on a page. Each one can fill in any of these places:
//   page: the Friends page.  friend: someone's profile.  act: buttons at the top of it.  mine: my own profile.
//   sheet: an open figure.  wire, wireSheet: hook up the buttons.  sync: after each sync.  news: how many things to show a dot for.
import * as birthday from './birthday.js';
import * as taste from './taste.js';
import * as group from './group.js';
import * as room from './room.js';
import * as compare from './compare.js';
import * as wall from './wall.js';
import * as note from './note.js';
import * as badge from './badge.js';
import * as trade from './trade.js';
import * as gift from './gift.js';
import * as feed from './feed.js';
import * as myroom from '../room/room.js';
import * as sharing from '../room/share.js';
import * as talk from './talk.js';
import * as swap from './swap.js';
import * as pets from '../pet/visit.js';
import { S, telling } from './core.js';

// A friend's room is one button on their profile. My own has a page of its own.
const visits = { act: myroom.act, wire: myroom.wire, sync: () => myroom.sync() };
const all = [birthday, taste, wall, pets, room, swap, group, compare, visits, note, trade, badge, gift, feed];
export const draw = (place, ...a) => all.map((f) => f[place]?.(...a) ?? '').join('');
export const news = () => all.reduce((n, f) => n + (f.news?.() || 0), 0);
export const groupPage = group.full;
// A shared shelf, or a gift swap when the address says so.
const swapOf = (id) => id.startsWith('swap-') && id.slice(5);
// Opening one again shows what is already here, then looks for anything new right away.
export const roomPage = (el, id, stay) => { const again = !swapOf(id) && stay !== true && room.known(id); if (swapOf(id)) swap.full(el, swapOf(id)); else room.full(el, id); if (again) room.watch(id).catch(() => {}); };
export const watchRoom = (id) => (swapOf(id) ? swap.watch(swapOf(id)) : room.watch(id));
export const leaveRooms = async () => { await room.leaveAll(); await swap.leaveAll(); };
export const reset = () => { for (const f of [room, feed, talk, swap, wall, pets, myroom, sharing]) f.reset(); };
export const feedPage = feed.full;
export const feedNew = feed.unread;
export const feedRead = feed.read;
export const watchFeed = feed.watch;
export const gotWish = feed.gotWish;
export const changed = feed.changed;
export const talkTraces = async (who) => [...await talk.traces(who), ...await wall.traces(who), ...await pets.traces(who)];
export const guestNew = wall.unread;
export async function start() { await feed.start(); await swap.start(); telling(feed.tell); }
export const double = trade.double;
export const wire = (root, p) => { for (const f of all) f.wire?.(root, p); };
export const wireSheet = (root, i) => { for (const f of all) f.wireSheet?.(root, i); };
export const sync = async () => { for (const f of all) await f.sync?.(); if (S.loadedAt) await feed.earned(badge.names()); };
