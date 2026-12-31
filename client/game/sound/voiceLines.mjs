// Every line the Spellblade has, declared once. This file is the whole of what a line is: its words, when it may be
// said, how rarely, how it ranks, what the Credits say of it, and how its recording is processed. Everything else
// follows from here: the director's rules (voiceRules.mjs VOICE_LINES), the subtitles and the Credits' voice library
// (client/ui/voiceLibrary.mjs), and the recording tool's presets (tools/audio/voice-ingest.mjs).
//
// TO ADD A LINE: declare it below, drop its recording in tools/audio/inbox/ (named after its id, or its `file`), and
// run `npm run voice`. That converts, trims, levels and helms the take, writes it to client/assets/voice, registers it,
// and checks the lot. No other file needs touching unless the line belongs to a moment the game does not raise yet.
//
//   {
//     id: 'lateLine',                          // its name everywhere (camelCase; its files are late-line-1.m4a ...)
//     text: 'NOOoo! I am going to be late!',   // the words: the subtitle and the Credits' transcript
//     trigger: 'minorLethal',                  // the moment(s) it may be said at (VOICE_TAGS): 'a', ['a', 'b'], or
//                                              // { a: 1, b: 3 } (b three times as likely)
//     boost: { interrupted: 1.4 },             // other facts of the moment that make it likelier (VOICE_FACTS)
//     priority: 'high',                        // 'high' cuts a lesser line (a death, a cry); 'normal' waits its turn;
//                                              // 'low' never cuts anything
//     rarity: 0.12,                            // the chance it is said when its moment comes (0..1)
//     cooldown: 180,                           // seconds before the same knight may say it again ([a, b]: a spread)
//     section: 'Defeat & Death',               // where it stands in the Credits (VOICE_SECTIONS), authored here
//     credits: { title, description, note },   // the Credits' voice library: when he says it, and the dry word on it
//     // optional: kind: 'exertion' (a grunt, a breath: no subtitle, never counted as a sentence); gain; perLife: 1;
//     // order (within a moment: higher is tried sooner, the wildcard and the grunt last); coming: 'Blister Ballet'
//     // (recorded or declared ahead of what it belongs to: never said until that exists); file: 'GoingToBeLate.mp3'
//     // (its recording's name in the inbox, if not its id); aliases; voice: { drive, rmsDb, expandBelowDb } (how its
//     // take is processed: the grit, the level, an eased expander for a line with a soft tail, and for a line that
//     // must carry weight: semitones further down, formants: how much of them stays put (0.6: a bigger chest), chest dB;
//     // edits: small repairs in the recording's own seconds: { cut: [a, b] } dead air out, { splice: [a, b], from:
//     // [c, d] } a clearer word of the same take in its place, { lift: [a, b], db } a buried word up, { rise: [a, b],
//     // semitones } a flat ending raised, { glide: [a, b], semitones } a word's onset begun that far off and swooping
//     // back by b, { shift: [a, b], semitones } a word set higher or deeper throughout; see tools/audio/knight_voice.py);
//     // parts: ['Wait, wait!!...', '...I TRICKED you!'] (a line said in parts, each when the game says so: its
//     // recordings are its parts in order, one take each, cut from one master with windows: see RECORDING.md);
//     // reply: true (an ordinary remark fit to be said back at a foe who has just spoken: the final duel's answer);
//     // (a part may be { words, beats, loop }: loop, the seconds it goes round in without a pause, while it is kept up:
//     // VoiceBank.sustain)
//     // apartFrom: ['killTaunt'] (lines too like this one: neither is said by the same knight soon after the other);
//     // cumulative: true (a line in parts subtitled as far as it has got, the Sunder sentence's way: otherwise each part
//     // is subtitled on its own);
//     // beats: [{ words: 'The Abyss calls me...' }, { at: 2.9, words: 'hello?' }] (a line with a pause that carries the
//     // joke, subtitled a beat at a time as he gets to it: each later beat begins `at` seconds into its recording, as
//     // edits are timed; the recording tool works out where that falls in the finished take. A part may have its own:
//     // parts: [..., { words: 'Three!.. where's the flee?', beats: [...] }]);
//     // outlasts: 'abyss' (begun as he falls: the fall's own death does not cut it short);
//     // lecture: true (one long speech in parts, said through everything but his own defeat: voiceLecture.mjs)
//   }
//
// A moment is raised by the game with its tags (voiceMoments.mjs, GameRuntime.mjs): linesFor() gives the lines
// subscribed to them, the most particular moment's first; the director (voiceRules.mjs) says the first that passes
// its odds, cooldown and rank. So a new joke for an old moment is one declaration; only a new kind of moment needs
// code (deciding that it has happened). Pure data and pure functions, so all of it is tested.

// Where each line stands in the Credits' library, authored on the line itself (never worked out from its triggers):
// his voice in its sections, then the sounds of the fight he makes.
export const VOICE_SECTIONS = Object.freeze({
  voice: Object.freeze(['Battle & Abilities', 'Challenges & Pursuit', 'Kills & Triumphs', 'Defeat & Death', 'Remarks & Oddities', 'Team']),
  sounds: Object.freeze(['Exertions', 'Injury']),
});

// how much likelier some lines are at their fitting moment
export const DEFEAT_ON_LOSS = 2.5;            // "But I am a knight!" on the fall that loses the match
export const KNIGHT_FALLEN_OVERKILL = 3.5;    // "The Knight has fallen!" after a blow far heavier than it needed to be
export const GALE_KILL = 3;                   // the wind's jibe when the drop it threw them into is what killed them
export const MINOR_LETHAL_INTERRUPTED = 1.4;  // "I am going to be late!" when the little blow cut something short
export const PLAN_FAILED = 4;                 // "But I am a knight!" when he is felled waiting on his own announced plan

// The moments a line can be said at. rank: when a moment carries several tags, the lines of the higher-ranked (more
// particular) one are tried first; delay: how long after the moment a line of it begins (s); cry: exactly one of its
// lines is said, always, chosen by share (an ultimate's own cry); opens: saying a line of it opens a window the game
// watches (the squire's question); future: nothing raises it yet (it waits on what it belongs to).
export const VOICE_TAGS = Object.freeze({
  // --- the one who falls
  matchLost: { rank: 70, delay: 0.4, about: 'the match is lost (heard by the one who lost it)' },
  minorLethal: { rank: 60, about: 'felled by a very small blow: no overkill, no ultimate, no fall' },
  chivalryDeath: { rank: 56, about: 'felled during Spells & Chivalry' },
  vortexDeath: { rank: 55, about: 'felled during Blister Ballet, or still dizzy from it' },
  fairLoss: { rank: 45, about: 'felled by a sword after a real exchange of blows with the one who felled him' },
  appeal: { rank: 5, about: 'felled, and nothing else said of it: his case made late, until he returns (the runtime times it)' },
  magicDeath: { rank: 50, about: 'felled by a spell or the burn it left' },
  doomInterrupted: { rank: 99, about: 'felled while spelling a threat (what was left of it never said)' },
  matchDecided: { rank: 58, about: 'felled by the blow that wins the match against him' },
  committedDeath: { rank: 48, about: 'felled while committed to an attack: mid-swing, dashing, or charging or rushing at a foe' },
  fellSkyward: { rank: 16, about: 'felled on the ground and falling back (the blow from in front), his eyes level or raised' },
  restingBadly: { rank: 15, about: 'felled on the ground somewhere inconvenient: torn ground, a ramp, or alight' },
  fellBack: { rank: 14, about: 'felled on the ground and falling back (the blow from in front)' },
  death: { rank: 10, about: 'felled' },
  // --- the one who felled them (the fallen having kept quiet)
  sunderSentenceKill: { rank: 97, delay: 0.3, about: 'a foe felled near the end of the Sunder sentence (they left)' },
  sunderKill: { rank: 95, delay: 0.45, about: 'a kill by a Sundering blow or the ground it split' },
  knighthoodKill: { rank: 90, delay: 0.45, about: 'a sword kill after a run of near-perfect blows aimed high' },
  rushedKill: { rank: 82, delay: 0.5, about: 'felling a foe who had just rushed at him' },
  avengedLow: { rank: 84, delay: 0.5, about: 'felling the foe who had just left him nearly dead (and still standing himself)' },
  leaderFelled: { rank: 81, delay: 0.6, about: 'felling the knight who led the match (three kills or more, more than anyone)' },
  killStreak3: { rank: 79, delay: 0.5, about: 'his third kill without falling' },
  fleeingKill: { rank: 84, delay: 0.45, about: 'felling a foe who was sprinting away from him' },
  galeKill: { rank: 85, delay: 0.6, about: 'a kill by the drop a gust had just thrown them into' },
  practiceWin: { rank: 80, delay: 0.6, about: 'felling a Practice Yard opponent that fights' },
  steelKill: { rank: 78, delay: 0.5, about: 'felling an opponent who was still Sheathed in Steel as the killing blow landed' },
  rivalFelled: { rank: 77, delay: 0.5, about: 'felling a recurring rival: each has felled the other at least twice this match' },
  sameFoeAgain: { rank: 76, delay: 0.5, about: 'felling the same opponent repeatedly in succession' },
  gauntletKill: { rank: 75, delay: 0.45, about: 'a kill with the gauntlet' },
  cleanSwordKill: { rank: 70, delay: 0.45, about: 'a sword kill at the cleanest contact' },
  subparKill: { rank: 65, delay: 0.6, about: 'felling another player who flies a standard other than the default' },
  messyKill: { rank: 60, delay: 0.6, about: 'a kill that arrived late and messily: a burn\'s last lick, a fall' },
  fairWin: { rank: 40, delay: 0.5, about: 'felling a foe by the sword after a real exchange of blows with them' },
  kill: { rank: 10, delay: 0.45, about: 'felling anyone' },
  // --- blows
  squireOpening: { rank: 40, delay: 0.45, opens: 'squire', about: 'a blow that leaves a foe all but finished' },
  counterHit: { rank: 30, delay: 0.4, about: 'the cleanest blow, through the foe\'s own swing' },
  blowDealt: { rank: 5, delay: 0.3, about: 'any blow landed (never a burn\'s lick)' },
  blowTaken: { rank: 5, delay: 0.3, about: 'any blow taken and survived' },
  hurt: { rank: 6, about: 'a real blow taken and survived' },
  coldHurt: { rank: 8, about: 'a small blow, after a long while unhurt' },
  heavyHurt: { rank: 7, about: 'a severe blow taken and survived' },
  winStreakFirstHurt: { rank: 36, delay: 0.35, about: 'surviving the first hit of a scored match entered on a winning streak' },
  firstSwing: { rank: 7, about: 'his first sword swing after a lull, as it begins' },
  finalStrike: { rank: 12, about: 'the heavy third strike swung at a foe it would fell, as it begins' },
  longChain: { rank: 8, delay: 0.1, about: 'his sword chain carrying on past its third strike' },
  engage: { rank: 25, delay: 0.25, about: 'the first blow he lands in a fresh encounter with a foe' },
  standsGround: { rank: 32, delay: 0.15, about: 'after giving ground to a foe, he turns and swings at them' },
  nearMiss: { rank: 10, delay: 0.25, about: 'a foe\'s sword swung at him missing as he moves' },
  steelSave: { rank: 42, delay: 0.5, about: 'a blow on Sheathe in Steel that left him badly hurt but standing' },
  survivedLow: { rank: 15, delay: 0.5, about: 'a blow that left him badly hurt but standing' },
  hurtToReady: { rank: 25, delay: 0.5, about: 'a blow taken that filled his Prowess' },
  heavySwing: { rank: 5, about: 'the heavy strike (and every Sundering slam) swung' },
  lightSwing: { rank: 5, about: 'a lighter strike swung' },
  bladeSnag: { rank: 20, delay: 0.55, about: 'the blade truly caught on some small furnishing in passing' },
  edgeRefusal: { rank: 30, delay: 0.2, about: 'he came to the edge of the ground he will fight on and could not make himself leave it (Edge of Victory)' },
  deniedOpening: { rank: 25, delay: 0.5, about: 'the same foe has blocked, parried or slipped his sword again and again' },
  miracle: { rank: 45, delay: 0.5, about: 'a heavy blow that leaves him alive with almost nothing' },
  lastStand: { rank: 35, delay: 0.4, about: 'struck while very low, the foe still a danger' },
  losingFace: { rank: 30, delay: 0.4, about: 'struck while clearly losing: low, and the foe comfortably ahead' },
  worthyFoe: { rank: 30, delay: 0.3, opens: 'finalDuel', about: 'the first blow of a fresh encounter with a foe, both still whole' },
  strikeCount: { rank: 28, delay: 0.2, opens: 'threeStrikes', about: 'his first sword blow on a foe in a fresh encounter, both still whole (the count of strikes may begin)' },
  matchPoint: { rank: 27, delay: 0.25, about: 'one kill from winning a scored match, in a fresh encounter (once a match)' },
  challengerBrief: { rank: 60, delay: 0.7, about: 'the challenger of the final duel felled quickly and cheaply after the quest continued' },
  regenWait: { rank: 30, about: 'a blow survived that left him low (its reveal waits until he has regenerated out of danger)' },
  // --- guards and balance
  catastrophicGuardBreak: { rank: 40, delay: 0.7, about: 'a guard broken by a Sundering blow' },
  guardBreak: { rank: 20, delay: 0.7, about: 'a guard broken' },
  guardClaim: { rank: 24, delay: 0.1, about: 'raising his guard against a foe close by and swinging at him (its claim disproved if that guard breaks)' },
  sunderStaggerBreak: { rank: 40, delay: 0.6, about: 'a knight\'s balance broken by one who is Sundering' },
  staggerBreakInflicted: { rank: 20, delay: 0.6, about: 'a knight\'s balance broken' },
  staggerEscaped: { rank: 20, delay: 0.2, about: 'a foe whose balance he broke finding it again before he struck them' },
  corpseExercise: { rank: 35, delay: 0.2, about: 'repeatedly crouching beside a fallen opponent' },
  massiveSunder: { rank: 40, delay: 0.5, about: 'one Sundering slam\'s split ground catching two knights' },
  rescued: { rank: 30, delay: 0.7, about: 'near his end, and his threat felled, thrown or broken by somebody else' },
  // --- spells and the gauntlet
  spellCast: { rank: 20, about: 'a spell leaving the hand' },
  projectileGather: { rank: 25, delay: 0.12, about: 'a spell that flies (a Fireball, a Frostfire) gathering in the palm' },
  steelCalled: { rank: 20, delay: 0.45, about: 'calling Sheathe in Steel, as the armour hardens' },
  steelTurn: { rank: 20, delay: 0.35, about: 'Sheathe in Steel turning a spell aside' },
  galeDisplacement: { rank: 20, delay: 0.7, about: 'a gust really moving someone (likelier the harder it threw them)' },
  galeDismissal: { rank: 21, about: 'a moment after a gust really moved a foe who is still alive and not falling to their end' },
  frostChill: { rank: 22, delay: 0.35, about: 'his Frostfire leaving a living foe meaningfully chilled' },
  fireballThrown: { rank: 20, delay: 0.1, about: 'his own Fireball thrown: it has left the hand, on its way to wherever it was aimed' },
  magicHelped: { rank: 15, delay: 0.4, about: 'his own Fireball or Frostfire landing on a foe' },
  launched: { rank: 5, delay: 0.4, about: 'thrown off his feet by a gust\'s heart' },
  rebuttalOpening: { rank: 40, delay: 0.25, about: 'the gauntlet landing on a foe who has just spoken and is nearly beaten' },
  gauntletHit: { rank: 20, delay: 0.3, about: 'the gauntlet landing' },
  gauntletThrow: { rank: 5, about: 'the gauntlet thrown' },
  swordThrown: { rank: 24, delay: 0.1, about: 'his own sword, thrown at somebody' },
  // --- the ultimate
  sunderInvoked: { rank: 100, delay: 0.05, cry: true, about: 'Sunder All That Rusts invoked: its cry' },
  chivalryInvoked: { rank: 100, delay: 0.05, cry: true, about: 'Spells & Chivalry invoked: its cry' },
  // (the greater one: one of its lines in the silence before the bell, in turn, and never the same twice running)
  championInvoked: { rank: 100, delay: 0.2, cry: true, about: 'the greater Spells & Chivalry invoked: what he says before the bell' },
  championMoves: { rank: 24, about: 'as the champion, some moves into the fight (about every other use, the next of them in turn: ChampionWords)' },
  championKill: { rank: 88, delay: 0.45, about: 'felling a foe as the champion' },
  championAlone: { rank: 18, about: 'the champion, himself again, and nobody near enough to fight (once a use)' },
  championExemplify: { rank: 84, delay: 0.15, about: 'performing an Exemplify move as the champion of Stabborn' },
  championGuardBreak: { rank: 80, delay: 0.45, about: 'breaking a foe\'s guard as the champion of Stabborn' },
  championShattered: { rank: 92, delay: 0.25, about: 'having Paragone\'s Mantle shattered early' },
  championEnded: { rank: 86, delay: 0.35, about: 'returning from Paragone when the hymn ends' },
  allNaturalDisasterBase: { rank: 100, delay: 0.05, about: 'All-Natural Disaster invoked without elemental infusion' },
  allNaturalDisasterInfused: { rank: 100, delay: 0.05, about: 'All-Natural Disaster invoked with elemental infusion' },
  ultimateActive: { rank: 5, delay: 1.1, about: 'an ultimate taking hold' },
  sunderSentence: { rank: 30, about: 'the first slam of a Sunder driven into the ground (the sentence, a word to a slam, may begin)' },
  vortexSpin: { rank: 20, delay: 0.3, about: 'Blister Ballet at full spin (once, as it takes hold)' },
  sunderHeavy: { rank: 22, about: 'a Sundering slam swung once its cry is over (once a Sunder, and only if the sentence has not begun)' },
  chivalryShown: { rank: 22, about: 'during Spells & Chivalry, once that activation has seen both a spell cast and a sword swung (once an activation)' },
  riposteOvershoot: { rank: 20, future: true, about: 'a Riposte or lunge carrying him over an edge' },
  // --- getting about
  dash: { rank: 5, about: 'a dash' },
  jump: { rank: 5, about: 'a jump' },
  hardLanding: { rank: 5, delay: 0.15, about: 'a hard landing' },
  sprintUnderPressure: { rank: 5, about: 'breaking into a sprint with a foe at his heels' },
  charge: { rank: 10, delay: 0.1, about: 'sprinting straight at a foe, closing fast' },
  steelCharge: { rank: 12, delay: 0.08, about: 'Sheathed in Steel, beginning a dash straight at a foe nearby (said as the dash begins, whether or not it lands)' },
  pursuit: { rank: 10, delay: 0.2, about: 'chasing a foe who is running from him' },
  arrive: { rank: 8, delay: 0.3, about: 'the first foe he meets since he (re)spawned' },
  battleBegins: { rank: 15, delay: 0.6, about: 'a battle beginning: a match (any but the Practice Yard) under way' },
  lull: { rank: 5, about: 'a genuine lull: nobody near, nothing struck or swung for a while' },
  abyssFall: { rank: 30, about: 'falling past saving into the Abyss (said as he falls)' },
  recklessSurvived: { rank: 20, delay: 0.3, about: 'still alive a few seconds after a reckless commitment: charging, dashing or ramming into a foe while low, or into two of them' },
  tombstoneSprint: { rank: 15, about: 'sprinting while low and burning, with a threat near (once a life)' },
  fleeDownward: { rank: 12, about: 'fleeing a foe close behind at a sprint, looking at the ground for a moment' },
  losingRun: { rank: 20, delay: 0.9, about: 'back on his feet after his third fall in a row without a kill of his own' },
  lateClock: { rank: 20, about: 'the last 25 seconds of a timed match, while he is not the one winning it (once a match)' },
  standoff: { rank: 6, about: 'a foe facing him at a distance, nothing struck or swung for a while: time enough to begin spelling a threat' },
  // --- the batch of 2026-10-07
  crowdedBattleBegins: { rank: 16, delay: 0.6, about: 'a battle beginning with at least three other Spellblades on the field (never the Practice Yard)' },
  othersDueling: { rank: 12, delay: 0.3, about: 'two other knights trading blows with each other some way off, in his sight, while he stays out of it (once a match)' },
  thirdPartyKill: { rank: 83, delay: 0.5, about: 'felling with a projectile, from outside their fight, a foe who was trading blows with someone else a moment ago' },
  passingKill: { rank: 86, delay: 0.45, about: 'felling with a projectile a foe sprinting across or past him (not at him, not away)' },
  fairDuelKill: { rank: 41, delay: 0.5, about: 'felling a foe by the sword after a real exchange of blows, the match going on (not the blow that wins it)' },
  matchDragging: { rank: 18, about: 'well into a timed match he is not winning (tied or behind), before its last stretch (once a match)' },
  steelRamHit: { rank: 22, delay: 0.15, about: 'his Steel Dash ramming into someone, who is still standing after it' },
  beatenAgain: { rank: 19, delay: 0.9, about: 'back on his feet after falling to the same foe twice running, with no kill between (and no excuse made lately)' },
  losingRunToOne: { rank: 22, delay: 0.9, about: 'back on his feet after a losing run in which one foe felled him every time (and no excuse made lately)' },
  comebackRun: { rank: 21, delay: 0.9, opens: 'comeback', about: 'back on his feet after a losing run (and no excuse made lately): the comeback may be declared' },
  napFall: { rank: 11, opens: 'nap', about: 'felled in a match that goes on, his return to come (and no comeback under way)' },
  foeFlailing: { rank: 26, delay: 0.4, about: 'the same foe\'s sword missing him again and again in a real match, landing nothing' },
  possessedStretch: { rank: 31, delay: 0.4, about: 'struck while clearly losing, in a run of falls without a kill of his own (and no excuse made lately)' },
  // --- waiting on what they belong to
  // the menu round's own moments (client/menu/tour/tourFights.mjs): one line each time, chosen by share (the cue's
  // chance says whether he speaks at all), so the same fight does not always end in the same words
  tourBested: { rank: 20, cry: true, about: 'the menu round: a rival bested in front of the banner (burned down by his Fireball, cut down at the end of the Whirlwind)' },
  judgementSurpassed: { rank: 20, cry: true, about: 'Rampage to Renown: the laugh over, having got out of the way of the Renowner\'s judgement' },
  judgementCompensation: { rank: 20, cry: true, about: 'Rampage to Renown: he comes back before the Renowner to be paid for it' },
  judgementClaim: { rank: 20, cry: true, about: 'Rampage to Renown: the coin having missed him, he comes back for his reward' },
  tourSurrender: { rank: 20, cry: true, about: 'the menu round: a rival waving a white flag at him' },
  // the Attack Effort series (effortString.mjs): each blow traded between two knights says the next effort of one string
  exchangeEffort1: { rank: 8, about: 'the first blow of an exchange with a foe in reach: the string of efforts begins' },
  exchangeEffort2: { rank: 8, about: 'the next blow of that exchange, by either of them: the second effort' },
  exchangeEffort3: { rank: 8, about: 'the next blow of that exchange: the third effort' },
  exchangeEffort4: { rank: 8, about: 'the next blow of that exchange: the fourth effort' },
  exchangeEffort5: { rank: 8, about: 'the next blow of that exchange: the fifth and last effort, the string done' },
  lastStandSwing: { rank: 9, about: 'swinging at a foe in reach with almost no health left: his last stand' },
  hazardLeftBehind: { rank: 24, delay: 0.3, about: 'walking away from a live area-denial field he made a moment ago' },
  hazardWatched: { rank: 23, delay: 0.2, about: 'looking at a live area-denial field nearby for a while, standing outside it' },
  // emotes (shared/sim/emotes.mjs): said on purpose, one line by share, always (the runtime forces it)
  emoteChallenge: { rank: 45, cry: true, about: 'an emote: a challenge thrown at whoever is about' },
  emoteBoast: { rank: 45, cry: true, about: 'an emote: a boast' },
  emoteThanks: { rank: 45, cry: true, about: 'an emote: thanks, after his fashion' },
  emoteLaugh: { rank: 45, cry: true, about: 'an emote: a laugh' },
  emoteRefuse: { rank: 45, cry: true, about: 'an emote: a refusal, with the hand out (no; no closer)' },
  emotePardon: { rank: 45, cry: true, about: 'an emote: pardon, after his fashion (after you; excuse you)' },
  emoteRally: { rank: 45, cry: true, about: 'an emote: a rally, follow me' },
  slushEnd: { rank: 20, about: 'the menu round\'s Slush: the slush he made of a rival, scooped up and drunk (the take is the drinking)' },
  teamEngage: { rank: 25, delay: 0.2, about: 'a team engagement beginning' },
  teamAssistance: { rank: 25, future: true, delay: 0.2, about: 'calling for assistance or squire support' },
  markEnemy: { rank: 35, delay: 0.1, about: 'marking an enemy target for teammates' },
  allyDefected: { rank: 20, future: true, delay: 0.3, about: 'a former ally appearing on the opposing side' },
  allySavedMe: { rank: 28, delay: 0.3, about: 'an ally meaningfully saves or assists the speaker by felling their threat' },
  allyBlunder: { rank: 26, delay: 0.3, about: 'an ally falls to an obvious mistake, the abyss, or a blunder' },
  teamRegroup: { rank: 20, future: true, about: 'calling allies to regroup' },
  teamAdvance: { rank: 20, future: true, about: 'ordering an advance away from safety' },
  teamRally: { rank: 20, future: true, about: 'rallying teammates' },
  // --- Fight-and-Flight, siege machinery, and new combat moments (October 2026 packet)
  flightElevatedKill: { rank: 88, delay: 0.5, about: "killing an enemy substantially below him during powered flight" },
  flightRotorHit: { rank: 35, delay: 0.2, about: "Fight-and-Flight rotor striking an enemy in flight" },
  flightRotorNear: { rank: 25, delay: 0.4, about: "Fight-and-Flight rotor spinning fast near an enemy" },
  flightRotorSustained: { rank: 18, delay: 0.5, about: "sustained powered flight while rotor spins near enemies" },
  apparatusHit: { rank: 28, delay: 0.35, about: "enemy damaging a working siege apparatus while operator fights back" },
  rotorDestroyedSurvive: { rank: 55, delay: 0.6, about: "Fight-and-Flight rotor destroyed while operator survives" },
  flightTakeoff: { rank: 20, delay: 0.3, about: "launching into powered flight with enemies present" },
  flightHoverHigh: { rank: 19, delay: 0.4, about: "hovering high above an opponent during powered flight" },
  flightBoltBurst: { rank: 22, delay: 0.2, about: "firing bursts of repeater bolts" },
  machineDisabledElevated: { rank: 25, delay: 0.5, about: "machine disabled while holding high ground" },
  pistonWindup: { rank: 30, delay: 0.1, opens: "handshake", about: "SO-FIST-ICATION piston windup with enemy in path" },
  handshakePayoff: { rank: 35, delay: 0.25, about: "earned payoff when piston knocks back target" },
  tranquilizerVolley: { rank: 26, delay: 0.3, opens: "tranquilizer", about: "substantial repeating-crossbow volley against a living opponent" },
  tranquilizerPayoff: { rank: 76, delay: 0.35, about: "earned payoff when felling the tranquilizer target" },
  renderDisabledSetup: { rank: 26, delay: 0.3, opens: "troubleshoot", about: "repeated strikes against stubborn standing opponent" },
  foundDisablePayoff: { rank: 72, delay: 0.45, about: "earned payoff when target is disabled" },
  interruptedRepeated: { rank: 24, delay: 0.3, about: "repeated voice interruptions in same encounter" },
  preKillThreat: { rank: 15, delay: 0.2, about: "threatening an opponent near demise" },
  lowContribution: { rank: 12, delay: 0.5, about: "combatant contributing conspicuously little" },
  prowessDepleted: { rank: 20, delay: 0.4, about: "prowess drained under attack" },
  spellMiss: { rank: 15, delay: 0.3, about: "missing an attack against enemy spellcaster" },
  quickMultikill: { rank: 82, delay: 0.4, about: "two or more rapid kills" },
  machineTakeover: { rank: 20, future: true, about: "attempting to commandeer an enemy siege machine" },
  // --- November 2026 packet (15 newly recorded Spellblade lines)
  closeSwordThreat: { rank: 8, delay: 0.15, about: 'facing a nearby foe with sword in hand before striking' },
  contestedZone: { rank: 25, delay: 0.2, about: 'advancing or clearing a contested capture zone' },
  threatenedCircleApproach: { rank: 24, delay: 0.3, about: 'running alongside a teammate toward an enemy-contested point' },
  quickCloseMultikill: { rank: 83, delay: 0.1, about: 'after rapid close-range kills, during a short lull' },
  sainthoodClaimed: { rank: 30, about: 'facing another knight who flies the herald of St. Perry the Plain (the rest of it said on parrying that same knight)' },
  knightUnleashed: { rank: 31, delay: 0.1, about: 'deliberately letting go of, or throwing, another knight from Medescision at speed' },
  withdrawingUnderPressure: { rank: 14, delay: 0.2, about: 'withdrawing under attack while denying retreat' },
  shameOpening: { rank: 29, delay: 0.3, opens: 'shame', about: 'first knight opens a rare shame dialogue scene in a fresh encounter' },
  shameAnswer: { rank: 35, delay: 0.2, about: 'second knight answers the shame inquiry' },
  feastAnswer: { rank: 35, about: 'a foe nearby has just told him to feast his eyes: he takes it at its word' },
  shamePayoff: { rank: 36, delay: 0.25, about: 'first knight concludes the shame dialogue' },
  pursuitThreat: { rank: 11, delay: 0.2, about: 'pursuing a foe or escaping pursuit' },
  ramCharging: { rank: 25, delay: 0.1, about: 'committing to a SO-FIST-ICATION ram charge' },
  antiAirAttack: { rank: 32, delay: 0.25, about: 'attacking an enemy-operated airborne Fight-and-Flight apparatus' },
  opponentsResistance: { rank: 26, delay: 0.5, about: 'warning that resistance makes the enemy harder to defeat — repeated resistance or guard' },
  galeVictimDisplacement: { rank: 22, delay: 0.2, about: 'forcibly displaced by another character\'s Gale' },
  // --- November 23, 2026 packet (26 newly recorded Spellblade lines)
  fireReaction: { rank: 35, delay: 0.2, about: 'unexpected burning, sustained fire damage, or entering a hazardous fire field' },
  violentReversal: { rank: 38, delay: 0.1, about: 'sudden violent reversal during apparent confidence, parry, backlash, freeze, unexpected launch or fall' },
  allyHazardApproach: { rank: 26, delay: 0.3, about: 'an ally approaching a hostile live persistent elemental field' },
  burialPursuit: { rank: 25, delay: 0.2, about: 'pursuing, being pursued, or leading a foe toward unfavorable terrain' },
  persistentHazardCreated: { rank: 22, delay: 0.2, about: 'creating a persistent elemental field or securing an objective' },
  lightningCharge: { rank: 101, delay: 0.1, about: 'holding All-Natural Disaster with Full Lightning, picking where to arrive' },
  displacedBeyondReach: { rank: 44, delay: 0.15, about: 'a foe he himself just displaced beyond melee reach' },
  galeInfusedDisasterRange: { rank: 24, delay: 0.2, about: 'preparing a ranged attack against a distant foe, especially Gale-infused Disaster' },
  lightningSlamArrival: { rank: 28, delay: 0.15, about: 'Lightning arrival slam or dramatic impact' },
  drawnOutSwordWin: { rank: 74, delay: 0.5, about: 'defeating a durable opponent after several successful sword hits' },
  vortexCatch: { rank: 25, delay: 0.2, about: 'an opponent caught in Blister Ballet or rotational combat' },
  galeContestedClear: { rank: 26, delay: 0.3, about: 'clearing or defending a contested area, particularly with Gale' },
  stubToePain: { rank: 30, delay: 0.1, about: 'disproportionate reaction to a minor or sudden painful impact' },
  disasterDisplacement: { rank: 23, delay: 0.2, about: 'completing significant Lightning displacement or dramatic landing' },
  disasterPredicament: { rank: 25, delay: 0.1, about: 'a genuinely disastrous personal predicament' },
  disasterInvocation: { rank: 100, delay: 0.05, about: 'All-Natural Disaster alternative invocation' },
  hillRetreat: { rank: 22, delay: 0.25, about: 'retreating from contested elevated terrain or falling on a hill' },
  galeSilentTreatment: { rank: 32, delay: 0.2, about: 'Gale genuinely interrupting another knight who is speaking' },
  waitIStabbedSetup: { rank: 27, delay: 0.15, opens: 'waitIStabbed', about: 'feigned pause in sword combat before a strike' },
  fightFlightTerminalCommitted: { rank: 35, delay: 0.2, about: 'committed Flight to the Valkyrie while retaining steering' },
  criticalCrashApproach: { rank: 30, delay: 0.2, about: 'critically damaged Fight-and-Flight apparatus approaching crash' },
  whirlActivated: { rank: 25, delay: 0.05, about: 'initial activation of Cutting Corners' },
  notDeadYetAssault: { rank: 28, delay: 0.15, about: 'persistent or futile assault while staggered, frozen, In Denial, or nearly beaten' },
  dieOverThereSetup: { rank: 28, delay: 0.2, opens: 'dieOverThere', about: 'inquiry of where a pursued or displaced foe would prefer to die' },
  targetFrozen: { rank: 25, delay: 0.2, about: 'successfully applying Full Flash Freeze immobilization to an opponent' },
  // --- December 2026 packet (the recordings of 14 December)
  whirlNear: { rank: 26, delay: 0, about: 'Cutting Corners begun with a foe close by' },
  whirlCrowd: { rank: 27, delay: 0, about: 'Cutting Corners begun with several foes close by' },
  whirlCatch: { rank: 28, delay: 0.15, about: 'the first foe one Cutting Corners cuts' },
  grandCommit: { rank: 24, delay: 0.05, about: 'a Sword Technique or a Masterstroke begun at a foe within its reach' },
  harpooned: { rank: 33, delay: 0.25, about: 'run through by Medescision\'s harpoon, and still standing' },
  hauledIn: { rank: 27, about: 'Medescision\'s operator winding in a foe he has harpooned' },
  draggedOnLine: { rank: 29, about: 'a foe held by Don\'t Take It Out! dragged or swung well out of position' },
  newsInquiry: { rank: 37, about: 'a barrage of Spearer of Bad News that keeps striking the same foe' },
  newsTooMuch: { rank: 96, about: 'that foe dying of it while he is still asking' },
  spearerKill: { rank: 74, delay: 0.5, about: 'a kill at the end of a long barrage of Spearer of Bad News' },
  machineChallenge: { rank: 26, delay: 0.1, opens: 'manOverMachine', about: 'on foot, going at a siege machine an enemy is operating' },
  challengeAbandoned: { rank: 34, about: 'withdrawing from the machine he has just challenged' },
  ultimateThwarted: { rank: 87, delay: 0.6, about: 'felling a foe whose Masterstroke had accomplished nothing yet' },
  ownUltimateWasted: { rank: 40, delay: 0.6, about: 'his own Masterstroke over, having touched nobody' },
  magicFailed: { rank: 23, delay: 0.2, about: 'a spell asked for again and again while it is not ready, or cut short in his hand' },
  conclusionNear: { rank: 29, delay: 0.3, about: 'a match nearly decided, whoever is winning it (once a match)' },
  boastUpheld: { rank: 71, delay: 0.6, about: 'a kill soon after he has spoken well of himself' },
  humbled: { rank: 46, about: 'felled soon after he has spoken well of himself' },
  burialKill: { rank: 94, delay: 0.5, about: 'felling the foe he had just offered a good burial spot' },
  mishapWitnessed: { rank: 20, delay: 0.7, about: 'another knight dying beside him of nobody\'s doing but their own' },
  groundedPerspective: { rank: 98, delay: 0.6, about: 'the feed has just said that somebody attained a grounded perspective' },
  addressedKill: { rank: 72, delay: 0.5, about: 'felling a foe soon after saying something to them' },
  lectureInterrupted: { rank: 98, delay: 0.35, about: 'felled in the middle of his long lecture' },
  speechInterrupted: { rank: 47, delay: 0.2, about: 'felled while saying something, his return to come' },
  returnToCome: { rank: 11, about: 'felled in a match that goes on, his return to come' },
  wordsExchanged: { rank: 17, about: 'felled soon after another Spellblade beside him has said something' },
  lecture: { rank: 1, about: 'the long lecture (voiceLecture.mjs decides when)' },
  prolongedExertion: { rank: 9, delay: 0.1, about: 'an effort that goes on and on: a Cutting Corners held for many turns, or dragged about on a harpoon\'s line' },
  stopPretendingWin: { rank: 73, delay: 0.5, about: 'turning the tide after a prolonged disadvantage or duel' },
});

