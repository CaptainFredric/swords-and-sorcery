// Where a phone leaves room to read: the kill feed and a Spellblade's captions, kept clear of every control under a
// thumb and every instrument on the screen, on foot and in each machine's seat.
//
// The lanes are found, not written down: a seat has its own buttons, a player may move any of them (the layout
// editor), and the objective card, the gauges and the practice tools come and go. Everything here is in the game's own
// frame (ui/screenTurn.mjs may lie the whole shell along an upright screen).

import { toGamePoint } from './screenTurn.mjs';

export const PHONE_LANES = Object.freeze({
  gap: 6, // px between words and whatever is beside them
  above: 5, // and above or below them
  feed: Object.freeze({ width: 240, least: 140, heights: Object.freeze([100, 84, 68, 54, 44]), floor: 0.62, keep: 1.25 }),
  // (band: three lines of a long sentence; a caption narrower than `wish` is raised a little to look for more room)
  caption: Object.freeze({ width: 420, wish: 300, least: 170, band: 54, step: 6, rise: 66 }),
});

const overlaps = (a, b, gap = 0) => a.left < b.right + gap && b.left < a.right + gap && a.top < b.bottom + gap && b.top < a.bottom + gap;
const clearOf = (lane, obstacles, gap) => !obstacles.some((each) => overlaps(lane, each, gap));

// a wide lane, close under the top right corner, is the best place for news
function feedScore(lane, area, feed = PHONE_LANES.feed) {
  const { width, heights } = feed;
  const size = Math.min(width, lane.right - lane.left) * Math.min(heights[0], lane.bottom - lane.top);
  return size * (1 - 0.9 * ((lane.top - area.top) / Math.max(1, area.bottom - area.top))) * (1 - 0.7 * ((area.right - lane.right) / Math.max(1, area.right - area.left)));
}

/**
 * The kill feed's lane: { left, right, top, bottom }, in the upper right of `area` (the screen less its safe insets)
 * and clear of `obstacles`; null when there is no room worth having. previous: the lane it stands in now, kept unless
 * something has come to lie over it or there is a much better one (it must not hop about as cards come and go).
 */
export function feedLane({ area, obstacles = [], previous = null, expanded = false }) {
  const { gap, above } = PHONE_LANES;
  const feed = expanded ? {...PHONE_LANES.feed, width:460, least:140, heights:[156,132,110,100,84,68,54,44], floor:.82} : PHONE_LANES.feed;
  const wide = area.right - area.left, tall = area.bottom - area.top;
  const left = expanded ? area.left : area.left + wide / 2 + 24, floor = area.top + tall * feed.floor;
  const tops = [area.top, ...obstacles.map((each) => each.bottom + above)].filter((top) => top >= area.top && top + feed.heights.at(-1) <= floor);
  const rights = [area.right, ...obstacles.map((each) => each.left - gap)].filter((right) => right <= area.right && right - left >= feed.least);
  let best = null, score = 0;
  for (const top of tops) for (const right of rights) for (const height of feed.heights) {
    const bottom = top + height;
    if (bottom > floor) continue;
    // as far to the left as the nearest thing in that band lets it go
    let from = Math.max(left, right - feed.width);
    for (const each of obstacles) if (each.top < bottom + above && each.bottom > top - above && each.left < right) from = Math.max(from, each.right + gap);
    if (right - from < feed.least) continue;
    const lane = { left: from, right, top, bottom }, worth = feedScore(lane, area, feed);
    if (worth > score) { best = lane; score = worth; }
  }
  if (previous && previous.right <= area.right && clearOf(previous, obstacles, 0) && feedScore(previous, area, feed) * feed.keep >= score) return previous;
  return best;
}

/**
 * A caption's lane: { center, width, rise } for a line whose foot stands at `bottom` (from the top of the frame):
 * centred on the screen where there is room for it, else in the middle of what room there is, else raised a little.
 */
export function captionLane({ area, obstacles = [], bottom, height = PHONE_LANES.caption.band }) {
  const { gap, caption } = PHONE_LANES;
  const middle = (area.left + area.right) / 2;
  let best = null;
  for (let rise = 0; rise <= caption.rise; rise += caption.step) {
    const band = { top: bottom - rise - height, bottom: bottom - rise };
    let left = area.left, right = area.right, blocked = false;
    for (const each of obstacles) {
      if (each.top >= band.bottom || each.bottom <= band.top) continue;
      if (each.left < middle && each.right > middle) { blocked = true; break; }
      if (each.right <= middle) left = Math.max(left, each.right + gap);
      else right = Math.min(right, each.left - gap);
    }
    if (blocked) continue;
    const even = 2 * Math.min(middle - left, right - middle);
    const lane = even >= caption.wish
      ? { center: middle, width: Math.min(caption.width, even), rise }
      : { center: (left + right) / 2, width: Math.min(caption.width, right - left), rise };
    if (!best || lane.width > best.width + 24) best = lane;
    if (best.width >= caption.wish) break;
  }
  return best && best.width >= caption.least ? best : null;
}

