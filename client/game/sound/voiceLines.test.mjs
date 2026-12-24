import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import {
  VOICE_FACTS, VOICE_LINE_DECLARATIONS, VOICE_LINE_LIST, VOICE_TAGS, fileStem, linesFor, normalizeLine, validateVoiceLines, voiceLine,
} from './voiceLines.mjs';
import { VOICE_LINES } from './voiceRules.mjs';

// Every line is declared once (voiceLines.mjs), and everything follows from the declaration. Held to the game: the
// declarations are sound, every recording belongs to one, and every moment a line waits for is one the game raises.

const voiceDir = new URL('../../assets/voice/', import.meta.url);
const manifest = JSON.parse(readFileSync(new URL('manifest.json', voiceDir), 'utf8'));
const files = readdirSync(voiceDir);

test('the declarations are sound: no duplicate, no unknown moment, every recording declared and really there', () => {
  const { errors } = validateVoiceLines({ manifest, files });
  assert.deepEqual(errors, []);
});

test('what is wrong with a declaration is said plainly', () => {
  const good = { id: 'testLine', text: 'A test.', trigger: 'death', rarity: 0.5, cooldown: 10, section: 'Defeat & Death', credits: { title: 'T', description: 'D', note: 'N' } };
  const problems = (entry, extra = {}) => validateVoiceLines({ declarations: [entry], ...extra }).errors.join(' | ');
  assert.equal(problems(good), '');
  assert.match(problems({ ...good, trigger: 'noSuchMoment' }), /unknown trigger 'noSuchMoment'/);
  assert.match(problems({ ...good, trigger: undefined }), /no trigger/);
  assert.match(problems({ ...good, text: '' }), /words are missing/);
  assert.match(problems({ ...good, rarity: 0 }), /rarity/);
  assert.match(problems({ ...good, priority: 'urgent' }), /priority/);
  assert.match(problems({ ...good, boost: { lucky: 2 } }), /unknown boost 'lucky'/);
  assert.match(problems({ ...good, credits: { title: 'T' } }), /Credits need/);
  assert.match(problems({ ...good, trigger: 'riposteOvershoot' }), /not raised by the game yet/);
  assert.equal(problems({ ...good, trigger: 'riposteOvershoot', coming: 'the Riposte' }), '');
  assert.match(validateVoiceLines({ declarations: [good, good] }).errors.join(' | '), /declared twice/);
  // a recording nobody declared, and a take the manifest lists that is not there
  assert.match(problems(good, { manifest: { lines: { strayLine: [{ file: 'stray-line-1' }] } }, files: [] }), /strayLine: recorded .* but not declared/);
  assert.match(problems(good, { manifest: { lines: { testLine: [{ file: 'test-line-1' }] } }, files: ['test-line-1.m4a'] }), /test-line-1\.wav is listed but missing/);
  // where it stands in the Credits is authored, and fits what it is (a sentence among his voice, a grunt among the sounds)
  assert.match(problems({ ...good, section: undefined }), /section must be one of/);
  assert.match(problems({ ...good, section: 'Injury' }), /section must be one of/);
  assert.equal(problems({ ...good, kind: 'exertion', section: 'Injury' }), '');
  // a line said in parts: the words of each part, and a recording for each (never fewer, never an alternate take)
  const inParts = { ...good, parts: ['A', 'test.'] };
  assert.match(problems({ ...good, parts: ['only one'] }), /parts must be the words of each part/);
  assert.match(problems(inParts, { manifest: { lines: { testLine: [{ file: 'test-line-1' }] } }, files: ['test-line-1.m4a', 'test-line-1.wav'] }), /2 parts are declared and 1 recorded/);
  assert.equal(problems(inParts, { manifest: { lines: { testLine: [{ file: 'test-line-1' }, { file: 'test-line-2' }] } }, files: ['test-line-1.m4a', 'test-line-1.wav', 'test-line-2.m4a', 'test-line-2.wav'] }), '');
  // a take's repairs: one kind each, over a span of the recording, with what that kind needs
  const edits = (list) => problems({ ...good, voice: { edits: list } });
  assert.equal(edits([{ cut: [1, 1.2] }, { splice: [2, 2.3], from: [4, 4.2] }, { lift: [1, 2], db: 2 }, { rise: [2, 3], semitones: 2, take: 1 }]), '');
  assert.match(edits([{ cut: [1.2, 1] }]), /cut must be \[from, to\] seconds/);
  assert.match(edits([{ splice: [2, 2.3] }]), /splice needs from/);
  assert.match(edits([{ lift: [1, 2] }]), /lift needs db/);
  assert.match(edits([{ cut: [1, 2], lift: [1, 2], db: 1 }]), /exactly one of/);
  assert.match(edits([{ rise: [1, 2], semitones: 1, take: 0 }]), /take must be 1 or more/);
  // and a line still silent is a warning, not an error
  assert.match(validateVoiceLines({ declarations: [good], manifest: { lines: {} } }).warnings.join(' | '), /testLine: not recorded yet/);
});

