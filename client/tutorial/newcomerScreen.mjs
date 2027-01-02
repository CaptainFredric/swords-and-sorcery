import { ArmoredSkip, SKIP_LINES, IDLE_LINE, SKIP_BLOWS } from './armoredSkip.mjs';
import { steelClangRecipe, fireballImpactRecipe, boltRecipe, greatBlowRecipe, armourFallRecipe, castRecipe } from '../game/sound/soundRecipes.mjs';

// The first screen a newcomer sees: the menu's own banner, with one thing on it to press and one thing to break. The
// menu behind it stays put away until one of the two is done. armoredSkip.mjs says what each blow does; this draws it
// (the plate's own damage in the button, everything that flies about over it on a canvas across the menu) and sounds it.

const SVG = 'http://www.w3.org/2000/svg';
const PLATE = Object.freeze({ width: 300, height: 92 });
// (blows from the keyboard land somewhere on the plate too)
const KEY_BLOWS = Object.freeze([[.3, .4], [.7, .6], [.5, .35], [.22, .66], [.8, .34], [.42, .6], [.62, .44], [.34, .3], [.56, .68], [.5, .5]]);
// pressed this fast, the next blow would land on whatever the menu has under the finger: it takes nothing for a moment
const MENU_SETTLES_MS = 650;

const between = (a, b) => a + Math.random() * (b - a);

export class NewcomerScreen {
  constructor({ root, menu, sound, aside, lessMotion = () => false, onBegin = () => {}, onSkipped = () => {}, now = () => performance.now() / 1000 }) {
    Object.assign(this, { root, menu, sound, aside, lessMotion, onBegin, onSkipped, now });
    this.begin = root.querySelector('[data-tutorial-begin]');
    this.plate = root.querySelector('[data-tutorial-onboarding-skip]');
    this.bay = root.querySelector('[data-newcomer-bay]');
    this.damage = root.querySelector('[data-newcomer-damage]');
    this.white = root.querySelector('[data-newcomer-flash]');
    this.rivets = [...root.querySelectorAll('[data-newcomer-rivet]')];
    this.canvas = menu.querySelector('[data-newcomer-fx]');
    this.sparks = [];
    this.strokes = [];
    this.armor = new ArmoredSkip();
    // (pressed by a program and not a hand, a voice control or a check of ours: once is enough)
    this.plate.addEventListener('click', event => { if (event.isTrusted) this.#struck(event); else this.#opens(); });
    // (a key held down is one blow, not a flurry)
    this.plate.addEventListener('keydown', event => { if (event.repeat && ['Enter', 'Space'].includes(event.code)) event.preventDefault(); });
    this.begin.addEventListener('click', () => this.onBegin({ gaveUp: this.armor.givenUpOn }));
  }

  get open() { return !this.root.hidden; }

  show() {
    this.armor = new ArmoredSkip();
    this.root.hidden = false;
    this.menu.classList.add('newcomer');
    this.#label();
    this.aside.warm(SKIP_LINES).catch(() => {});
    this.begin.focus({ preventScroll: true });
  }

  close() {
    clearTimeout(this.idleTimer);
    this.root.hidden = true;
    this.menu.classList.remove('newcomer');
  }

  #label() {
    const left = this.armor.left;
    this.plate.setAttribute('aria-label', `Skip tutorial. Armored: ${left} ${left === 1 ? 'blow' : 'blows'} to break it off.`);
  }

  // where on the plate the blow lands, in the plate's own measure (0..1), and on the canvas in its pixels
  #where(event) {
    const pointed = event.detail > 0 && Number.isFinite(event.offsetX) && event.target === this.plate;
    const [u, v] = pointed ? [event.offsetX / (this.plate.offsetWidth || 1), event.offsetY / (this.plate.offsetHeight || 1)] : KEY_BLOWS[this.armor.blows % KEY_BLOWS.length];
    let x = 0, y = 0;
    // (layout pixels, never a screen box: an upright phone's shell lies on its side)
    for (let node = this.plate; node && node !== this.menu; node = node.offsetParent) { x += node.offsetLeft - (node.scrollLeft ?? 0); y += node.offsetTop - (node === this.plate ? 0 : node.scrollTop ?? 0); }
    const at = { u: Math.min(.94, Math.max(.06, u)), v: Math.min(.86, Math.max(.14, v)), left: x, top: y };
    return { ...at, x: x + at.u * this.plate.offsetWidth, y: y + at.v * this.plate.offsetHeight };
  }

