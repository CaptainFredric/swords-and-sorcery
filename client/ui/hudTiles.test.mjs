import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { tileSaying, techniqueTileView } from './abilityTile.mjs';
import { siegeControlTiles, SIEGE_TILE_SLOTS } from './siegeControlTiles.mjs';
import { ICONS } from './icons.mjs';
import { createSoFistication } from '../../shared/sim/soFistication.mjs';
import { createBiByeLlista } from '../../shared/sim/biByeLlista.mjs';
import { createFightFlight } from '../../shared/sim/fightFlight.mjs';
import { createDragOon } from '../../shared/sim/dragOon.mjs';
import { MODE_HERALDRY, endLook } from '../menu/modeHeraldry.mjs';
const css = ['styles', 'siege-hud', 'hud'].map((f) => readFileSync(new URL(`../${f}.css`, import.meta.url), 'utf8')).join('\n');
const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');

test('what a tile says decides where it says it', () => {
  assert.deepEqual(['READY', '', '3.2s', '62%', '18', 'NO SWORD'].map(tileSaying), ['ready', 'ready', 'count', 'share', 'share', 'word']);
});

test('the Technique has a tile on the desktop, under a key a laptop has', () => {
  assert.match(html, /id="technique-ability"/);
  const side = techniqueTileView({ technique: 'whirl_wind', swordTechniqueReadyAt: 14 }, 10, { technique: ['Mouse4'], siegeWeapon: ['KeyX'] });
  assert.deepEqual([side.name, side.key, side.remaining], ['CUTTING CORNERS', 'X', 4]);
  assert.equal(techniqueTileView({ technique: 'to_the_point' }, 0, { technique: ['KeyV'], siegeWeapon: ['KeyX'] }).key, 'V', 'a key of his own is the one shown');
  assert.equal(techniqueTileView({ technique: 'rigid_riposte', looseSword: {} }, 0, {}).state, 'NO SWORD');
});

test('every machine shows its controls, each with a key and a drawn icon', () => {
  const seat = (field, machine) => siegeControlTiles({ alive: true, [field]: machine.id, id: 'me' }, { machines: [machine], dragOon: machine, dragOons: [machine], players: [] }, 5);
  const at = { x: 0, y: 0, z: 0, heading: 0, team: null };
  const rows = { ram: seat('operatingRamId', createSoFistication({ id: 'r', ...at })), ballista: seat('operatingBallistaId', createBiByeLlista({ id: 'b', ...at })),
    flight: seat('operatingFightFlightId', createFightFlight({ id: 'f', ...at })) };
  assert.deepEqual(rows.ram.map((t) => t.name), ['PISTON', 'FLICK', 'SHUNT']);
  assert.deepEqual(rows.flight.map((t) => t.name), ['BOLTER', 'SWORD']);
  assert.ok(createDragOon && rows.ballista.some((t) => t.name === 'DEPLOY'));
  for (const [name, tiles] of Object.entries(rows)) {
    assert.ok(tiles.length <= SIEGE_TILE_SLOTS, name);
    for (const t of tiles) { assert.ok(t.key && t.name, name); assert.ok(ICONS[t.icon], `${name}: no icon ${t.icon}`); }
  }
  assert.equal(siegeControlTiles({ alive: true }, {}, 0), null, 'nothing on foot');
});

test('no machine hides the row its Skill is in', () => {
  const plain = css.replace(/\/\*[\s\S]*?\*\//g, '');
  const mounted = [...plain.matchAll(/([^{}]*)\{([^{}]*)\}/g)].filter(([, s, body]) => /body:not\(\.touch-ui\).*-mounted.*\.abilities\s*$/.test(s.trim()) && /display/.test(body));
  assert.ok(mounted.length && mounted.every(([, , body]) => /display:\s*flex/.test(body)));
});

test('each Mode of METTLE carries a standard of its own, and the end wears it', () => {
  const battle = readFileSync(new URL('../battle.css', import.meta.url), 'utf8');
  for (const [, mode] of html.matchAll(/data-mettle-mode="([A-Z_]+)"/g)) {
    assert.ok(MODE_HERALDRY[mode], mode);
    if (mode !== 'BREAKTHROUGH') assert.ok(battle.includes(`[data-heraldry="${mode}"]`), `${mode} has no cloth`);
  }
  assert.equal(new Set(Object.entries(MODE_HERALDRY).filter(([m]) => m !== 'BOT_DUEL').map(([, h]) => h.emblem)).size, Object.keys(MODE_HERALDRY).length - 1);
  const me = { id: 'me', team: 'ATTACKERS', kills: 1, deaths: 2, parries: 1 };
  assert.equal(endLook({ mode: 'RESTLESS_DAY', winnerTeam: 'DEFENDERS', players: [me], finishReason: 'sundown' }, 'me').result, 'lost');
  assert.equal(endLook({ mode: 'RESTLESS_DAY', winnerTeam: 'DEFENDERS', players: [me], finishReason: 'sundown' }, 'me').finish, 'sundown');
  assert.equal(endLook({ mode: 'FFA', winnerId: 'me', players: [me] }, 'me').result, 'won');
  assert.equal(endLook({ mode: 'SIEGE_BLADES', players: [me] }, 'me').result, 'drawn');
  assert.equal(endLook({ mode: 'RENOWN_TRIALS', renownTrial: { termination: 'completed', waveIndex: 6 }, players: [me] }, 'me').figures[0][0], 6);
});