// Facts of a moment that never raise a line by themselves, only make one likelier (a line's `boost`)
export const VOICE_FACTS = Object.freeze(['interrupted', 'overkill', 'decisive', 'highSwing', 'planFailed', 'victimSpoke', 'constitutionBoasted', 'selfDisplaced', 'flatBack', 'inDenial', 'minorUnhurt', 'midLaugh', 'challengeLost', 'gloryAnnounced', 'losing', 'lightningCharge']);

export const VOICE_LINE_DECLARATIONS = Object.freeze([
  // --- the breath of things: exertions (heard often, each on its own short cooldown; they never cut anything)
  {
    id: 'effort', kind: 'exertion',
    text: '(HIYAAAAH!)',
    trigger: { heavySwing: 1, lightSwing: 0.2, lastStandSwing: 1 },
    priority: 'low', rarity: 0.22, cooldown: 5, gain: 0.75,
    section: 'Exertions',
    credits: { title: 'Hiyaaaah', description: 'Occasionally, behind a hard sword swing.', note: 'The sword did not swing itself.' },
    voice: { drive: 2.4, rmsDb: -16 }, aliases: ['grunt', 'swing', 'attack', 'heave', 'strike'],
  },
  {
    id: 'hurt', kind: 'exertion',
    text: '(a blow taken)',
    trigger: 'hurt',
    priority: 'low', rarity: 0.35, cooldown: 4, gain: 0.85,
    section: 'Injury',
    credits: { title: 'Oof', description: 'After taking a proper hit.', note: 'A concise medical report.' },
    voice: { drive: 2.2, rmsDb: -16 }, aliases: ['pain', 'hit', 'ow', 'ouch'],
  },
  {
    id: 'dash', kind: 'exertion',
    text: '(a quick breath out)',
    trigger: 'dash',
    priority: 'low', rarity: 0.25, cooldown: 3, gain: 0.55,
    section: 'Exertions',
    credits: { title: 'Dash', description: 'A short exhale sometimes forced out by a Dash.', note: 'The distance was brief. The effort was not.' },
    voice: { drive: 1.6, rmsDb: -20 }, aliases: ['breath', 'huff', 'exhale'],
  },
  {
    id: 'jump', kind: 'exertion',
    text: '(a grunt)',
    trigger: 'jump',
    priority: 'low', rarity: 0.3, cooldown: 2.5, gain: 0.7,
    section: 'Exertions',
    credits: { title: 'Jumps', description: 'Now and then, as he jumps.', note: 'Armour is heavy. Gravity is patient.' },
    voice: { drive: 2.2, rmsDb: -19 }, aliases: ['hop', 'leap'],
  },
  {
    id: 'fistEffort', kind: 'exertion',
    text: 'HYA!',
    trigger: 'gauntletThrow',
    priority: 'low', rarity: 0.55, cooldown: 1.5, gain: 0.8,
    section: 'Exertions',
    credits: { title: 'Gauntlet Effort', description: 'A short exertion behind the thrown gauntlet.', note: 'The throw is not effortless.' },
    voice: { drive: 2.4, rmsDb: -16 }, aliases: ['hya', 'hiyah', 'hiyaah', 'punch'],
  },
  // --- falling
  {
    id: 'lateLine',
    text: 'NOOoo! I am going to be late!',
    trigger: 'minorLethal', boost: { interrupted: MINOR_LETHAL_INTERRUPTED },
    priority: 'high', rarity: 0.12, cooldown: 180,
    section: 'Defeat & Death',
    credits: { title: 'Late', description: 'Rarely, when a very small amount of damage proves sufficient.', note: 'Apparently he had prior commitments.' },
    voice: { drive: 2.3, rmsDb: -16 }, aliases: ['late', 'noooo'],
  },
  {
    id: 'magicDefeat',
    text: "I don't believe in magic.",
    trigger: 'magicDeath',
    priority: 'high', rarity: 0.35, cooldown: 90,
    section: 'Defeat & Death',
    credits: { title: 'Magic Defeat', description: 'Now and then when sorcery fells him, especially when the kill feed questions his belief in rocket science.', note: 'His objection does not extend to personal use.' },
    voice: { drive: 2, rmsDb: -18 },
  },
  {
    id: 'knightFallen',
    text: 'The Knight has fallen!… no longer may day arrive…',
    trigger: 'death', boost: { overkill: KNIGHT_FALLEN_OVERKILL },
    priority: 'high', rarity: 0.06, cooldown: 300,
    section: 'Defeat & Death',
    credits: { title: 'The Knight Has Fallen', description: 'Very rarely, after an especially excessive death.', note: 'The sun has been informed.' },
    voice: { drive: 2, rmsDb: -17, expandBelowDb: -42 }, aliases: ['fallen', 'knightfallen'],
  },
  {
    id: 'neverThought',
    text: 'I had never thought this day would come...',
    trigger: 'matchLost', order: 5,
    priority: 'high', rarity: 0.3, cooldown: 200,
    section: 'Defeat & Death',
    credits: { title: 'This Day', description: 'Rarely upon defeat.', note: 'It has nevertheless arrived.' },
    // (the "day" a touch up: the word the line is about)
    voice: { drive: 2, rmsDb: -17, expandBelowDb: -42, edits: [{ lift: [1.665, 1.82], db: 2.5 }] }, file: 'NeverThoughtDayCome.mp3', aliases: ['thisday', 'never', 'neverthoughtdaycome'],
  },
  {
    id: 'defeat',
    text: 'What!? But I am a knight!',
    // (planFailed: felled with a plan still announced and not yet come off: "Wait, wait!!...")
    trigger: { death: 1, matchLost: DEFEAT_ON_LOSS }, boost: { decisive: DEFEAT_ON_LOSS, planFailed: PLAN_FAILED, challengeLost: PLAN_FAILED },
    priority: 'high', rarity: 0.25, cooldown: 150,
    section: 'Defeat & Death',
    credits: { title: 'But I Am a Knight', description: 'Occasionally upon being felled. More often when that proves decisive.', note: 'His title has failed as protective equipment.' },
    voice: { drive: 2.2, rmsDb: -16 },
  },
  {
    id: 'death', kind: 'exertion',
    text: '(going down)',
    trigger: 'death', order: -10,
    priority: 'high', rarity: 0.35, cooldown: 10,
    section: 'Injury',
    credits: { title: 'Death', description: 'When he dies without a better line.', note: 'Defeat has several accepted pronunciations.' },
    voice: { drive: 2, rmsDb: -16 }, aliases: ['die', 'dying', 'dead'],
  },
  // --- over a fallen foe
  {
    id: 'newKnighthood',
    text: 'You have achieved a new form of knight hood.',
    trigger: 'knighthoodKill', boost: { highSwing: 2 },
    priority: 'normal', rarity: 0.3, cooldown: 240,
    section: 'Kills & Triumphs',
    credits: { title: 'A New Knighthood', description: 'Rarely after an especially clean or unusual kill.', note: 'The ceremony is informal.' },
    voice: { drive: 2, rmsDb: -17 }, file: 'NewKnighthoodForm.mp3', aliases: ['knighthood', 'hood', 'newknighthoodform'],
  },
  {
    id: 'neverReach',
    text: 'If you keep practicing… you will still never reach me.',
    trigger: 'practiceWin',
    priority: 'normal', rarity: 0.25, cooldown: 120, gain: 0.95,
    section: 'Kills & Triumphs',
    credits: { title: 'Never Reach Me', description: 'Rarely, after a Practice Yard victory.', note: 'Instruction has concluded.' },
    voice: { drive: 2, rmsDb: -17, expandBelowDb: -42 }, aliases: ['practicing', 'reach'],
  },
  {
    id: 'fistKill',
    text: 'I am quite soFISTicated.',
    trigger: 'gauntletKill',
    priority: 'normal', rarity: 0.35, cooldown: 180,
    section: 'Kills & Triumphs',
    credits: { title: 'SoFISTicated', description: 'Very rarely, after a gauntlet kill.', note: 'He has been waiting to say this.' },
    voice: { drive: 2, rmsDb: -17 }, aliases: ['sofisticated', 'fistkill'],
  },
  {
    id: 'hackSlash',
    text: 'You are the hack. I will be the slash.',
    trigger: { cleanSwordKill: 1, counterHit: 0.6, tourBested: 1 },
    priority: 'normal', rarity: 0.25, cooldown: 120, gain: 0.95,
    section: 'Kills & Triumphs',
    credits: { title: 'The Hack and the Slash', description: 'Occasionally, after a very clean sword kill or counter.', note: 'He has divided the responsibilities.' },
    voice: { drive: 2.2, rmsDb: -16 }, aliases: ['hack', 'slash'], reply: true,
  },
  {
    id: 'subparStandard',
    text: 'Your standard is subpar.',
    trigger: 'subparKill',
    priority: 'normal', rarity: 0.08, cooldown: 300, gain: 0.95,
    section: 'Kills & Triumphs',
    credits: { title: 'Subpar Standard', description: 'Very rarely, after killing someone flying a non-default standard.', note: 'The assessment was unsolicited.' },
    voice: { drive: 2, rmsDb: -18 }, aliases: ['standard', 'subpar'],
  },
  {
    id: 'alwaysKnew',
    text: 'I always knew that I thought this would happen.',
    trigger: { rescued: 1, messyKill: 0.35 },
    priority: 'normal', rarity: 0.35, cooldown: 300,
    section: 'Remarks & Oddities',
    credits: { title: 'Always Knew', description: 'Rarely, after luck or somebody else saves the situation.', note: 'He knew that would happen. Apparently.' },
    voice: { drive: 2, rmsDb: -17, expandBelowDb: -42, semitones: -0.5 }, aliases: ['always', 'knew'],
  },
  {
    id: 'tinManHeart',
    text: 'You have quite the heart for a Tin Man.',
    trigger: 'steelKill',
    priority: 'normal', rarity: 0.15, cooldown: 240,
    section: 'Kills & Triumphs',
    credits: { title: 'Tin Man', description: 'Rarely, after killing an opponent who was protected by Sheathe in Steel.', note: 'No cardiologist was consulted.' },
    voice: { drive: 2.0, rmsDb: -17 },
  },
  {
    id: 'workHard',
    text: "At least work hard if you can't be smart.",
    trigger: { kill: 1, tourBested: 1 }, order: -1,
    priority: 'normal', rarity: 0.08, cooldown: 210, gain: 0.95,
    section: 'Kills & Triumphs',
    credits: { title: 'Work Hard', description: 'Very rarely, over a fallen opponent.', note: 'He believes this is constructive.' },
    voice: { drive: 2.0, rmsDb: -17 }, reply: true,
  },
  {
    id: 'killTaunt',
    text: 'Good knight? That will not be you.',
    trigger: { kill: 1, tourBested: 3, emoteChallenge: 1 },
    priority: 'normal', rarity: 0.3, cooldown: 30, gain: 0.95,
    section: 'Kills & Triumphs',
    credits: { title: 'Good Knight', description: 'Now and then, over a fallen foe.', note: 'Sportsmanship, loosely interpreted.' },
    voice: { drive: 2.3, rmsDb: -16 }, reply: true,
  },
  // --- in the fight
  {
    id: 'sorcery',
    text: 'SORCERY!!',
    trigger: 'spellCast',
    priority: 'normal', rarity: 0.08, cooldown: 45,
    section: 'Battle & Abilities',
    credits: { title: 'Sorcery', description: 'Occasionally, as sorcery leaves his hand.', note: 'Apparently this clarifies matters.' },
    voice: { drive: 2.2, rmsDb: -16 }, aliases: ['spell', 'cast', 'fireball'],
  },
  {
    id: 'galeTaunt',
    text: 'What did you say? Must have been the wind…',
    trigger: { galeDisplacement: 1, galeKill: GALE_KILL },
    priority: 'normal', rarity: 0.3, cooldown: 60, gain: 0.95,
    section: 'Battle & Abilities',
    credits: { title: 'Must Have Been the Wind', description: 'Occasionally, after Gale appreciably relocates someone.', note: 'The wind has declined to comment.' },
    voice: { drive: 2, rmsDb: -17, expandBelowDb: -42 },
  },
  {
    id: 'steelBoast',
    text: 'My armor works now!',
    trigger: 'steelTurn',
    priority: 'normal', rarity: 0.3, cooldown: 75, gain: 0.95,
    section: 'Battle & Abilities',
    credits: { title: 'My Armor Works', description: 'Now and then, when Sheathe in Steel turns a spell aside.', note: '"Now." It had not, previously.' },
    // (the mouth clicks before the words cut)
    voice: { drive: 2.2, rmsDb: -16, edits: [{ cut: [0, 0.43] }] },
  },
  {
    id: 'squireSetup',
    text: 'What did the squire say to the Spellblade?',
    trigger: 'squireOpening',
    priority: 'normal', rarity: 0.1, cooldown: 240,
    section: 'Remarks & Oddities',
    credits: { title: 'The Squire', description: 'Very rarely, after leaving an opponent close to death.', note: 'He never gets to the punchline.' },
    voice: { drive: 2, rmsDb: -17 }, aliases: ['squire'],
  },
  {
    id: 'staggerDisplay',
    text: 'A staggering display.',
    trigger: 'staggerBreakInflicted',
    priority: 'normal', rarity: 0.3, cooldown: 90, gain: 0.95,
    section: 'Battle & Abilities',
    credits: { title: 'A Staggering Display', description: "Occasionally, after breaking an opponent's balance or when the kill feed witnesses a staggering display.", note: 'He noticed.' },
    voice: { drive: 2, rmsDb: -17 }, aliases: ['staggering', 'display'],
  },
  {
    id: 'lowerGuard',
    text: 'I helped you lower your guard.',
    trigger: 'guardBreak',
    priority: 'normal', rarity: 0.3, cooldown: 60, gain: 0.95,
    section: 'Battle & Abilities',
    credits: { title: 'Lower Your Guard', description: "Occasionally, after breaking an opponent's Guard.", note: 'The instruction was eventually obeyed.' },
    voice: { drive: 2, rmsDb: -17 }, aliases: ['lower', 'helped'],
  },
  {
    id: 'breakTaunt',
    text: "You should've hired a REAL guard.",
    trigger: 'guardBreak',
    priority: 'normal', rarity: 0.15, cooldown: 90, gain: 0.95,
    section: 'Battle & Abilities',
    credits: { title: 'A Real Guard', description: 'Rarely, after demonstrating a personnel concern.', note: 'Recruitment remains closed.' },
    voice: { drive: 2.3, rmsDb: -16, semitones: -4, formants: 0.65, chest: 2.5 },
  },
  {
    id: 'offGuard',
    text: 'En garde! … Off Guard!',
    trigger: 'guardBreak',
    priority: 'normal', rarity: 0.12, cooldown: 120, gain: 0.95,
    section: 'Battle & Abilities',
    credits: { title: 'Off Guard', description: "Rarely, after breaking an opponent's Guard.", note: 'The warning was brief.' },
    voice: { drive: 2.1, rmsDb: -16, expandBelowDb: -42 },
  },
  {
    id: 'steelPolished',
    text: 'I had it polished.',
    trigger: { steelCalled: 1, emoteBoast: 1 },
    priority: 'normal', rarity: 0.18, cooldown: 90, gain: 0.95,
    section: 'Battle & Abilities',
    credits: { title: 'Polished', description: 'Occasionally, when Sheathe in Steel activates.', note: 'He is omitting several details.' },
    voice: { drive: 2.0, rmsDb: -17 },
  },
  {
    id: 'rebuttal',
    text: 'I present my rebuttal.',
    trigger: 'rebuttalOpening',
    priority: 'normal', rarity: 0.5, cooldown: 120,
    section: 'Battle & Abilities',
    credits: { title: 'Rebuttal', description: 'Rarely, when an opponent has just spoken and the gauntlet has an answer.', note: 'A formal response, delivered by fist.' },
    voice: { drive: 2, rmsDb: -17 },
  },
  {
    id: 'fistThrow',
    text: 'I throw you my gauntlet.',
    trigger: 'gauntletHit',
    priority: 'normal', rarity: 0.12, cooldown: 90, gain: 0.95,
    section: 'Battle & Abilities',
    credits: { title: 'I Throw You My Gauntlet', description: 'Rarely, at very close quarters.', note: 'Tradition has been interpreted loosely.' },
    // (the hum before the words cut: it would only delay them)
    voice: { drive: 2.2, rmsDb: -16, edits: [{ cut: [0, 0.42] }] }, aliases: ['gauntlet'],
  },
  {
    id: 'bladeCaught',
    text: 'Ah! My blade caught on the edge of a flower pot! I must rest. You may slay me. Quickly!',
    trigger: 'bladeSnag',
    priority: 'normal', rarity: 0.12, cooldown: 900,
    section: 'Remarks & Oddities',
    credits: { title: 'The Flower Pot', description: 'Extremely rarely, after the blade genuinely catches on some insignificant scenery.', note: 'The surrender is non-binding.' },
    voice: { drive: 2, rmsDb: -17, expandBelowDb: -42 }, aliases: ['snag', 'flowerpot'],
  },
  // --- the ultimate
  {
    id: 'sunderCall',
    text: 'Your integrity will not suffice!',
    trigger: { sunderInvoked: 0.65 },
    priority: 'high', rarity: 1, cooldown: 0,
    section: 'Battle & Abilities',
    credits: { title: 'Sunder All That Rusts', description: 'Usually, when Sunder All That Rusts is invoked.', note: 'His definition of integrity is broad.' },
    voice: { drive: 2.4, rmsDb: -15 }, aliases: ['sunder', 'integrity', 'ultimate'],
  },
  {
    id: 'victory',
    text: 'MIGHT MAKES… KNIGHT!',
    trigger: { sunderInvoked: 0.35, sunderKill: 1, catastrophicGuardBreak: 1, sunderStaggerBreak: 1, massiveSunder: 1, tourSurrender: 2 },
    priority: 'normal', rarity: 0.3, cooldown: 120,
    section: 'Kills & Triumphs',
    credits: { title: 'Might Makes Knight', description: 'Occasionally, after force has settled the argument. Now and then, as Sunder All That Rusts is invoked.', note: 'The argument is not examined further.' },
    voice: { drive: 2.3, rmsDb: -16 }, aliases: ['win', 'might', 'cheer', 'triumph'],
  },
  // --- the wildcard
  {
    id: 'laugh',
    text: 'aaaAAH, hahaHAH!',
    trigger: { blowDealt: 1, blowTaken: 1, kill: 1, death: 1, dash: 1, launched: 1, hardLanding: 1, sprintUnderPressure: 1, spellCast: 1, ultimateActive: 1, emoteLaugh: 3 }, order: -5,
    priority: 'low', rarity: 0.02, cooldown: [45, 75], gain: 0.95, perLife: 1,
    section: 'Remarks & Oddities',
    credits: { title: 'The Laugh', description: 'Very rarely, in the middle of almost anything sufficiently reckless.', note: 'This does not narrow it down.' },
    // (its second take: a mouth click before the laugh, 0.214 s into the recording, cut with the dead air around it)
    voice: { drive: 2.2, rmsDb: -16, edits: [{ cut: [0.18, 0.224], take: 2 }] }, aliases: ['haha', 'chuckle'], reply: true,
  },
  {
    id: 'sunderLeave',
    text: 'How. Many. More. Times. Need. I. Do. This. For. You. To. LEAVE!?',
    parts: ['How.', 'Many.', 'More.', 'Times.', 'Need.', 'I.', 'Do.', 'This.', 'For.', 'You.', 'To.', 'LEAVE!?'], cumulative: true,
    trigger: 'sunderSentence',
    priority: 'normal', rarity: 0.12, cooldown: 120,
    section: 'Battle & Abilities',
    credits: { title: 'How Many More Times', description: 'Rarely, during Sunder All That Rusts. One word to a slam.', note: 'He would like you to leave.' },
    voice: { drive: 2.6, rmsDb: -15 }, file: 'SunderLeave_1.mp3', aliases: ['sunderleave', 'leave'],
  },
  {
    id: 'thankYou',
    text: 'Thank. You.',
    trigger: { sunderSentenceKill: 1, emoteThanks: 2 },
    priority: 'high', rarity: 1, cooldown: 0,
    section: 'Kills & Triumphs',
    credits: { title: 'Thank You', description: 'When an opponent dies near the end of that question.', note: 'They left.' },
    voice: { drive: 2.3, rmsDb: -16 }, file: 'ThankYouSunder.mp3', aliases: ['thankyousunder', 'thanks'],
  },
  // --- the longer scenes (each part said when the game has earned it: voiceScenes.mjs)
  {
    id: 'finalDuel',
    text: 'All of my life, I have sought a challenger, worthy of one glorious final duel... ...the quest continues.',
    parts: ['All of my life, I have sought a challenger, worthy of one glorious final duel...', '...the quest continues.'],
    trigger: 'worthyFoe',
    priority: 'normal', rarity: 0.03, cooldown: 600, perLife: 1,
    section: 'Challenges & Pursuit',
    credits: { title: 'The Final Duel', description: 'Rarely when an opponent answers his dramatic challenge inadequately.', note: 'The search criteria remain unmet.' },
    voice: { drive: 2.0, rmsDb: -17, expandBelowDb: -42 }, file: 'FinalDuelChallengerQuest.mp3', aliases: ['finalduelchallengerquest', 'quest'],
  },
  {
    id: 'herald',
    text: "HERAAAAAALD! I HAD THOUGHT I'D ASKED FOR A CHALLENGE.",
    trigger: 'challengerBrief',
    priority: 'normal', rarity: 1, cooldown: 300,
    section: 'Challenges & Pursuit',
    credits: { title: 'Herald!', description: 'Rarely when the opposition has failed to meet expectations.', note: 'A higher authority has been requested.' },
    voice: { drive: 2.4, rmsDb: -15 }, file: 'HeraldAskChallenge.mp3', aliases: ['heraldaskchallenge'],
  },
  {
    id: 'regenTrick',
    text: 'Wait, wait!!... ...ahahahaha! I TRICKED you!',
    parts: ['Wait, wait!!...', '...ahahahaha! I TRICKED you!'],
    trigger: 'regenWait',
    priority: 'normal', rarity: 0.06, cooldown: 300, perLife: 1,
    section: 'Battle & Abilities',
    credits: { title: 'The Trick', description: 'Occasionally, while waiting for an apparently deliberate recovery plan to succeed.', note: 'The plan was disclosed after succeeding.' },
    voice: { drive: 2.2, rmsDb: -16 }, file: 'WaitRegenTrick.mp3', aliases: ['waitregentrick', 'tricked'],
  },
  {
    id: 'openUp',
    text: 'When will you open up? Hold still.',
    trigger: { deniedOpening: 1, emoteChallenge: 1 },
    priority: 'normal', rarity: 0.12, cooldown: 240, perLife: 1,
    section: 'Challenges & Pursuit',
    credits: { title: 'Open Up', description: 'While attempting to hit an evasive opponent.', note: 'Cooperation would simplify matters.' },
    voice: { drive: 2.0, rmsDb: -17 }, file: 'OpenUpWhen.mp3', aliases: ['openupwhen', 'holdstill'],
  },
  {
    id: 'standFight',
    text: "No. I've had enough. I will stand. And I will fight.",
    trigger: { standsGround: 1, lastStand: 0.5, edgeRefusal: 3 },
    priority: 'normal', rarity: 0.12, cooldown: 300, perLife: 1,
    section: 'Battle & Abilities',
    credits: { title: 'Stand and Fight', description: 'When deciding to stop yielding ground and commit to the fight.', note: 'Negotiations have concluded.' },
    voice: { drive: 2.0, rmsDb: -17, expandBelowDb: -42 }, file: 'StandFight.mp3', aliases: ['standfight'],
  },
  {
    id: 'chivalryTest',
    text: 'In accordance with chivalry, I now allow you to surrender. I was merely testing you.',
    trigger: 'losingFace',
    priority: 'normal', rarity: 0.1, cooldown: 300, perLife: 1,
    section: 'Challenges & Pursuit',
    credits: { title: 'Chivalry', description: 'Rarely, when he is clearly losing.', note: 'The examination criteria were revised during testing.' },
    voice: { drive: 2.0, rmsDb: -17, expandBelowDb: -42 }, file: 'ChivalryTest.mp3', aliases: ['chivalry'],
  },
  {
    id: 'getThingOff',
    text: 'Get this thing off of me!',
    // (a harpoon through him is a much better reason than a spell in his own palm)
    trigger: { projectileGather: 1, harpooned: 7 },
    priority: 'normal', rarity: 0.05, cooldown: 120,
    section: 'Battle & Abilities',
    credits: { title: 'This Thing', description: 'Occasionally, while gathering a projectile spell. More often upon being harpooned by Medescision.', note: 'The thing was his.' },
    voice: { drive: 2.3, rmsDb: -16 }, file: 'GetThingOff.mp3', aliases: ['getthingoff', 'thing'],
  },
  {
    id: 'acceptSaint',
    text: 'I accept sainthood with my usual humility.',
    trigger: 'miracle',
    priority: 'normal', rarity: 0.35, cooldown: 300, perLife: 1,
    section: 'Battle & Abilities',
    credits: { title: 'Sainthood', description: 'Rarely, after surviving a blow that should have finished him.', note: 'The church has not been consulted.' },
    voice: { drive: 2.0, rmsDb: -17, edits: [{ shift: [0.48, 1.0], semitones: -1.5 }, { lift: [0.71, 0.82], db: -4 }] }, file: 'AcceptSaint.mp3', aliases: ['acceptsaint', 'saint'],
  },
  {
    id: 'deftlyDodge',
    text: 'Deftly dodge.',
    trigger: 'nearMiss',
    priority: 'low', rarity: 0.1, cooldown: 40,
    section: 'Battle & Abilities',
    credits: { title: 'Deftly Dodge', description: 'Occasionally after narrowly avoiding an attack.', note: 'A factual assessment of his own movement.' },
    voice: { drive: 2.3, rmsDb: -16 }, file: 'DeftlyDodge.mp3', aliases: ['deftlydodge', 'deftly'],
  },
  // --- Blister Ballet
  {
    id: 'vortexUse',
    text: 'Bleublurblurblur blurburrrbluuurrr!!',
    trigger: 'vortexSpin',
    priority: 'normal', rarity: 0.4, cooldown: 60,
    section: 'Battle & Abilities',
    credits: { title: 'Blister Ballet', description: 'Occasionally, as Blister Ballet reaches full speed.', note: 'Speech has become impractical.' },
    voice: { drive: 2.3, rmsDb: -16 }, aliases: ['vortex'],
  },
  {
    id: 'vortexDefeat',
    text: 'I was dizzy anyway.',
    trigger: 'vortexDeath',
    priority: 'high', rarity: 0.5, cooldown: 120,
    section: 'Defeat & Death',
    credits: { title: 'Dizzy Anyway', description: 'Rarely, when he dies spinning or shortly afterward.', note: 'The defense was entered after death.' },
    voice: { drive: 2, rmsDb: -17, expandBelowDb: -40 }, aliases: ['dizzy'],
  },
  // --- the fight joined, and pursued
  {
    id: 'thePlan',
    text: 'If I charge in, defeat everyone, and ignore getting stabbed, I shall achieve victory.',
    trigger: { charge: 1, emoteRally: 1, lightningCharge: 1 }, order: 2,
    boost: { lightningCharge: 4 },
    priority: 'normal', rarity: 0.09, cooldown: 180, perLife: 1,
    section: 'Battle & Abilities',
    credits: { title: 'The Plan', description: 'Rarely when charging aggressively into a fight, or while choosing where Full Lightning shall put him down.', note: 'Injury has been removed from the plan by omission.' },
    voice: { drive: 2.0, rmsDb: -17 }, file: 'AchieveVictoryViaCharge.mp3',
  },
  {
    id: 'chargeDefeat',
    text: 'I CHARRRRRGE YOU! With defeat!!',
    trigger: 'charge', order: 3,
    priority: 'normal', rarity: 0.14, cooldown: 120,
    section: 'Battle & Abilities',
    credits: { title: 'Charged with Defeat', description: 'While charging or rapidly closing on an enemy.', note: 'The accusation is delivered personally.' },
    voice: { drive: 2.5, rmsDb: -15, semitones: -4, formants: 0.6, chest: 3 }, file: 'IChargeYouDefeat.mp3',
  },
  {
    id: 'bestManWin',
    text: 'May the best man here win. There. You may lose now.',
    trigger: { battleBegins: 1, emoteChallenge: 1 },
    priority: 'normal', rarity: 0.35, cooldown: 120,
    section: 'Challenges & Pursuit',
    credits: { title: 'May the Best Man Win', description: 'Occasionally at the beginning of a duel or direct contest.', note: 'The result has been certified in advance.' },
    voice: { drive: 2.0, rmsDb: -17 }, file: 'BestmanWinYouLose.mp3',
  },
  {
    id: 'headOn',
    text: 'I confront my foes head on!',
    // most of all as he rams in Steel (the sentence demonstrated); now and then charging, or the first blow of a fight
    trigger: { steelCharge: 5, charge: 1, engage: 0.5, emoteBoast: 1 },
    priority: 'normal', rarity: 0.1, cooldown: 120,
    section: 'Challenges & Pursuit',
    credits: { title: 'Head On', description: 'When charging straight at an opponent, most of all dashing at one in Steel.', note: 'Other orientations have been rejected.' },
    voice: { drive: 2.2, rmsDb: -16 }, file: 'ConfrontHeadOn.mp3',
  },
  {
    id: 'stopRunning',
    text: 'If you stop running, I will personally ensure this is over soon.',
    trigger: { pursuit: 1, emoteChallenge: 1 },
    priority: 'normal', rarity: 0.25, cooldown: 120,
    section: 'Challenges & Pursuit',
    credits: { title: 'Stop Running', description: 'While pursuing a fleeing opponent.', note: 'Prompt service is available.' },
    voice: { drive: 2.0, rmsDb: -17 }, file: 'EnsureOverStopRun.mp3',
  },
  {
    id: 'savedFromPeace',
    text: 'Do not save yourself the trouble... I am here. And I will save you from peace.',
    trigger: 'arrive',
    priority: 'normal', rarity: 0.17, cooldown: 300,
    section: 'Challenges & Pursuit',
    credits: { title: 'Saved from Peace', description: 'When arriving at or beginning a fight.', note: 'Relief has arrived.' },
    voice: { drive: 2.0, rmsDb: -17, expandBelowDb: -42 }, file: 'ISaveYouTrouble.mp3',
  },
  {
    id: 'masterCall',
    text: 'I am the master... of SWORDS & SORCERY!!!',
    trigger: { chivalryInvoked: 1, emoteBoast: 1 },
    priority: 'high', rarity: 1, cooldown: 0,
    section: 'Battle & Abilities',
    credits: { title: 'Master of Swords & Sorcery', description: 'When activating Spells & Chivalry.', note: 'The demonstration is temporary.' },
    // (weighted, but less than the threats: a declaration, still his own voice)
    voice: { drive: 2.5, rmsDb: -15, semitones: -3.5, formants: 0.75, chest: 1.5 }, file: 'MasterSwordsSorcery.mp3',
  },
  {
    id: 'constitution',
    text: 'I have plenty of constitution left.',
    trigger: { steelSave: 1, survivedLow: 0.4, emoteBoast: 1 },
    priority: 'normal', rarity: 0.25, cooldown: 300, perLife: 1,
    section: 'Battle & Abilities',
    credits: { title: 'Constitution', description: 'Rarely after surviving while badly hurt, particularly after an appropriate Steel save.', note: 'His reserves have been self-assessed.' },
    voice: { drive: 2.0, rmsDb: -17 }, file: 'Plenty Constitution.mp3',
  },
  {
    id: 'preferNoPain',
    text: 'Despite making me stronger, I prefer not possessing pain.',
    trigger: 'hurtToReady',
    priority: 'normal', rarity: 0.3, cooldown: 300,
    section: 'Battle & Abilities',
    credits: { title: 'Prefer No Pain', description: 'Rarely after being hurt despite benefiting from the situation.', note: 'Strength has not improved the experience.' },
    voice: { drive: 2.0, rmsDb: -17 }, file: 'PreferNoPain.mp3',
  },
  {
    id: 'downUpSideways',
    text: 'I strike you down! And then up. Then sideways! And then back down!',
    trigger: 'longChain',
    priority: 'normal', rarity: 0.14, cooldown: 180,
    section: 'Battle & Abilities',
    credits: { title: 'Down, Up, Sideways', description: 'Rarely during a continuing sword sequence.', note: 'The lesson now includes direction.' },
    // (the take's "and" before "sideways" replaced by the clear "then" of "and then back down")
    voice: { drive: 2.2, rmsDb: -16, edits: [{ splice: [3.38, 3.625], from: [5.197, 5.41] }, { lift: [2.17, 2.33], db: 5 }] }, file: 'StrikeUpDownSide.mp3',
  },
  {
    id: 'believeMagic',
    text: 'Unless it helps me, I do not believe in magic.',
    trigger: { magicHelped: 1, emoteBoast: 1 },
    priority: 'normal', rarity: 0.05, cooldown: 300,
    section: 'Battle & Abilities',
    credits: { title: 'Belief in Magic', description: 'Rarely when magic has just benefited him.', note: 'His standard of evidence remains flexible.' },
    voice: { drive: 2.0, rmsDb: -17 }, file: 'UnlessHelpDisbelieveMagic.mp3',
  },
  {
    id: 'remainStaggered',
    text: 'You dare not remain staggered for longer!?',
    trigger: 'staggerEscaped',
    priority: 'normal', rarity: 0.3, cooldown: 150,
    section: 'Battle & Abilities',
    credits: { title: 'Remain Staggered', description: 'Rarely when an opponent recovers from Stagger before he approves.', note: 'Recovery was premature.' },
    // (the end of "longer!?" lifted into a question: outrage that it is even possible)
    voice: { drive: 2.4, rmsDb: -16, edits: [{ shift: [2.0, 2.7], semitones: 2 }, { rise: [2.46, 2.83], semitones: 3 }] }, file: 'YouDareNotStaggered.mp3',
  },
  // --- kills
  {
    id: 'noSpare',
    text: 'I do not SPARE, I strike! Haha!',
    trigger: { killStreak3: 1, emoteLaugh: 1 },
    priority: 'normal', rarity: 0.5, cooldown: 120,
    section: 'Kills & Triumphs',
    credits: { title: 'I Do Not Spare', description: 'Occasionally on a three-kill streak.', note: 'Bowling is otherwise uninvolved.' },
    voice: { drive: 2.3, rmsDb: -16, semitones: -3.5, formants: 0.65, chest: 2.5 }, file: 'NospareJustStrike.mp3',
  },
  {
    id: 'toldToWait',
    text: 'I told you to wait.',
    trigger: 'rushedKill',
    priority: 'normal', rarity: 0.25, cooldown: 150,
    section: 'Kills & Triumphs',
    credits: { title: 'I Told You to Wait', description: 'Rarely after killing someone who rushed him or ignored his imagined procedure.', note: 'The wait has been extended considerably.' },
    voice: { drive: 2.0, rmsDb: -17 }, file: 'ToldtoWait.mp3',
  },
  {
    id: 'renownDisowned',
    text: 'Your renown has been disowned. AhHAHAHA!!!!!',
    trigger: 'leaderFelled',
    priority: 'normal', rarity: 0.12, cooldown: 600,
    section: 'Kills & Triumphs',
    credits: { title: 'Renown Disowned', description: 'Very rarely after an appropriate victory or Renown event.', note: 'He is substantially more pleased with this wording than necessary.' },
    voice: { drive: 2.3, rmsDb: -16 }, file: 'RenownDisownedHahaha.mp3',
  },
  // --- falls
  {
    id: 'fairSquare',
    text: 'You are not allowed to win fair and square!',
    // (fit for a clean fight either way: felled in one, or felling the other; rare, so the more particular falls and
    // kills keep their turn)
    trigger: { fairLoss: 1, fairWin: 0.5 },
    priority: 'high', rarity: 0.1, cooldown: 300,
    section: 'Defeat & Death',
    credits: { title: 'Fair and Square', description: 'Rarely after an apparently legitimate fight, whichever way it went.', note: 'Fairness still requires authorization.' },
    voice: { drive: 2.2, rmsDb: -16 }, file: 'CantWinFairSquare.mp3',
  },
  {
    id: 'underworld',
    text: 'My expedition to the underworld... begins now.',
    trigger: 'death', order: -2,
    priority: 'high', rarity: 0.04, cooldown: 300,
    section: 'Defeat & Death',
    credits: { title: 'Underworld Expedition', description: 'Rarely upon death.', note: 'Apparently this was the next destination.' },
    voice: { drive: 2.0, rmsDb: -17, expandBelowDb: -42 }, file: 'ExpeditionUnderworldNowBegin.mp3',
  },
  {
    id: 'masterBreak',
    text: 'The master!... takes... a break...',
    trigger: 'chivalryDeath',
    priority: 'high', rarity: 0.6, cooldown: 90,
    section: 'Defeat & Death',
    credits: { title: 'The Master Takes a Break', description: 'Upon defeat during Spells & Chivalry.', note: 'Mastery has entered a scheduled recess.' },
    voice: { drive: 2.0, rmsDb: -17, expandBelowDb: -42 }, file: 'MasterBreak.mp3',
  },
  {
    id: 'notFall',
    text: 'Why I should not fall. One: I am a knight. Two: Knights do not fall. Three-',
    trigger: 'appeal',
    priority: 'normal', rarity: 0.06, cooldown: 600,
    section: 'Defeat & Death',
    credits: { title: 'Why I Should Not Fall', description: 'Very rarely after defeat, to the rustle of his notes, interrupted by respawn.', note: 'The appeal is supported by documentation.' },
    // (dead air out, never the words: a stretch of the rustle after the title, the silence before "One", a little
    // before "Two", so "Three-" arrives with the respawn; no word is hurried. "One:" and "Two:" a touch up: the list)
    voice: {
      drive: 2.0, rmsDb: -17, expandBelowDb: -44,
      edits: [{ cut: [1.2, 1.36] }, { cut: [1.425, 1.58] }, { cut: [2.335, 2.445] }, { lift: [1.6, 1.86], db: 2.5 }, { lift: [2.53, 2.73], db: 2.5 }],
    },
    file: 'NotFall.mp3',
  },
  // --- lulls
  {
    id: 'abolishBattle',
    text: 'Could we abolish the battle, for one day? And spend time with those whom we cherish most?... Haha! I jest!',
    trigger: 'lull', order: 2,
    priority: 'normal', rarity: 0.06, cooldown: 1200, perLife: 1,
    section: 'Remarks & Oddities',
    credits: { title: 'Abolish the Battle', description: 'Very rarely during a genuine lull in combat.', note: 'Phew. We were nearly threatened with dimensionality.' },
    voice: { drive: 2.0, rmsDb: -17, expandBelowDb: -42 }, file: 'AbolishBattleIsJest.mp3',
  },
  {
    id: 'noSquire',
    text: 'I need no squire. For I... am a knight.',
    trigger: { lull: 1, emoteBoast: 1 }, order: 1,
    priority: 'normal', rarity: 0.15, cooldown: 600, perLife: 1,
    section: 'Remarks & Oddities',
    credits: { title: 'No Squire', description: 'Very rarely during a lull or self-important moment.', note: 'Knighthood has rendered assistance unnecessary.' },
    voice: { drive: 2.0, rmsDb: -17, expandBelowDb: -42 }, file: 'INeedNoSquire.mp3',
  },
  // --- the sounds of the fight
  {
    id: 'firstStrike', kind: 'exertion',
    text: '(a low, forceful "mmmmHHHMHM")',
    trigger: { firstSwing: 1, finalStrike: 1 },
    priority: 'low', rarity: 0.5, cooldown: 6, gain: 0.8,
    section: 'Exertions',
    credits: { title: 'First Swing / Final Strike', description: 'A first swing after a meaningful lull or an especially emphatic final strike.', note: 'Considerable thought has been applied to swinging.' },
    voice: { drive: 2.0, rmsDb: -17 }, file: 'FirstSwingAfterHiatusOrFinalStrike1.mp3',
  },
  {
    id: 'coldHurt', kind: 'exertion',
    text: '(teeth sucked in, then a small exhale)',
    trigger: 'coldHurt',
    priority: 'low', rarity: 0.7, cooldown: 15, gain: 0.8,
    section: 'Injury',
    credits: { title: 'Minor Injury', description: 'A minor hit after enough time without being hurt.', note: 'Pain has resumed.' },
    voice: { drive: 2.0, rmsDb: -17 }, file: 'MinorHitAfterHiatus1.mp3',
  },
  {
    id: 'heavyHurt', kind: 'exertion',
    text: '(a hard, strong hurt, scoffing down into a lower finish)',
    trigger: 'heavyHurt', order: 1,
    priority: 'low', rarity: 0.12, cooldown: 25, gain: 0.85,
    section: 'Injury',
    credits: { title: 'Heavy Injury I', description: 'One severe-hit variant.', note: 'The objection loses momentum near the end.' },
    voice: { drive: 2.2, rmsDb: -16 }, file: 'LargeInjureSound.mp3',
  },
  {
    id: 'heavyHurt2', kind: 'exertion',
    text: '(a cough, then a couple of forced, hurt laughs)',
    trigger: 'heavyHurt',
    priority: 'low', rarity: 0.15, cooldown: 25, gain: 0.85,
    section: 'Injury',
    credits: { title: 'Heavy Injury II', description: 'Alternate severe-hit reaction.', note: 'He has elected to find this amusing.' },
    voice: { drive: 2.2, rmsDb: -16 }, file: 'LargeInjure2.mp3',
  },
  // --- the recordings of 2026-10-06. A line with a pause in it that carries the joke is subtitled a beat at a time
  // (`beats`: its words as he gets to them, each beginning `at` seconds into the recording: the take is never cut)
  {
    id: 'heavyNow',
    text: 'This sword is heavy now!!',
    // (the Sunder's own: weighed once a Sunder, at its first slam after the cry, unless the sentence has begun:
    // voiceScenes.mjs)
    trigger: 'sunderHeavy',
    priority: 'normal', rarity: 0.35, cooldown: 90,
    section: 'Battle & Abilities',
    credits: { title: 'Heavy Now', description: 'Occasionally, once Sunder has taken hold and its heavy blows begin.', note: 'The change has been noticed.' },
    voice: { drive: 2.2, rmsDb: -16 }, file: 'SwordHeavy.mp3',
  },
  {
    id: 'spellBlade',
    text: 'Why do you think I am called the Spellblade?... Because I can spell ‘blade’!',
    beats: [{ words: 'Why do you think I am called the Spellblade?...' }, { at: 4.88, words: 'Because I can spell ‘blade’!' }],
    // (weighed once a Chivalry, once it has shown both halves: voiceScenes.mjs)
    trigger: { chivalryShown: 1, emoteBoast: 1 },
    priority: 'normal', rarity: 0.25, cooldown: 300,
    section: 'Battle & Abilities',
    credits: { title: 'Spell Blade', description: 'Rarely during Spells & Chivalry, after both sword and sorcery have actually been used.', note: 'The etymology is self-certified.' },
    voice: { drive: 2.0, rmsDb: -17, expandBelowDb: -42 }, file: 'WhySpellBlade.mp3',
  },
  {
    id: 'stopMoving',
    text: 'This will help you stop moving.',
    trigger: 'frostChill',
    priority: 'normal', rarity: 0.2, cooldown: 120,
    section: 'Battle & Abilities',
    credits: { title: 'Stop Moving', description: 'Occasionally when Frostfire meaningfully chills an opponent.', note: 'Assistance was provided without request.' },
    voice: { drive: 2.0, rmsDb: -17 }, file: 'ThisHelpStopMove.mp3',
  },
  {
    id: 'scorchMark',
    text: 'I would like to see a scorch mark there.',
    trigger: 'fireballThrown',
    priority: 'normal', rarity: 0.1, cooldown: 120,
    section: 'Battle & Abilities',
    credits: { title: 'Scorch Mark', description: 'Occasionally as a Fireball is committed toward a target.', note: 'Placement remains aspirational.' },
    voice: { drive: 2.0, rmsDb: -17 }, file: 'IWouldLikeSeeScorch.mp3',
  },
  {
    id: 'dismissed',
    text: 'I am dismissing you for now.',
    trigger: 'galeDismissal',
    priority: 'normal', rarity: 0.3, cooldown: 90,
    section: 'Battle & Abilities',
    credits: { title: 'Dismissed', description: 'Occasionally after Gale appreciably relocates a living opponent, or the kill feed says his defeated opponent was fired.', note: 'Reinstatement has not been discussed.' },
    voice: { drive: 2.0, rmsDb: -17 }, file: 'DismissingForNow.mp3',
  },
  {
    id: 'distanceAdvice',
    text: 'Do not get too close! Do not get too far!',
    // (beside the Vortex's own noise, never in its place: one or the other, about as often)
    trigger: { vortexSpin: 1, emoteRefuse: 3 }, order: 1,
    priority: 'normal', rarity: 0.3, cooldown: 60,
    section: 'Battle & Abilities',
    credits: { title: 'Distance Advice', description: 'Occasionally as Blister Ballet reaches full speed.', note: 'A compliant distance has not been supplied.' },
    voice: { drive: 2.2, rmsDb: -16 }, file: 'DoNotGetCloseFar.mp3',
  },
  {
    id: 'bodyWilling',
    text: 'My mind is willing... and my body... was willing.',
    beats: [{ words: 'My mind is willing...' }, { at: 2.34, words: 'and my body...' }, { at: 3.52, words: 'was willing.' }],
    trigger: 'committedDeath',
    priority: 'high', rarity: 0.2, cooldown: 300,
    section: 'Defeat & Death',
    credits: { title: 'Body Was Willing', description: 'Rarely when an aggressive commitment ends in his death.', note: 'The body revised its position.' },
    voice: { drive: 2.0, rmsDb: -17, expandBelowDb: -42 }, file: 'MindIsBodyWas.mp3',
  },
  {
    id: 'almostThere',
    text: 'Don’t surrender! I am almost there!',
    // (two performances of it, alternate takes: DontSurrender.mp3 and "DoNot Surrender.mp3")
    trigger: 'matchPoint',
    priority: 'normal', rarity: 0.4, cooldown: 300,
    section: 'Challenges & Pursuit',
    credits: { title: 'Almost There', description: 'Rarely when one kill from victory and entering a fresh engagement.', note: 'The encouragement is not disinterested.' },
    voice: { drive: 2.2, rmsDb: -16 },
  },
  {
    id: 'thinkAbout',
    text: 'Now think about what you’ve done!',
    // (the same words either way: over the foe who nearly finished him, or to the one who just finished the match)
    trigger: { avengedLow: 1, matchDecided: 1 },
    priority: 'normal', rarity: 0.3, cooldown: 240,
    section: 'Remarks & Oddities',
    credits: { title: 'Think About It', description: 'Rarely after avenging a near-fatal attack, losing the match, or grounding an opponent according to the kill feed.', note: 'Responsibility has been assigned outward.' },
    voice: { drive: 2.2, rmsDb: -16 }, file: 'NowThinkDone.mp3',
  },
  {
    id: 'abyssCalls',
    text: 'The Abyss calls me... hello?',
    beats: [{ words: 'The Abyss calls me...' }, { at: 2.90, words: 'hello?' }],
    // (begun as he falls: the fall's own end does not cut it short; anything else that fells him on the way does)
    trigger: 'abyssFall', outlasts: 'abyss',
    priority: 'high', rarity: 0.3, cooldown: 240,
    section: 'Defeat & Death',
    credits: { title: 'The Abyss Calls', description: 'Rarely during an unrecoverable fall into the Abyss.', note: 'The call was answered.' },
    voice: { drive: 2.0, rmsDb: -17, expandBelowDb: -42 }, file: 'TheAbyssCallsHello.mp3',
  },
  {
    id: 'braveFoolish',
    text: 'The difference between bravery or foolishness?... When I do it.',
    beats: [{ words: 'The difference between bravery or foolishness?...' }, { at: 4.31, words: 'When I do it.' }],
    trigger: { recklessSurvived: 1, emoteBoast: 1 },
    priority: 'normal', rarity: 0.2, cooldown: 300, perLife: 1,
    section: 'Remarks & Oddities',
    credits: { title: 'Bravery or Foolishness', description: 'Rarely after surviving a conspicuously reckless commitment.', note: 'The distinction has been made personally.' },
    voice: { drive: 2.0, rmsDb: -17, expandBelowDb: -42 }, file: 'DifferenceBraveFoolIsI.mp3',
  },
  {
    id: 'findTombstone',
    text: 'I must find my tombstone, quickly!',
    // (two performances of it, alternate takes: MustFindTombstone.mp3 and 2026_10_06_21_04_49.mp3)
    trigger: 'tombstoneSprint',
    priority: 'normal', rarity: 0.35, cooldown: 300, perLife: 1,
    section: 'Defeat & Death',
    credits: { title: 'Find My Tombstone', description: 'Rarely while sprinting at low health under continuing damage.', note: 'Preparations have begun prematurely.' },
    voice: { drive: 2.2, rmsDb: -16 },
  },
  {
    id: 'oneMoreDefeat',
    text: 'I shall quit if I receive one more defeat.',
    // (and if he is felled again, he simply gets up again: nothing more is said of it)
    trigger: 'losingRun',
    priority: 'normal', rarity: 0.3, cooldown: 600,
    section: 'Defeat & Death',
    credits: { title: 'One More Defeat', description: 'Rarely after a short run of defeats without an answering kill.', note: 'The resignation was not submitted.' },
    voice: { drive: 2.0, rmsDb: -17 }, file: 'ShallQuitDefeat.mp3',
  },
  {
    id: 'outOfTime',
    text: 'I no longer have the time for this!',
    trigger: 'lateClock',
    priority: 'normal', rarity: 0.3, cooldown: 300,
    section: 'Challenges & Pursuit',
    credits: { title: 'Out of Time', description: 'Rarely near the end of a timed match while he still has unfinished business.', note: 'The clock has become personally inconvenient.' },
    voice: { drive: 2.2, rmsDb: -16 }, file: 'NoLongerTime.mp3',
  },
  {
    id: 'stopYou',
    text: 'There! That should stop you. That did not stop you!',
    // (the claim as the guard goes up against a threat; its correction only if that guard breaks moments later:
    // voiceScenes.mjs. Two recordings, the two parts)
    parts: ['There! That should stop you.', 'That did not stop you!'],
    trigger: 'guardClaim',
    priority: 'normal', rarity: 0.15, cooldown: 180,
    section: 'Battle & Abilities',
    credits: { title: 'That Should Stop You', description: 'When Guard is raised against an immediate threat and, if it breaks moments later, when the claim is disproved.', note: 'The conclusion was revised promptly.' },
    voice: { drive: 2.2, rmsDb: -16, semitones: -0.5 },
  },
  {
    id: 'trapdoor',
    text: 'Where have I placed that trapdoor?',
    trigger: 'fleeDownward',
    priority: 'normal', rarity: 0.2, cooldown: 600, perLife: 1,
    section: 'Remarks & Oddities',
    credits: { title: 'Trapdoor', description: 'Very rarely while fleeing under pressure and searching the ground.', note: 'The architecture has failed to cooperate.' },
    voice: { drive: 2.0, rmsDb: -17, semitones: -0.5 }, file: 'WhereTrapDoor.mp3',
  },
  {
    id: 'theDeceased',
    text: 'Even after 500 years I shall still compare myself to the deceased!!',
    beats: [{ words: 'Even after 500 years,' }, { at: 2.22, words: 'I shall still compare myself to the deceased!!' }],
    trigger: 'rivalFelled',
    priority: 'normal', rarity: 0.12, cooldown: 600,
    section: 'Challenges & Pursuit',
    credits: { title: 'The Deceased', description: 'Very rarely after felling an opponent who has become a recurring rival.', note: 'The rivalry has been granted an unusually long maintenance period.' },
    voice: { drive: 2.2, rmsDb: -16 }, file: '500YearCompare.mp3',
  },
  {
    id: 'laidBack',
    text: 'I have decided for a more.. laid-back approach.',
    trigger: 'fellBack',
    priority: 'high', rarity: 0.1, cooldown: 300,
    section: 'Defeat & Death',
    credits: { title: 'Laid-Back Approach', description: 'Rarely when defeat leaves him falling or lying back.', note: 'The change in posture was apparently voluntary.' },
    voice: { drive: 2.0, rmsDb: -17, expandBelowDb: -42 }, file: 'LaudBackApproach.mp3',
  },
  {
    id: 'theSky',
    text: 'The sky has become more interesting than you!',
    trigger: 'fellSkyward',
    priority: 'high', rarity: 0.15, cooldown: 300,
    section: 'Defeat & Death',
    credits: { title: 'The Sky', description: 'Rarely when defeat leaves his attention pointed upward.', note: 'Attention has been reassigned upward.' },
    voice: { drive: 2.2, rmsDb: -16 }, file: 'SkyInterstingThanU.mp3',
  },
  {
    id: 'wrongRest',
    text: 'This was the wrong resting spot!',
    trigger: 'restingBadly',
    priority: 'high', rarity: 0.15, cooldown: 300,
    section: 'Defeat & Death',
    credits: { title: 'Wrong Resting Spot', description: 'Rarely when defeat leaves him lying somewhere inconvenient, including when DRAG-OON has him covered.', note: 'Accommodation was not included.' },
    voice: { drive: 2.0, rmsDb: -17 }, file: 'WrongRestSpot_1.mp3',
  },
  {
    id: 'notTired',
    text: 'What!? But I’m not tired!',
    trigger: 'death', order: -3,
    priority: 'high', rarity: 0.06, cooldown: 300,
    section: 'Defeat & Death',
    credits: { title: 'Not Tired', description: 'Rarely upon being felled.', note: 'Rest remains unauthorized.' },
    // (it opens on the fabled "What!?" itself, take 2 of 'defeat', before its own "But I'm not tired!": the source is
    // that join, made across the pause: not-tired-fabled-what.wav; his own "What?" as recorded is kept, not-tired-1.mp3)
    voice: { drive: 2.2, rmsDb: -16 }, file: 'WhatNotTired.mp3',
  },
  {
    id: 'spellDoom',
    text: 'I shall spell your doom. D-O-O-O-O-O-O-O-O-O-O-O-O-O... You get the idea.',
    // (one take, as performed: a letter at a time on the screen as he gets to it; felled on the way, the rest is never
    // said or shown, and doomCut has the last word)
    beats: [
      { words: 'I shall spell your doom.' },
      { at: 2.72, words: 'D...' },
      ...[3.37, 4.02, 4.72, 5.42, 6.12, 6.82, 7.52, 8.22, 8.92, 9.62, 10.32, 11.02, 11.77]
        .map((at, i) => ({ at, words: `D-${Array(i + 1).fill('O').join('-')}...` })),
      { at: 12.32, words: 'You get the idea.' },
    ],
    trigger: 'standoff',
    priority: 'normal', rarity: 0.1, cooldown: 900, perLife: 1,
    section: 'Remarks & Oddities',
    credits: { title: 'Spell Your Doom', description: 'Very rarely, when he has enough uninterrupted time to begin spelling a threat.', note: 'Completion is not required for grading.' },
    voice: { drive: 2.0, rmsDb: -17, expandBelowDb: -42 }, file: 'Spell Doom.mp3',
  },
  {
    id: 'doomCut',
    text: 'OHHHH-',
    trigger: 'doomInterrupted',
    priority: 'high', rarity: 1, cooldown: 0,
    section: 'Remarks & Oddities',
    credits: { title: 'Doom, Interrupted', description: 'When he is felled before he has finished spelling it.', note: 'The word was left unfinished.' },
    // (a knock after the cry is over, not of it: out)
    voice: { drive: 2.2, rmsDb: -16, edits: [{ cut: [2.68, 3.2] }] }, file: 'OHHHHinteruption.mp3',
  },
  {
    id: 'threeStrikes',
    text: 'Strikes I count Three! And you will be forced to Flee! One! And done- Two! You will be through! Three!.. where’s the flee? Wha-!? A fourth strike!?',
    // (the count is of his sword's blows landing on that same foe, each word when its blow has landed and the last
    // word is said: voiceScenes.mjs. Five recordings, the five parts)
    parts: [
      { words: 'Strikes I count Three! And you will be forced to Flee!', beats: [{ words: 'Strikes I count Three!' }, { at: 2.21, words: 'And you will be forced to Flee!' }] },
      'One! And done-',
      'Two! You will be through!',
      { words: 'Three!.. where’s the flee?', beats: [{ words: 'Three!..' }, { at: 1.62, words: 'where’s the flee?' }] },
      { words: 'Wha-!? A fourth strike!?', beats: [{ words: 'Wha-!?' }, { at: 1.14, words: 'A fourth strike!?' }] },
    ],
    trigger: 'strikeCount',
    priority: 'normal', rarity: 0.1, cooldown: 300, perLife: 1,
    section: 'Battle & Abilities',
    credits: { title: 'Three Strikes', description: 'During a continuing run of sword hits on the same surviving opponent.', note: 'The theorem has encountered additional data.' },
    voice: { drive: 2.2, rmsDb: -16 },
  },
  // --- waiting on what they belong to (declared, never said yet)
  {
    id: 'misaddressed', coming: 'the Riposte',
    text: 'I have misaddressed.',
    trigger: 'riposteOvershoot',
    priority: 'normal', rarity: 0.2, cooldown: 300,
    section: 'Remarks & Oddities',
    credits: { title: 'Misaddressed', description: "Very rarely, after a Riposte takes him somewhere it shouldn't.", note: 'The destination was incorrect.' },
    voice: { drive: 2, rmsDb: -17 }, aliases: ['misaddressed', 'riposte'],
  },
  {
    id: 'poorTaste',
    text: 'Poor taste.',
    // (the take is the drinking: a long slurp, two small smacks and a considered "Ahhh" before the words, so it begins
    // as the vessel reaches his visor, and nothing is written out until the words come: client/menu/tour/tourFights.mjs)
    beats: [{ words: '' }, { at: 4.86, words: 'Poor taste.' }],
    trigger: 'slushEnd',
    priority: 'normal', rarity: 1, cooldown: 0,
    section: 'Remarks & Oddities',
    credits: { title: 'Poor Taste', description: 'At the end of the frozen-enemy slush sequence.', note: 'The review was unsolicited.' },
    voice: { drive: 2.0, rmsDb: -17 }, file: 'PoorTaste.mp3',
  },
  // --- the recordings of 2026-10-07 (words as recorded: where a draft differed, the take was followed)
  {
    id: 'theoreticalVictory',
    text: 'I could theoretically defeat each and every single one of you in this room, without receiving any damage whatsoever.',
    trigger: { crowdedBattleBegins: 1, emoteBoast: 0.5 },
    priority: 'normal', rarity: 0.15, cooldown: 600,
    section: 'Challenges & Pursuit',
    credits: { title: 'Theoretical Victory', description: 'Very rarely as a crowded match begins.', note: 'The proof remains theoretical.' },
    voice: { drive: 2.0, rmsDb: -17 }, file: 'TheoDefeatEach.mp3',
  },
  {
    id: 'deservedAnyway',
    text: 'Don’t they know what they are doing is for naught? I shall deserve the victory regardless!',
    beats: [{ words: 'Don’t they know what they are doing is for naught?' }, { at: 3.11, words: 'I shall deserve the victory regardless!' }],
    trigger: 'othersDueling',
    priority: 'normal', rarity: 0.3, cooldown: 900,
    section: 'Remarks & Oddities',
    credits: { title: 'Deserved Anyway', description: 'Rarely, while watching two others fight from a distance.', note: 'Participation has been deemed optional.' },
    voice: { drive: 2.0, rmsDb: -17 }, file: 'iShallDeserveAnyway.mp3',
  },
  {
    id: 'accreditedVictory',
    text: 'And thus, I am accredited with the victory. Thank you. You may go now.',
    beats: [{ words: 'And thus, I am accredited with the victory.' }, { at: 3.74, words: 'Thank you. You may go now.' }],
    trigger: { thirdPartyKill: 1, tourSurrender: 1, emoteThanks: 1 },
    priority: 'normal', rarity: 0.35, cooldown: 300,
    section: 'Kills & Triumphs',
    credits: { title: 'Accredited Victory', description: 'Rarely, after finishing off someone else’s opponent with a projectile, or when a rival on the menu round waves a white flag.', note: 'The record reflects his contribution.' },
    voice: { drive: 2.0, rmsDb: -17 }, file: 'AndThusKillSteal.mp3',
  },
  {
    id: 'thePrecursor',
    text: 'This precursor to my award ceremony is taking longer than usual.',
    trigger: 'matchDragging',
    priority: 'normal', rarity: 0.25, cooldown: 600,
    section: 'Challenges & Pursuit',
    credits: { title: 'The Precursor', description: 'Rarely, partway through a long match he is not winning.', note: 'The ceremony remains unscheduled.' },
    voice: { drive: 2.0, rmsDb: -17 }, file: 'PrecursorTakingLonger.mp3',
  },
  {
    // (both knights, the rammer and the one rammed, nearly together: said for one, then the other: GameRuntime #steelRam)
    id: 'steelOof', kind: 'exertion',
    text: '(Oof!)',
    trigger: 'steelRamHit', order: 5,
    priority: 'low', rarity: 0.07, cooldown: 90, gain: 0.85,
    section: 'Exertions',
    credits: { title: 'Paired Oof', description: 'Very rarely, when a Steel Dash rams into someone: from both of them.', note: 'A rare point of agreement.' },
    voice: { drive: 2.2, rmsDb: -16 }, file: 'Oof!.mp3',
  },
  {
    id: 'excuseYou',
    text: 'Excuse you.',
    trigger: { steelRamHit: 1, emotePardon: 1 },
    priority: 'normal', rarity: 0.25, cooldown: 120,
    section: 'Battle & Abilities',
    credits: { title: 'Excuse You', description: 'Now and then, when his Steel Dash rams into someone.', note: 'Responsibility for the collision was assigned immediately.' },
    voice: { drive: 2.2, rmsDb: -16 }, file: 'Excuse You.mp3',
  },
  {
    id: 'continueToPass',
    text: 'You may continue to pass.',
    trigger: { passingKill: 1, emotePardon: 1 },
    priority: 'normal', rarity: 0.35, cooldown: 240,
    section: 'Kills & Triumphs',
    credits: { title: 'Continue to Pass', description: 'Rarely, after felling someone running past him with a projectile.', note: 'Permission arrived after enforcement.' },
    voice: { drive: 2.0, rmsDb: -17 }, file: 'YouMayCont.Pass.mp3',
  },
  // (the bad stretch's explanations: each an alternative to the others, never two in one collapse: voiceMoments.mjs
  // EXCUSES)
  {
    id: 'goingEasy',
    // (the decision is made now, about then: kept exactly as he says it)
    text: 'You were quite lucky. I have decided that I was going easy on you.',
    beats: [{ words: 'You were quite lucky.' }, { at: 1.93, words: 'I have decided that I was going easy on you.' }],
    trigger: 'beatenAgain',
    priority: 'normal', rarity: 0.2, cooldown: 900,
    section: 'Defeat & Death',
    credits: { title: 'Going Easy', description: 'Rarely, on his return after the same foe fells him twice running.', note: 'The earlier events have been reclassified.' },
    voice: { drive: 2.0, rmsDb: -17 }, file: 'WasGoingEasy.mp3',
  },
  {
    id: 'realMatch',
    text: 'Ha! I knew you were a practice dummy all along! Now the real match may begin.',
    beats: [{ words: 'Ha! I knew you were a practice dummy all along!' }, { at: 3.98, words: 'Now the real match may begin.' }],
    trigger: 'losingRunToOne',
    priority: 'normal', rarity: 0.25, cooldown: 900,
    section: 'Defeat & Death',
    credits: { title: 'The Real Match', description: 'Rarely, on his return after one foe has felled him three times running.', note: 'Earlier results have been excluded from the record.' },
    voice: { drive: 2.2, rmsDb: -16 }, file: 'KnewYouDummy.mp3',
  },
  {
    // (a scene: declared on his return after a losing run; restated as he gets up from each of the next two falls
    // without a kill (the same "Now..." take both times); a kill while it stands earns "I always knew that I thought
    // this would happen." voiceScenes.mjs)
    id: 'comeback',
    text: 'My comeback begins now... Now...',
    parts: ['My comeback begins now...', 'Now...'],
    trigger: 'comebackRun',
    priority: 'normal', rarity: 0.2, cooldown: 900,
    section: 'Defeat & Death',
    credits: { title: 'The Comeback', description: 'Rarely after a run of defeats. Restated on his next returns until it works.', note: 'Its beginning required several revisions.' },
    voice: { drive: 2.0, rmsDb: -17 }, file: ['ComebackBegins.mp3', 'Now.mp3'],
  },
  {
    // (said as he falls in a match that goes on; "It was brief." only on his return from that same fall: voiceScenes)
    id: 'briefNap',
    text: 'I shall return after a brief nap... It was brief.',
    parts: ['I shall return after a brief nap...', 'It was brief.'],
    trigger: 'napFall',
    priority: 'high', rarity: 0.06, cooldown: 600,
    section: 'Defeat & Death',
    credits: { title: 'Brief Nap', description: 'Rarely upon being felled, especially when the kill feed says he was promptly put down, and on his return.', note: 'The estimate proved accurate.' },
    voice: { drive: 2.0, rmsDb: -17 }, file: ['ReturnAfterNap.mp3', 'ItwasBrief.mp3'],
  },
  {
    id: 'mustBePractice',
    text: 'This must be practice. It explains your behavior.',
    beats: [{ words: 'This must be practice.' }, { at: 1.78, words: 'It explains your behavior.' }],
    trigger: 'foeFlailing',
    priority: 'normal', rarity: 0.3, cooldown: 600,
    section: 'Remarks & Oddities',
    credits: { title: 'Must Be Practice', description: 'Rarely, when a foe in a real match keeps missing him.', note: 'The venue has been diagnosed from the opposition.' },
    voice: { drive: 2.0, rmsDb: -17 }, file: 'MustBePracticeExpl.Behavior.mp3',
  },
  {
    id: 'feelBad',
    text: 'I’d suggest you not attack me right now, lest you... feel bad.',
    beats: [{ words: 'I’d suggest you not attack me right now, lest you...' }, { at: 4.13, words: 'feel bad.' }],
    trigger: 'lastStand',
    priority: 'normal', rarity: 0.2, cooldown: 300,
    section: 'Challenges & Pursuit',
    credits: { title: 'Feel Bad', description: 'Rarely, when badly hurt with a foe still close.', note: 'The consequence was still being formulated.' },
    voice: { drive: 2.0, rmsDb: -17 }, file: 'LestFeelBad.mp3',
  },
  {
    id: 'possessed',
    // ("near-former": as he says it; the glory is not conceded to be former)
    text: 'I have been possessed! Someone cut my strings so I may regain my near-former glory!',
    beats: [{ words: 'I have been possessed!' }, { at: 1.89, words: 'Someone cut my strings so I may regain my near-former glory!' }],
    trigger: 'possessedStretch',
    priority: 'normal', rarity: 0.2, cooldown: 900,
    section: 'Remarks & Oddities',
    credits: { title: 'Possessed', description: 'Rarely, while badly hurt during a run of defeats.', note: 'Former remains under dispute.' },
    voice: { drive: 2.2, rmsDb: -16 }, file: 'CutMyString.mp3',
  },
  {
    // (the defeat screen's: tried before the other words for a lost match, and never on top of a sentence he has just
    // said as he fell: a passing line, held to the gap between sentences)
    id: 'someError',
    text: 'There must be some sort of error. This was not intended for me.',
    beats: [{ words: 'There must be some sort of error.' }, { at: 2.55, words: 'This was not intended for me.' }],
    trigger: 'matchLost', order: 6, boost: { gloryAnnounced: 3 },
    priority: 'normal', rarity: 0.25, cooldown: 300,
    section: 'Defeat & Death',
    credits: { title: 'Some Sort of Error', description: 'Rarely on the defeat screen.', note: 'The result has been rejected administratively.' },
    voice: { drive: 2.0, rmsDb: -17 }, file: 'NotIntendedErrorLoseScreen.mp3',
  },
  {
    id: 'justYou',
    text: 'This needn’t be the end for us... Just you.',
    beats: [{ words: 'This needn’t be the end for us...' }, { at: 3.81, words: 'Just you.' }],
    trigger: 'fairDuelKill',
    priority: 'normal', rarity: 0.15, cooldown: 300,
    section: 'Kills & Triumphs',
    credits: { title: 'Just You', description: 'Rarely, after felling someone in a fair fight.', note: 'The distinction was important to him.' },
    voice: { drive: 2.0, rmsDb: -17 }, file: 'JustEndYou.mp3',
  },
  {
    id: 'fightAsMe',
    text: 'We fight as ME!',
    trigger: { teamEngage: 1, emoteRally: 1 },
    priority: 'normal', rarity: 0.35, cooldown: 300,
    section: 'Team',
    credits: { title: 'We Fight as Me', description: 'Occasionally at the beginning of a team engagement.', note: 'Collective action has been centralized.' },
    voice: { drive: 2.3, rmsDb: -16 }, file: 'We fight as me.mp3',
  },
  {
    id: 'otherSide', coming: 'former ally defected',
    text: 'I had hoped to see you on the other side.',
    trigger: 'allyDefected',
    priority: 'normal', rarity: 0.5, cooldown: 300,
    section: 'Team',
    credits: { title: 'The Other Side', description: 'When a former ally appears on the opposing side.', note: 'The phrase was unfortunately well chosen.' },
    voice: { drive: 2.0, rmsDb: -17 }, file: 'HopeOtherSide.mp3',
  },
  {
    id: 'bestStrategy',
    text: 'The best strategy is wherever I am at.',
    trigger: { teamEngage: 1, emoteRally: 1 },
    priority: 'normal', rarity: 0.3, cooldown: 300,
    section: 'Team',
    credits: { title: 'The Best Strategy', description: 'Occasionally at the outset of a team engagement.', note: 'Strategy is person-dependent.' },
    voice: { drive: 2.0, rmsDb: -17 }, file: 'TheBestStrategy.Team.mp3',
  },
  {
    id: 'thatOneBegging',
    text: 'That one over there is begging for the sweet release of defeat! May no one else but I be allowed to bring it...',
    trigger: { markEnemy: 1, emoteRally: 1 },
    priority: 'high', rarity: 0.5, cooldown: 60,
    section: 'Team',
    credits: { title: 'Sweet Release', description: 'Upon marking an enemy combatant for the team.', note: 'A monopolistic approach to benevolence.' },
    voice: { drive: 2.1, rmsDb: -16 }, file: 'ThatOneOverThereIsBegging.Team.mp3',
  },
  {
    id: 'lesserFoe',
    text: 'You defeated a lesser foe for me. It’s the least you could do.',
    trigger: { allySavedMe: 1, emoteThanks: 1 },
    priority: 'normal', rarity: 0.3, cooldown: 120,
    section: 'Team',
    credits: { title: 'The Least You Could Do', description: 'When an ally saves the speaker by felling their threat.', note: 'Gratitude, strictly rationed.' },
    voice: { drive: 2.0, rmsDb: -17 }, file: 'YouDefeatedALesserFoe.Team.mp3',
  },
  {
    id: 'whereAncillary', coming: 'assistance calls',
    text: 'Where are the ancillary soldiers? This is no true battle without them!',
    trigger: 'teamAssistance',
    priority: 'normal', rarity: 0.3, cooldown: 300,
    section: 'Team',
    credits: { title: 'Ancillary Soldiers', description: 'Entering a team battle without full ranks.', note: 'A knight prefers an audience of squires.' },
    voice: { drive: 2.0, rmsDb: -17 }, file: 'WhereAreTheAncillary.Team.mp3',
  },
  {
    id: 'squiresNearby', coming: 'assistance calls',
    text: 'Any squires nearby, I give you permission to set them up for me to knock down!',
    trigger: 'teamAssistance',
    priority: 'normal', rarity: 0.3, cooldown: 300,
    section: 'Team',
    credits: { title: 'Set Them Up', description: 'In the thick of a team battle.', note: 'Delegating the preparatory work.' },
    voice: { drive: 2.2, rmsDb: -16 }, file: 'AnySquiresNearby.Team.mp3',
  },
  {
    id: 'cannonFodder', coming: 'regroup orders',
    text: 'All cannon fodder, move over here. That is everyone else.',
    trigger: 'teamRegroup',
    priority: 'normal', rarity: 0.4, cooldown: 300,
    section: 'Team',
    credits: { title: 'Cannon Fodder', description: 'Awaiting tactical regroup commands.', note: 'A frank assessment of company.' },
    voice: { drive: 2.0, rmsDb: -17 }, file: 'AllCannonFodderMove.Team.mp3',
  },
  {
    id: 'hearDefeat',
    text: 'I would like to hear what that one will say upon defeat. Beat the information out of him!',
    trigger: { markEnemy: 1, emoteRally: 1 },
    priority: 'high', rarity: 0.5, cooldown: 60,
    section: 'Team',
    credits: { title: 'Beat the Information Out', description: 'Upon marking an enemy champion.', note: 'Curiosity satisfied by martial means.' },
    voice: { drive: 2.1, rmsDb: -16 }, file: 'IWouldLikeToHear.Team.mp3',
  },
  {
    id: 'couldveDoneThat',
    text: 'I could’ve done that, but I allowed you to claim generosity yourself.',
    trigger: { allySavedMe: 1, emoteThanks: 1 },
    priority: 'normal', rarity: 0.3, cooldown: 120,
    section: 'Team',
    credits: { title: 'Claim Generosity', description: 'When an ally claims the finishing blow on a foe threatening the speaker.', note: 'Generosity claimed by omission.' },
    voice: { drive: 2.0, rmsDb: -17 }, file: 'ICouldveDoneThat.Team.mp3',
  },
  {
    id: 'whatNotToDo',
    text: 'Thank you... for showing us what not to do...',
    trigger: { allyBlunder: 1, emoteThanks: 1 },
    priority: 'normal', rarity: 0.35, cooldown: 120,
    section: 'Team',
    credits: { title: 'What Not to Do', description: 'Observing a teammate blunder or humiliating fall.', note: 'Instructive until the very end.' },
    voice: { drive: 2.0, rmsDb: -17 }, file: 'ThankYouForShowingUsWhatNotToDo.Team.mp3',
  },
  {
    id: 'certainlyAWay',
    text: 'That is certainly a way to be remembered. I will not use it, however.',
    trigger: 'allyBlunder',
    priority: 'normal', rarity: 0.3, cooldown: 120,
    section: 'Team',
    credits: { title: 'A Way to Be Remembered', description: 'Observing a dramatic teammate defeat, or occasionally witnessing an especially noteworthy kill-feed death at close range.', note: 'Eschewing dramatic exits.' },
    voice: { drive: 2.0, rmsDb: -17 }, file: 'ThatIsCertainlyAWay.Team.mp3',
  },
  {
    id: 'knightsLost', coming: 'regroup orders',
    text: 'All knights that are not here are considered lost.',
    trigger: 'teamRegroup',
    priority: 'normal', rarity: 0.3, cooldown: 120,
    section: 'Team',
    credits: { title: 'Considered Lost', description: 'When teammates fall behind or are eliminated.', note: 'A brisk administrative write-off.' },
    voice: { drive: 2.0, rmsDb: -17 }, file: 'AllKnightsNotHereLost.Team.mp3',
  },
  {
    id: 'runAwayFromSafety', coming: 'advance orders',
    text: 'Run away from safety! It is our enemy!',
    trigger: 'teamAdvance',
    priority: 'normal', rarity: 0.4, cooldown: 300,
    section: 'Team',
    credits: { title: 'Run Away from Safety', description: 'Awaiting team advance commands.', note: 'Safety identified as the chief hazard.' },
    voice: { drive: 2.3, rmsDb: -16 }, file: 'RunAwayFromSafety.Team.mp3',
  },
  {
    id: 'gleanHope', coming: 'rally orders',
    text: 'Hurry! Glean from me a modicum of hope for your paltry lives!',
    trigger: 'teamRally',
    priority: 'normal', rarity: 0.4, cooldown: 300,
    section: 'Team',
    credits: { title: 'Glean Hope', description: 'Awaiting team rally commands.', note: 'Inspiration dispensed with severe economy.' },
    voice: { drive: 2.3, rmsDb: -16 }, file: 'HuryGleanFromMe.Team._1.mp3',
  },
  {
    id: 'rememberThis',
    text: 'Remember this!... I forgot.',
    beats: [{ words: 'Remember this!...' }, { at: 2.58, words: 'I forgot.' }],
    trigger: 'blowTaken',
    priority: 'normal', rarity: 0.16, cooldown: 120,
    section: 'Battle & Abilities',
    credits: { title: 'Remember This', description: 'Occasionally after taking a hit and remaining standing.', note: 'He did not.' },
    file: 'rememberThis.mp3',
  },
  {
    id: 'armorHoldingBack',
    text: 'How did you do that? Was my armor holding back?',
    trigger: 'heavyHurt',
    priority: 'normal', rarity: 0.22, cooldown: 120,
    section: 'Battle & Abilities',
    credits: { title: 'Holding Back', description: 'Sometimes after surviving a particularly heavy blow or when he falls because his armor did not insulate properly.', note: 'The armor has been accused.' },
    file: 'armorHoldingBack.mp3',
  },
  {
    id: 'championTried',
    text: 'Know that I have tried.',
    trigger: 'championInvoked',
    priority: 'high', rarity: 1, cooldown: 0,
    section: 'Battle & Abilities',
    credits: { title: 'Tried', description: 'Sometimes as he becomes the champion of Stabborn, before the bell.', note: 'What was tried is not recorded.' },
    file: 'KnowThatIHaveTried.mp3',
  },
  {
    id: 'championSpeak',
    text: 'May no one speak of this.',
    trigger: 'championInvoked',
    priority: 'high', rarity: 1, cooldown: 0,
    section: 'Battle & Abilities',
    credits: { title: 'Speak of This', description: 'Sometimes as he becomes the champion of Stabborn, before the bell.', note: 'It is now in the Credits.' },
    file: 'MayNoOneSpeakOfThis.mp3',
  },
  {
    id: 'championIntentions',
    text: 'May my intentions be clear.',
    trigger: 'championInvoked',
    priority: 'high', rarity: 1, cooldown: 0,
    section: 'Battle & Abilities',
    credits: { title: 'Intentions', description: 'Sometimes as he becomes the champion of Stabborn, before the bell.', note: 'They were purple.' },
    file: 'MayMyIntentionsBeClear.mp3',
  },
  {
    id: 'championLastBattle',
    text: 'This is our last battle.',
    trigger: 'championInvoked',
    priority: 'high', rarity: 1, cooldown: 0,
    section: 'Battle & Abilities',
    credits: { title: 'Last Battle', description: 'Sometimes as he becomes the champion of Stabborn, before the bell.', note: 'There have been several.' },
    file: 'THISIsOURLastBattle.mp3',
  },
  {
    id: 'championFought',
    text: 'I have fought. Now, I fight.',
    // ("I have fought. Now," before the bell/transformation, then "I fight." as control/camera returns)
    parts: ['I have fought. Now,', 'I fight.'],
    trigger: 'championInvoked',
    priority: 'high', rarity: 1, cooldown: 0,
    section: 'Battle & Abilities',
    credits: { title: 'Now, I Fight', description: 'Said across the bell as he becomes the champion of Stabborn.', note: 'The difference is explained by the bell.' },
    file: 'IHaveFoughtNowIFight.mp3',
  },
  {
    id: 'championForgotten',
    text: 'I haven\'t learned to be forgotten.',
    trigger: 'championInvoked',
    priority: 'high', rarity: 1, cooldown: 0,
    section: 'Battle & Abilities',
    credits: { title: 'Forgotten', description: 'Sometimes as he becomes the champion of Stabborn, before the bell.', note: 'No lessons were offered.' },
    file: 'IHaventLearnedToBeForgotten.mp3',
  },
  {
    id: 'championRested',
    text: 'I feel well rested.',
    trigger: 'championMoves',
    priority: 'normal', rarity: 1, cooldown: 0,
    section: 'Battle & Abilities',
    credits: { title: 'Well Rested', description: 'Sometimes as the champion of Stabborn, after a few moves.', note: 'It had been several centuries.' },
    file: 'IFeelWellRested.mp3',
  },
  {
    id: 'championArmor',
    text: 'My armor was holding back.',
    trigger: 'championMoves',
    priority: 'normal', rarity: 1, cooldown: 0,
    section: 'Battle & Abilities',
    credits: { title: 'My Armor Was', description: 'Sometimes as the champion of Stabborn, after a few moves.', note: 'This settles an earlier question.' },
    file: 'MyArmorWas.mp3',
  },
  {
    id: 'championNoLonger',
    text: 'One can no longer say I was holding back.',
    trigger: 'championInvoked',
    priority: 'high', rarity: 1, cooldown: 0,
    section: 'Battle & Abilities',
    credits: { title: 'No Longer', description: 'Sometimes as he becomes the champion of Stabborn, before the bell.', note: 'Nobody had said it.' },
    file: 'OneCanNoLongerSayIWasHoldingBack.mp3',
  },
  {
    id: 'championBlast',
    text: 'We shall have a blast to the past.',
    trigger: { championInvoked: 1, championMoves: 1 },
    priority: 'normal', rarity: 1, cooldown: 0,
    section: 'Battle & Abilities',
    credits: { title: 'Blast to the Past', description: 'Sometimes as he becomes the champion of Stabborn, before the bell, or after a few moves.', note: 'The usual direction is from.' },
    file: 'WeShallHaveABlastToThePast.mp3',
  },
  {
    id: 'championComprehend',
    text: 'Can you still comprehend this?',
    trigger: 'championExemplify',
    priority: 'normal', rarity: 0.75, cooldown: 30,
    section: 'Battle & Abilities',
    credits: { title: 'Comprehend', description: 'Sometimes when performing an Exemplify move as the champion of Stabborn.', note: 'No answer was waited for.' },
    file: 'CanYouStillComprehendThis.mp3',
  },
  {
    id: 'championTeach',
    text: 'Do they still teach this?',
    trigger: 'championExemplify',
    priority: 'normal', rarity: 0.75, cooldown: 30,
    section: 'Battle & Abilities',
    credits: { title: 'Still Taught', description: 'Sometimes when performing an Exemplify move as the champion of Stabborn.', note: 'They do not.' },
    file: 'DoTheyStillTeachThis.mp3',
  },
  {
    id: 'championToday',
    text: 'Today\'s knights are not the same.',
    trigger: 'championKill',
    priority: 'normal', rarity: 0.6, cooldown: 40,
    section: 'Kills & Triumphs',
    credits: { title: 'Today\'s Knights', description: 'Sometimes after felling a foe as the champion of Stabborn.', note: 'They are all the Spellblade.' },
    file: 'TodaysKnightsAreNotTheSame.mp3',
  },
  {
    id: 'championColors',
    text: 'It was obviously the colors.',
    trigger: 'championKill',
    priority: 'normal', rarity: 0.6, cooldown: 40,
    section: 'Kills & Triumphs',
    credits: { title: 'The Colors', description: 'Sometimes after felling a foe as the champion of Stabborn.', note: 'The sword was not credited.' },
    file: 'ItWasObviouslyTheColors.mp3',
  },
  {
    id: 'championRate',
    text: 'Be sure to rate my new colors on a scale from ten.',
    trigger: 'championAlone',
    priority: 'normal', rarity: 0.8, cooldown: 40,
    section: 'Remarks & Oddities',
    credits: { title: 'Scale From Ten', description: 'Sometimes when he has become the champion of Stabborn and nobody is close enough to fight, a while after the bell.', note: 'No other end of the scale was given.' },
    file: 'BeSureToRateMyNewColors.mp3',
  },
  {
    id: 'championDeign',
    text: 'I deign to live again. I\'m sorry.',
    parts: ['I deign to live again.', 'I\'m sorry.'],
    trigger: 'championInvoked',
    priority: 'high', rarity: 1, cooldown: 0,
    section: 'Battle & Abilities',
    credits: { title: 'Deign to Live', description: 'Said across the bell as he becomes the champion of Stabborn.', note: 'The apology followed the bell.' },
    file: 'IDeignToLiveAgainImSorry.mp3',
  },
  {
    id: 'championLetDown',
    text: 'I was let down. You insisted.',
    parts: ['I was let down.', 'You insisted.'],
    trigger: 'championInvoked',
    priority: 'high', rarity: 1, cooldown: 0,
    section: 'Battle & Abilities',
    credits: { title: 'You Insisted', description: 'Said across the bell as he becomes the champion of Stabborn.', note: 'He did not specify by whom.' },
    file: 'IWasLetDownYouInsisted.mp3',
  },
  {
    id: 'championEulogy',
    text: 'This will do wonders for my eulogy.',
    trigger: { championInvoked: 1, championMoves: 1, championKill: 1 },
    priority: 'high', rarity: 0.65, cooldown: 35,
    section: 'Battle & Abilities',
    credits: { title: 'My Eulogy', description: 'Sometimes as he becomes the champion of Stabborn before the bell, after a few moves, or after felling a foe.', note: 'It had already been read once.' },
    file: 'ThisWillDoEulogy.mp3',
  },
  {
    id: 'championGlory',
    text: 'Glory\'s still won the same way.',
    trigger: 'championMoves',
    priority: 'normal', rarity: 1, cooldown: 0,
    section: 'Battle & Abilities',
    credits: { title: 'Glory Still Won', description: 'Sometimes as the champion of Stabborn, after a few moves.', note: 'Nothing had improved.' },
    file: 'GloryStillWon.mp3',
  },
  {
    id: 'championDefiance',
    text: 'Defiance only matters if you survive to serve.',
    trigger: 'championKill',
    priority: 'normal', rarity: 0.6, cooldown: 40,
    section: 'Kills & Triumphs',
    credits: { title: 'Survive to Serve', description: 'Sometimes after felling a foe as the champion of Stabborn.', note: 'They did not.' },
    file: 'DefianceonlyMattersifYouSurvivetoServe.mp3',
  },
  {
    id: 'championLegend',
    text: 'You\'d like to become a legend? Meet one first.',
    trigger: { championExemplify: 1, championKill: 1 },
    priority: 'normal', rarity: 0.7, cooldown: 35,
    section: 'Kills & Triumphs',
    credits: { title: 'Meet One First', description: 'Sometimes when performing an Exemplify move or felling a foe as the champion of Stabborn.', note: 'Introductions were brief.' },
    file: 'Youdlikebecomemeetlegemd.mp3',
  },
  {
    id: 'championGuard',
    text: 'I would still keep my guard up.',
    trigger: 'championGuardBreak',
    priority: 'normal', rarity: 0.75, cooldown: 25,
    section: 'Battle & Abilities',
    credits: { title: 'Keep My Guard Up', description: 'Sometimes when breaking a foe\'s guard as the champion of Stabborn.', note: 'It was polite advice.' },
    file: 'IWouldStillKeepGuard.mp3',
  },
  {
    id: 'championWrong',
    text: 'I was wrong... and THAT\'S NOT RIGHT!',
    trigger: 'championShattered',
    priority: 'high', rarity: 1, cooldown: 15,
    section: 'Remarks & Oddities',
    credits: { title: 'Not Right', description: 'When Paragone\'s Mantle shatters early.', note: 'He sounded briefly like himself again.' },
    file: 'IWasWrongAndTHATDMOTRIGHT.mp3',
  },
  {
    id: 'championNoColors',
    text: 'No! My good colors, they\'re gone! My skill ran away with them!',
    trigger: 'championShattered',
    priority: 'high', rarity: 1, cooldown: 15,
    section: 'Remarks & Oddities',
    credits: { title: 'My Good Colors', description: 'Sometimes when Paragone\'s Mantle shatters early.', note: 'The colors were never returned.' },
    file: 'NoMyGoodColorsTheyreGoneMySkillRanAway.mp3',
  },
  {
    id: 'championDaydream',
    text: 'It was not a daydream if it was essentially reality.',
    trigger: 'championEnded',
    priority: 'normal', rarity: 0.85, cooldown: 30,
    section: 'Remarks & Oddities',
    credits: { title: 'Essentially Reality', description: 'Sometimes when returning from Paragone as the hymn ends.', note: 'Witnesses disagreed.' },
    file: 'ItWasNotADayDrramIfEssentiallyRrality.mp3',
  },
  {
    id: 'championWayWorse',
    text: 'Woah! I was thinking someone way worse than I took over.',
    trigger: 'championEnded',
    priority: 'normal', rarity: 0.85, cooldown: 30,
    section: 'Remarks & Oddities',
    credits: { title: 'Way Worse', description: 'Sometimes when returning from Paragone as the hymn ends.', note: 'No other candidates were named.' },
    file: 'WoahIWadThink8ngSomeomeWayWorseThanITookOver.mp3',
  },
  {
    id: 'chivalryItinerary',
    text: 'Was this on my itinerary? ...No!?',
    beats: [{ words: 'Was this on my itinerary?' }, { at: 2.48, words: '...No!?' }],
    trigger: 'chivalryDeath',
    priority: 'high', rarity: 0.45, cooldown: 180,
    section: 'Defeat & Death',
    credits: { title: 'Itinerary', description: 'Sometimes when he is felled during Spells & Chivalry.', note: 'Defeat was not scheduled.' },
    file: 'chivalryItinerary.mp3',
  },
  {
    id: 'exercise',
    text: 'It is never too late for exercise! Except you.',
    beats: [{ words: 'It is never too late for exercise!' }, { at: 2.80, words: 'Except you.' }],
    trigger: ['corpseExercise', 'fleeingKill'],
    priority: 'normal', rarity: 0.4, cooldown: 120,
    section: 'Kills & Triumphs',
    credits: { title: 'Exercise', description: 'Sometimes after catching a fleeing sprinter, or after repeated crouches beside someone already down.', note: 'One participant is no longer improving.' },
    file: 'exercise.mp3',
  },
  {
    id: 'anybodyThere',
    text: 'Is anybody there? You keep falling over!',
    trigger: 'sameFoeAgain',
    priority: 'normal', rarity: 0.45, cooldown: 150,
    section: 'Kills & Triumphs',
    credits: { title: 'Anybody There?', description: 'Sometimes after repeatedly felling the same opponent.', note: 'Their attendance is becoming difficult to verify.' },
    file: 'anybodyThere.mp3',
  },
  {
    id: 'surviveInSpirit',
    text: 'I was willing to let you survive, but now that you have scratched me, you may survive in spirit only.',
    trigger: 'winStreakFirstHurt',
    priority: 'normal', rarity: 0.6, cooldown: 300,
    section: 'Challenges & Pursuit',
    credits: { title: 'Survive in Spirit', description: 'Sometimes on the first hit of a match entered on a winning streak.', note: 'The terms of survival have narrowed.' },
    file: 'surviveInSpirit.mp3',
  },
  // --- The Spellblade Voice Integration Packet (October 31, 2026)
  {
    id: 'highGround',
    text: 'I have the high ground, and you will be below ground.',
    beats: [{ words: 'I have the high ground, and you will be...' }, { at: 3.8, words: 'below ground.' }],
    trigger: 'flightElevatedKill',
    priority: 'normal', rarity: 0.08, cooldown: 200,
    section: 'Kills & Triumphs',
    credits: { title: 'Below Ground', description: 'Very rarely, after killing an enemy substantially below him during powered flight.', note: 'He has expanded an aerial advantage into a burial arrangement.' },
    file: 'IHaveTheHighYouWillBeBelow...Ground!.mp3',
  },
  {
    id: 'gloryWitnessV1',
    text: 'Be sad that you will not live long to see me obtain glory in your defeat.',
    trigger: 'preKillThreat',
    priority: 'normal', rarity: 0.04, cooldown: 210,
    section: 'Challenges & Pursuit',
    credits: { title: 'Unfortunate Witness', description: 'Rarely, when threatening a vulnerable opponent who may soon miss his glorious victory.', note: 'The tragedy is that the victim will be unavailable to appreciate him.' },
    file: 'BeSadThatYouWillNitLiveLongToSeeMeObtainGlory.mp3',
  },
  {
    id: 'rotaryExhibit',
    text: 'Come observe my fast-moving rotary weapon.',
    trigger: 'flightRotorNear',
    priority: 'normal', rarity: 0.05, cooldown: 180,
    section: 'Battle & Abilities',
    credits: { title: 'Rotary Exhibition', description: 'Rarely while the Fight-and-Flight sword rotor reaches an impressive operating speed near an enemy.', note: 'The exhibit has invited its own victims.' },
    file: 'ComeObserveMyFastRotary.mp3',
  },
  {
    id: 'apparatusFairnessV1',
    text: 'Stop damaging my apparatus. I\'m only going to destroy you.',
    trigger: 'apparatusHit',
    priority: 'normal', rarity: 0.1, cooldown: 180,
    section: 'Battle & Abilities',
    credits: { title: 'Unilateral Destruction', description: 'Rarely after an enemy damages a working siege apparatus while its operator is fighting back.', note: 'He is only trying to destroy them. Must they make everything difficult?' },
    file: 'StopDamagingMyApparatus!.mp3',
  },
  {
    id: 'gloryWitnessV2',
    text: 'Be sad that you will not live long to see me get glory from your defeat.',
    trigger: 'preKillThreat',
    priority: 'normal', rarity: 0.04, cooldown: 210,
    section: 'Challenges & Pursuit',
    credits: { title: 'Unfortunate Witness', description: 'Rarely, when threatening a vulnerable opponent who may soon miss his glorious victory.', note: 'The tragedy is that the victim will be unavailable to appreciate him.' },
    file: 'BeSadYouWillNotLiveLong(1).mp3',
  },
  {
    id: 'rotorMoralityV1',
    text: 'As long as this thing atop of me keeps spinning, then I am morally obligated to keep killing.',
    trigger: 'flightRotorSustained',
    family: 'rotorMorality',
    priority: 'normal', rarity: 0.03, cooldown: 240,
    section: 'Remarks & Oddities',
    credits: { title: 'Moral Rotation', description: 'Very rarely during sustained powered flight, while the rotor continues turning and enemies remain nearby.', note: 'The code of chivalry is now mechanically driven.' },
    file: 'AsLongAsThisKeepsSpinning.mp3',
  },
  {
    id: 'undeadRecreation',
    text: 'I am now going to play with the undead.',
    trigger: 'death',
    coming: 'Undead',
    priority: 'normal', rarity: 0.03, cooldown: 360,
    section: 'Defeat & Death',
    credits: { title: 'Afterlife Recreation', description: 'Very rarely as a death fantasy upon being felled.', note: 'A new leisure activity has been scheduled.' },
    file: 'IAmNowGoingToPlayWithTheUndead(1).mp3',
  },
  {
    id: 'foundDisablePoint',
    text: 'I found it. It took long enough.',
    trigger: 'foundDisablePayoff',
    priority: 'normal', rarity: 1.0, cooldown: 0,
    section: 'Kills & Triumphs',
    credits: { title: 'Found It!', description: 'After he successfully disables the same opponent he had been examining.', note: 'The technical investigation has reached a conclusive result.' },
    file: 'I_veFoundItItTookLongEnough.mp3',
  },
  {
    id: 'contributionInsultV1',
    text: 'I see you’re trying to contribute the least. May no one respect that.',
    trigger: 'lowContribution',
    priority: 'normal', rarity: 0.025, cooldown: 240,
    section: 'Team',
    credits: { title: 'Least Contribution', description: 'Very rarely when a recognizable combatant has persistently contributed conspicuously little.', note: 'An assessment of competitive uselessness has been issued.' },
    file: 'ISeeYoureTryingToContributeLeast.mp3',
  },
  {
    id: 'deathSceneV1',
    text: 'Your death remains to be seen? Then we shall start the scene.',
    beats: [{ words: 'Your death remains to be seen?' }, { at: 2.3, words: 'Then we shall start the scene.' }],
    trigger: { standoff: 1, emoteChallenge: 1 },
    priority: 'normal', rarity: 0.05, cooldown: 240,
    section: 'Challenges & Pursuit',
    credits: { title: 'The Scene', description: 'Rarely during a standoff with a living opponent.', note: 'He has appointed himself director of the engagement.' },
    file: 'YourDeathRemainSeenThenWeShallStartScene.mp3',
  },
  {
    id: 'deceasedStatusV1',
    text: 'No, my status has just gone from living to deceased. Give me a moment to change it back.',
    trigger: 'death',
    priority: 'high', rarity: 0.08, cooldown: 240,
    section: 'Defeat & Death',
    credits: { title: 'Status: Deceased', description: 'Rarely after being felled.', note: 'The transition is treated as an administrative glitch.' },
    file: ['NoMyStatusHasJustGoneFromLivingToDeceased.mp3', 'NoMyStatus2GiveMeAMoment.mp3'],
  },
  {
    id: 'swordTraining',
    text: 'Here, hit my sword. I want to train it.',
    trigger: { guardClaim: 1, emoteChallenge: 1 },
    priority: 'normal', rarity: 0.06, cooldown: 180,
    section: 'Battle & Abilities',
    credits: { title: 'Sword Training', description: 'Rarely when raising his guard near an aggressive enemy.', note: 'The weapon requires practical exercises.' },
    file: 'HereHitMySwordIWantToTrainIt(guard).mp3',
  },
  {
    id: 'renderDisabled',
    text: 'Where do I have to hit you to render you disabled?',
    trigger: 'renderDisabledSetup',
    priority: 'normal', rarity: 0.08, cooldown: 240,
    section: 'Challenges & Pursuit',
    credits: { title: 'Troubleshooting', description: 'Rarely after several attempts to disable the same stubborn opponent.', note: 'The off switch has proved difficult to locate.' },
    file: 'WhereDoIHaveToHitYouTiRenderYouDisabled.mp3',
  },
  {
    id: 'heroSubZero',
    text: 'I will become a hero, and you stay Sub-Zero.',
    trigger: 'frostChill',
    priority: 'normal', rarity: 0.2, cooldown: 180,
    section: 'Battle & Abilities',
    credits: { title: 'Sub-Zero', description: 'Occasionally when his Frostfire chills a foe.', note: 'Thermal and career trajectories have diverged.' },
    file: 'IWillBecomeAHeroAndYouStaySubZero.mp3',
  },
  {
    id: 'notRightNow',
    text: 'Not right now. Thank you.',
    trigger: { emoteRefuse: 1, kill: 1, emotePardon: 1 },
    boost: { victimSpoke: 5.0 },
    priority: 'high', rarity: 0.03, cooldown: 240,
    section: 'Kills & Triumphs',
    credits: { title: 'Not Right Now', description: 'Exceptionally rarely after a kill, especially when the opponent was speaking.', note: 'Further remarks have not been invited.' },
    file: 'NotRightNow.ThankYou(afterkill).mp3',
  },
  {
    id: 'retreatObservation',
    text: 'Oh, you’ve moved quite far away.',
    trigger: { pursuit: 1, galeVictimDisplacement: 1 },
    priority: 'normal', rarity: 0.15, cooldown: 150,
    section: 'Challenges & Pursuit',
    credits: { title: 'Quite Far Away', description: 'Occasionally when a foe retreats or disengages rapidly, or when a gust has carried him off himself.', note: 'Distance has been measured and noted.' },
    file: 'OhYouHaveMovedQuiteFarAway.mp3',
  },
  {
    id: 'spellTurnV1',
    text: 'I missed. You may now cast your spell at me. Hurry, as I am pretending to not want to get hit by it.',
    trigger: 'spellMiss',
    family: 'spellTurn',
    priority: 'normal', rarity: 0.05, cooldown: 240,
    section: 'Battle & Abilities',
    credits: { title: 'Your Turn', description: 'Rarely after missing an attack and confronting an enemy spellcaster.', note: 'Turn-based combat has been unilaterally declared.' },
    file: 'IMissed2AsIAmNowPretendingToNotWantToGetHitByIt(1).mp3',
  },
  {
    id: 'prowessConspiracyV1',
    text: 'No. They took away my fighting prowess because they knew, they knew that I would not let you scratch my armor today.',
    trigger: 'prowessDepleted',
    family: 'prowessConspiracy',
    priority: 'normal', rarity: 0.06, cooldown: 300,
    section: 'Remarks & Oddities',
    credits: { title: 'Armor Protection', description: 'Rarely when drained of prowess while under attack.', note: 'The authorities conspired to expose his plate.' },
    file: 'No...TheyTookAwayMyFightingProwess!.mp3',
  },
  {
    id: 'gloryWitnessV3',
    text: 'Be sad that you will not live long to see me obtain glory from your defeat.',
    trigger: 'preKillThreat',
    priority: 'normal', rarity: 0.04, cooldown: 210,
    section: 'Challenges & Pursuit',
    credits: { title: 'Unfortunate Witness', description: 'Rarely, when threatening a vulnerable opponent who may soon miss his glorious victory.', note: 'The tragedy is that the victim will be unavailable to appreciate him.' },
    file: 'BeSadThatYouWillNotLiveLong.mp3',
  },
  {
    id: 'groundedDebut',
    text: 'It is time for my grounded debut.',
    trigger: 'rotorDestroyedSurvive',
    priority: 'normal', rarity: 0.25, cooldown: 180,
    section: 'Battle & Abilities',
    credits: { title: 'Grounded Debut', description: 'Rarely after surviving the destruction of his flight apparatus.', note: 'Pedestrian combat has been rebranded as an premiere.' },
    file: 'ItIsTimeForMyGroundedDebut!.mp3',
  },
  {
    id: 'sufferingArithmeticV1',
    text: 'I will double your suffering now and make it zero.',
    trigger: 'finalStrike',
    priority: 'normal', rarity: 0.08, cooldown: 180,
    section: 'Battle & Abilities',
    credits: { title: 'Suffering Arithmetic', description: 'Rarely before landing a heavy or finishing strike.', note: 'The equation simplifies abruptly.' },
    file: '2026_10_31_10_59_38.mp3',
  },
  {
    id: 'groundPersuasion',
    text: 'Ha! Will that convince you to lie on the ground?',
    trigger: 'staggerBreakInflicted',
    priority: 'normal', rarity: 0.12, cooldown: 150,
    section: 'Challenges & Pursuit',
    credits: { title: 'Lie on the Ground', description: 'Occasionally after breaking an opponent’s balance or guard.', note: 'A polite inquiry regarding horizontal posture.' },
    file: 'HahWillThatConvinceYouToLieOnTheGround.mp3',
  },
  {
    id: 'machineElevated',
    text: 'You have made my machine refuse to work. No matter. You shall find me at an elevated position.',
    beats: [{ words: 'You have made my machine refuse to work. No matter.' }, { at: 3.6, words: 'You shall find me at an elevated position.' }],
    trigger: 'machineDisabledElevated',
    priority: 'normal', rarity: 0.15, cooldown: 240,
    section: 'Remarks & Oddities',
    credits: { title: 'Elevated Position', description: 'Rarely after his apparatus is disabled while occupying higher terrain.', note: 'Elevation compensates for mechanical failure.' },
    file: 'YouHaveMadeMyMachine.mp3',
  },
  {
    id: 'rotorMoralityV2',
    text: 'As long as this thing atop of me keeps spinning, then I am morally required to keep killing.',
    trigger: 'flightRotorSustained',
    family: 'rotorMorality',
    priority: 'normal', rarity: 0.03, cooldown: 240,
    section: 'Remarks & Oddities',
    credits: { title: 'Moral Rotation', description: 'Very rarely during sustained powered flight, while the rotor continues turning and enemies remain nearby.', note: 'The code of chivalry is now mechanically driven.' },
    file: 'AsLongAsThisThingAtopOfMeKeepsSpinningIMorallyRequired.mp3',
  },
  {
    id: 'deceasedStatusV2',
    text: 'No, my status just went from living to deceased. I need to change it back.',
    trigger: 'death',
    priority: 'high', rarity: 0.08, cooldown: 240,
    section: 'Defeat & Death',
    credits: { title: 'Status: Deceased', description: 'Rarely after being felled.', note: 'The transition is treated as an administrative glitch.' },
    file: 'NoMyStatusHasJustGoneINeedToChangeItBack(1).mp3',
  },
  {
    id: 'funLifetime',
    text: 'You had enough fun for a lifetime.',
    trigger: { kill: 1, tourBested: 1 },
    priority: 'normal', rarity: 0.04, cooldown: 200,
    section: 'Kills & Triumphs',
    credits: { title: 'Lifetime of Fun', description: 'Rarely after eliminating an active opponent, or supplying them with a lifetime of warm showers.', note: 'Their recreational allowance has expired.' },
    file: 'YouHadEnoughFunForALifetime.mp3',
  },
  {
    id: 'surpassedJudgement',
    text: 'I have surpassed judgement!',
    trigger: 'judgementSurpassed',
    priority: 'high', rarity: 1, cooldown: 0,
    section: 'Kills & Triumphs',
    credits: { title: 'Beyond Judgement', description: 'In Rampage to Renown, after he avoids the Rightful Renowner’s judgement.', note: 'Judgement had not finished.' },
    file: 'IHaveSurpassedJudgement.mp3',
  },
  {
    id: 'receiveCompensation',
    text: 'I shall receive your compensation.',
    trigger: 'judgementCompensation',
    priority: 'high', rarity: 1, cooldown: 0,
    section: 'Remarks & Oddities',
    credits: { title: 'Compensation', description: 'In Rampage to Renown, when he returns to the Rightful Renowner to be paid.', note: 'He did not ask how fast.' },
    file: 'IShallReceive.mp3',
  },
  {
    // (he very nearly says another word; the pause carries it. Both takes end in a laugh, which the sword may cut short)
    id: 'claimReward',
    text: 'I shall claim my rightful Re... ward!',
    beats: [{ words: 'I shall claim my rightful Re...' }, { at: 2.44, words: 'ward!' }],
    trigger: 'judgementClaim', family: 'claimReward',
    priority: 'high', rarity: 1, cooldown: 0,
    section: 'Remarks & Oddities',
    credits: { title: 'The Rightful Claim', description: 'In Rampage to Renown, when he returns for his reward after the Rightful Renowner’s coin misses him.', note: 'He corrected himself in time.' },
    file: 'IShallClaim.mp3',
  },
  {
    id: 'claimRewardClear',
    text: 'I shall claim my rightful reward!',
    trigger: 'judgementClaim', family: 'claimReward',
    priority: 'high', rarity: 1, cooldown: 0,
    section: 'Remarks & Oddities',
    credits: { title: 'The Rightful Claim, Restated', description: 'The other reading of the same claim, at the same moment.', note: 'No correction was needed.' },
  },
  {
    id: 'aboveYou',
    text: 'Feast your eyes on someone who has always been above you.',
    trigger: { flightHoverHigh: 1, emoteBoast: 1 },
    priority: 'normal', rarity: 0.08, cooldown: 200,
    section: 'Challenges & Pursuit',
    credits: { title: 'Always Above You', description: 'Rarely while hovering high above an opponent during powered flight.', note: 'Spatial hierarchy confirms moral superiority.' },
    file: 'FeastYourEyesOnSomeoneWhoHasBeenAbive.mp3',
  },
  {
    id: 'sufferingArithmeticV2',
    text: 'I am ready to double your suffering and then make it zero.',
    trigger: 'finalStrike',
    priority: 'normal', rarity: 0.08, cooldown: 180,
    section: 'Battle & Abilities',
    credits: { title: 'Suffering Arithmetic', description: 'Rarely before landing a heavy or finishing strike.', note: 'The equation simplifies abruptly.' },
    file: 'IAmReadyToDoubleYourSufferingAndThenMakeItZero.mp3',
  },
  {
    id: 'happilyBookV1',
    text: 'May only I have the happily ever after. You can have the rest of the book. No one reads that anyway.',
    beats: [{ words: 'May only I have the happily ever after.' }, { at: 4.3, words: 'You can have the rest of the book. No one reads that anyway.' }],
    trigger: 'matchDecided',
    priority: 'high', rarity: 0.12, cooldown: 480,
    section: 'Kills & Triumphs',
    credits: { title: 'The Rest of the Book', description: 'Extremely rarely following a decisive victory or the end of a scored match.', note: 'He owns the ending. Nobody reads the other pages.' },
    file: 'MayOnlyIHappikyEverAfter.mp3',
  },
  {
    id: 'statueLabor',
    text: 'You’re going to help me build a statue.',
    trigger: 'sameFoeAgain',
    priority: 'normal', rarity: 0.05, cooldown: 240,
    section: 'Challenges & Pursuit',
    credits: { title: 'Statue Labor', description: 'Rarely after dominating an opponent in combat.', note: 'Defeat includes mandatory civic labor.' },
    file: 'YoureGoingToHelpMeBuildAStatue.mp3',
  },
  {
    id: 'dontTouchBlades',
    text: 'Do not touch my blades.',
    trigger: { flightRotorHit: 1, emoteRefuse: 1 },
    priority: 'normal', rarity: 0.2, cooldown: 90,
    section: 'Battle & Abilities',
    credits: { title: 'Do Not Touch My Blades', description: 'Occasionally when an opponent makes contact with the spinning Fight-and-Flight rotor.', note: 'Personal property boundaries apply to spinning steel.' },
    file: 'DoNotTouchMyBlades(hittingenemywithfightflightrotor).mp3',
  },
  {
    id: 'badDay',
    text: 'I see you’re going to have a bad day.',
    trigger: { engage: 1, emoteChallenge: 1 },
    priority: 'normal', rarity: 0.06, cooldown: 180,
    section: 'Challenges & Pursuit',
    credits: { title: 'A Bad Day', description: 'Rarely when engaging an opponent.', note: 'The forecast has been delivered early.' },
    file: 'ISeeYoureGoingToHaveABadDay.mp3',
  },
  {
    id: 'rotorMoralityV3',
    text: 'As long as this thing atop of me keeps spinning, then I am morally required to keep killing. As long as it’s fun.',
    beats: [{ words: 'As long as this thing atop of me keeps spinning, then I am morally required to keep killing.' }, { at: 5.2, words: 'As long as it’s fun.' }],
    trigger: 'flightRotorSustained',
    family: 'rotorMorality',
    priority: 'normal', rarity: 0.03, cooldown: 240,
    section: 'Remarks & Oddities',
    credits: { title: 'Moral Rotation', description: 'Very rarely during sustained powered flight, while the rotor continues turning and enemies remain nearby.', note: 'The code of chivalry is now mechanically driven.' },
    file: 'AsLongAsThisThingAtopOfMeKeepsSpinning(1).mp3',
  },
  {
    id: 'handshakePayoff',
    text: 'Consider your hand shaken and everywhere else.',
    trigger: 'handshakePayoff',
    priority: 'normal', rarity: 1.0, cooldown: 0,
    section: 'Battle & Abilities',
    credits: { title: 'Greeting Completed', description: 'After the greeting sends its recipient flying, or occasionally when the lethal handshake is reported in the kill feed.', note: 'The introduction was received in several places.' },
    file: 'ConsiderHandShakenAndEverywhere.mp3',
  },
  {
    id: 'choseNotSurvive',
    text: 'Aha, I see you chose not to survive that.',
    trigger: { kill: 1, tourBested: 1 },
    priority: 'normal', rarity: 0.05, cooldown: 200,
    section: 'Kills & Triumphs',
    credits: { title: 'Chose Not to Survive', description: 'Rarely after felling an opponent who failed to defend themselves, or one who stopped, dropped, and did no more.', note: 'The tactical decision has been respected.' },
    file: 'AhaISeeYouChooseNotToSurvive.mp3',
  },
  {
    id: 'bizarreAppearance',
    text: 'You are going to look bizarre after this.',
    trigger: { engage: 1, emoteChallenge: 1 },
    priority: 'normal', rarity: 0.08, cooldown: 180,
    section: 'Challenges & Pursuit',
    credits: { title: 'Bizarre Appearance', description: 'Rarely when striking an opponent with heavy attacks.', note: 'Cosmetic restructuring is anticipated.' },
    file: 'YouAreGoingToLookBizarreAfterThis(1).mp3',
  },
  {
    id: 'lastWarning',
    text: 'Just you wait until I fire my last warning shot.',
    trigger: 'flightBoltBurst',
    priority: 'normal', rarity: 0.08, cooldown: 150,
    section: 'Battle & Abilities',
    credits: { title: 'Last Warning Shot', description: 'Rarely while loosing crossbow quarrels or projectiles.', note: 'All prior shots were introductory.' },
    file: 'JustYouWaitUntilIFireMyLast.mp3',
  },
  {
    id: 'apparatusFairnessV2',
    text: 'Enough damaging my apparatus. I\'m only going to destroy you.',
    trigger: 'apparatusHit',
    priority: 'normal', rarity: 0.1, cooldown: 180,
    section: 'Battle & Abilities',
    credits: { title: 'Unilateral Destruction', description: 'Rarely after an enemy damages a working siege apparatus while its operator is fighting back.', note: 'He is only trying to destroy them. Must they make everything difficult?' },
    file: 'EnoughDamaging.mp3',
  },
  {
    id: 'statueLanding',
    text: 'I’m now making my ascent toward glory. Build a statue wherever I land.',
    beats: [{ words: 'I’m now making my ascent toward glory.' }, { at: 3.0, words: 'Build a statue wherever I land.' }],
    trigger: 'flightTakeoff',
    priority: 'normal', rarity: 0.12, cooldown: 240,
    section: 'Battle & Abilities',
    credits: { title: 'Ascent to Glory', description: 'Rarely when launching into powered flight with enemies present.', note: 'The landing site will determine municipal zoning.' },
    file: 'ImNowMakingMyAscentGlory.BuildStatueWhereverILand.mp3',
  },
  {
    id: 'practiceNeverMe',
    text: 'Even if you practice every day, you will still never be me. You see, me.',
    beats: [{ words: 'Even if you practice every day, you will still never be me.' }, { at: 4.4, words: 'You see, me.' }],
    trigger: 'practiceWin',
    priority: 'normal', rarity: 0.25, cooldown: 180,
    section: 'Challenges & Pursuit',
    credits: { title: 'Never Me', description: 'Rarely after defeating a sparring dummy or bot in the Practice Yard.', note: 'Training has its limits.' },
    file: 'EvenIfYouPracticeEveryDayYouWillStillNeverBeMe..YouSee..Me...mp3',
  },
  {
    id: 'happilyBookV2',
    text: 'May only I have a happily ever after. You can have the rest of the book. No one reads that anyway.',
    beats: [{ words: 'May only I have a happily ever after.' }, { at: 4.5, words: 'You can have the rest of the book. No one reads that anyway.' }],
    trigger: 'matchDecided',
    priority: 'high', rarity: 0.12, cooldown: 480,
    section: 'Kills & Triumphs',
    credits: { title: 'The Rest of the Book', description: 'Extremely rarely following a decisive victory or the end of a scored match.', note: 'He owns the ending. Nobody reads the other pages.' },
    file: 'MayOnlyIHaveHappily...mp3',
  },
  {
    id: 'spellTurnV2',
    text: 'I missed. You may now cast your spell at me. Hurry, as I am moving around and pretending to not want to get hit.',
    trigger: 'spellMiss',
    family: 'spellTurn',
    priority: 'normal', rarity: 0.05, cooldown: 240,
    section: 'Battle & Abilities',
    credits: { title: 'Your Turn', description: 'Rarely after missing an attack and confronting an enemy spellcaster.', note: 'Turn-based combat has been unilaterally declared.' },
    file: 'IMissedYiuMayNowCastSpellAtMe.mp3',
  },
  {
    id: 'neverAfter',
    text: 'May the happily ever after only belong to me. You can have the never after.',
    beats: [{ words: 'May the happily ever after only belong to me.' }, { at: 4.6, words: 'You can have the never after.' }],
    trigger: 'matchDecided',
    priority: 'high', rarity: 0.1, cooldown: 420,
    section: 'Kills & Triumphs',
    credits: { title: 'Never After', description: 'Very rarely after winning a scored match or a definitive Rival duel.', note: 'An alternative ending has been allocated to everyone else.' },
    file: 'MayTheHappilyEverAfterOnlyBelongToMe....mp3',
  },
  {
    id: 'lookalikeJealousy',
    text: 'If you did not look like me, I would let you live!',
    trigger: 'rivalFelled',
    priority: 'normal', rarity: 0.06, cooldown: 240,
    section: 'Challenges & Pursuit',
    credits: { title: 'Capital Resemblance', description: 'Rarely during a fight against his own recognizable lookalike Rival.', note: 'The resemblance constitutes an unforgivable offense.' },
    file: 'IfYouDidNotLookLikeMeIWouldLetYouLive!Ahahahahaha.mp3',
  },
  {
    id: 'livingComplaintV1',
    text: 'I had enough of you trying to live for one day.',
    trigger: 'sameFoeAgain',
    priority: 'normal', rarity: 0.045, cooldown: 200,
    section: 'Challenges & Pursuit',
    credits: { title: 'Trying to Live', description: 'Rarely when the same opponent persists in surviving his attempts to finish them.', note: 'Continued existence has become an actionable nuisance.' },
    file: '2026_10_31_10_57_58.mp3',
  },
  {
    id: 'machineLoanV1',
    text: 'It has become my obligation to force you into letting me borrow your machine, which is now mine permanently for good, forever, and happily ever after.',
    trigger: 'machineTakeover',
    coming: 'Vehicle Hijacking',
    priority: 'normal', rarity: 0.05, cooldown: 360,
    section: 'Remarks & Oddities',
    credits: { title: 'Permanent Loan', description: 'Very rarely when attempting to commandeer an enemy siege machine.', note: 'A temporary loan has been redefined as permanent ownership.' },
    file: 'ItHasBecomeMyObligation.mp3',
  },
  {
    id: 'deathSceneV2',
    text: 'Your death remains to be seen? Then it is now time for the scene.',
    beats: [{ words: 'Your death remains to be seen?' }, { at: 2.2, words: 'Then it is now time for the scene.' }],
    trigger: { standoff: 1, emoteChallenge: 1 },
    priority: 'normal', rarity: 0.05, cooldown: 240,
    section: 'Challenges & Pursuit',
    credits: { title: 'The Scene', description: 'Rarely during a standoff with a living opponent.', note: 'He has appointed himself director of the engagement.' },
    file: 'YourDeathRemainsSeenItIsNotTimeScene.mp3',
  },
  {
    id: 'livingComplaintV2',
    text: 'I’ve had enough of you trying to live today.',
    trigger: 'sameFoeAgain',
    priority: 'normal', rarity: 0.045, cooldown: 200,
    section: 'Challenges & Pursuit',
    credits: { title: 'Trying to Live', description: 'Rarely when the same opponent persists in surviving his attempts to finish them.', note: 'Continued existence has become an actionable nuisance.' },
    file: 'I_veHadEnoughOfYouTryingToLiveToday.mp3',
  },
  {
    id: 'machineLoanV2',
    text: 'It has become my obligation to force you into letting me borrow your machine, which is now mine permanently for good, forever.',
    trigger: 'machineTakeover',
    coming: 'Vehicle Hijacking',
    priority: 'normal', rarity: 0.05, cooldown: 360,
    section: 'Remarks & Oddities',
    credits: { title: 'Permanent Loan', description: 'Very rarely when attempting to commandeer an enemy siege machine.', note: 'A temporary loan has been redefined as permanent ownership.' },
    file: 'ItHasBecomeMyObligation_1.mp3',
  },
  {
    id: 'rotorMoralityV4',
    text: 'As long as this thing atop of me keeps spinning, then I am allowed officially to keep killing.',
    trigger: 'flightRotorSustained',
    family: 'rotorMorality',
    priority: 'normal', rarity: 0.03, cooldown: 240,
    section: 'Remarks & Oddities',
    credits: { title: 'Moral Rotation', description: 'Very rarely during sustained powered flight, while the rotor continues turning and enemies remain nearby.', note: 'The code of chivalry is now mechanically driven.' },
    file: '2026_10_31_11_11_26.mp3',
  },
  {
    id: 'contributionInsultV2',
    text: 'I see you’re trying to contribute the least. May no one respect you.',
    trigger: 'lowContribution',
    priority: 'normal', rarity: 0.025, cooldown: 240,
    section: 'Team',
    credits: { title: 'Least Contribution', description: 'Very rarely when a recognizable combatant has persistently contributed conspicuously little.', note: 'An assessment of competitive uselessness has been issued.' },
    file: 'ISeeYouContributeLeastMayNooneRespectYou.mp3',
  },
  {
    id: 'finishSentence',
    text: 'If I’m not allowed to finish a sentence, then I shall do something drastic.',
    trigger: 'interruptedRepeated',
    priority: 'normal', rarity: 0.08, cooldown: 360,
    section: 'Remarks & Oddities',
    credits: { title: 'Finish My Sentence', description: 'Extremely rarely after repeated interruptions prevent him finishing a boast.', note: 'The warning itself may be interrupted.' },
    file: 'IfIAmNptAllowedToFinishThisSentenceThenIShallDrastic.mp3',
  },
  {
    id: 'rightfulPlaces',
    text: 'Ha ha, yes. Let us all go to our rightful places.',
    trigger: 'quickMultikill',
    priority: 'normal', rarity: 0.085, cooldown: 350,
    section: 'Kills & Triumphs',
    credits: { title: 'Everyone in Their Place', description: 'Very rarely after a genuine rapid multikill or clearing several opponents.', note: 'The seating arrangements have been settled by force.' },
    file: 'HaHaYesLetUsAllGoToOurRightPlaces(quickMultikill).mp3',
  },
  {
    id: 'handshakeSetup',
    text: 'Hand shake? This hand will shake you indeed.',
    trigger: 'pistonWindup',
    priority: 'normal', rarity: 0.06, cooldown: 310,
    section: 'Battle & Abilities',
    credits: { title: 'Hand Shake?', description: 'Rarely on a real SO-FIST-ICATION fist wind-up with a foe in its path.', note: 'The mechanical greeting has been offered with considerable force.' },
    file: 'HandShakeThisHandWillShakeYou.mp3',
  },
  {
    id: 'woodVsSteel',
    text: 'Your steel plate cannot fare against my multitude of wooden arrows.',
    trigger: 'flightBoltBurst',
    priority: 'normal', rarity: 0.08, cooldown: 180,
    section: 'Battle & Abilities',
    credits: { title: 'Wood Versus Steel', description: 'Rarely while firing bursts of wooden bolts at heavily armored opponents.', note: 'Quantity has been declared superior to metallurgy.' },
    file: 'YourSteelPlateCannotFareAgainstMultitudeWoodArrows.mp3',
  },
  {
    id: 'prowessConspiracyV2',
    text: 'No. They took away my fighting prowess because they knew, they knew that I was going to win this match someday.',
    trigger: 'prowessDepleted',
    family: 'prowessConspiracy',
    priority: 'normal', rarity: 0.06, cooldown: 300,
    section: 'Remarks & Oddities',
    credits: { title: 'Stolen Prowess', description: 'Rarely when drained of prowess while under attack.', note: 'The conspiracy targets his eventual triumph.' },
    file: '2026_10_31_10_51_24.mp3',
  },
  {
    id: 'tranquilizerArrow',
    text: 'Which one of these arrows was the tranquilizing one?',
    trigger: 'tranquilizerVolley',
    priority: 'normal', rarity: 0.04, cooldown: 240,
    section: 'Battle & Abilities',
    credits: { title: 'The Tranquilizer', description: 'Rarely after a sustained repeating-crossbow volley against a living opponent.', note: 'The armorer’s labels have rubbed off.' },
    file: 'WhichOneOfTheseArrowsWas.mp3',
  },
  {
    id: 'tranquilizerAsleep',
    text: 'Aha! You’re asleep now!',
    trigger: 'tranquilizerPayoff',
    priority: 'high', rarity: 1.0, cooldown: 240,
    section: 'Kills & Triumphs',
    credits: { title: 'Asleep Now', description: 'Earned payoff upon eliminating the opponent marked with the tranquilizer inquiry.', note: 'Vitals have dropped to a peaceful zero.' },
    file: 'AhaYoureAsleepNow.mp3',
  },
  {
    id: 'enjoyRestV1',
    text: 'Aha! Enjoy your rest.',
    trigger: { kill: 1, tranquilizerPayoff: 1, tourBested: 1 },
    family: 'enjoyRest',
    priority: 'normal', rarity: 0.04, cooldown: 240,
    section: 'Kills & Triumphs',
    credits: { title: 'Enjoy Your Rest', description: 'Occasionally after felling an opponent, or concluding a tranquilizer volley.', note: 'Bedtime has been formally declared.' },
    file: 'AhaEnjoyYourRest.mp3',
  },
  {
    id: 'enjoyRestV2',
    text: 'Ah, enjoy your rest.',
    trigger: { kill: 1, tourBested: 1 },
    family: 'enjoyRest',
    priority: 'normal', rarity: 0.04, cooldown: 240,
    section: 'Kills & Triumphs',
    credits: { title: 'Enjoy Your Rest (Gentle)', description: 'Very rarely after an ordinary kill.', note: 'A courteous dismissal from a considerate opponent.' },
    file: 'AhEnjoy.mp3',
  },
  {
    id: 'mySwordFeels',
    text: 'My sword feels pain. It wants to give it to you.',
    trigger: { closeSwordThreat: 1, emoteChallenge: 1 },
    priority: 'normal', rarity: 0.15, cooldown: 180,
    section: 'Challenges & Pursuit',
    credits: { title: 'Pain to Spare', description: 'Rarely, facing a nearby foe with sword in hand before striking.', note: 'The sword has issued a request.' },
    file: 'MySwordFeels.mp3',
  },
  {
    id: 'getAwayFromThisSpot',
    text: "Get away from this spot! I'm cleaning it out.",
    trigger: 'contestedZone',
    priority: 'normal', rarity: 0.25, cooldown: 120,
    section: 'Battle & Abilities',
    credits: { title: 'Cleaning It Out', description: 'Entering or clearing a contested capture zone.', note: 'He considers this routine maintenance.' },
    file: 'GetAwayFromThisSpot.mp3',
  },
  {
    id: 'theyAreRuiningTheColor',
    text: "They're ruining the color of those circles!",
    trigger: 'threatenedCircleApproach',
    priority: 'normal', rarity: 0.25, cooldown: 150,
    section: 'Team',
    credits: { title: 'Ruining the Color', description: 'Approaching a threatened control point alongside a teammate.', note: 'The circles were perfectly acceptable before.' },
    file: 'TheyAreRuiningTheColor.mp3',
  },
  {
    id: 'nowWhere',
    text: 'Now, where was I?',
    trigger: 'quickCloseMultikill',
    priority: 'normal', rarity: 0.35, cooldown: 120,
    section: 'Kills & Triumphs',
    credits: { title: 'Where Was I?', description: 'After several rapid close-range kills.', note: 'He had been in the middle of something.' },
    file: 'NowWhere.mp3',
  },
  {
    id: 'sainthood',
    text: "NO! HOW DID YOU GET THAT! I musn't allow you to revoke my sainthood! Prepare for the Perry!",
    // (the objection on seeing the herald on somebody else; "the Perry" only on a real parry of that same knight:
    // voiceScenes.mjs. Two recordings, the two parts. "musn't" is the creator's spelling, as St. Perry says it)
    parts: ["NO! HOW DID YOU GET THAT! I musn't allow you to revoke my sainthood!", 'Prepare for the Perry!'],
    trigger: 'sainthoodClaimed',
    priority: 'normal', rarity: 0.4, cooldown: 600,
    section: 'Challenges & Pursuit',
    credits: { title: 'My Sainthood', description: 'When another knight arrives flying the herald of St. Perry the Plain and, if their blade is then parried, as it is.', note: 'The saint in question is undisclosed.' },
  },
  {
    // (the kill feed's "Unleash, {v}!" names whoever it was; a recording cannot, so spoken it names nobody)
    id: 'unleash',
    text: 'Unleash!',
    trigger: 'knightUnleashed',
    priority: 'normal', rarity: 0.35, cooldown: 90,
    section: 'Battle & Abilities',
    credits: { title: 'Unleash', description: 'When letting go of, or throwing, another knight from Medescision at speed.', note: 'No names are given.' },
  },
  // --- the recordings of 23 December 2026: the four said at the edge of Edge of Victory, and four for elsewhere
  {
    id: 'cantFightAnymore',
    text: "But, but then I can't fight anymore!",
    trigger: 'edgeRefusal',
    priority: 'normal', rarity: 0.5, cooldown: 90,
    section: 'Battle & Abilities',
    credits: { title: 'But Then', description: 'When reaching the boundary in Edge of Victory and finding he cannot cross it.', note: 'He has thought it through.' },
    file: 'ButButThen.mp3',
  },
  {
    id: 'lastThingIDo',
    text: 'Leaving shall be the last thing I do here.',
    trigger: 'edgeRefusal',
    priority: 'normal', rarity: 0.5, cooldown: 90,
    section: 'Battle & Abilities',
    credits: { title: 'The Last Thing I Do', description: 'When reaching the boundary in Edge of Victory and turning back to the fight.', note: 'In that order.' },
    file: 'LeavingShallbeLadt.mp3',
  },
  {
    id: 'outAlive',
    text: 'I will leave only if I make it out alive.',
    trigger: 'edgeRefusal',
    priority: 'normal', rarity: 0.5, cooldown: 90,
    section: 'Battle & Abilities',
    credits: { title: 'Out Alive', description: 'When reaching the boundary in Edge of Victory and staying inside it.', note: 'His terms are reasonable.' },
    file: 'IWillOnlyLeave.mp3',
  },
  {
    id: 'sheerMagnitude',
    text: 'My sheer magnitude of resolve is stopping me from reconsidering my decisions.',
    trigger: 'edgeRefusal',
    priority: 'normal', rarity: 0.5, cooldown: 120,
    section: 'Battle & Abilities',
    credits: { title: 'Sheer Magnitude', description: 'When reaching the boundary in Edge of Victory and being stopped by it.', note: 'Something is stopping him.' },
    file: 'MySheerMagnitude.mp3',
  },
  {
    id: 'restInPieces',
    text: "I don't want to rest in peace. I want the rest to be in pieces!",
    beats: [{ words: "I don't want to rest in peace." }, { at: 2.26, words: 'I want the rest to be in pieces!' }],
    trigger: 'death', order: -2,
    priority: 'high', rarity: 0.08, cooldown: 240,
    section: 'Defeat & Death',
    credits: { title: 'Rest in Pieces', description: 'Rarely upon death.', note: 'The rest have not been consulted.' },
    file: 'IDontWantToRestInPeace.mp3',
  },
  {
    id: 'commonMistake',
    text: 'I believe you meant to stab yourself, good sir. A common mistake.',
    beats: [{ words: 'I believe you meant to stab yourself, good sir.' }, { at: 2.58, words: 'A common mistake.' }],
    trigger: 'counterHit', order: 1,
    priority: 'normal', rarity: 0.3, cooldown: 150,
    section: 'Challenges & Pursuit',
    credits: { title: 'A Common Mistake', description: "Occasionally after a clean sword blow landed through an opponent's own swing.", note: 'He is only trying to help.' },
    file: 'IBelieveYouMeant.mp3',
  },
  {
    // (never soon after "Good knight? That will not be you.": one of them at a time)
    id: 'goodKnight',
    text: 'Good knight.',
    trigger: 'kill', apartFrom: ['killTaunt'],
    priority: 'normal', rarity: 0.2, cooldown: 90,
    section: 'Kills & Triumphs',
    credits: { title: 'Good Knight.', description: 'Now and then, over a fallen foe.', note: 'It is also their bedtime.' },
    file: 'GoodKNight.mp3',
  },
  {
    // (only ever an answer: another knight's, to "Feast your eyes on someone who has always been above you."
    // voiceEncounters.mjs times it)
    id: 'doNotFeast',
    text: "Do not feast upon your eyes. Believe me, they do not taste good. I've tried it before.",
    beats: [{ words: 'Do not feast upon your eyes.' }, { at: 1.80, words: "Believe me, they do not taste good. I've tried it before." }],
    trigger: 'feastAnswer',
    priority: 'normal', rarity: 1, cooldown: 60,
    section: 'Challenges & Pursuit',
    credits: { title: 'Do Not Feast', description: 'Often, when a nearby opponent has just told him to feast his eyes.', note: 'He speaks from experience.' },
    file: 'DoNotFeastUponEyes.mp3',
  },
  {
    id: 'theOnlyRetreat',
    text: 'The only retreat that I know of is the re-treating to the taste of defeat! ...Not that I know it yet.',
    beats: [{ words: 'The only retreat that I know of is the re-treating to the taste of defeat!' }, { at: 4.80, words: '...Not that I know it yet.' }],
    trigger: { withdrawingUnderPressure: 1, edgeRefusal: 2 },
    priority: 'normal', rarity: 0.20, cooldown: 200,
    section: 'Remarks & Oddities',
    credits: { title: 'The Only Retreat', description: 'Withdrawing under pressure without admitting that he is retreating.', note: 'A technical distinction. No one has accepted it.' },
    file: 'TheOnlyRetreat.mp3',
  },
  {
    id: 'haveYouNoShame',
    text: 'Have you no shame!?',
    trigger: 'shameOpening',
    opens: 'shame',
    priority: 'normal', rarity: 0.08, cooldown: 300,
    section: 'Remarks & Oddities',
    credits: { title: 'Have You No Shame!?', description: 'Opening a rare two-knight conversation.', note: 'An inventory question, as it turns out.' },
    file: 'HaveYouNoShame.mp3',
  },
  {
    id: 'notOnMe',
    text: 'Not on me!',
    trigger: 'shameAnswer',
    priority: 'high', rarity: 1.0, cooldown: 0,
    section: 'Remarks & Oddities',
    credits: { title: 'Not on Me!', description: 'Answering the opening question in the shame exchange.', note: 'An inventory search has proved negative.' },
    file: 'NotOnMe.mp3',
  },
  {
    id: 'thenLetMeHaveIt',
    text: 'Then let ME have it!',
    trigger: 'shamePayoff',
    priority: 'high', rarity: 1.0, cooldown: 0,
    section: 'Remarks & Oddities',
    credits: { title: 'Then Let ME Have It!', description: 'Concluding the rare two-knight shame exchange.', note: 'A transfer has been proposed. Stock remains unverified.' },
    file: 'ThenLetMeHaveIt.mp3',
  },
  {
    id: 'iNeedAMoment',
    text: 'I need a moment.',
    trigger: { death: 1, emotePardon: 1 },
    priority: 'high', rarity: 0.08, cooldown: 180,
    section: 'Defeat & Death',
    credits: { title: 'I Need a Moment', description: 'Rarely, upon defeat, interrupting ordinary speech.', note: 'The request arrives slightly late.' },
    file: 'INeedAMoment...mp3',
  },
  {
    id: 'youMayNoLonger',
    text: 'You may no longer follow my footsteps. Only defeat.',
    beats: [{ words: 'You may no longer follow my footsteps.' }, { at: 2.55, words: 'Only defeat.' }],
    trigger: 'pursuitThreat',
    priority: 'normal', rarity: 0.20, cooldown: 180,
    section: 'Challenges & Pursuit',
    credits: { title: 'Only Defeat', description: 'Threatening a foe during pursuit.', note: 'The directions are not especially helpful.' },
    file: 'YouMayNoLonger.mp3',
  },
  {
    id: 'neverYield',
    text: 'I never yield!',
    trigger: 'ramCharging',
    priority: 'normal', rarity: 0.35, cooldown: 60,
    section: 'Battle & Abilities',
    credits: { title: 'I Never Yield!', description: 'Committing to a SO-FIST-ICATION ram charge.', note: 'No right-of-way discussion was held.' },
    file: 'NeverYield.mp3',
  },
  {
    id: 'hahahaANewBattlefieldAwaits',
    text: 'Hahaha! A new battlefield awaits!',
    beats: [{ words: 'Hahaha!' }, { at: 1.65, words: 'A new battlefield awaits!' }],
    trigger: 'abyssFall', outlasts: 'abyss',
    priority: 'high', rarity: 0.30, cooldown: 180,
    section: 'Defeat & Death',
    credits: { title: 'A New Battlefield Awaits', description: 'Rarely, during an unrecoverable fall into the Abyss.', note: 'A location has been selected without reconnaissance.' },
    file: 'HahahaANewBattlefieldAwaits....mp3',
  },
  {
    id: 'enoughFlying',
    text: 'Enough flying! I must dissect you and your contraption!',
    trigger: 'antiAirAttack',
    priority: 'normal', rarity: 0.30, cooldown: 90,
    section: 'Battle & Abilities',
    credits: { title: 'Enough Flying', description: 'Attacking an enemy-operated airborne Fight-and-Flight.', note: 'His surgical qualifications remain unverified.' },
    file: 'EnoughFlying.mp3',
  },
  {
    id: 'ifYouContinueResist',
    text: 'If you continue to resist, then it will be more difficult for me to defeat you. Think about it!',
    beats: [{ words: 'If you continue to resist, then it will be more difficult for me to defeat you.' }, { at: 4.45, words: 'Think about it!' }],
    trigger: 'opponentsResistance',
    priority: 'normal', rarity: 0.25, cooldown: 180,
    section: 'Remarks & Oddities',
    credits: { title: 'Think About It', description: 'After an opponent repeatedly blocks or parries his attacks.', note: 'The conclusion remains technically correct.' },
    file: 'IfYouContinueResist.mp3',
  },
  {
    id: 'ohMyFavoriteWind',
    text: 'Oh, my favorite wind, I shall make space.',
    trigger: 'galeVictimDisplacement',
    priority: 'normal', rarity: 0.30, cooldown: 90,
    section: 'Battle & Abilities',
    credits: { title: 'My Favorite Wind', description: 'Forcibly displaced by another knight\'s Gale.', note: 'His cooperation was entirely involuntary.' },
    file: 'OhMyFavoriteWind.mp3',
  },
  // --- All-Natural Disaster (one_hit_of_wonders)
  {
    id: 'allNaturalDisasterBaseShelter',
    text: 'Even shelter itself shall seek shelter from me!',
    trigger: 'allNaturalDisasterBase',
    priority: 'high', rarity: 0.7, cooldown: 120,
    section: 'Battle & Abilities',
    credits: {
      title: 'Shelter Seeks Shelter',
      description: 'Occasionally, when invoking All-Natural Disaster without any elemental infusion.',
      note: 'Shelter has not confirmed this.',
    },
    file: 'Even Shelter Itself!.mp3',
  },
  {
    id: 'allNaturalDisasterInfusedColorful',
    text: 'A most colorful catas-trophy!',
    trigger: 'allNaturalDisasterInfused',
    priority: 'high', rarity: 0.7, cooldown: 120,
    section: 'Battle & Abilities',
    credits: {
      title: 'A Most Colorful Catastrophe',
      description: 'Occasionally, when invoking All-Natural Disaster with at least one partial or full elemental infusion.',
      note: 'No trophy has been awarded.',
    },
    file: 'MostColorfulCatasTrophy.mp3',
  },
  // --- November 2026 creator recordings: a knight's exertions and his lasting impression
  {
    id: 'coughGrowlExertion', kind: 'exertion',
    text: '(a cough followed by a prolonged, rough hrrr)',
    trigger: { heavyHurt: 1, hurt: 0.3 },
    priority: 'low', rarity: 0.19, cooldown: 20, gain: 0.82,
    section: 'Injury',
    credits: { title: 'Cough & Composure', description: 'Occasionally after surviving an appreciable blow.', note: 'The protest contains no formal objection.' },
    voice: { drive: 2.0, rmsDb: -17 }, file: 'Exertioncoughorhurt.mp3',
  },
  {
    id: 'goodLuckForgettingMe',
    text: 'Ha ha! Good luck forgetting me!',
    trigger: { death: 1, rivalFelled: 0.55, kill: 0.12, emoteLaugh: 1 },
    priority: 'normal', rarity: 0.12, cooldown: 240, perLife: 1,
    section: 'Remarks & Oddities',
    credits: { title: 'Unforgettable', description: 'Very rarely after an especially memorable encounter, especially when the kill feed says he confused being remembered with being bad.', note: 'He has appointed himself the lasting impression.' },
    voice: { drive: 2.0, rmsDb: -17 }, aliases: ['HahaGoodLuckForgrtting.mp3', 'HahaGoodLuckForgettingMeLongerMeee.mp3'],
  },
  // --- November 23, 2026 packet: 26 new Spellblade lines
  {
    id: 'whyIsThisFire',
    text: 'Ah! Ah! Ah! Why is this fire burning me?!',
    trigger: 'fireReaction',
    priority: 'normal', rarity: 0.15, cooldown: [120, 180],
    section: 'Remarks & Oddities',
    credits: {
      title: 'Why Is This Fire Burning Me?!',
      description: 'When unexpectedly burning, or sustaining persistent fire damage in a hazardous field, including DRAG-OON’s flames.',
      note: 'Fire is known for this behavior.',
    },
    voice: { drive: 2.0, rmsDb: -16 }, file: 'AH.AH.AH.WhyIsThisFire.mp3',
  },
  {
    id: 'laughToScream', kind: 'exertion', subtitle: true,
    text: 'AHAH, HAH, HAAAAGH!',
    beats: [{ words: 'AHAH,' }, { at: 0.96, words: 'AHAH, HAH,' }, { at: 1.42, words: 'AHAH, HAH, HAAAAGH!' }],
    trigger: 'violentReversal',
    boost: { midLaugh: 4.0 },
    priority: 'high', rarity: 0.14, cooldown: 150,
    section: 'Exertions',
    credits: {
      title: 'Laughter to Scream',
      description: 'A sudden violent reversal during apparent confidence, laughter, unexpected launch or fall.',
      note: 'Confidence was revoked mid-syllable.',
    },
    voice: { drive: 2.0, rmsDb: -15.5 }, file: 'AhHAHhHAHhHAAAAAH!.mp3',
  },
  {
    id: 'amIDreaming',
    text: 'Am I dreaming? [Snoring]',
    beats: [{ words: 'Am I dreaming?' }, { at: 1.85, words: '[Snoring]' }],
    trigger: 'standoff',
    priority: 'normal', rarity: 0.12, cooldown: 180,
    section: 'Challenges & Pursuit',
    credits: {
      title: 'Am I Dreaming',
      description: 'During a prolonged standoff with an opponent who refuses to engage.',
      note: 'The combatant opted for slumber.',
    },
    voice: { drive: 1.6, rmsDb: -19, expandBelowDb: -42 }, file: 'AmIDreaming.snore.mp3',
  },
  {
    id: 'doNotStandInThat',
    text: 'Do not stand in that.',
    trigger: { allyHazardApproach: 1, hazardLeftBehind: 1.6, hazardWatched: 1.2 },
    priority: 'normal', rarity: 0.25, cooldown: 120,
    section: 'Team',
    credits: {
      title: 'Do Not Stand in That',
      description: 'When an ally approaches a dangerous persistent elemental field.',
      note: 'Tactical counsel reduced to its essence.',
    },
    voice: { drive: 1.7, rmsDb: -17 }, file: 'DoNotStandInThat.mp3',
  },
  {
    id: 'goodBurialSpot',
    text: 'Follow me. I know a good burial spot.',
    trigger: { burialPursuit: 1, pursuit: 0.3, emoteRally: 1 },
    priority: 'normal', rarity: 0.12, cooldown: 180,
    section: 'Challenges & Pursuit',
    credits: {
      title: 'A Good Burial Spot',
      description: 'During pursuit, being pursued, or leading a foe toward unfavorable terrain.',
      note: 'He has selected the plot in advance.',
    },
    voice: { drive: 2.0, rmsDb: -18.9 }, file: 'FollowMeIKnowGoodBurial.mp3',
  },
  {
    id: 'markMyTerritory',
    text: 'I mark my territory right here.',
    trigger: { persistentHazardCreated: 1, contestedZone: 0.6 },
    priority: 'normal', rarity: 0.2, cooldown: 180,
    section: 'Battle & Abilities',
    credits: {
      title: 'I Mark My Territory',
      description: 'Upon laying down a persistent elemental field, especially Fire-infused Disaster, or securing an objective.',
      note: 'Property boundaries have been established.',
    },
    voice: { drive: 2.0, rmsDb: -15 }, file: 'IMarkMyTerritory.mp3',
  },
  {
    id: 'hitYouOverThere',
    text: "I would like to hit you, but you're over there!",
    trigger: { displacedBeyondReach: 1, galeVictimDisplacement: 1, galeInfusedDisasterRange: 1, swordThrown: 1, standoff: 0.35, emoteChallenge: 1 },
    boost: { selfDisplaced: 4.5 },
    priority: 'normal', rarity: 0.15, cooldown: 150,
    section: 'Battle & Abilities',
    credits: {
      title: "You're Over There!",
      description: 'After displacing a foe beyond melee reach, being blown out of reach himself, throwing his sword, or preparing a ranged attack against a distant opponent.',
      note: 'Distance proved an obstacle to swordplay.',
    },
    voice: { drive: 1.8, rmsDb: -16 }, file: 'IWouldLikeToHitYouBut.mp3',
  },
  {
    id: 'groundAngel',
    text: "I'm a ground angel!",
    trigger: { lightningSlamArrival: 1, fellBack: 0.5 },
    boost: { flatBack: 2.5 },
    priority: 'normal', rarity: 0.2, cooldown: 160,
    section: 'Defeat & Death',
    credits: {
      title: 'Ground Angel',
      description: 'Upon a flat-backed Lightning arrival slam or a suitable grounded backward defeat.',
      note: 'Imprinted upon the soil.',
    },
    voice: { drive: 2.0, rmsDb: -15.5 }, file: 'I_mAGroundAngel!(deathorLightningslam).mp3',
  },
  {
    id: 'addToMyTally',
    text: 'It took a while, but I knew you wanted to add to my tally!',
    trigger: { drawnOutSwordWin: 1, rivalFelled: 0.5, fairDuelKill: 0.35 },
    priority: 'normal', rarity: 0.15, cooldown: 180,
    section: 'Kills & Triumphs',
    credits: {
      title: 'Add to My Tally',
      description: 'Finally defeating a persistent, evasive or difficult opponent.',
      note: 'Scorekeeping was assumed to be mutual.',
    },
    voice: { drive: 2.0, rmsDb: -15.5, chest: 1 }, file: 'ItTookAWhileButIKnew_1.mp3',
  },
  {
    id: 'slashedAcrossVitalSpots',
    text: 'Not many foes can survive being slashed multiple times with a weapon across the vital spots.',
    trigger: { drawnOutSwordWin: 1, knighthoodKill: 0.6 },
    priority: 'normal', rarity: 0.08, cooldown: 300, perLife: 1,
    section: 'Kills & Triumphs',
    credits: {
      title: 'Across the Vital Spots',
      description: 'Rare victory after several successful sword hits against a durable opponent.',
      note: 'An anatomical diagnosis delivered post-mortem.',
    },
    voice: { drive: 1.8, rmsDb: -18, chest: 0.5 }, file: 'NotManyFoesCansurvive.mp3',
  },
  {
    id: 'roundAndRoundYouGo',
    text: 'Round and round you go!',
    trigger: 'vortexCatch',
    priority: 'normal', rarity: 0.25, cooldown: 120,
    section: 'Battle & Abilities',
    credits: {
      title: 'Round and Round You Go',
      description: 'When an opponent is caught in Blister Ballet or affected by rotational combat.',
      note: 'Centrifugal forces observed.',
    },
    voice: { drive: 2.0, rmsDb: -15.5 }, file: 'RoundandRoundYouGo.mp3',
  },
  {
    id: 'stayAwayForNow',
    text: 'Stay away from here for now. Thank you.',
    trigger: { galeContestedClear: 1, contestedZone: 0.5 },
    priority: 'normal', rarity: 0.2, cooldown: 120,
    section: 'Battle & Abilities',
    credits: {
      title: 'Stay Away for Now',
      description: 'Clearing or defending a contested area, particularly through Gale displacement.',
      note: 'Courteous eviction.',
    },
    voice: { drive: 1.9, rmsDb: -16 }, file: 'Stayawayfromherefornow.thankyou.mp3',
  },
  {
    id: 'stubbedToe', kind: 'exertion', subtitle: true,
    text: 'AHHAAAAAAAH!!',
    trigger: { stubToePain: 1, fireReaction: 0.6, death: 1.5 },
    boost: { minorUnhurt: 2.8 },
    priority: 'high', rarity: 0.08, cooldown: 150,
    section: 'Injury',
    credits: {
      title: 'Stubbed Toe',
      description: 'A disproportionate reaction to a minor, sudden painful impact.',
      note: 'Steel sabatons have their limits.',
    },
    voice: { drive: 1.8, rmsDb: -15, expandBelowDb: -42 }, file: 'StubToe(AHHHHAAHH!!).mp3',
  },
  {
    id: 'quiteATrip',
    text: 'That was quite a trip!',
    trigger: { disasterDisplacement: 1, lightningSlamArrival: 0.8, fellBack: 0.35 },
    priority: 'normal', rarity: 0.15, cooldown: 180,
    section: 'Remarks & Oddities',
    credits: {
      title: 'Quite a Trip',
      description: 'Completing significant Lightning displacement, a dramatic landing, or a sudden fall.',
      note: 'Travel critique.',
    },
    voice: { drive: 1.8, rmsDb: -17.5 }, file: 'ThatWasQuiteATrip(deathorlightningslam).mp3',
  },
  {
    id: 'thisIsADisaster',
    text: 'This is a disaster!',
    trigger: { disasterInvocation: 1, disasterPredicament: 0.4 },
    priority: 'high', rarity: 0.35, cooldown: 90,
    section: 'Battle & Abilities',
    credits: {
      title: 'This Is a Disaster!',
      description: 'Alternative invocation for All-Natural Disaster, or a genuinely disastrous predicament.',
      note: 'Accurately classified.',
    },
    voice: { drive: 2.2, rmsDb: -15 }, file: 'ThisIsADisaster!!.mp3',
  },
  {
    id: 'hillToDieOn',
    text: "This is not a hill I'd like to die on.",
    trigger: { hillRetreat: 1, machineDisabledElevated: 0.8, restingBadly: 0.6 },
    priority: 'normal', rarity: 0.15, cooldown: 180,
    section: 'Defeat & Death',
    credits: {
      title: 'Not a Hill to Die On',
      description: 'Retreating from contested elevated terrain or falling on an inconvenient rise.',
      note: 'Topographical preferences registered.',
    },
    voice: { drive: 1.9, rmsDb: -17 }, file: 'ThisIsNotAHillIdLikeToDieOn.mp3',
  },
  {
    id: 'silentTreatment',
    text: 'This wind shall administer the silent treatment.',
    trigger: 'galeSilentTreatment',
    boost: { victimSpoke: 3.0 },
    priority: 'normal', rarity: 0.3, cooldown: 180,
    section: 'Battle & Abilities',
    credits: {
      title: 'The Silent Treatment',
      description: 'When Gale disrupts an opponent, especially one in the middle of speaking.',
      note: 'Conversation suspended by atmospheric pressure.',
    },
    voice: { drive: 2.0, rmsDb: -16.5 }, file: 'ThisWindAdminister.mp3',
  },
  {
    id: 'waitIStabbedYouV1',
    text: 'Wait a minute. Ha! I stabbed you!',
    parts: ['Wait a minute.', 'Ha! I stabbed you!'],
    trigger: 'waitIStabbedSetup',
    family: 'waitIStabbedYou',
    priority: 'normal', rarity: 0.08, cooldown: 240, perLife: 1,
    section: 'Battle & Abilities',
    credits: {
      title: 'Ha! I Stabbed You! (Take 1)',
      description: 'A feigned pause during sword combat, followed by an immediate successful strike.',
      note: 'A brief renegotiation of terms.',
    },
    voice: { drive: 2.0, rmsDb: -16.5 },
  },
  {
    id: 'waitIStabbedYouV2',
    text: 'Wait a minute. Ha! I stabbed you!',
    parts: ['Wait a minute.', 'Ha! I stabbed you!'],
    trigger: 'waitIStabbedSetup',
    family: 'waitIStabbedYou',
    priority: 'normal', rarity: 0.08, cooldown: 240, perLife: 1,
    section: 'Battle & Abilities',
    credits: {
      title: 'Ha! I Stabbed You! (Take 2)',
      description: 'Alternate performance of the feigned pause and sudden sword strike.',
      note: 'Equally deceitful.',
    },
    voice: { drive: 2.0, rmsDb: -16.0 },
  },
  {
    id: 'crashSiteLookNice',
    text: 'Where would a crash site look nice?',
    // (on Flight to the Valkyrie it shares the moment with Try Surviving This: tried first, about half the time)
    trigger: { fightFlightTerminalCommitted: 0.7, lightningSlamArrival: 0.22, criticalCrashApproach: 0.15 },
    priority: 'normal', rarity: 0.7, cooldown: 180,
    section: 'Battle & Abilities',
    credits: {
      title: 'A Crash Site Look Nice',
      description: 'Committed to Flight to the Valkyrie or an airborne Disaster impact.',
      note: 'Landscape aesthetics considered during descent.',
    },
    voice: { drive: 1.8, rmsDb: -17, chest: 1 }, file: 'WhereWouldACrashSiteLookNice.mp3',
  },
  {
    id: 'whirlLikeAWind',
    text: 'Whirl like a wind!',
    trigger: 'whirlActivated',
    priority: 'normal', rarity: 0.25, cooldown: 90,
    section: 'Battle & Abilities',
    credits: {
      title: 'Whirl Like a Wind!',
      description: 'Upon initiating Whirl Like a Wind.',
      note: 'Meteorological imitation.',
    },
    voice: { drive: 2.0, rmsDb: -16 }, file: 'WhirlLikeAWind!.mp3',
  },
  {
    id: 'notDeadYet',
    text: "Why are you still attacking me? I'm not dead yet!",
    trigger: 'notDeadYetAssault',
    boost: { inDenial: 2.8 },
    priority: 'normal', rarity: 0.2, cooldown: 150,
    section: 'Remarks & Oddities',
    credits: {
      title: "I'm Not Dead Yet!",
      description: 'Under persistent assault while incapacitated, frozen, In Denial, or stubbornly refusing to fall.',
      note: 'Premature burial prevented by verbal protest.',
    },
    voice: { drive: 2.0, rmsDb: -16 }, file: 'WhyAreYouStillAttackingMeImNotDeadYet.mp3',
  },
  {
    id: 'dieOverThereOrHere',
    text: 'Would you like to die over there or over here? Here it is!',
    parts: ['Would you like to die over there or over here?', 'Here it is!'],
    trigger: 'dieOverThereSetup',
    priority: 'normal', rarity: 0.1, cooldown: 300, perLife: 1,
    section: 'Challenges & Pursuit',
    credits: {
      title: 'Over There or Over Here',
      description: 'Offering a choice of demise during pursuit or displacement, concluded upon felling them.',
      note: 'Demise arranged to convenience.',
    },
    voice: { drive: 2.0, rmsDb: -16 },
  },
  {
    id: 'noLongerMoving',
    text: 'You are no longer moving!',
    trigger: 'targetFrozen',
    priority: 'normal', rarity: 0.3, cooldown: 120,
    section: 'Battle & Abilities',
    credits: {
      title: 'No Longer Moving!',
      description: 'Successfully applying the Frozen effect to an opponent.',
      note: 'A factual observation of zero velocity.',
    },
    voice: { drive: 2.0, rmsDb: -16.5 }, file: 'YouAreNoLongerMoving!.mp3',
  },
  {
    id: 'stopPretendingToWin',
    text: 'You may stop pretending to win now.',
    trigger: { stopPretendingWin: 1, avengedLow: 0.65, tourSurrender: 1 },
    priority: 'normal', rarity: 0.2, cooldown: 180,
    section: 'Challenges & Pursuit',
    credits: {
      title: 'Stop Pretending to Win',
      description: 'Turning the tide after a prolonged disadvantage or duel, or when a rival on the menu round waves a white flag.',
      note: 'Illusion dispelled.',
    },
    voice: { drive: 1.9, rmsDb: -16.5 }, file: 'YouMayStopPretendingToWinNow.mp3',
  },
  {
    id: 'constitutionReversal',
    text: "You think I cannot survive without my constitution? … You're correct.",
    beats: [{ words: 'You think I cannot survive without my constitution?' }, { at: 3.49, words: "… You're correct." }],
    trigger: { lastStand: 1, losingFace: 0.8, miracle: 0.6 },
    boost: { constitutionBoasted: 3.5 },
    priority: 'high', rarity: 0.2, cooldown: 240, perLife: 1,
    section: 'Defeat & Death',
    credits: {
      title: "You're Correct",
      description: 'Dire low health, especially after having earlier boasted of plenty of constitution.',
      note: 'Honesty compelled by mortality.',
    },
    voice: { drive: 1.8, rmsDb: -16, expandBelowDb: -44 }, file: 'YouThinkICannotSurvive...YoureCorrect.mp3',
  },
  // --- the recordings of 14 December 2026 (the Credits' words are the author's own)
  {
    id: 'spinningScissors',
    text: 'Spinning with scissors!',
    trigger: { whirlNear: 1 },
    priority: 'normal', rarity: 0.25, cooldown: 120,
    section: 'Battle & Abilities',
    credits: {
      title: 'Spinning with Scissors',
      description: 'Occasionally when initiating Cutting Corners against nearby opponents.',
      note: 'The dangers of running with scissors have been thoroughly documented. Spinning with them remains under investigation.',
    },
    voice: { drive: 2.0, rmsDb: -16.5 }, file: 'SpinningWithScissors.mp3',
  },
  {
    id: 'dontBeSquare',
    text: 'Don\'t be a square. Kneel instead.',
    beats: [{ words: "Don't be a square." }, { at: 1.80, words: 'Kneel instead.' }],
    trigger: { whirlCatch: 1 },
    priority: 'normal', rarity: 0.25, cooldown: 150,
    section: 'Battle & Abilities',
    credits: {
      title: 'Don\'t Be a Square',
      description: 'Occasionally when catching an opponent in the revolutions of Cutting Corners.',
      note: 'He has taken considerable measures to ensure that there are no corners.',
    },
    voice: { drive: 2.0, rmsDb: -16.5 }, file: 'DontBeSquare.mp3',
  },
  {
    id: 'addressEveryone',
    text: 'I\'d like to address everyone close to me!',
    trigger: { whirlCrowd: 1 },
    priority: 'normal', rarity: 0.45, cooldown: 180,
    section: 'Battle & Abilities',
    credits: {
      title: 'Everyone Close to Me',
      description: 'When initiating Cutting Corners in the presence of several nearby opponents.',
      note: 'Everyone within striking distance is cordially addressed.',
    },
    voice: { drive: 2.0, rmsDb: -16.5 }, file: 'IdLikeToAddress.mp3',
  },
  {
    id: 'didYouGetIt',
    text: 'Did you get it? Did you get it? Did you get it? Did you get it? Did you get it? Did you get it? Did you get it? Did you get it? Did you get it?',
    // (asked once as the barrage settles on somebody, then round and round without a pause while it goes on:
    // voiceEncounters.mjs. loop: a ninth asking would begin this long after the first)
    parts: [
      'Did you get it?',
      { words: 'Did you get it? Did you get it? Did you get it? Did you get it? Did you get it? Did you get it? Did you get it? Did you get it?', beats: [{ words: 'Did you get it?' }, { at: 0.86, words: 'Did you get it?' }, { at: 1.38, words: 'Did you get it?' }, { at: 1.90, words: 'Did you get it?' }, { at: 2.44, words: 'Did you get it?' }, { at: 2.96, words: 'Did you get it?' }, { at: 3.48, words: 'Did you get it?' }, { at: 4.02, words: 'Did you get it?' }], loop: 4.2 },
    ],
    trigger: 'newsInquiry',
    priority: 'normal', rarity: 0.45, cooldown: 65,
    section: 'Battle & Abilities',
    credits: {
      title: 'Did You Get It?',
      description: 'During a sustained barrage of Spearer of Bad News against an opponent.',
      note: 'The recipient has yet to acknowledge receipt of the news.',
    },
    voice: { drive: 2.0, rmsDb: -16.5 }, file: ['didyougetitx1.mp3', 'DidYouGetItx8.mp3'],
  },
  {
    id: 'tooMuchForHim',
    text: 'It was too much for him.',
    trigger: { newsTooMuch: 1, spearerKill: 0.12 },
    priority: 'high', rarity: 1, cooldown: 60,
    section: 'Kills & Triumphs',
    credits: {
      title: 'Too Much for Him',
      description: 'When an opponent receiving the sustained Spearer of Bad News inquiry succumbs to the barrage.',
      note: 'The news was evidently more difficult to bear than anticipated.',
    },
    voice: { drive: 2.0, rmsDb: -16.5 }, file: ['ItWasTooMuchForHim.mp3', 'ItWas2MuchForHim.mp3'],
  },
  {
    id: 'makeYouHeel',
    text: 'I don\'t want to heal you. I want to make you heel.',
    trigger: 'hauledIn',
    priority: 'normal', rarity: 0.3, cooldown: 150,
    section: 'Battle & Abilities',
    credits: {
      title: 'Heal and Heel',
      description: 'When harpooning an enemy and subsequently hauling him toward Medescision.',
      note: 'The patient has received a different kind of instruction.',
    },
    voice: { drive: 2.0, rmsDb: -16.5 }, file: 'IDontWantToHealHeel.mp3',
  },
  {
    id: 'notOffHook',
    text: 'You\'re not off the hook, but you\'ve fallen out of line.',
    trigger: 'draggedOnLine',
    priority: 'normal', rarity: 0.4, cooldown: 150,
    section: 'Battle & Abilities',
    credits: {
      title: 'Not Off the Hook',
      description: 'When an enemy remains tethered to Medescision and is subsequently dragged, swung or pulled out of position.',
      note: 'Getting off the hook requires considerably more than an apology.',
    },
    voice: { drive: 2.0, rmsDb: -16.5 }, file: 'NotOffHook.mp3',
  },
  {
    id: 'manOverMachine',
    text: 'Allow us, then, to prove what man has over a machine!',
    trigger: 'machineChallenge',
    priority: 'normal', rarity: 0.2, cooldown: 300,
    section: 'Challenges & Pursuit',
    credits: {
      title: 'Man Over Machine',
      description: 'Rarely when an on-foot Spellblade deliberately challenges an enemy-operated siege machine.',
      note: 'The advantages of man over machine are about to undergo practical examination.',
    },
    voice: { drive: 2.0, rmsDb: -16.5 }, file: 'Allowusthen_1.mp3',
  },
  {
    id: 'ultimatelyNaught',
    text: 'And that ultimately was for naught.',
    trigger: { ultimateThwarted: 1, ownUltimateWasted: 0.7 },
    priority: 'normal', rarity: 0.4, cooldown: 180,
    section: 'Kills & Triumphs',
    credits: {
      title: 'Ultimately',
      description: 'When an Ultimate is brought to a premature or particularly unproductive conclusion.',
      note: 'The word "Ultimate" was perhaps a little presumptuous.',
    },
    voice: { drive: 2.0, rmsDb: -16.5 }, file: 'andthatultimate!.mp3',
  },
  {
    id: 'magicAtHome',
    text: 'I had thought I left my magic at home, but I realized that I don\'t have a home.',
    beats: [{ words: 'I had thought I left my magic at home,' }, { at: 2.90, words: "but I realized that I don't have a home." }],
    trigger: 'magicFailed',
    priority: 'normal', rarity: 0.2, cooldown: 300,
    section: 'Remarks & Oddities',
    credits: {
      title: 'Magic at Home',
      description: 'When an attempted use of magic proves unavailable or unsuccessful.',
      note: 'His reserves of magic were apparently a matter of speculation.',
    },
    voice: { drive: 2.0, rmsDb: -16.5 }, file: 'IHadThoughMagicHomeLeft.mp3',
  },
  {
    id: 'reconsidering',
    text: 'There\'s nothing you can do to stop me from reconsidering my decisions.',
    trigger: { challengeAbandoned: 5, withdrawingUnderPressure: 1 },
    priority: 'normal', rarity: 0.14, cooldown: 240,
    section: 'Remarks & Oddities',
    credits: {
      title: 'Reconsidering',
      description: 'When reconsidering a particularly ill-advised engagement or withdrawing from an announced challenge.',
      note: 'His assessment of the situation has undergone a rather sudden revision.',
    },
    voice: { drive: 2.0, rmsDb: -16.5 }, file: 'There_sNothingYouCouldDo.mp3',
  },
  {
    id: 'trySurviving',
    text: 'Hahahahaha! Try surviving this!',
    // (and often as he commits to Flight to the Valkyrie, which he will not survive either: the other half of that
    // moment, after Where Would a Crash Site Look Nice)
    trigger: { grandCommit: 1, fightFlightTerminalCommitted: 7 },
    priority: 'normal', rarity: 0.14, cooldown: 150,
    section: 'Challenges & Pursuit',
    credits: {
      title: 'Try Surviving This',
      description: 'Occasionally upon committing to a particularly threatening attack, Sword Technique or Masterstroke.',
      note: 'Survival is apparently being offered as a personal challenge.',
    },
    voice: { drive: 2.0, rmsDb: -16.5 }, file: ['TrySurvivngThis!!.mp3', 'HahahahahaTrySurvivingThis!.mp3'],
  },
  {
    id: 'gloriousResults',
    text: 'It is time to see my glorious results.',
    boost: { losing: 1.6 },
    trigger: 'conclusionNear',
    priority: 'normal', rarity: 0.2, cooldown: 600,
    section: 'Challenges & Pursuit',
    credits: {
      title: 'Glorious Results',
      description: 'Rarely as a match or set approaches its conclusion, regardless of the Spellblade\'s standing.',
      note: 'His glorious conclusion has been announced in advance of the results.',
    },
    voice: { drive: 2.0, rmsDb: -16.5 }, file: 'ItIsTimeToSeeMyGloriou.mp3',
  },
  {
    id: 'renownedHumility',
    text: 'And yet another display of my renowned humility.',
    trigger: { boastUpheld: 1, humbled: 0.8, emoteBoast: 1 },
    priority: 'normal', rarity: 0.35, cooldown: 300,
    section: 'Remarks & Oddities',
    credits: {
      title: 'Renowned Humility',
      description: 'Rarely when the Spellblade finds himself obliged to acknowledge an inconvenient contradiction.',
      note: 'His humility has encountered an exception.',
    },
    voice: { drive: 2.0, rmsDb: -16.5 }, file: 'AndYet.mp3',
  },
  {
    id: 'buriedHere',
    text: 'Oh, I didn\'t know you\'d like to be buried here!',
    trigger: { burialKill: 5, mishapWitnessed: 1 },
    priority: 'normal', rarity: 0.2, cooldown: 240,
    section: 'Remarks & Oddities',
    credits: {
      title: 'Buried Here',
      description: 'Rarely in response to a particularly unfortunate demise.',
      note: 'The whereabouts of the deceased have since been clarified.',
    },
    voice: { drive: 2.0, rmsDb: -16.5 }, file: 'OhIDidntKnowBuried.mp3',
  },
  {
    id: 'speakShortly',
    text: 'I shall speak to you shortly.',
    trigger: { lectureInterrupted: 5, speechInterrupted: 2, returnToCome: 0.3, emotePardon: 1 },
    priority: 'high', rarity: 0.15, cooldown: 180,
    section: 'Defeat & Death',
    credits: {
      title: 'Speak to You Shortly',
      description: 'Upon a defeat that interrupts the Spellblade before he has finished speaking, or when he anticipates returning to battle.',
      note: 'Death has necessitated a brief adjournment.',
    },
    voice: { drive: 2.0, rmsDb: -16.5 }, file: 'IShallSpeak.mp3',
  },
  {
    id: 'takingToGrave',
    text: 'I\'m taking this to the graaaave!',
    trigger: { wordsExchanged: 1, death: 0.2 },
    priority: 'high', rarity: 0.15, cooldown: 240,
    section: 'Defeat & Death',
    credits: {
      title: 'To the Grave',
      description: 'Rarely upon defeat, particularly after an exchange of words with another Spellblade.',
      note: 'His commitment to confidentiality has become considerably easier to uphold.',
    },
    voice: { drive: 2.0, rmsDb: -16.5 }, file: 'ImTak8ngThisToTheGraaaave.mp3',
  },
  {
    id: 'youGetTheRest',
    text: 'And you get the rest.',
    trigger: { addressedKill: 1, kill: 0.12 },
    priority: 'normal', rarity: 0.3, cooldown: 150,
    section: 'Kills & Triumphs',
    credits: {
      title: 'The Rest',
      description: 'When concluding an encounter by defeating an opponent, particularly one whom the Spellblade has already addressed.',
      note: 'The remainder of the explanation is no longer required.',
    },
    voice: { drive: 2.0, rmsDb: -16.5 }, file: 'AndYouGetRest.mp3',
  },
  {
    id: 'youreGrounded',
    text: 'You\'re grounded! You\'re grounded! You\'re grounded!',
    // (both of the Credits' fields say exactly that, by the author's word: never explained)
    trigger: 'groundedPerspective',
    priority: 'normal', rarity: 0.6, cooldown: 60,
    section: 'Kills & Triumphs',
    credits: {
      title: 'Grounded',
      description: 'You\'re grounded.',
      note: 'You\'re grounded.',
    },
    voice: { drive: 2.0, rmsDb: -16.5 }, file: 'YoureGrounded.mp3',
  },
  {
    id: 'unlikeOthers',
    text: 'Unlike other actors who may choose to partake in this particular activity, whenever I, myself, engage in combat with a foe during conflict, I make a conscious effort to continuously and repeatedly attack them with the weapon I have elected to wield, ensuring that the weapon in question is directed toward the individual with whom I am presently engaged in combat. This is because I have found that striking my opponent is considerably more conducive to their defeat than the alternative of not striking them. Furthermore, by successfully hitting the individual I had originally intended to hit, I needn\'t concern myself with the possibility that the person I had intended to hit has yet to be hit by me. I continue to employ this method until the individual in question no longer demonstrates the capacity or willingness to participate in the conflict, preferably both. At this point, I can safely conclude that the conflict in which we were previously engaged in is no longer one in which the two of us are presently engaged. Therefore, in the interest of saving both of us the time we would otherwise spend attempting to bring about this very conclusion, I recommend that you allow yourselves to be cut down by yours truly at your earliest convenience. From one fellow devotee of understanding to another, cease.',
    // (one speech, its four recordings end to end; nothing but his own defeat stops it: voiceLecture.mjs)
    lecture: true,
    parts: [
      {
        words: 'Unlike other actors who may choose to partake in this particular activity, whenever I, myself, engage in combat with a foe during conflict, I make a conscious effort to continuously and repeatedly attack them with the weapon I have elected to wield, ensuring that the weapon in question is directed toward the individual with whom I am presently engaged in combat.',
        beats: [
          { words: 'Unlike other actors who may choose to partake in this particular activity,' },
          { at: 4.06, words: 'whenever I, myself, engage in combat with a foe during conflict,' },
          { at: 8.06, words: 'I make a conscious effort to continuously and repeatedly attack them' },
          { at: 11.62, words: 'with the weapon I have elected to wield,' },
          { at: 13.54, words: 'ensuring that the weapon in question is directed toward the individual' },
          { at: 17.00, words: 'with whom I am presently engaged in combat.' },
        ],
      },
      {
        words: "This is because I have found that striking my opponent is considerably more conducive to their defeat than the alternative of not striking them. Furthermore, by successfully hitting the individual I had originally intended to hit, I needn't concern myself with the possibility that the person I had intended to hit has yet to be hit by me.",
        beats: [
          { words: 'This is because I have found that striking my opponent' },
          { at: 2.92, words: 'is considerably more conducive to their defeat than the alternative of not striking them.' },
          { at: 7.28, words: 'Furthermore, by successfully hitting the individual I had originally intended to hit,' },
          { at: 11.50, words: "I needn't concern myself with the possibility" },
          { at: 13.72, words: 'that the person I had intended to hit has yet to be hit by me.' },
        ],
      },
      {
        words: 'I continue to employ this method until the individual in question no longer demonstrates the capacity or willingness to participate in the conflict, preferably both. At this point, I can safely conclude that the conflict in which we were previously engaged in is no longer one in which the two of us are presently engaged.',
        beats: [
          { words: 'I continue to employ this method until the individual in question' },
          { at: 3.54, words: 'no longer demonstrates the capacity' },
          { at: 5.48, words: 'or willingness to participate in the conflict,' },
          { at: 7.82, words: 'preferably both.' },
          { at: 9.46, words: 'At this point, I can safely conclude that the conflict in which we were previously engaged in' },
          { at: 13.78, words: 'is no longer one in which the two of us are presently engaged.' },
        ],
      },
      {
        words: 'Therefore, in the interest of saving both of us the time we would otherwise spend attempting to bring about this very conclusion, I recommend that you allow yourselves to be cut down by yours truly at your earliest convenience. From one fellow devotee of understanding to another, cease.',
        beats: [
          { words: 'Therefore,' },
          { at: 1.50, words: 'in the interest of saving both of us the time' },
          { at: 3.68, words: 'we would otherwise spend attempting to bring about this very conclusion,' },
          { at: 7.52, words: 'I recommend that you allow yourselves to be cut down by yours truly' },
          { at: 10.98, words: 'at your earliest convenience.' },
          { at: 13.16, words: 'From one fellow devotee of understanding to another,' },
          { at: 16.24, words: 'cease.' },
        ],
      },
    ],
    trigger: 'lecture',
    priority: 'normal', rarity: 0.0005, cooldown: 1800,
    section: 'Remarks & Oddities',
    credits: {
      title: 'Unlike Others',
      description: 'Exceptionally rarely during battle. Once begun, the Spellblade continues his explanation regardless of what occurs around him, unless he is defeated.',
      note: 'It takes considerably longer to explain how to defeat someone than it does to defeat someone.',
    },
    voice: { drive: 2.0, rmsDb: -16.5 }, file: ['Unlikeotherspt1.mp3', 'UnlikeOtherpt2.mp3', 'Unlikeotherpt3.mp3', 'Unlikeotherspt4.mp3'],
  },
  {
    id: 'attackEffortHuff', kind: 'exertion',
    text: '(a short, low huff)',
    family: 'attackEffort', gain: 0.75,
    trigger: { lightSwing: 0.35, gauntletThrow: 1, exchangeEffort1: 1, hurt: 0.6, jump: 0.5 },
    priority: 'low', rarity: 0.16, cooldown: 6,
    section: 'Exertions',
    credits: {
      title: 'Attack Effort I',
      description: 'Occasionally during a quick sword or gauntlet attack.',
      note: 'A small declaration of martial intent.',
    },
    voice: { drive: 2.2, rmsDb: -17 }, file: 'attack-effort-01.mp3',
  },
  {
    id: 'attackEffortGrunt', kind: 'exertion',
    text: '(a clipped grunt, behind the blow)',
    family: 'attackEffort', gain: 0.75,
    trigger: { heavySwing: 1, swordThrown: 1, exchangeEffort2: 1, jump: 0.5 },
    priority: 'low', rarity: 0.16, cooldown: 6,
    section: 'Exertions',
    credits: {
      title: 'Attack Effort II',
      description: 'Occasionally during a committed physical strike.',
      note: 'He insists that the effort was necessary.',
    },
    voice: { drive: 2.2, rmsDb: -17 }, file: 'attack-effort-02.mp3',
  },
  {
    id: 'attackEffortBark', kind: 'exertion',
    text: '(a sharp bark)',
    family: 'attackEffort', gain: 0.7,
    trigger: { gauntletThrow: 1, lightSwing: 0.35, exchangeEffort3: 1, jump: 0.5 },
    priority: 'low', rarity: 0.16, cooldown: 6,
    section: 'Exertions',
    credits: {
      title: 'Attack Effort III',
      description: 'Occasionally during close-quarters combat.',
      note: 'His adversary is spared the explanation.',
    },
    voice: { drive: 2.2, rmsDb: -17 }, file: 'attack-effort-03.mp3',
  },
  {
    id: 'attackEffortHa', kind: 'exertion',
    text: '(a short, forceful "ha!")',
    family: 'attackEffort', gain: 0.7,
    trigger: { heavySwing: 1, swordThrown: 1, lightSwing: 0.35, exchangeEffort4: 1, jump: 0.5 },
    priority: 'low', rarity: 0.16, cooldown: 6,
    section: 'Exertions',
    credits: {
      title: 'Attack Effort IV',
      description: 'Occasionally during a short, forceful attack.',
      note: 'A remarkably concise expression of disapproval.',
    },
    voice: { drive: 2.2, rmsDb: -17 }, file: 'attack-effort-04.mp3',
  },
  {
    id: 'drawnOutEffort', kind: 'exertion',
    text: '(a long, drawn-out effort, not entirely dignified)',
    gain: 0.8,
    // (and its head, the strain before the breath goes, is the fifth effort of a string traded with a foe:
    // effortString.mjs; falling on the heels of a last stand, he goes into it from his HIYAAAH: VoiceBank.strain)
    trigger: { prolongedExertion: 1, exchangeEffort5: 1 },
    priority: 'low', rarity: 0.25, cooldown: 120,
    section: 'Exertions',
    credits: {
      title: 'Drawn-Out Effort',
      description: 'Very rarely during prolonged exertion or an especially drawn-out physical predicament.',
      note: 'The exertion appears to have outlasted the maneuver.',
    },
    voice: { drive: 2.0, rmsDb: -17 }, file: 'drawn-out-effort-05.mp3',
  },
  {
    id: 'painfulAssessment', kind: 'exertion',
    text: '(a long "ohh-aaah")',
    gain: 0.85,
    trigger: 'heavyHurt',
    priority: 'low', rarity: 0.1, cooldown: 60,
    section: 'Injury',
    credits: {
      title: 'An Audible Assessment',
      description: 'Rarely in response to a particularly painful or substantial injury.',
      note: 'He has elected to provide an audible assessment of the damage.',
    },
    voice: { drive: 2.0, rmsDb: -17 }, file: 'OHAaaah.mp3',
  },
]);

