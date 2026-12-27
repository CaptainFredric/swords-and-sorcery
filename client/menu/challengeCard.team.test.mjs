import test from 'node:test';
import assert from 'node:assert/strict';
import { challengeCopy } from './challengeCard.mjs';

const roster = [
  { id: 'a', name: 'MAN OF STEEL VALOR', team: 'ATTACKERS', alive: true },
  { id: 'b', name: 'Blue Two', team: 'ATTACKERS', actorKind: 'bot', alive: true },
  { id: 'c', name: 'Blue Three', team: 'ATTACKERS', alive: true },
  { id: 'd', name: 'Red One', team: 'DEFENDERS', actorKind: 'bot', alive: true },
  { id: 'e', name: 'Red Two', team: 'DEFENDERS', alive: true },
  { id: 'f', name: 'Red Three', team: 'DEFENDERS', alive: true },
  { id: 'dummy', name: 'Dummy', actorKind: 'dummy', team: 'DEFENDERS' },
];
test('each teammate is the hero of their own team introduction, including AI participants', () => {
  const a = challengeCopy({ mode: 'BREAKTHROUGH', localId: 'a', players: roster, teamSize: 3 });
  assert.equal(a.you, 'MAN OF STEEL VALOR');
  assert.equal(a.squires, '& 2 SQUIRES');
  assert.equal(a.foe, 'VS. THE WALLS');
  assert.equal(a.foeName, '(Red Two & Red Three)', 'the real players behind the foe, never the bot');
  const red = challengeCopy({ mode: 'BREAKTHROUGH', localId: 'd', players: roster, teamSize: 3 });
  assert.equal(red.you, 'Red One');
  assert.equal(red.squires, '& 2 SQUIRES');
  assert.equal(red.foe, 'VS. THE HORDE');
  assert.equal(red.foeName, '(MAN OF STEEL VALOR & Blue Three)');
  assert.match(red.kicker, /DEFEND/);
});
test('deaths do not change the roster counts; singular and zero allies render properly', () => {
  const dead = roster.map(p => ({ ...p, alive: false }));
  const a = challengeCopy({ mode: 'HIGH_GROUNDS', localId: 'a', players: dead });
  assert.equal(a.squires, '& 2 SQUIRES');
  assert.equal(a.foe, 'VS. THE HEIGHTS');
  const solo = challengeCopy({ mode: 'BREAKTHROUGH', localId: 'a', players: [roster[0], roster[3]] });
  assert.equal(solo.squires, '');
  assert.equal(solo.foe, 'VS. THE WALLS');
  assert.equal(solo.foeName, '', 'a bot rival is not named');
  const pair = challengeCopy({ mode: 'BREAKTHROUGH', localId: 'a', players: roster.slice(0, 2).concat(roster[3]) });
  assert.equal(pair.squires, '& 1 SQUIRE');
});
test('FFA, duel and bot duel remain distinct from team-only Squires wording', () => {
  const ffa = challengeCopy({ mode: 'FFA', localId: 'a', players: roster.slice(0, 3) });
  assert.equal(ffa.foe, 'VS. EVERYONE');
  assert.equal(ffa.foeName, '(Blue Three)');
  assert.equal(ffa.squires, undefined);
  const duel = challengeCopy({ mode: 'BOT_DUEL', localId: 'a', players: [roster[0], roster[3]] });
  assert.equal(duel.foe, 'VS. YOUR RIVAL');
  assert.equal(duel.squires, undefined);
});

test('Siege Blades: VS. MACHINE, its real rival named small underneath', () => {
  const players = [
    { id: 'me', name: 'Aldric', team: 'ATTACKERS' },
    { id: 'p2', name: 'Bryn', team: 'DEFENDERS', actorKind: 'human' },
  ];
  const c = challengeCopy({ mode: 'SIEGE_BLADES', localId: 'me', players, teamSize: 1, worldId: 'high-grounds' });
  assert.equal(c.foe, 'VS. MACHINE');
  assert.equal(c.foeName, '(Bryn)');
  assert.equal(c.kicker, 'SIEGE BLADES · MAN-MADE MACHINE VS MACHINE MAN MADE');
  assert.doesNotMatch(c.kicker + c.copy, /HIGH GROUNDS · TAKE|outposts/, 'no longer the High Grounds wording');
  const vsBot = challengeCopy({ mode: 'SIEGE_BLADES', localId: 'me', players: [players[0], { id: 'b', name: 'Bot', team: 'DEFENDERS', actorKind: 'bot' }], teamSize: 1 });
  assert.equal(vsBot.foe, 'VS. MACHINE');
  assert.equal(vsBot.foeName, '');
});
test('a duel against a person: VS. HONOUR, and their name', () => {
  const c = challengeCopy({ mode: 'DUEL', localId: 'me', players: [{ id: 'me', name: 'A' }, { id: 'x', name: 'Morwen' }] });
  assert.equal(c.foe, 'VS. HONOUR');
  assert.equal(c.foeName, '(Morwen)');
});
