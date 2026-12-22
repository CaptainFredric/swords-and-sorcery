# Cold playthrough audit — 12 December 2026

A new player's first session, played on main at `5ec4edb2`: storage cleared, local server, desktop at 1280×800,
phone emulated at 375×812 and 740×360. Played: first-run prompt, tutorial opening, a Bot Duel to the end (Knight,
Castleward), a Siege Blades bot match (So-Fist-ication, High Grounds), Modes of Mettle, the Armory and its
Challenge Ledger, Settings, Castle Chronicles, and a phone Bot Duel.

Limits: the preview pane cannot take pointer lock, so play went through the game's own input with an exact aim
(easier than a person's). I cannot hear audio. Phone checks are emulation, not a phone.

Severity: **P1** costs players or trust in the first session; **P2** confusing or rough; **P3** polish.

## What already works (keep it)

- **The front door is fast.** About 0.9 s to interactive on the local server; "New Spellblade?" offers the
  tutorial straight away, with a clear Skip.
- **Tone is the brand.** The tutorial's opening ("You are a knight. And a mage. A master of swords and...
  wizardry." / "That is quite exemplary of me!"), the Rival's lines, the Challenge Ledger's names and hidden hints
  ("The wind is not particular about straight lines.") are distinctive and funny.
- **The Armory showcase** is the best-looking screen in the game: the knight lit in the yard, four clear slots,
  equipped summary along the bottom.
- **The Siege machine picker** is clear: four cards, art, role line, one-sentence pitch, number keys.
- **Bot Duel runs end to end** with a readable victory screen (kills, deaths, parries; Fight again / Armory /
  Menu).
- **Phone portrait** gets a good "Turn to landscape" screen with a Play Sideways fallback; the landscape menu
  collapses into More Options cleanly.

## P1 — fix first

1. **Solo victories earn nothing.** Beating a bot ends with "Solo training complete. Renown is earned in server
   hosted matches." The Challenge Ledger repeats it ("saved after server matches. Practice is for training").
   A new player who wins a duel and lands three-strike chains sees 0 Renown and 0/3 on "Three Part Argument".
   The first win feels like it did not count. Either award (some) Renown and progress for bot matches, or say it
   warmly and point at what does count. Also drop "server hosted", which is engineering language.
2. **Default bot difficulty punishes the first seconds.** Knight ("A steady rival.") took two rounds from an idle
   player in about 12 s on the phone (27 HP after 6 s, before the player had read the buttons), and one round
   within 10 s on desktop. A first match should open with a beat to orient: a short grace, or Squire as the
   default until the tutorial is done.
3. **…and the same Knight folds to button-mashing.** Walking at it and clicking every 0.3 s won 10–3 with one
   parry taken, no guard needed. With exact aim this overstates a person, but the Knight did not guard, back off
   or punish a predictable chain. So the bot is harsh to the passive and easy for the aggressive: neither teaches
   combat. (Memory rule: no pattern-reading AI; ordinary guarding against a repeated chain is not pattern reading.)
4. **Mobile has never been on a real phone.** Unchanged and still the biggest unknown for a browser game.
5. **The continuous tutorial playthrough harness is broken.** `scripts/test-tutorial-ftue-continuous.mjs` fails
   at setup with "Missing runtime references" (it reads `__ssTutorial`, `__ssLink.local`, `__ssRuntime`). It is the
   only end-to-end check that the first experience can be finished by input alone, and it is not in CI.

## P2 — confusing or rough

6. **Too many modes for a small player base.** Duel (bot / seek), Siege Blades (1v1/2v2/3v3, Match/Endless, three
   fields, caps, Clash Starts, prototypes), Modes of Mettle (Rampage to Renown, Edge of Victory, Free-for-all,
   Breakthrough, High Grounds, Restless Day), Practice (yard, shared yard, tutorial, inspection), Open Rooms,
   Private Rooms. Online, every mode splits the queue. Consider a single "Play" that fills with bots, with the
   rest under a Custom/More door.
7. **Battle Orders are a rules sheet.** Siege's panel shows Battle size, Format, Battlefield, Exhibition cap, Bot
   difficulty, Experimental prototype and Clash Starts, ending in a 30-word footnote. Defaults disagree: Play with
   Bots defaults to Endless with a 25 cap, Seek a Siege is "3 rounds". **"ENABLED (12% 1V1)" breaks the
   no-tuning-numbers-in-copy rule** (`client/index.html` lines 632, 743, 815).
8. **Controls are inconsistent across machines.** The bindings list is full of exceptions: "Dash (Medescision:
   Skill) E", "Siege machine Skill U", "Ballista: A Sharp Turn (mounted) E", "Sword combo (Fight-and-Flight: its key
   is Ultimate)", "Cast spell (Fight-and-Flight: Guard)", X for Deploy *and* Technique/Finger Flick/Bolt. The Skill
   is U on three machines and E on one. Players can't build muscle memory; pick one Skill key everywhere.
