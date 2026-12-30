// What a knight in a Disasterpiece is, read at a glance: its name, what is round him running down under it, and a plate
// for each limb with its element in it. A plate is alight as far as its element is (half, or all of it), leaps as that
// limb is thrown, has a fuse on it when it is the next a slam will take, and is a cinder afterwards. It stands where
// Spells & Chivalry's does: on the tiles with a mouse and keyboard, in the status column on a phone (piecePanel.css).
import { PIECE, pieceAura, pieceElements, pieceLeft, pieceOf, pieceScene } from '../../shared/src/disasterpiece.mjs';
import { limbsLit, nextToBurn } from '../../shared/src/pieceLimbs.mjs';
import { ELEMENT_NAMES, elementGlyph } from './disasterTile.mjs';

const LIMB_WORDS = Object.freeze({ fire: 'PUNCH', frost: 'UPPERCUT', lightning: 'AIR KICK', gale: 'ROUNDHOUSE', steel: 'SHOULDER' });

/** What it shows, from a knight's snapshot (null: nothing). Pure, so it is tested. */
export function pieceView(local, serverNow) {
  const piece = pieceOf(local); if (!piece || pieceScene(local, serverNow)) return null;
  const lit = limbsLit(piece), next = nextToBurn(piece), left = pieceLeft(local);
  return { left, aura: pieceAura(piece, serverNow), fresh: piece.used <= 1, // (how to use it, until he has)
   
    all: pieceElements(piece.tiers).length === PIECE.order.length,
    limbs: pieceElements(piece.tiers).map((element) => ({ element, word: LIMB_WORDS[element], tier: piece.tiers[element], lit: lit.includes(element), next: element === next })) };
}

const NAME = [['DI', 'fire'], ['SA', 'frost'], ['ST', 'lightning'], ['ER', 'gale'], ['PIECE', 'steel']];
export function createPiecePanel() {
  const root = document.createElement('div'); root.className = 'piece-panel'; root.hidden = true;
  let signature = '', plates = new Map(), hint = null, shown = '';
  return {
    root,
    /** docked: over the tiles. keys: { attack, ultimate }, as this player has them. */
    show(view, { docked = true, keys = { attack: 'ATTACK', ultimate: 'ULTIMATE' } } = {}) {
      if (root.hidden !== !view) root.hidden = !view;
      if (!view) { signature = ''; return; }
      root.classList.toggle('docked', docked);
      const now = view.limbs.map((l) => l.element + l.tier).join(' ');
      if (now !== signature) {
        signature = now; shown = ''; const has = new Set(view.limbs.map((l) => l.element));
        root.innerHTML = `<em></em><small>${view.all ? '<i>ALL-NATURAL</i>' : ''}<span aria-label="Disasterpiece">${NAME.map(([letters, element]) => `<b class="${has.has(element) ? element : 'bare'}">${letters}</b>`).join('')}</span></small><div class="piece-aura" aria-hidden="true"><i></i></div><div class="piece-limbs"></div>`;
        hint = root.querySelector('em'); plates = new Map();
        for (const limb of view.limbs) {
          const plate = document.createElement('div'); plate.className = `piece-limb ${limb.element}`; plate.dataset.tier = limb.tier;
          plate.innerHTML = `${elementGlyph(limb.element)}<span>${limb.word}</span>`;
          root.querySelector('.piece-limbs').append(plate); plates.set(limb.element, plate);
        }
      }
      root.style.setProperty('--aura', view.aura.toFixed(3));
      const state = view.limbs.map((l) => `${+l.lit}${+l.next}`).join('') + view.fresh + keys.attack + keys.ultimate;
      if (state === shown) return; shown = state;
      root.classList.toggle('quiet', !view.fresh); hint.textContent = `${keys.attack} - LIMBS   ·   ${keys.ultimate} - SLAM`;
      for (const limb of view.limbs) {
        const plate = plates.get(limb.element); plate.classList.toggle('burnt', !limb.lit); plate.classList.toggle('next', limb.next);
        plate.setAttribute('aria-label', `${ELEMENT_NAMES[limb.element]}, ${limb.word.toLowerCase()}: ${!limb.lit ? 'burnt out' : limb.next ? 'burns out with the next slam' : 'alight'}`);
      }
    },
    /** That limb has been thrown. */
    thrown(element) { const plate = plates.get(element); if (!plate) return; plate.classList.remove('thrown'); void plate.offsetWidth; plate.classList.add('thrown'); },
  };
}
