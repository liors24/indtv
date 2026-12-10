// The official picture of a series, used for every episode and season of it (never a frame of an episode).
// 1) TVmaze (free, no key): the show's poster for cards and its background art for wide banners.
// 2) Otherwise the Telegram channel's own photo, which channels of a series usually set to its poster.
// Results are kept on the device, so each series is looked up once.
import { store } from './util.js';
import { chats } from './state.js';
import { thumbUrl } from './td.js';
import { isEpisode } from './episodes.js';
import { displayTitle } from './media.js';

const KEY = 'seriesArt';
const WEEK = 7 * 864e5;
let cache = store.get(KEY, {}) || {};
const waiting = {};
const queue = [];
let busy = false;

function norm(s) {
  return String(s || '').toLowerCase().replace(/[\s\-_.:,'"״׳()[\]!?]+/g, ' ').trim();
}

// "HaPijamot.S08E13.1080p.mkv" -> "HaPijamot"
function latinName(item) {
  const n = String(item.name || '');
  const m = /^(.+?)[ ._-]+(s\d{1,2}[ ._-]?e\d{1,3}|season|\d{1,2}x\d{1,3})/i.exec(n);
  const base = (m ? m[1] : '').replace(/[._]+/g, ' ').trim();
  return /[a-z]/i.test(base) ? base : '';
}

function seriesKey(item) {
  const t = displayTitle(item);
  return norm(t.main) || norm(latinName(item));
}

function channelArt(item) {
  const c = chats.get(item.chatId);
  const p = c && c.photo && (c.photo.big || c.photo.small);
  if (!p) return null;
  const u = thumbUrl(p.id);
  return { poster: u, banner: u, from: 'channel' };
}

function getJson(url) {
  return fetch(url, { credentials: 'omit' }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
}

function close(a, b) {
  a = norm(a); b = norm(b);
  return !!a && !!b && (a === b || a.indexOf(b) === 0 || b.indexOf(a) === 0);
}

async function lookup(names) {
  for (const q of names) {
    if (!q) continue;
    const show = await getJson('https://api.tvmaze.com/singlesearch/shows?q=' + encodeURIComponent(q));
    if (!show || !show.id || !close(show.name, q)) continue;
    const poster = show.image && (show.image.original || show.image.medium);
    let banner = '';
    const imgs = await getJson('https://api.tvmaze.com/shows/' + show.id + '/images');
    if (imgs && imgs.length) {
      const bg = imgs.filter((x) => x.type === 'background').sort((a, b) => (b.main ? 1 : 0) - (a.main ? 1 : 0))[0];
      if (bg && bg.resolutions && bg.resolutions.original) banner = bg.resolutions.original.url;
    }
    if (poster || banner) return { poster: poster || banner, banner: banner || poster, from: 'tvmaze' };
  }
  return null;
}

function pump() {
  if (busy || !queue.length) return;
  busy = true;
  const job = queue.shift();
  lookup(job.names).then((found) => {
    cache[job.key] = found ? Object.assign({ at: Date.now() }, found) : { none: true, at: Date.now() };
    store.set(KEY, cache);
    const cbs = waiting[job.key] || [];
    delete waiting[job.key];
    cbs.forEach((f) => f());
    // TVmaze allows 20 calls in 10 seconds; stay well under
    setTimeout(() => { busy = false; pump(); }, 700);
  });
}

/**
 * Calls fn({poster, banner}) with the series' official picture, or fn(null) when the item is not an
 * episode (films and clips keep their own picture). Calls back right away when the picture is known.
 */
export function seriesArt(item, fn) {
  if (!item || item.kind !== 'video' || !isEpisode(item)) { fn(null); return; }
  const key = seriesKey(item);
  if (!key) { fn(channelArt(item)); return; }
  const done = () => {
    const c = cache[key];
    fn(c && !c.none ? c : channelArt(item));
  };
  const c = cache[key];
  if (c && (!c.none || Date.now() - c.at < WEEK)) { done(); return; }
  // until the lookup answers, the channel's photo stands in (never a frame of the episode)
  const stand = channelArt(item);
  if (stand) fn(stand);
  const again = stand ? () => { const n = cache[key]; if (n && !n.none) fn(n); } : done;
  if (waiting[key]) { waiting[key].push(again); return; }
  waiting[key] = [again];
  const t = displayTitle(item);
  queue.push({ key, names: [latinName(item), t.main].filter((x, i, a) => x && a.indexOf(x) === i) });
  pump();
}

/** fn(url) with the picture to show for item: the series' official one for episodes, else its own. */
export function pictureUrl(item, wide, fn) {
  seriesArt(item, (a) => {
    if (a) fn(wide ? a.banner : a.poster);
    else fn(item.thumb ? thumbUrl(item.thumb) : item.mini || '');
  });
}