  #struck(event) {
    const at = this.#where(event);
    const blow = this.armor.hit(this.now(), { speaking: this.aside.speaking });
    if (!blow) return;
    const still = this.lessMotion();
    this.#sound(blow);
    this.#mark(blow, at);
    this.#draw(blow, at, still);
    if (!still) {
      this.bay.animate([{ transform: 'none' }, { transform: `translate(${between(-9, -5)}px, 4px) rotate(-1.4deg)` }, { transform: 'translate(7px, -3px) rotate(1.2deg)' }, { transform: 'none' }], { duration: 230, easing: 'ease-out' });
      if (blow.flash) this.white.animate([{ opacity: .92 }, { opacity: 0 }], { duration: 360, easing: 'ease-out' });
    }
    if (blow.rivet !== null) this.#rivetGoes(blow.rivet, still);
    this.#label();
    clearTimeout(this.idleTimer);
    if (blow.broken) { this.#breaks(at, still); return; }
    if (blow.line) this.aside.say(blow.line);
    this.#waitForMore();
  }

  #waitForMore() {
    this.idleTimer = setTimeout(() => {
      if (!this.open) return;
      const key = this.armor.idle(this.now(), { speaking: this.aside.speaking });
      if (key) this.aside.say(key);
    }, IDLE_LINE.afterSec * 1000 + 20);
  }

  // the steel first, as worn as the plate by now; what was thrown at it over that
  #sound({ blow, with: what, broken }) {
    const play = (recipe, options) => this.sound.onReady(() => this.sound.play(recipe, options));
    play(steelClangRecipe(Math.random, { strength: 1 - .85 * (blow - 1) / (SKIP_BLOWS - 1) }), { gain: .85 });
    if (what === 'fire') { play(castRecipe(Math.random, { spell: 'fireball', release: .02 }), { gain: .35 }); play(fireballImpactRecipe(), { gain: .6, delay: .05 }); }
    if (what === 'lightning') play(boltRecipe(), { gain: .75, delay: .02 });
    if (broken) { play(greatBlowRecipe(), { gain: .8 }); play(armourFallRecipe(), { gain: .9, delay: .42 }); }
  }

  // --- what stays on the plate ------------------------------------------------------------------------------------
  #mark({ blow, with: what }, { u, v }) {
    const x = u * PLATE.width, y = v * PLATE.height;
    const line = (points, stroke, width, opacity = 1) => {
      const path = document.createElementNS(SVG, 'path');
      path.setAttribute('d', points.map(([a, b], i) => `${i ? 'L' : 'M'}${a.toFixed(1)} ${b.toFixed(1)}`).join(''));
      for (const [name, value] of Object.entries({ fill: 'none', stroke, 'stroke-width': width, 'stroke-opacity': opacity, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' })) path.setAttribute(name, value);
      this.damage.append(path);
      return path;
    };
    // a cut in plate: a dark groove, its lower lip catching the light
    const cut = (points, width) => { line(points.map(([a, b]) => [a + .8, b + 1.3]), '#eef4f6', width, .55); line(points, '#14191d', width, .92); };
    const wander = (angle, length, spread = .5) => {
      const points = [[x, y]]; let a = angle, px = x, py = y;
      for (let done = 0; done < length;) { const step = between(7, 15); done += step; a += between(-spread, spread); px += Math.cos(a) * step; py += Math.sin(a) * step * .8; points.push([px, py]); }
      return points;
    };
    if (what === 'sword' || what === 'sunder') {
      const lean = (blow % 2 ? -1 : 1) * between(.35, .6), reach = between(34, 52);
      cut([[x - reach, y - lean * reach * .55], [x - reach * .2, y - lean * 5], [x + reach, y + lean * reach * .55]], 2.6);
    } else if (what === 'fire') {
      const burn = document.createElementNS(SVG, 'ellipse');
      for (const [name, value] of Object.entries({ cx: x, cy: y, rx: between(30, 38), ry: between(21, 27), fill: 'url(#newcomer-scorch)' })) burn.setAttribute(name, value);
      this.damage.append(burn);
    } else if (what === 'lightning') {
      for (let i = 0; i < 4; i += 1) line(wander(i * 1.57 + between(-.4, .4), between(26, 46), .8), '#2b2440', 1.5, .8);
    }
    // the cracks: from the third blow on, each longer than the last
    if (blow >= 3) for (let i = 0; i < 2; i += 1) cut(wander(between(0, 6.28), 14 + blow * 5), 1.1 + blow * .09);
    this.plate.style.setProperty('--wear', (blow / SKIP_BLOWS).toFixed(2));
  }

  #rivetGoes(index, still) {
    const rivet = this.rivets[index];
    if (!rivet) return;
    rivet.classList.add('gone');
    if (still) return;
    const flown = rivet.cloneNode();
    flown.classList.remove('gone');
    flown.classList.add('flying');
    this.bay.append(flown);
    const side = index % 2 ? 1 : -1;
    flown.animate([{ transform: 'none' }, { transform: `translate(${side * between(18, 34)}px, -26px) rotate(200deg)`, offset: .3, easing: 'ease-in' },
      { transform: `translate(${side * between(40, 60)}px, 190px) rotate(620deg)`, opacity: .9 }], { duration: 620, easing: 'ease-out' }).onfinish = () => flown.remove();
  }

  // --- and what does not ------------------------------------------------------------------------------------------
  #draw({ blow, with: what, broken }, at, still) {
    const spark = (count, colours, speed, { life = .5, size = 2, gravity = 900, up = 0 } = {}) => {
      for (let i = 0; i < (still ? Math.ceil(count / 4) : count); i += 1) {
        const a = between(0, Math.PI * 2), v = between(.25, 1) * speed;
        this.sparks.push({ x: at.x, y: at.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - up, life: between(.5, 1) * life, age: 0, size: between(.6, 1.3) * size, gravity, colour: colours[i % colours.length] });
      }
    };
    const stroke = (kind, seconds, more = {}) => this.strokes.push({ kind, x: at.x, y: at.y, age: 0, seconds, seed: Math.random(), ...more });
    if (what === 'sword' || what === 'sunder') {
      const lean = (blow % 2 ? -1 : 1) * between(.45, .75);
      stroke('slash', .2, { angle: lean, reach: what === 'sunder' ? 260 : 170 });
      spark(what === 'sunder' ? 70 : 26, ['#fff6d8', '#ffd27a', '#ff9d3c'], what === 'sunder' ? 620 : 420, { life: .5 });
    }
    if (what === 'sunder') { stroke('slash', .24, { angle: -.62, reach: 260 }); stroke('ring', .45, { to: 240, colour: '255,226,160' }); }
    if (what === 'fire') {
      // (thrown from the yard's side, and already there: the blow never waits for its picture)
      stroke('fire', .42, { from: [at.x + 300, at.y - 120] });
      stroke('ring', .34, { to: 120, colour: '255,170,90' });
      spark(38, ['#ffe7a6', '#ffab45', '#ff6a1f', '#c8350f'], 330, { life: .8, size: 3, gravity: 260, up: 90 });
    }
    if (what === 'lightning') {
      stroke('bolt', .26, { from: [at.x + between(-60, 190), at.top - 420] });
      spark(24, ['#ffffff', '#bfe6ff', '#8f9dff'], 460, { life: .35, size: 1.8, gravity: 200 });
    }
    if (broken) spark(50, ['#cfd8dc', '#8d9aa1', '#5f6b72'], 380, { life: .9, size: 3.4 });
    this.#run();
  }

  #run() {
    if (this.frame || !this.canvas) return;
    const canvas = this.canvas, ratio = Math.min(1.5, globalThis.devicePixelRatio || 1);
    canvas.width = Math.round(this.menu.offsetWidth * ratio); canvas.height = Math.round(this.menu.offsetHeight * ratio);
    const ctx = canvas.getContext('2d');
    let last = performance.now();
    const step = time => {
      const dt = Math.min(.05, Math.max(0, (time - last) / 1000)); last = time;
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.globalCompositeOperation = 'lighter';
      for (const item of this.strokes) { item.age += dt; if (item.age < item.seconds) STROKES[item.kind](ctx, item, item.age / item.seconds); }
      for (const s of this.sparks) {
        s.age += dt; s.vy += s.gravity * dt; s.vx *= 1 - 1.6 * dt; s.x += s.vx * dt; s.y += s.vy * dt;
        const left = 1 - s.age / s.life;
        if (left <= 0) continue;
        ctx.globalAlpha = Math.min(1, left * 1.6); ctx.strokeStyle = s.colour; ctx.lineWidth = s.size; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(s.x, s.y); ctx.lineTo(s.x - s.vx * .022, s.y - s.vy * .022); ctx.stroke();
      }
      ctx.globalAlpha = 1;
      this.strokes = this.strokes.filter(item => item.age < item.seconds);
      this.sparks = this.sparks.filter(s => s.age < s.life);
      this.frame = this.strokes.length || this.sparks.length ? requestAnimationFrame(step) : 0;
      if (!this.frame) ctx.clearRect(0, 0, canvas.width, canvas.height);
    };
    this.frame = requestAnimationFrame(step);
  }

  // the tenth: the plate comes off its mountings and goes down past the banner's foot, and the menu is there
  #breaks(at, still) {
    this.aside.stop();
    if (!still) {
      const falling = this.bay.cloneNode(true);
      falling.classList.add('falling');
      falling.removeAttribute('data-newcomer-bay');
      // (its own scorch to paint with: one in a screen put away paints nothing)
      for (const part of falling.querySelectorAll('[id="newcomer-scorch"]')) part.id = 'newcomer-scorch-falling';
      for (const part of falling.querySelectorAll('[fill="url(#newcomer-scorch)"]')) part.setAttribute('fill', 'url(#newcomer-scorch-falling)');
      falling.inert = true;
      falling.setAttribute('aria-hidden', 'true');
      Object.assign(falling.style, { left: `${at.left}px`, top: `${at.top}px`, width: `${this.plate.offsetWidth}px`, height: `${this.plate.offsetHeight}px` });
      this.menu.append(falling);
      const drop = this.menu.offsetHeight - at.top + 40;
      falling.animate([{ transform: 'none', easing: 'ease-out' }, { transform: 'translate(26px, -34px) rotate(7deg)', offset: .2, easing: 'cubic-bezier(.45, 0, .9, .55)' },
        { transform: `translate(120px, ${drop}px) rotate(64deg)` }], { duration: 760, fill: 'forwards' }).onfinish = () => falling.remove();
    }
    this.menu.classList.add('just-opened');
    setTimeout(() => this.menu.classList.remove('just-opened'), MENU_SETTLES_MS);
    this.#opens({ broken: true });
  }

  #opens({ broken = false } = {}) {
    this.close();
    this.onSkipped({ broken });
  }
}