9. **Solo matches can't be paused.** The Arena Menu says "The match continues while this menu is open" in a bot
   duel and a bot Siege match. Pausing locally hosted solo play would be expected.
10. **"Castle Chronicles" is a status-effect glossary.** The menu name promises a story or campaign; the screen is
    "Field reference: Afflictions" with a grid of unlabeled, partly faint icons and a mostly empty panel. Rename it
    (Field Guide / Codex) or make it what the name says.
11. **The touch layout editor has no Medescision layout.** Settings lists "Spellblade · Fight-and-Flight ·
    Bi-Bye-llista · SO-FIST-ICATION"; `TouchLayoutEditor` knows onFoot/flight/ballista/ram/dragOon only.
12. **First-run copy points at a menu that doesn't exist.** "Tutorial is always available from Solo." The menu says
    Practice & Tutorial (`client/index.html` 1309). And Practice preselects Practice Yard, not Tutorial, for a
    player who has never finished it.
13. **The tutorial's first objective leaks a route label.** "Follow Gate A passage to Rival · 225 m", while the
    marker in the world reads "Gateway to Rival 80 m". Two distances, and "Gate A passage" reads like a level
    designer's note.
14. **"Click to enter the arena" sits under the tutorial's dialogue box** (prompt at y 560–588 inside the panel at
    548–687 on 1280×800). The player sees it through the panel's top edge.
15. **Countdown shows menu furniture.** A solo Bot Duel's countdown shows "ROOM PAVU8", ready states and Arena
    Focused / Return to Menu behind the "The Trial Awaits" card: lobby jargon for a single-player fight.

## P3 — polish

16. **Damage numbers pile up.** Repeated hits stack large numbers ("19 20 21") over the view, and a stray "30" hung
    over the Victory screen.
17. **The menu knight is cropped at 1280×800.** With two panels open (Duel, Modes of Mettle) the showcase knight is
    behind the right panel (only legs or a sword visible). It frames well at 800×600 and in the Armory.
18. **HP moves between modes.** Bottom-left on foot, top-left when mounted.
19. **Own nameplate drawn over yourself** in third person on a machine ("SPELLBLADE 1516" floating beside the
    ram, offset from the operator).
20. **Settings → Soundtrack row**: the label "Choose a soundtrack theme" is crushed to one word per line by five
    theme buttons.
21. **"VS. YOUR RIVAL" plus crossed swords** says versus twice on the countdown card.
22. **The phone menu puts the name field between Duel and Siege**, splitting the primary actions.
23. **Repository weight:** 166 MB of tracked assets including superseded models (Medescision v2/v2.2 masters,
    several So-Fist-ication generations). Not player-facing unless a deploy copies them, but worth pruning.

## Suggested order

1. Make solo count (1) and soften the first seconds (2); give the Knight a guard against repeated chains (3).
2. Real-phone session (4); restore the continuous tutorial harness and run it in CI (5).
3. One Skill key across machines (8); pause in solo (9).
4. Cut and relabel menus: a primary Play path (6), a short Battle Orders with defaults that agree and no % (7),
   rename Chronicles (10), fix the first-run copy and tutorial preselection (12), tutorial objective text (13).
5. The P3 list as a polish sweep.

## Tutorial (Greener Pastures), opening stretch

Played by hand through the first two chapters (look, walk, sprint, winded, approach) on desktop and with touch
copy.

- **The writing is the highlight.** "Why is it going down? I did not order it to." / "Sprinting typically consumes
  more energy" / "I am not typical!" / "Clearly." Each control arrives inside a joke, and the copy adapts to the
  device ("what is that up there?" on desktop where stamina sits low, "down there" on touch; "Drag the look area"
  versus the mouse).
- **Control arrives late.** About eleven Continue presses (chapter I's eight lines, then three more) pass before
  the player may walk; sprint comes after five more. The jokes earn it for a patient player; an impatient one sees a
  dialogue box before a game. Consider letting the player walk from the first line, with the banter running over
  movement (as the later chapters already do with captions).
- **Objective text** (see 13): "Follow Gate A passage to Rival · 225 m" first, later "Follow passage gates to Rival ·
  139 m" while the world marker reads "Gateway to Rival 127 m".
- **Both tutorial harnesses are stale** (see 5): the continuous one fails at setup; the staged one
  (`scripts/test-tutorial-ftue-full.mjs`) stalled at "Advancing opening dialogue..." for over five minutes with
  `playerPos: null` and was stopped. Neither can currently prove the tutorial is finishable.
