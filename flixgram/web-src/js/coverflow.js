// ZAP home: a shelf of upright posters flipped through like albums. The poster in focus stands flat in the
// middle; the rest lean back on both sides in 3D. Left/right flips (RTL: left = next), up/down changes shelf:
// the old shelf lifts away and the new one is dealt in from below, poster by poster.
// Only transform and opacity animate, and only a window of posters around the centre exists in the page.
import { h } from './util.js';
import { displayTitle } from './media.js';
import { pictureInto, progress, seenMark } from './components.js';
import { hover } from './prefetch.js';
import { focus } from './focus.js';
import { metaLine } from './nfhome.js';

const TONES = [['#3B2A22', '#8C6A55'], ['#5E3B33', '#C49A82'], ['#2F3A36', '#7E8E83'], ['#4B4A2E', '#A39E73'], ['#2C3440', '#8593A3'],
  ['#6B3A2C', '#B98A70'], ['#43303A', '#9E7F8D'], ['#24403F', '#7FA39C'], ['#1E1714', '#6B5D55'], ['#7A5048', '#D2AE9F']];
const isTizen = () => document.documentElement.classList.contains('tizen');

function toneOf(s) {
  let n = 0;
  for (let i = 0; i < s.length; i++) n = (n * 31 + s.charCodeAt(i)) | 0;
  return TONES[Math.abs(n) % TONES.length];
}

// position of a poster d places away from the centre (rem: 1rem = 10 design px)
function slot(d, k) {
  if (!d) return 'perspective(160rem) translate3d(0,0,0)';
  const a = Math.abs(d), s = d > 0 ? 1 : -1;
  k = k || 1;
  // perspective() inside the transform: every poster shares the same origin, so this is one shared vanishing point,
  // and it works on Samsung's browser too, which ignores perspective set on the parent
  return `perspective(160rem) translate3d(${(-s * (29 + (a - 1) * 11.5) * k).toFixed(2)}rem,0,${(-28 * k).toFixed(2)}rem) rotateY(${s * 62}deg) scale(0.9)`;
}

const anim = (el, frames, o) => (el.animate ? el.animate(frames, o) : null);

function resumeLeft(item) {
  const p = progress.get(item.key);
  if (!p || !p.dur || p.pos < 20) return '';
  return 'נשארו ' + Math.max(1, Math.round((p.dur - p.pos) / 60)) + ' דק׳';
}

function poster(item, episodes) {
  const t = displayTitle(item);
  const epNo = episodes && item._t && item._t.episode;
  const tone = toneOf(t.main || item.key);
  const art = h('div.cf-art', { style: { background: `linear-gradient(170deg,${tone[0]},${tone[1]})` } });
  pictureInto(art, item, false);
  const kids = [art, h('div.cf-shade')];
  if (epNo) kids.push(h('div.cf-num', null, h('small', { text: 'פרק' }), h('b', { text: String(epNo) })));
  else if (episodes && t.sub) kids.push(h('div.cf-ep', { text: t.sub, dir: 'auto' }));
  kids.push(h('div.cf-name', { text: t.main, dir: 'auto' }));
  seenMark(item).forEach((m) => art.appendChild(m));
  const el = h('div.cf-p', { data: { key: item.key } }, ...kids);
  el._item = item;
  return el;
}

/**
 * shelves: [{ id, title, items, episodes, onMore }]
 * opts: { onOpen(item, list, posterEl), memory: { shelf, keys: {} }, enter: bool }
 */