const STROKES = {
  slash(ctx, { x, y, angle, reach }, t) {
    // a blade's arc: quick through, thinning as it fades
    const head = Math.min(1, t * 2.6), tail = Math.max(0, t * 1.5 - .5);
    ctx.save(); ctx.translate(x, y); ctx.rotate(angle);
    const at = k => [(-.5 + k) * reach * 2, Math.sin(k * Math.PI) * -reach * .13];
    for (const [width, colour] of [[15, 'rgba(150,205,255,.22)'], [6, 'rgba(225,242,255,.65)'], [2.4, 'rgba(255,255,255,1)']]) {
      ctx.strokeStyle = colour; ctx.lineWidth = width * (1 - t * .75); ctx.lineCap = 'round'; ctx.beginPath();
      for (let i = 0; i <= 18; i += 1) { const [a, b] = at(tail + (head - tail) * i / 18); if (i) ctx.lineTo(a, b); else ctx.moveTo(a, b); }
      ctx.stroke();
    }
    ctx.restore();
  },
  ring(ctx, { x, y, to, colour }, t) {
    ctx.strokeStyle = `rgba(${colour},${(.7 * (1 - t)).toFixed(3)})`; ctx.lineWidth = 9 * (1 - t) + 1;
    ctx.beginPath(); ctx.ellipse(x, y, to * Math.sqrt(t), to * .72 * Math.sqrt(t), 0, 0, Math.PI * 2); ctx.stroke();
  },
  fire(ctx, { x, y, from: [fx, fy] }, t) {
    // the trail it came in on, already going, and the burst
    if (t < .45) {
      const k = 1 - t / .45, trail = ctx.createLinearGradient(x, y, fx, fy);
      trail.addColorStop(0, `rgba(255,190,90,${.8 * k})`); trail.addColorStop(1, 'rgba(255,90,20,0)');
      ctx.strokeStyle = trail; ctx.lineWidth = 22 * k; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + (fx - x) * .9, y + (fy - y) * .9); ctx.stroke();
    }
    const radius = 26 + 74 * Math.sqrt(t), glow = ctx.createRadialGradient(x, y, 0, x, y, radius), a = (1 - t) ** 1.4;
    glow.addColorStop(0, `rgba(255,250,215,${a})`); glow.addColorStop(.28, `rgba(255,186,70,${.9 * a})`); glow.addColorStop(.65, `rgba(240,86,20,${.5 * a})`); glow.addColorStop(1, 'rgba(160,30,0,0)');
    ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(x, y, radius, 0, Math.PI * 2); ctx.fill();
  },
  bolt(ctx, { x, y, from: [fx, fy], seed }, t) {
    // (struck afresh two or three times as it dies, as the game's own does)
    let roll = Math.floor(seed * 1e6) + Math.floor(t * 4) * 7919;
    const rand = () => (roll = (roll * 48271) % 2147483647) / 2147483647;
    const path = (x0, y0, x1, y1, rough) => {
      const points = [[x0, y0]], n = 14;
      for (let i = 1; i < n; i += 1) points.push([x0 + (x1 - x0) * i / n + (rand() - .5) * rough, y0 + (y1 - y0) * i / n + (rand() - .5) * rough * .6]);
      return [...points, [x1, y1]];
    };
    const main = path(fx, fy, x, y, 64), a = 1 - t, forks = [main];
    for (const i of [4, 8, 11]) forks.push(path(...main[i], main[i][0] + (rand() - .5) * 190, main[i][1] + 40 + rand() * 90, 30));
    forks.forEach((points, i) => {
      for (const [width, colour] of [[i ? 7 : 16, `rgba(110,140,255,${.25 * a})`], [i ? 2.5 : 6, `rgba(170,215,255,${.7 * a})`], [i ? 1 : 2.6, `rgba(255,255,255,${a})`]]) {
        ctx.strokeStyle = colour; ctx.lineWidth = width; ctx.lineJoin = 'round'; ctx.beginPath(); points.forEach(([px, py], k) => k ? ctx.lineTo(px, py) : ctx.moveTo(px, py)); ctx.stroke();
      }
    });
    const glow = ctx.createRadialGradient(x, y, 0, x, y, 70); glow.addColorStop(0, `rgba(210,232,255,${.9 * a})`); glow.addColorStop(1, 'rgba(110,140,255,0)');
    ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(x, y, 70, 0, Math.PI * 2); ctx.fill();
  },
};
