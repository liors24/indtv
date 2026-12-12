// Instant start: when the user rests on a video for a moment, quietly fetch its first few MB.
// Only one video is warmed at a time; the previous one is cancelled and deleted, so nothing piles up.
import * as td from './td.js';
import { store } from './util.js';

let timer = 0;
let warm = 0;        // file id currently warmed
let protectId = 0;   // file id now playing (never delete under the player)
const BYTES = 6 * 1024 * 1024;

// where playback of this item will start, as a fraction of the file (0 = the beginning)
function startFrac(item) {
  const p = (store.get('progress', {}) || {})[item.key];
  return p && p.dur > 0 && p.pos > 20 ? Math.max(0, p.pos - 3) / p.dur : 0;
}

function drop(id) {
  if (!id || id === protectId) return;
  td.fire({ '@type': 'cancelDownloadFile', file_id: id, only_if_pending: false });
  td.fire({ '@type': 'deleteFile', file_id: id });
}

export function hover(item) {
  clearTimeout(timer);
  if (!item || item.kind !== 'video' || !item.fileId) return;
  timer = setTimeout(() => {
    if (warm === item.fileId) return;
    drop(warm);
    warm = item.fileId;
    const f = startFrac(item);
    td.player.prefetch(item.fileId, f ? 3 * 1024 * 1024 : BYTES, f);
  }, 160);
}

export function playing(fileId) {
  clearTimeout(timer);
  protectId = fileId;
  if (warm && warm !== fileId) drop(warm);
  warm = 0;
}

export function stopped() {
  protectId = 0;
}

/** While an episode plays, fetch the start of the next one (low priority) so it opens instantly. */
export function ahead(item) {
  if (!item || item.kind !== 'video' || !item.fileId || item.fileId === protectId || warm === item.fileId) return;
  if (warm && warm !== protectId) drop(warm);
  warm = item.fileId;
  td.player.prefetch(item.fileId, BYTES, 0);
}