const PRIORITIES = Object.freeze({ low: 1, normal: 2, high: 3 });
const camel = /^[a-z][A-Za-z0-9]*$/;

// a line's triggers as { tag: scale }, whichever way they were written
function triggersOf(declaration) {
  const trigger = declaration.trigger;
  if (!trigger) return {};
  if (typeof trigger === 'string') return { [trigger]: 1 };
  if (Array.isArray(trigger)) return Object.fromEntries(trigger.map((tag) => [tag, 1]));
  return { ...trigger };
}

/** A declaration made whole: its defaults filled in, its triggers as { tag: scale }. */
export function normalizeLine(declaration) {
  return Object.freeze({
    kind: 'sentence',
    subtitle: declaration.subtitle === undefined ? false : declaration.subtitle,
    priority: 'normal',
    rarity: 1,
    cooldown: 0,
    gain: 1,
    order: 0,
    coming: null,
    ...declaration,
    triggers: Object.freeze(triggersOf(declaration)),
    boost: Object.freeze({ ...(declaration.boost ?? {}) }),
    credits: Object.freeze({ ...(declaration.credits ?? {}) }),
    voice: Object.freeze({ drive: 2.0, rmsDb: -17, ...(declaration.voice ?? {}) }),
  });
}

/** Every line, whole, in the order declared. */
export const VOICE_LINE_LIST = Object.freeze(VOICE_LINE_DECLARATIONS.map(normalizeLine));
const BY_ID = new Map(VOICE_LINE_LIST.map((line) => [line.id, line]));