export function coverflow(shelves, opts) {
  const K = opts.small ? 0.8 : 1;
  const WIN = isTizen() ? 3 : (opts.small ? 5 : 6);
  const mem = opts.memory || { keys: {} };
  let si = Math.max(0, shelves.findIndex((s) => s.id === mem.shelf));
  const pos = shelves.map((s) => Math.max(0, s.items.findIndex((i) => i.key === mem.keys[s.id])));
  let els = new Map();
  let lastInfo = null;
  let lastDir = 0;

  const labels = h('div.cf-labels');
  shelves.forEach((s, i) => {
    const l = h('span.cf-label', { text: s.title });
    l.onclick = () => { focus(stage); switchShelf(i); };
    labels.appendChild(l);
  });
  const strip = h('div.cf-shelves', null, labels);
  let track = h('div.cf-track');
  const stage = h('div.cf-stage.fx.is-default', null, track);
  const title = h('h1.cf-title');
  const meta = h('div.cf-meta');
  const extra = h('div.cf-extra');
  const info = h('div.cf-info', null, title, meta, extra);
  const dots = h('div.cf-dots');
  shelves.forEach(() => dots.appendChild(h('i')));
  const glowA = h('div.cf-glow'), glowB = h('div.cf-glow');
  let glowFlip = false;
  const root = h('section.cf' + (opts.small ? '.cf-sm' : ''), { data: { row: 'cf' } }, glowA, glowB, strip, stage, info, dots);

  function cur() { return shelves[si].items[pos[si]]; }

  function remember() {
    mem.shelf = shelves[si].id;
    const it = cur();
    if (it) mem.keys[shelves[si].id] = it.key;
  }

  function showInfo() {
    const item = cur();
    if (!item || item === lastInfo) return;
    lastInfo = item;
    const t = displayTitle(item);
    title.textContent = t.main;
    title.classList.toggle('long', t.main.length > 26);
    meta.textContent = metaLine(item).join('   |   ');
    const left = resumeLeft(item);
    extra.textContent = left ? left + ', OK להמשך' : 'OK לצפייה';
    const dx = lastDir * 3;
    [title, meta, extra].forEach((e, n) => anim(e, [{ opacity: 0, transform: `translate3d(${dx}rem,0,0)` }, { opacity: 1, transform: 'none' }],
      { duration: 320, delay: n * 55, easing: 'cubic-bezier(.22,.8,.2,1)', fill: 'backwards' }));
    const tone = toneOf(t.main || item.key);
    const g1 = glowFlip ? glowA : glowB, g2 = glowFlip ? glowB : glowA;
    g1.style.background = `radial-gradient(closest-side, ${tone[1]}, rgba(235,224,213,0))`;
    g1.classList.add('on'); g2.classList.remove('on');
    glowFlip = !glowFlip;
    if (stage.classList.contains('is-focus')) hover(item);
  }

  function place() {
    const S = shelves[si], c = pos[si];
    els.forEach((el, i) => { if (Math.abs(i - c) > WIN + 1) { el.remove(); els.delete(i); } });
    for (let i = Math.max(0, c - WIN - 1); i <= Math.min(S.items.length - 1, c + WIN + 1); i++) {
      if (els.has(i)) continue;
      const el = poster(S.items[i], S.episodes);
      el.classList.add('fresh');
      el.onclick = () => { focus(stage); if (el._i === pos[si]) open(); else { pos[si] = el._i; place(); } };
      el._i = i;
      el.style.transform = slot(i - c, K);
      track.appendChild(el);
      els.set(i, el);
    }
    els.forEach((el, i) => {
      const d = i - c;
      el.style.transform = slot(d, K);
      el.style.zIndex = 50 - Math.abs(d);
      el.style.opacity = Math.abs(d) > WIN ? 0 : Math.abs(d) === WIN ? 0.55 : 1;
      el.classList.toggle('c', d === 0);
    });
    requestAnimationFrame(() => els.forEach((el) => el.classList.remove('fresh')));
    Array.prototype.forEach.call(labels.children, (l, i) => l.classList.toggle('on', i === si));
    Array.prototype.forEach.call(dots.children, (d, i) => d.classList.toggle('on', i === si));
    const lab = labels.children[si];
    if (lab) labels.style.transform = `translate3d(${strip.clientWidth / 2 - (lab.offsetLeft + lab.offsetWidth / 2)}px,0,0)`;
    remember();
    showInfo();
    if (S.onMore && c >= S.items.length - 5 && !S._asking) { S._asking = true; S.onMore(); }
  }

  function go(delta) {
    const n = shelves[si].items.length;
    const next = Math.min(n - 1, Math.max(0, pos[si] + delta));
    if (next === pos[si]) {
      // at the end: a small nudge instead of nothing
      const c = els.get(pos[si]);
      if (c) anim(c, [{ transform: slot(0) }, { transform: `perspective(160rem) translate3d(${-delta * 1.6}rem,0,0)` }, { transform: slot(0) }], { duration: 260, easing: 'ease-out' });
      return;
    }
    pos[si] = next;
    lastDir = delta;
    place();
    const c = els.get(next);
    if (c) anim(c.firstChild, [{ transform: 'scale(1)' }, { transform: 'scale(1.045)', offset: 0.45 }, { transform: 'scale(1)' }], { duration: 420, easing: 'ease-out' });
  }

  function deal(dir) {
    els.forEach((el, i) => {
      const d = i - pos[si];
      if (Math.abs(d) > WIN) return;
      anim(el, [{ transform: `perspective(160rem) translate3d(0,${dir * 16}rem,-50rem) scale(0.7)`, opacity: 0 }, { transform: slot(d, K), opacity: 1 }],
        { duration: 480, delay: (dir ? 110 : 0) + Math.abs(d) * 45, easing: 'cubic-bezier(.22,.8,.2,1)', fill: 'backwards' });
    });
  }

  function switchShelf(n, dir) {
    if (n === si || n < 0 || n >= shelves.length) return;
    dir = dir || (n > si ? 1 : -1);
    const old = track;
    const a = anim(old, [{ transform: 'none', opacity: 1 }, { transform: `translate3d(0,${-dir * 12}rem,0) scale(0.94)`, opacity: 0 }], { duration: 260, easing: 'ease-in', fill: 'forwards' });
    if (a) a.onfinish = () => old.remove(); else old.remove();
    track = h('div.cf-track');
    stage.appendChild(track);
    els = new Map();
    si = n;
    lastInfo = null;
    lastDir = 0;
    place();
    deal(dir);
  }

  function open() {
    const item = cur();
    if (!item) return;
    remember();
    opts.onOpen(item, shelves[si].items, els.get(pos[si]));
  }

  stage._onkey = (dir) => {
    if (dir === 'left') { go(1); return true; }
    if (dir === 'right') {
      if (pos[si] === 0 && opts.leaveRight) return false;   // the first poster: right goes on to the chat list
      go(-1); return true;
    }
    if (dir === 'down') { switchShelf(si + 1, 1); return true; }
    if (dir === 'up') {
      if (si > 0) { switchShelf(si - 1, -1); return true; }
      // the top shelf: up reaches the menu (or whatever sits above)
      if (opts.onTop) return opts.onTop();
      return false;
    }
    return false;
  };
  stage._onselect = open;
  stage._onfocus = () => { const it = cur(); if (it) hover(it); };

  root._appendTo = (id, items) => {
    const i = shelves.findIndex((s) => s.id === id);
    if (i < 0) return;
    const S = shelves[i];
    S._asking = false;
    const have = new Set(S.items.map((x) => x.key));
    items.forEach((it) => { if (!have.has(it.key)) S.items.push(it); });
    if (i === si) place();
  };
  root._posterFor = (key) => {
    let found = null;
    els.forEach((el) => { if (el._item && el._item.key === key) found = el; });
    return found;
  };
  root._start = () => { place(); if (opts.enter) deal(0); };
  return root;
}