// the instruments that share the screen with the controls
const PANELS = '.match-info,.duel-score,.hud-status-stack > *,.breakthrough-hud,.siege-blades-hud,.high-grounds-status,.high-grounds-foundry,'
  + '.health-block,.guard-block,.flight-charge-rail,.drive-housing,.machine-gauge,.machine-pitch,.practice-tools,.renown-trial-hud,.tutorial-objective,.tutorial-instruction,.pointer-hint';

/** The frame an element lies in, in the game's own px (whichever way the shell is turned). */
export function gameRect(element, { angle = 0, width = 0, height = 0 } = {}) {
  const rect = element.getBoundingClientRect();
  if (!angle) return { left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom };
  const a = toGamePoint(angle, width, height, rect.left, rect.top), b = toGamePoint(angle, width, height, rect.right, rect.bottom);
  return { left: Math.min(a.x, b.x), right: Math.max(a.x, b.x), top: Math.min(a.y, b.y), bottom: Math.max(a.y, b.y) };
}

function seen(element, getStyle) {
  if (!element || element.hidden || !element.offsetWidth || !element.offsetHeight) return false;
  const style = getStyle(element);
  return style.display !== 'none' && style.visibility !== 'hidden' && Number(style.opacity) > 0.05;
}

/**
 * Measure the screen and put the feed and the captions in their lanes (custom properties on #hud, read by mobile.css).
 * controls: what is under the thumbs; inset: an element that fills the safe area; last: what this returned before.
 */
export function layPhoneLanes({ hud, controls = [], inset, last = null, getStyle = (element) => globalThis.getComputedStyle(element) }) {
  const doc = hud?.ownerDocument, feed = doc?.querySelector('#kill-feed'), caption = doc?.querySelector('#subtitle');
  if (!feed || !caption || !inset) return null;
  const turned = { angle: Number(doc.documentElement.dataset?.turn) || 0, width: doc.documentElement.clientWidth, height: doc.documentElement.clientHeight };
  const frame = gameRect(hud, turned), area = gameRect(inset, turned);
  if (frame.right - frame.left < 200 || area.right - area.left < 200) return last;
  const obstacles = [...controls, ...hud.querySelectorAll(PANELS)].filter((element) => seen(element, getStyle)).map((element) => gameRect(element, turned));
  // (nothing is ever written over the sight)
  const x = (frame.left + frame.right) / 2, y = (frame.top + frame.bottom) / 2;
  const sight = { left: x - 34, right: x + 34, top: y - 34, bottom: y + 34 };
  const room = { left: area.left + 8, right: area.right - 8, top: area.top + 8, bottom: area.bottom };
  const long = feed.querySelector('.feed-line.is-long:not(.fade)');
  const expanded = Boolean(long);
  const news = feedLane({ area: room, obstacles: [...obstacles, sight], previous: last?.expanded === expanded ? last?.news : null, expanded });
  const put = (name, value) => { if (hud.style.getPropertyValue(name) !== value) hud.style.setProperty(name, value); };
  if (news) {
    put('--feed-top', `${Math.round(news.top - frame.top)}px`);
    put('--feed-right', `${Math.round(frame.right - news.right)}px`);
    put('--feed-width', `${Math.floor(news.right - news.left)}px`);
    put('--feed-height', `${Math.floor(news.bottom - news.top)}px`);
  }
  if (long && news) {
    const copy = long.querySelector('.feed-long-copy');
    if (copy) put('--feed-scroll-distance', `${Math.max(0, copy.scrollHeight - Math.max(0, news.bottom - news.top - 6))}px`);
  }
  // its foot, as the seat's own rule would have it: the rise given to it last time taken off again
  const foot = frame.bottom - (Number.parseFloat(getStyle(caption).bottom) || 0) + (last?.words?.rise ?? 0);
  const words = captionLane({ area: room, obstacles: news ? [...obstacles, news] : obstacles, bottom: foot });
  put('--caption-center', words ? `${Math.round(words.center - frame.left)}px` : '50%');
  put('--caption-width', words ? `${Math.floor(words.width)}px` : '44cqw');
  put('--caption-rise', `${words?.rise ?? 0}px`);
  return { news, words, expanded };
}