/** A line by its id (undefined for anything else). */
export function voiceLine(id) {
  return BY_ID.get(id);
}

// a part as declared: its words, or { words, beats }
const wordsOf = (part) => (typeof part === 'string' ? part : part?.words ?? null);

/** The words of one part of a line said in parts (the whole line's words for any other line, or no such part). */
export function partText(id, part = null) {
  const line = BY_ID.get(id);
  if (!line) return null;
  return Number.isInteger(part) && line.parts?.[part] ? wordsOf(line.parts[part]) : line.text;
}

/**
 * The beats a line (or one part of a line in parts) is subtitled in, as declared ([{ words, at }]: `at` in its
 * recording's own seconds, none for the first), or null for one subtitled whole.
 */
export function beatsOf(id, part = null) {
  const line = BY_ID.get(id);
  if (!line) return null;
  if (line.parts) return Number.isInteger(part) ? line.parts[part]?.beats ?? null : null;
  return line.beats ?? null;
}

/**
 * Where each later beat of each take begins in its recording (seconds), for the recording tool: [[...], ...] one list
 * per take (null for a take with no beats), or null for a line with none at all.
 */
export function beatSources(declaration) {
  const line = normalizeLine(declaration);
  const later = (beats) => (beats ? beats.slice(1).map((beat) => beat.at) : null);
  const takes = line.parts ? line.parts.map((part) => later(part?.beats)) : [later(line.beats)];
  return takes.some(Boolean) ? takes : null;
}