test('every moment a line waits for is one the game raises (or is marked as still to come)', () => {
  // the modules that raise moments: a tag nobody raises would leave its lines silent for ever
  const sources = ['./voiceMoments.mjs', './voiceRules.mjs', './voiceScenes.mjs', './voiceWatch.mjs', './voiceEncounters.mjs', './voiceLecture.mjs', './teamVoiceEvents.mjs', './effortString.mjs', '../GameRuntime.mjs', '../../main.mjs', '../../menu/tour/tourFights.mjs', '../../../shared/sim/emotes.mjs']
    .map((path) => readFileSync(new URL(path, import.meta.url), 'utf8')).join('\n');
  for (const [tag, about] of Object.entries(VOICE_TAGS)) {
    assert.ok(about.about, `${tag}: says what it is`);
    if (about.future) continue;
    const raised = new RegExp(`['\`]${tag}['\`]|\\b${tag}: `).test(sources) || (tag.endsWith('Invoked') && /cryMoment\(/.test(sources));
    assert.ok(raised, `${tag} is never raised by the game`);
  }
  // and every tag has at least one line (or it is noise), every fact at least one line it boosts
  for (const tag of Object.keys(VOICE_TAGS)) assert.ok(VOICE_LINE_LIST.some((line) => line.triggers[tag] > 0), `${tag}: no line waits for it`);
  for (const fact of VOICE_FACTS) assert.ok(VOICE_LINE_LIST.some((line) => line.boost[fact]), `${fact}: no line is boosted by it`);
});

test('the director\'s rules follow from the declarations: rank, rarity, cooldown; a line still to come has none', () => {
  for (const line of VOICE_LINE_LIST) {
    const rule = VOICE_LINES[line.id];
    if (line.coming) { assert.equal(rule, undefined, `${line.id} waits`); continue; }
    assert.equal(rule.chance, line.rarity);
    assert.deepEqual(rule.cooldown, line.cooldown);
    assert.equal(rule.priority, { low: 1, normal: 2, high: 3 }[line.priority]);
    assert.equal(Boolean(rule.interrupts), line.priority === 'high', `${line.id}: a line of state cuts a lesser one`);
    assert.equal(rule.kind, line.kind);
  }
  assert.equal(voiceLine('laugh').perLife, 1);
  assert.equal(fileStem('lateLine'), 'late-line');
  assert.equal(normalizeLine({ id: 'x', trigger: ['death', 'kill'] }).triggers.kill, 1);
  assert.equal(VOICE_LINE_DECLARATIONS.length, VOICE_LINE_LIST.length);
});

test('a moment gives its lines in order: the most particular moment first, the wildcard and the grunt last', () => {
  const said = (tags, options) => linesFor('k', tags, options).map((say) => say.line);
  assert.deepEqual(said({ death: 1, minorLethal: 1, magicDeath: 1 }), ['lateLine', 'magicDefeat', 'knightFallen', 'defeat', 'deceasedStatusV1', 'deceasedStatusV2', 'iNeedAMoment', 'goodLuckForgettingMe', 'stubbedToe', 'takingToGrave', 'underworld', 'restInPieces', 'notTired', 'laugh', 'death']);
  assert.deepEqual(said(['kill', 'cleanSwordKill', 'subparKill']), ['hackSlash', 'subparStandard', 'killTaunt', 'notRightNow', 'funLifetime', 'choseNotSurvive', 'enjoyRestV1', 'goodKnight', 'goodLuckForgettingMe', 'youGetTheRest', 'workHard', 'laugh']);
  assert.deepEqual(said(['guardBreak']), ['lowerGuard', 'breakTaunt', 'offGuard']);
  assert.deepEqual(said(['dash']), ['dash', 'laugh']);
  // (his review of a dodge is for an attack narrowly avoided, not any dash)
  assert.deepEqual(said(['nearMiss']), ['deftlyDodge']);
  assert.deepEqual(said(['noSuchMoment']), []);
  // a line waiting on what it belongs to is never offered, even if its moment were raised
  assert.deepEqual(said(['riposteOvershoot']), []);
  // the Blister Ballet's own: its noise as it takes hold, and its excuse for whoever falls spinning (ahead of an
  // ordinary defeat)
  // (and, beside its noise and never in its place, his advice on how near to stand)
  assert.deepEqual(said(['vortexSpin']), ['distanceAdvice', 'vortexUse']);
  assert.deepEqual(said({ death: 1, vortexDeath: 1 }).slice(0, 2), ['vortexDefeat', 'knightFallen']);
  // how fitting a moment is scales its lines' odds: the moment's own word, the line's share of it, and its boosts
  const fallen = linesFor('v', { death: 1 }, { facts: ['overkill', 'decisive'] });
  assert.equal(fallen.find((say) => say.line === 'knightFallen').chanceScale, 3.5);
  assert.equal(fallen.find((say) => say.line === 'defeat').chanceScale, 2.5);
  assert.equal(linesFor('g', { galeDisplacement: 1.8 })[0].chanceScale, 1.8);
  assert.equal(linesFor('g', ['galeKill', 'kill'])[0].chanceScale, 3);
  // each begins when its moment says (a taunt waits for the blow to land)
  assert.equal(linesFor('k', ['guardBreak'])[0].delay, VOICE_TAGS.guardBreak.delay);
  assert.equal(linesFor('k', ['squireOpening'])[0].opens, 'squire');
});

test('a cry\'s moment gives exactly one line, by share, and it is always said; a forced moment gives only lines of state', () => {
  const cries = { sunderCall: 0, victory: 0 };
  let seed = 3;
  const rand = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (let i = 0; i < 1000; i += 1) {
    const [cry, ...rest] = linesFor('k', ['sunderInvoked'], { rand });
    assert.equal(rest.length, 0);
    assert.equal(cry.cry, true);
    cries[cry.line] += 1;
  }
  assert.ok(cries.victory > 250 && cries.victory < 450 && cries.sunderCall > cries.victory, JSON.stringify(cries));
  const forced = linesFor('v', { death: 1, magicDeath: 1 }, { force: true });
  assert.deepEqual(forced.map((say) => say.line).sort(), ['deceasedStatusV1', 'deceasedStatusV2', 'defeat', 'iNeedAMoment', 'knightFallen', 'magicDefeat', 'notTired', 'restInPieces', 'takingToGrave', 'underworld']);
  assert.equal(forced[0].line, 'magicDefeat', 'the most particular moment still first');
  assert.ok(forced.every((say) => say.force));
});

test('the rarer grunts, the likelier charge, the battle\'s opening line, and the lines given weight', () => {
  // the heavy injuries and the death grunt: much rarer than they were (the sentences of a fall keep theirs)
  for (const id of ['heavyHurt', 'heavyHurt2']) {
    assert.ok(voiceLine(id).rarity <= 0.15 && voiceLine(id).cooldown >= 20, id);
  }
  assert.ok(voiceLine('death').rarity <= 0.4, 'the death grunt now and then, not every fall');
  assert.equal(voiceLine('defeat').rarity, 0.25, 'the fall\'s sentences are as they were');
  // Charged with Defeat: the charge's likelier line, tried first
  const charge = linesFor('k', ['charge']).map((say) => say.line);
  assert.equal(charge[0], 'chargeDefeat');
  assert.equal(voiceLine('chargeDefeat').rarity, 0.14);
  assert.equal(voiceLine('chargeDefeat').cooldown, 120);
  // May the Best Man Win: one of the lines for any battle beginning
  // (and an emote's challenge: never raised by the match itself)
  assert.deepEqual(Object.keys(voiceLine('bestManWin').triggers).filter((tag) => !/^emote/.test(tag)), ['battleBegins']);
  const runtime = readFileSync(new URL('../GameRuntime.mjs', import.meta.url), 'utf8');
  assert.match(runtime, /!this\.#inPractice\(\) && knights\.length >= 2\) for \(const knight of knights\) this\.#sayMoment\(knight\.id, \['battleBegins', crowded && 'crowdedBattleBegins'\]\)/);
  // the lines that must carry weight go further down, their formants following part of the way, with more chest
  for (const id of ['chargeDefeat', 'masterCall', 'breakTaunt', 'noSpare']) {
    const voice = voiceLine(id).voice;
    assert.ok(voice.semitones <= -3.5 && voice.formants < 1 && voice.chest > 0, id);
  }
  // (2026-10-08: these were too deep with it: back to the helm every line has, its formants kept)
  for (const id of ['killTaunt', 'victory', 'thankYou', 'sunderLeave', 'remainStaggered', 'sorcery']) {
    const voice = voiceLine(id).voice;
    assert.ok(voice.semitones === undefined && voice.formants === undefined && voice.chest === undefined, id);
  }
  // ...and these, too deep even at the helm's two semitones: half a semitone down only
  for (const id of ['alwaysKnew', 'trapdoor', 'stopYou']) assert.equal(voiceLine(id).voice.semitones, -0.5, id);
  // and the ones he already carries well are left as they were
  for (const id of ['constitution', 'preferNoPain']) assert.equal(voiceLine(id).voice.semitones, undefined, id);
});

test('the repaired takes say what their words say, and every repair is a modest one', () => {
  // "And sideways!" is now "Then sideways!": its words, and the clear "then" of its own take spliced in its place; and
  // "And then up.": its own soft "and" brought up (it was there, buried under the "then")
  assert.equal(voiceLine('downUpSideways').text, 'I strike you down! And then up. Then sideways! And then back down!');
  assert.deepEqual(voiceLine('downUpSideways').voice.edits.map((edit) => Object.keys(edit)[0]), ['splice', 'lift']);
  const and = voiceLine('downUpSideways').voice.edits.find((edit) => edit.lift);
  assert.ok(and.db > 0 && and.db <= 6 && and.lift[1] - and.lift[0] < 0.2, 'the one short word');
  // the end of "longer!?" raised a little, never a new performance; and "for longer" set a little higher
  const rise = voiceLine('remainStaggered').voice.edits.find((edit) => edit.rise);
  assert.ok(rise.semitones > 0 && rise.semitones <= 3.5);
  const longer = voiceLine('remainStaggered').voice.edits.find((edit) => edit.shift);
  assert.ok(longer.semitones > 0 && longer.semitones <= 3 && longer.shift[0] >= 1.9);
  // "accept" a little deeper, its hiss softened
  const accept = voiceLine('acceptSaint').voice.edits;
  assert.ok(accept.find((edit) => edit.shift).semitones < 0 && accept.find((edit) => edit.shift).semitones >= -2);
  assert.ok(accept.find((edit) => edit.lift).db < 0);
  // buried words lifted a touch, never pasted in
  for (const id of ['neverThought', 'notFall']) {
    for (const edit of voiceLine(id).voice.edits.filter((e) => e.lift)) assert.ok(edit.db > 0 && edit.db <= 3, id);
  }
  // Why I Should Not Fall: only dead air taken out, less than half a second of it (no word hurried)
  const cut = voiceLine('notFall').voice.edits.filter((edit) => edit.cut).reduce((sum, edit) => sum + edit.cut[1] - edit.cut[0], 0);
  assert.ok(cut > 0.2 && cut < 0.5, String(cut));
  // the Master of Swords & Sorcery: weighted, but lighter than the threats that keep their weight
  const master = voiceLine('masterCall').voice;
  assert.ok(master.semitones > voiceLine('chargeDefeat').voice.semitones && master.formants > voiceLine('chargeDefeat').voice.formants);
});

test('Fair and Square fits a clean fight either way, and is rarer than it was, behind the more particular lines', () => {
  const fair = voiceLine('fairSquare');
  assert.deepEqual(Object.keys(fair.triggers).sort(), ['fairLoss', 'fairWin']);
  assert.ok(fair.rarity <= 0.12 && fair.cooldown >= 240);
  // a win: every particular kill comes first, only the plain kill after it
  for (const tag of ['rushedKill', 'leaderFelled', 'killStreak3', 'cleanSwordKill', 'gauntletKill']) assert.ok(VOICE_TAGS[tag].rank > VOICE_TAGS.fairWin.rank, tag);
  assert.ok(VOICE_TAGS.fairWin.rank > VOICE_TAGS.kill.rank);
});