// ------------------------------------------------------------------ the poster opens into the film

let zoomFrom = null;

function zoomLayer(src) {
  const z = h('div.cf-zoom');
  const art = src.querySelector('.cf-art').cloneNode(true);
  art.querySelectorAll('.prog, .seen-badge').forEach((x) => x.remove());
  z.appendChild(art);
  document.body.appendChild(z);
  return z;
}

/** Grow the centre poster to fill the screen while the player opens under it. */
export function zoomOpen(posterEl) {
  zoomFrom = posterEl || null;
  if (!posterEl || !posterEl.isConnected || !document.body.animate) return;
  const r = posterEl.getBoundingClientRect();
  const z = zoomLayer(posterEl);
  const W = window.innerWidth, H = window.innerHeight;
  z.style.width = r.width + 'px'; z.style.height = r.height + 'px';
  const from = `translate3d(${r.left}px,${r.top}px,0) scale(1,1)`;
  const to = `translate3d(0,0,0) scale(${W / r.width},${H / r.height})`;
  const a = z.animate([{ transform: from, opacity: 1 }, { transform: to, opacity: 1, offset: 0.72 }, { transform: to, opacity: 0 }],
    { duration: 620, easing: 'cubic-bezier(.22,.8,.2,1)', fill: 'forwards' });
  a.onfinish = () => z.remove();
}

/** When the film closes, it shrinks back into its poster. */
window.addEventListener('nova:playerclosed', () => {
  const el = zoomFrom;
  zoomFrom = null;
  if (!el || !el.isConnected || !document.body.animate) return;
  requestAnimationFrame(() => {
    const r = el.getBoundingClientRect();
    if (!r.width) return;
    const z = zoomLayer(el);
    const W = window.innerWidth, H = window.innerHeight;
    z.style.width = r.width + 'px'; z.style.height = r.height + 'px';
    const full = `translate3d(0,0,0) scale(${W / r.width},${H / r.height})`;
    const a = z.animate([{ transform: full, opacity: 0 }, { transform: full, opacity: 1, offset: 0.18 }, { transform: `translate3d(${r.left}px,${r.top}px,0) scale(1,1)`, opacity: 1 }],
      { duration: 540, easing: 'cubic-bezier(.22,.8,.2,1)' });
    a.onfinish = () => z.remove();
  });
});