/** The ordinary remarks fit to be said back at a foe who has just spoken (their ids): the final duel's answer. */
export const REPLY_LINES = Object.freeze(VOICE_LINE_LIST.filter((line) => line.reply && !line.coming).map((line) => line.id));

/** A line's rank as the director counts it (1 an exertion, 2 a situational line, 3 a line of state). */
export function priorityRank(priority) {
  return PRIORITIES[priority] ?? PRIORITIES.normal;
}

/** What is recorded, by line (how many takes), from the manifest's lines. */
export function recordedTakes(lines = {}) {
  return new Map(Object.entries(lines).map(([name, takes]) => [name, takes.length]));
}

/** A line's files' name: lateLine -> late-line (late-line-1.m4a, ...). */
export function fileStem(id) {
  return String(id).replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`);
}

/**
 * The lines worth trying for a moment, in the order to try them (the first that is said is the only one).
 * tags: the moment's tags, { tag: scale } (a scale of 1 unless the moment itself says how fitting it is: how hard a
 * gust threw them) or a list; facts: what else is true of it (VOICE_FACTS), for the lines' boosts.
 * Order: the most particular tag's lines first (VOICE_TAGS rank), then by the lines' own `order`, then as declared.
 * A line waiting on something not yet in the game (`coming`) is never offered. A cry's tag gives exactly one line,
 * chosen by share and always said. force: every line offered is said whatever its odds (the squire's answer), and
 * only lines of state that are sentences are offered (no grunt, no wildcard), those of one moment in a random order.
 */
export function linesFor(speaker, tags, { facts = [], force = false, rand = null, lines = VOICE_LINE_LIST, disruptedSpeaker = null } = {}) {
  const rng = rand ?? Math.random;
  const present = Array.isArray(tags) ? Object.fromEntries(tags.map((tag) => [tag, 1])) : { ...tags };
  const known = Object.keys(present).filter((tag) => VOICE_TAGS[tag] && present[tag] > 0);
  const cry = known.find((tag) => VOICE_TAGS[tag].cry);
  if (cry) {
    const voices = lines.filter((line) => !line.coming && line.triggers[cry] > 0);
    let roll = rng() * voices.reduce((sum, line) => sum + line.triggers[cry], 0);
    const chosen = voices.find((line) => (roll -= line.triggers[cry]) < 0) ?? voices[0];
    return chosen ? [{ line: chosen.id, speaker, delay: VOICE_TAGS[cry].delay ?? 0, cry: true }] : [];
  }
  const offered = [];
  const familySeen = new Set();
  lines.forEach((line, index) => {
    if (line.coming) return;
    if (force && (line.kind !== 'sentence' || line.priority !== 'high')) return;
    // the tag it is offered through: the most particular of its triggers that the moment carries
    const through = known.filter((tag) => line.triggers[tag] > 0).sort((a, b) => VOICE_TAGS[b].rank - VOICE_TAGS[a].rank)[0];
    if (!through) return;
    if (line.family) {
      const familyKey = `${line.family}:${through}`;
      if (familySeen.has(familyKey)) return;
      familySeen.add(familyKey);
      const members = lines.filter((l) => l.family === line.family && !l.coming && l.triggers[through] > 0);
      const chosen = rand ? (members[Math.floor(rand() * members.length)] ?? line) : (members[0] ?? line);
      let chanceScale = chosen.triggers[through] * present[through];
      for (const fact of facts) if (chosen.boost[fact]) chanceScale *= chosen.boost[fact];
      const tag = VOICE_TAGS[through];
      offered.push({
        say: { line: chosen.id, speaker, chanceScale, delay: tag.delay ?? 0, ...(rand ? { rand } : {}), ...(force ? { force: true } : {}), ...(tag.opens ? { opens: tag.opens } : {}), ...(disruptedSpeaker ? { disruptedSpeaker } : {}) },
        rank: tag.rank, order: chosen.order, index, shuffle: force ? rng() : 0,
      });
      return;
    }
      let chanceScale = line.triggers[through] * present[through];
      for (const fact of facts) if (line.boost[fact]) chanceScale *= line.boost[fact];
      const tag = VOICE_TAGS[through];
      const highPriority = line.id === 'hitYouOverThere' && (through === 'displacedBeyondReach' || facts.includes('selfDisplaced'));
      offered.push({
        say: { line: line.id, speaker, chanceScale, delay: tag.delay ?? 0, ...(rand ? { rand } : {}), ...(force ? { force: true } : {}), ...(tag.opens ? { opens: tag.opens } : {}), ...(disruptedSpeaker ? { disruptedSpeaker } : {}), ...(highPriority ? { highPriority: true } : {}) },
        rank: tag.rank, order: line.order, index, shuffle: force ? rng() : 0,
      });
  });
  offered.sort((a, b) => b.rank - a.rank || (force ? a.shuffle - b.shuffle : 0) || b.order - a.order || a.index - b.index);
  return offered.map((entry) => entry.say);
}

// a span of a recording: [from, to] seconds, in order
const isSpan = (span) => Array.isArray(span) && span.length === 2 && span.every(Number.isFinite) && span[0] >= 0 && span[1] > span[0];
const EDIT_KINDS = Object.freeze({ cut: [], splice: ['from'], lift: ['db'], rise: ['semitones'], glide: ['semitones'], shift: ['semitones'] });

// what is wrong with a line's beats, as sentences: two or more, each with its words (the first may have none: what
// comes before the words, a slurp, written out as nothing), every later one at a time in its recording after the one
// before
function beatProblems(beats) {
  if (!Array.isArray(beats) || beats.length < 2) return ['beats must be two or more'];
  const problems = [];
  beats.forEach((beat, i) => {
    if (!(typeof beat?.words === 'string' && (beat.words || i === 0))) problems.push(`beat ${i + 1} needs its words`);
    if (i === 0 && beat?.at !== undefined) problems.push('the first beat begins with its recording (no at)');
    if (i > 0 && !(Number.isFinite(beat?.at) && beat.at > (beats[i - 1]?.at ?? 0))) problems.push(`beat ${i + 1} needs an at after the beat before`);
  });
  return problems;
}

// what is wrong with a line's take edits (voice.edits), as sentences
function editProblems(edits) {
  if (edits === undefined) return [];
  if (!Array.isArray(edits)) return ['voice.edits must be a list'];
  const problems = [];
  edits.forEach((edit, i) => {
    const kinds = Object.keys(EDIT_KINDS).filter((kind) => kind in (edit ?? {}));
    if (kinds.length !== 1) { problems.push(`edit ${i + 1} must be exactly one of ${Object.keys(EDIT_KINDS).join(', ')}`); return; }
    const [kind] = kinds;
    if (!isSpan(edit[kind])) problems.push(`edit ${i + 1}: ${kind} must be [from, to] seconds`);
    if (kind === 'splice' && !isSpan(edit.from)) problems.push(`edit ${i + 1}: splice needs from: [from, to] seconds`);
    for (const need of EDIT_KINDS[kind].filter((name) => name !== 'from')) if (!Number.isFinite(edit[need])) problems.push(`edit ${i + 1}: ${kind} needs ${need}`);
    if (edit.take !== undefined && !(Number.isInteger(edit.take) && edit.take >= 1)) problems.push(`edit ${i + 1}: take must be 1 or more`);
  });
  return problems;
}

/**
 * Everything that is wrong with the declarations ({ errors, warnings }: lists of sentences). manifest: the recorded
 * takes (client/assets/voice/manifest.json), to say which lines are still silent and whether any recording is
 * undeclared; files: the names in client/assets/voice, to check that every take the manifest lists is really there.
 */
export function validateVoiceLines({ declarations = VOICE_LINE_DECLARATIONS, manifest = null, files = null } = {}) {
  const errors = [];
  const warnings = [];
  const seen = new Set();
  const names = new Map();
  for (const raw of declarations) {
    const line = normalizeLine(raw);
    const at = `${line.id ?? '(no id)'}:`;
    if (!line.id || !camel.test(line.id)) errors.push(`${at} an id in camelCase is needed`);
    if (seen.has(line.id)) errors.push(`${at} declared twice`);
    seen.add(line.id);
    if (!line.text) errors.push(`${at} its words are missing (text)`);
    if (!['sentence', 'exertion'].includes(line.kind)) errors.push(`${at} kind must be 'sentence' or 'exertion'`);
    if (typeof line.subtitle !== 'boolean') errors.push(`${at} subtitle must be true or false`);
    if (!PRIORITIES[line.priority]) errors.push(`${at} priority must be 'high', 'normal' or 'low'`);
    if (!(line.rarity > 0 && line.rarity <= 1)) errors.push(`${at} rarity must be above 0 and at most 1`);
    const cooldown = Array.isArray(line.cooldown) ? line.cooldown : [line.cooldown, line.cooldown];
    if (cooldown.length !== 2 || !(cooldown[0] >= 0) || !(cooldown[1] >= cooldown[0])) errors.push(`${at} cooldown must be seconds, or [least, most]`);
    if (!line.credits.title || !line.credits.description || !line.credits.note) errors.push(`${at} the Credits need its title, description and note`);
    // (where it stands in the Credits is authored, and it matches what it is: a sentence among his voice, a grunt
    // among the sounds of the fight)
    const shelf = line.kind === 'exertion' ? VOICE_SECTIONS.sounds : VOICE_SECTIONS.voice;
    if (!shelf.includes(line.section)) errors.push(`${at} section must be one of ${shelf.join(', ')}`);
    if (line.parts !== undefined && (!Array.isArray(line.parts) || line.parts.length < 2 || !line.parts.every((part) => wordsOf(part)))) {
      errors.push(`${at} parts must be the words of each part, two or more`);
    }
    if (Array.isArray(line.parts) && line.parts.some((part) => part?.loop !== undefined && !(part.loop > 0))) errors.push(`${at} a part's loop is the seconds it goes round in`);
    if (line.cumulative !== undefined && !line.parts) errors.push(`${at} cumulative is for a line said in parts`);
    if (line.beats !== undefined && line.parts) errors.push(`${at} a line in parts gives each part its own beats`);
    const beatLists = [line.beats, ...(Array.isArray(line.parts) ? line.parts.map((part) => part?.beats) : [])].filter((beats) => beats !== undefined);
    for (const beats of beatLists) for (const problem of beatProblems(beats)) errors.push(`${at} ${problem}`);
    const tags = Object.keys(line.triggers);
    if (!tags.length) errors.push(`${at} it has no trigger: nothing would ever say it`);
    for (const tag of tags) {
      if (!VOICE_TAGS[tag]) errors.push(`${at} unknown trigger '${tag}' (see VOICE_TAGS)`);
      else if (!(line.triggers[tag] > 0)) errors.push(`${at} trigger '${tag}' needs a scale above 0`);
      else if (VOICE_TAGS[tag].future && !line.coming) errors.push(`${at} '${tag}' is not raised by the game yet: mark the line coming: '...'`);
    }
    if (line.coming && tags.length && tags.every((tag) => VOICE_TAGS[tag] && !VOICE_TAGS[tag].future)) {
      warnings.push(`${at} marked coming, yet every moment it waits for is already raised`);
    }
    for (const fact of Object.keys(line.boost)) if (!VOICE_FACTS.includes(fact)) errors.push(`${at} unknown boost '${fact}' (see VOICE_FACTS)`);
    for (const problem of editProblems(line.voice.edits)) errors.push(`${at} ${problem}`);
    for (const name of [line.id, fileStem(line.id), ...(line.aliases ?? []), ...(Array.isArray(line.file) ? line.file : line.file ? [line.file] : [])]) {
      const key = String(name).toLowerCase();
      if (names.has(key) && names.get(key) !== line.id) errors.push(`${at} '${name}' is also a name of ${names.get(key)}`);
      names.set(key, line.id);
    }
  }
  if (manifest) {
    const recorded = manifest.lines ?? {};
    for (const [id, takes] of Object.entries(recorded)) {
      if (!seen.has(id)) errors.push(`${id}: recorded (in the manifest) but not declared`);
      // (a line said in parts has one recording for each, in order: never alternates of one another)
      const parts = declarations.find((raw) => raw.id === id)?.parts;
      if (parts && takes.length !== parts.length) errors.push(`${id}: ${parts.length} parts are declared and ${takes.length} recorded (each part needs its own, in order)`);
      // (a line subtitled in beats: one recording, its beats timed for it; and every take with beats knows where they fall)
      const declared = declarations.find((raw) => raw.id === id);
      const sources = declared ? beatSources(declared) : null;
      if (declared?.beats && takes.length !== 1) errors.push(`${id}: its beats are timed for one recording, and ${takes.length} are recorded`);
      takes.forEach((take, i) => {
        const wanted = sources?.[parts ? i : 0];
        if (wanted && !(Array.isArray(take.beats) && take.beats.length === wanted.length + 1)) errors.push(`${id}: ${take.file} does not say where its beats fall (process it again: npm run voice -- --redo ${id})`);
      });
      for (const take of takes) {
        for (const extension of files ? ['m4a', 'wav'] : []) {
          if (!files.includes(`${take.file}.${extension}`)) errors.push(`${id}: ${take.file}.${extension} is listed but missing`);
        }
      }
    }
    for (const raw of declarations) if (!recorded[raw.id]?.length) warnings.push(`${raw.id}: not recorded yet (silent until it is)`);
  }
  return { errors, warnings };
}
