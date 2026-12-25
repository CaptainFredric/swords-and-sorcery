# Medescision

Medescision is a fast, lightly armoured medical carriage. Its one instrument is a harpoon on a winch. It spears a
Spellblade, ally or enemy, hauls them in, and either lays them in its cradle for treatment or holds, drags, swings,
slams and flings them. Its three Skills change how long the harpoon stays in (Don't Take It Out!), how often it
fires (Spearer of Bad News) and what it carries (Infucision).

It began as a prototype beside DRAG-OON and became the fourth regular Siege Blades machine on 10 December: in every
room's machine draft (public included), its own Armory tab, the Practice machine list, and the bots' rotation. See
[A regular machine](#a-regular-machine-10-december). The lab panel described below still loads only behind
`?medescision`. Its numbers are tuned, not final.

## Current specification (13 December)

This is the authoritative table: every figure is read from `shared/sim/medescision.mjs`, `medescisionBody.mjs` and
`medescisionInfusions.mjs` as of the Skills rework of 13 December. **Running it** and its controls table below are also current.
The rest of the document is the development record, oldest first: where its figures differ from these, these are
right. Values are tuned, not final.

### The carriage

| | Now |
| --- | --- |
| Top speed | 14 m/s (reverse 5.5) |
| Hull | 600 (launcher 160, rope 60, harpoon 90) |
| Walls and hard landings | cost the hull nothing for now (`impactDamage: false`: it is being test-driven, the user's call) |
| Model | V3.2 (`MEDESCISION_DEFAULT_MODEL`), supplied at game length, 4.35 m: `lengthScale` 1, so the old V2.x 15% shortening is not applied. The operator's chair sits in a well about 11 cm below the patient's mattress, never above it |
| Leap | hop 6.5 m/s up (about 1.2 m); fling along a hooked rope 10 m/s plus 4.5 up; one spring, 1.8 s. In the air, Handbrake held (pressed in the air) with W/S flips it, with A/D rolls it; released, it levels. Overturned, Leap rights it; left alone it rights itself after 3 s |
| On its springs | a full-lock turn at full speed leans it about 4° as it turns in and holds near 3°; braking dips the nose about 3.4°, pulling away lifts it as much (`BODY.tumble` leanRoll 0.01, leanPitch 0.008, leanMax 0.08, spring band 0.09, roll damping 5: twice the lean it had, which was too little to see). A 14 m/s side slam into a wall still rolls it over, 10 m/s rocks it. Tests: `medescision-physics` "moves on its springs" |
| Drawn | the riders sit in the carriage's whole frame (pitch and roll, not only its heading): the operator leans and tips with his chair, the patient with the cradle, upside down when it is (`MedescisionView` #riders). Each wheel is carried on its spring to the ground under it (up to 16 cm down, 10 up), so a lean no longer lifts the high side's wheels into the air; a landing squats the body on them. The engine's flywheels turn with the drive, the operator's wheel with the steering. Capture: `scripts/medescision-seated-knights.mjs v3.2 <dir> --tilt` |

### The harpoon

| | Now |
| --- | --- |
| Damage | 14; against an ally it cannot finish them (it stops at 1 health) |
| Range | 22 m on the rope (46 m/s), 30 m without it (55 m/s, Infucision's ropeless shot) |
| Winch | 15 m/s onto terrain, 12 onto a machine, 8.5 hauling an enemy, 14 hauling an ally |
| Rip-out | an enemy Dashes it out of a plain harpoon: 10 damage to them, the carriage's harpoon gone for 4 s |
| Retrieval | a plain harpoon in a Spellblade winds them in by itself, nothing held. An ally is laid in the cradle on arrival (set down if it is taken, or after 0.6 s if it cannot take them); an enemy is let go at the shortest rope (2.2 m). It lets go of anyone it has brought no nearer for 1.5 s, and if the operator leaves. Let Go works throughout |
| By hand | on terrain and machines the winch runs only while Attack is held, as it always has |
| Don't Take It Out! | on a Spellblade: retrieval stops, 6 m more rope, Attack winds by hand, the shortest rope lets nobody go, no Dash tears it out; let go after 7 s. Drag 9 damage/s over 3 m/s; slam over 6 m/s, 2.4 per m/s above that plus 6, capped at 40 |
| On a machine or terrain | no load snaps the rope and no edge frays it (an enemy still can cut it), and the winch pulls 1.5 times as hard; no slack. A machine: 7 s, then an ordinary harpoon still hooked. Terrain: until let go |
| Recovery | 15 s from when the prongs close, however they do; only the Skill waits, never the harpoon |

### The cradle

| | Now |
| --- | --- |
| Patients | one |
| Treatment | 30 health a second, no session cap, until full (then set down 0.6 s later) or Supply runs dry (set down after 1 s) |
| Supply | 220, regains 3/s; 1 Supply per health healed |
| Interruption | only damage to the patient pauses it, for 0.5 s. Damage to the carriage does not |
| Admission | removes Burn, Chill and Shocking Conduct |
| Declined rescue | an ally who jumps off the harpoon is protected from it for 3 s |
| Discharge | Guard with a patient aboard: launched along the aim at 15 m/s with 6 up |

### Spearer of Bad News

| | Now |
| --- | --- |
| The button | tap: out, intercepting. Hold 0.2 s: thrusting, for as long as it is held. Let go: intercepting again. Tap while out: put away. (The server times the press. Attack held thrusts too. On a phone the thumb holding Skill aims it by dragging) |
| Start | with the harpoon home and at least 10 Charge; ends at no Charge, on a tap, or if the harpoon is lost |
| Charge | 100; intercepting drains 1.5/s, thrusting 6/s; regains 6/s only while put away |
| Area | everyone in the cone (0.45 rad either side, 0.28 up and down, 6 m reach) is struck 6 times a second, whether or not a thrust is drawn through them. Only solid cover they are wholly behind protects them; bodies do not (`spearerAreaReach`). Allies never |
| Damage | a Spellblade: 3 a hit at the muzzle, 4 from 2.8 to 4.8 m, 3 at full reach (18 to 24 a second); Steel lets half through. Guard facing the launcher lets 15% through and costs 2 Guard a hit, so a full Guard holds about 8 s of it, then breaks. A machine: 1.5 to 3.5 for each thrust that meets it (12 a second are drawn), at least 6 a second with any of it in the area (`spearerThrustDamage`) |
| While thrusting | full driving power; a projectile a thrust meets is struck down for 4 Charge; enemy attacks on the carriage from inside its area deal 30%; a blade meeting the point (within 1 m) is parried; hits shove and shake balance |
| While intercepting | 0.25 s to prepare; engine at 60%; projectiles from the front within 10 m struck down: light 6 Charge and 0.16 s, heavy 22 Charge and 0.45 s. DRAG-OON's flames are not projectiles |

### Infucision

| | Now |
| --- | --- |
| Loading | one infusion per press of Skill, in the order chosen in the Armory (any or all of the five); 6 s between loads; not while the harpoon is out. No set number aboard |
| Supply | 25 a load; a load of an element already aboard 50, then 75, then 100. All five once: 125, or 53 net of what the tank regains over the 24 s they take |
| Repeats | each further load of an element adds 0.7 of what the one before did (1, 1.7, 2.2, 2.5): Burn, Chill, Shocking Conduct and Steel last longer, Gale shoves harder. Tailwind: one more use each, three at most. Jolt does not stack |
| Gale on the rope | an enemy is blown out on the line for 0.7 s, then wound in |
| Delivery | every load together, on the next Spellblade struck; a miss or a hit on terrain or a machine brings them home |
| Fire's burst | 16 damage in 4.2 m of the one struck (24 December; it was 8 in 3 m): full to halfway out, half at the edge. Those near are thrown back 5 m/s and catch Burn if close; the one on the hook is held. Two loads: 27 in 4.9 m; three: 35 in 5.5 m |
| Told in play | the operator has a card beside the crosshair: what is aboard, what it does to an enemy and to an ally (the one aimed at lit), what the next press adds. Operator and struck are both told what was delivered |
| Ally treatment | 70 health over 3 s, or 1.5 s with Fire aboard (separate from the cradle's) |

### Keys and HUD

E (or U) Skill, Space Leap, Shift (hold) handbrake, LMB/F harpoon (hold to wind in on terrain, a machine or the prongs), RMB/G let go or discharge.
Desktop shows LMB, RMB and SPACE tiles before the E Skill tile, each following what the button does now
(`client/ui/medescisionControlTiles.mjs`); touch has its own buttons with the same words and icons. On a phone: HARPOON, LET GO,
LEAP, BRAKE (held: the handbrake; the stick pushed to its edge is full speed, not a slide) and the Skill, whose word is
what it does now or what it waits on (PRONGS, SPEARER, DEFEND, THRUST, +FIRE for the next load; NO HOOK, NOT HOME,
NO CHARGE, NO SUPPLY, or the seconds the prongs have left). The gauge's corner names what a harpoon is loaded with.
Cooldowns fill the buttons, unusable ones are dimmed, the one in use is lit. LEAVE only in Practice. Tapping the
machine's card (or the pick closing) enters the arena on touch, so the buttons are there as it is boarded.

### Sounds

Its own, synthesised through the SoundEngine (`client/game/sound/MedescisionSound.mjs`; an offline audition of every one
in order: `__ssSoundDemo.render('medescision')` with `?debug`):

- driving: iron tyres on packed earth (a turn's knock from each wheel's tyre joint, gravel, the frame rattling),
  louder and quicker with speed; the brake (oak blocks squealing on iron) on hard deceleration or the handbrake;
  the tyres skidding as it slides; the frame creaking at a jolt; landings with a leaf spring's twang; righting (the
  ratchet heaving, the frame groaning over, the springs, its wheels down)
- the harpoon: the shot; a run of rope snapping taut; the bite by what it met (a Spellblade; timber, stone, earth,
  iron); the winch hauling (the pawl over the drum, faster as it hauls, heavier under load); the rope groaning under
  load; let go, slack, snapped, ripped out, the harpoon broken, the launcher down and restored, the catch as the next
  seats
- Don't Take It Out!: the four prongs springing open, the head wrenched round, the drum paying out
- Spearer of Bad News: wind-up and let-down; every stroke a short shik with a layer for what it met, at most three a
  frame, so a barrage is a run of jabs rather than a wall; interceptions light and heavy; a parry; bracing and its
  release
- Infucision: the chamber filling under pressure, then each element's signature; the delivery with the valve and
  each element's voice
- the cradle: the patient laid in and three buckles drawn tight; the pump while it treats (quiet while a blow
  interrupts it, with a stutter); treatment done (buckles, hinge, a small bell); Supply run dry (the pump coughing to a
  stop); let out at their wish; Discharge (the arm's spring)

### Counterplay at the seat

A hooked Spellblade can walk in along the rope: it holds them no further than its length, never nearer, and Don't
Take It Out! pays out 6 m more. The rope is not a surface (nothing stands on it). This is the rope behaving as a rope,
and it is the counterplay intended for a carriage that hooks a fighter at close range: the operator is not shielded,
and their answers are to let go and drive (14 m/s against a sprint's 11), Spearer of Bad News, or Discharge. Severing
remains the team's answer to the hook.

### Open issues

- Mobile has been checked in emulation (740×360, 640×360, left- and right-handed: nothing overlaps the stick or the
  gauge), not yet on a real phone.
- Workshop demonstrations (11 December) play the model's own clips: the shot and prongs, then the reel
  (Don't Take It Out!); two interceptions, the barrage, one more (Spearer); three loads, then the loaded shot
  (Infucision). There is no knight on the end of the harpoon in them.
- Close range with Don't Take It Out!: see Counterplay at the seat. The strongest bot still reaches the operator in
  most short matches; Spearer of Bad News holds them off. The bots now load Infucision against foes at range too (one
  load a shot, keeping 100 Supply for the cradle).
- Walls and landings are free (`impactDamage: false`) until the test-driving call is reversed.

## Running it

1. `npm start` (or a preview server), then open `/?debug&medescision`.
2. Solo → Practice → Launch. The Medescision lab panel appears on the right.
3. **Build Medescision** puts it on clear level ground ahead of you. Stand beside it and press **T** to mount or
   leave (or use the panel).

While operating:

| Input | Does |
| --- | --- |
| W / S | Drive and reverse (brakes first when moving the other way) |
| A / D | Steer (less lock at speed). In the air they still steer: the nose turns and the path bends after it, about as tightly as it turns on the ground at speed, so it lands pointing where it is going |
| Sprint (Shift, hold) | Handbrake. In the air, held with the stick: W/S flip it (front flip, back flip), A/D roll it; let go and an axis near level levels itself for the landing |
| Jump (Space) | Leap: a hop on its springs (6.5 m/s up, about 1.2 m; a Spellblade's jump is 1.44 m), from the ground or just off an edge (a ramp's lip included). Hooked onto the world or a machine, a fling instead: the winch snaps in and lets go, throwing the carriage 10 m/s along the rope plus 4.5 m/s up (its speed along the ground kept to 22 m/s); the rope pulls at the launcher, high on it, so a fling sends it off turning. Over on its side or roof: heaves it back onto its wheels (and it rights itself after 3 s if left). One spring for all: 1.8 s |
| Mouse | Aims the harpoon. The turntable follows the crosshair at a fixed slew rate, up to ±140° from the front |
| Attack (press) | Fire the harpoon. With Spearer of Bad News active: thrust |
| Attack (hold) | Reel in on an embedded harpoon. With Spearer active: keep thrusting |
| Guard | Release the tether. With a patient in the cradle: fling them along the aim |
| E (or U) | Use the selected Skill: a press uses it; held a moment (0.3 s), left or right swaps it instead |

Casting, gauntlet, Dash, ultimates, techniques and one-hit commands are ignored while seated or lying in the
cradle. A patient has no controls; they are discharged when their session ends or flung by the operator.

The lab panel also spawns targets (ally or enemy, standing, walking or airborne, at chosen health), clears them,
fires test volleys (single Fireball, eight Fireballs, a hostile Bi-Bye-llista, a heavy SO-FIST load), severs the
line, refills Supply and Charge, wounds you, and plays each of the model's authored clips one at a time.

`node scripts/medescision-lab-capture.mjs http://localhost:PORT/?debug&medescision output/medescision-lab` drives
the whole thing in headless Chrome and saves the frames listed under Evidence.

## Architecture

Everything is room state, stepped inside `stepRoom`, so the same code runs in the browser's Practice host and on the
multiplayer server. The client sends intent and draws the snapshot.

| File | Role |
| --- | --- |
| `shared/sim/medescision.mjs` | The machine: drive, aim, harpoon, tether, cradle, treatment, Skills, snapshot |
| `shared/sim/medescisionLab.mjs` | Practice-only setup commands (`{type:'medescision', action}`) and test volleys |
| `shared/sim/combat.mjs` | Riders are held in the player loop; the machine is stepped after DRAG-OON; `applyDamage` gains `allyHarm` |
| `shared/sim/wire.mjs` | Attack and Guard route to fire and release for the operator; rider-blocked commands; snapshot fields |
| `client/game/medescision/MedescisionRenderer.mjs` | Draws the GLB from the snapshot: wheels, steering, turntable, elevation, winch, prongs, tether, thrust streak, reservoir tint; clip player |
| `client/game/medescision/MedescisionLab.mjs` | Lab panel, keys, chase and inspection cameras, rider placement, readout |
| `client/ui/afflictionView.mjs` | The Left Unspeared affliction |
| `server/tests/medescision.test.mjs` | Sim tests (see Tests) |

Damage goes through `applyDamage` like every other source, so spawn protection, Guard, death and the killfeed all
apply. Ally damage from the harpoon, drag and slam passes `allyHarm: true`; no other source does.

### The harpoon state model

One harpoon, one state, always in `m.harpoon.state`:

```
ready ──fire──▶ launched ──hits──▶ embedded ──release / admit / lost / entrench expiry──▶ retracting ──home──▶ reloading ──0.6 s──▶ ready
                    │                  │
                    └─out of range─▶ retracting
                                       └──sever / rip-out / overload──▶ severed ──▶ reloading (4 s) ──▶ ready
```

- **launched**: a head in flight from the muzzle at 46 m/s plus the carriage's own velocity, dropping slightly.
  It stops at the first Spellblade, machine or world solid on its path, out to 22 m.
- **embedded**: attached to a player, a machine (by id) or a world point. `attach` says which. The tether is a rope,
  not a rod: it only pulls. Excess length is taken up and split by inverse mass (Spellblade 1, carriage 5,
  Fight-Flight 4, Bi-Bye-llista 9, SO-FIST 18, DRAG-OON 40, world ∞), and the separating speed along the line is
  removed the same way, so a moving body keeps its sideways speed and swings. Holding Attack winds the line in.
- **retracting / severed / reloading**: the head winds home, or is lost and the launcher reloads for longer.

A speared Spellblade carries `leftUnspeared` (machine, since, entrenched) for as long as the harpoon is in them.
The HUD shows it as the **Left Unspeared** affliction: "A harpoon remains embedded within you, tethering you to
Medescision." It clears on release, sever, admission, death or respawn.

### Recovery and treatment

> **Record (the first prototype, November).** Superseded where it differs from [Current specification](#current-specification-13-december).

Wound in to the minimum length (2.2 m) within reach of the cradle, an ally is laid in it. Enemies are held at the
front and never loaded (`loadEnemies: false`). A session restores 70 health over 7 s, paid from Supply (140, regains
2/s). Any damage to the patient pauses it for 1 s. It ends when the session is done or the patient is full, and the
patient is set down on the left 0.8 s later. Guard flings them instead, along the aim, at 15 m/s with lift.

Admission removes harmful conditions from the patient (Burn, Chill, Shocking Conduct). They are not stored: since the
December infusions pass Infucision's loads come from the Armory, not from patients.

### Counterplay

- Dashing away from a plain harpoon rips it out: 10 damage to the target, and the carriage loses its harpoon for 4 s.
- Holding a heavy machine, or a hard slam, parts the line when tension stays over its strength for half a second.
- The operator sits exposed at the back, the seat level with the cradle and never above it (deliberate: the one saving
  lives is not placed above the patient, and the launcher can turn back over both); the hull has 600 health (Bi-Bye-llista 650, SO-FIST 1400,
  DRAG-OON 2200).
- Spearer of Bad News slows the carriage to 60% and burns Charge; it cannot intercept what it cannot reach in time.

## The Skills

> **Record (the first prototype, November).** Superseded where it differs from [Current specification](#current-specification-13-december).

### Don't Take It Out!

Only with the harpoon embedded. The prongs open (6 m more slack is paid out at once), so the target can no longer
Dash it out. While it holds (up to 7 s):

- a target dragged along the ground faster than 3 m/s takes about 9 damage per second, more at higher speed;
- a target swung into a wall takes damage by its speed (6 m/s and over; 2.4 per m/s above that plus 6, capped at 40);
- releasing an entrenched line lets the target go with a little more of the swing's speed.

Anchored to a machine, it hauls on that machine by mass. Anchored to the world, the carriage swings about the point.
Severing still works; that is the counterplay for the team, not the target.

### Spearer of Bad News

Only with the harpoon home. The launcher winds up and the carriage drops to 60% speed. It drains 4 Charge per
second (Charge 100, regains 6/s outside the Skill) and ends at zero or when Skill (then U, now E) is pressed again.

- **Interception**: a projectile coming at the carriage within 10 m and 70° of the aim, that the harpoon can reach
  before it arrives, is met by the harpoon and destroyed. Light projectiles cost 6 Charge and 0.16 s; heavy ones
  (siege bolts and loads) 22 Charge and 0.45 s.
- **Thrusts**: holding Attack stabs along the aim seven times a second, 4 damage each, 4.2 m reach. Aimed within 20°
  of straight ahead, each thrust shoves the carriage on a little.

Interceptions take priority over thrusts on one shared cycle clock, so defending costs offence.

### Infucision

Up to three infusions are chosen in the Armory (Infucision's information panel), in loading order. Each press of
Skill loads the next into the harpoon: 25 Supply, 6 s to the next, three at most aboard, counting loads still riding a
harpoon on its way home (so no Supply is spent on a load the return would drop). Not while the harpoon is out or
embedded. Every load is delivered together on the next Spellblade struck; a shot into terrain or a machine, or a miss,
brings them home; a cut rope or destroyed harpoon loses them. Release (Guard) with a loaded harpoon at home toggles the
rope: off, the shot flies faster and further (55 m/s, 30 m), treats an ally where they stand, and is replaced in 1.75 s.

| Element | Enemy | Ally | A further load of it |
|---|---|---|---|
| Fire | burst (16 within 4.2 m since 24 December; 8 in 3 m before) + Fireball Burn | removes Chill; treatment in 1.5 s, not 3 | longer Burn; nothing more on allies |
| Frost | Frostfire Chill | puts out Burn | longer Chill; nothing more on allies |
| Gale | shoved away from the carriage (8 m/s + lift) | Tailwind: next jump ×1.2 or Dash ×1.5, then a slow fall to the ground | +50% shove; one more Tailwind use |
| Steel | strips Sheathed in Steel | refreshes Steel; without it, Steel granted already decaying (10 s) | refreshed: full 5 s longer; granted: decays over 10 s more; nothing more on enemies |
| Spark | Shocking Conduct (4 s) | Jolt: spell and Dash cooldowns ready (kept for now, user 12-08) | longer Conduct; nothing more on allies |

Every ally struck also receives the treatment (70 health over 3 s).

## Original values and why (November prototype)

> **Record (the first prototype, November).** Superseded where it differs from [Current specification](#current-specification-13-december).

| Value | Now | Reason |
| --- | --- | --- |
| Top speed | 10.5 m/s | Faster than a sprinting Spellblade (9.3) and every other machine; it has to reach the wounded first |
| Hull | 600 | Lightest machine; it should die to focused attention |
| Harpoon damage | 14 | A real cost for being speared, but not a weapon in its own right |
| Range | 22 m | About a Fireball's useful range; far enough to recover someone out of a fight |
| Session | 70 over 7 s | See the finding below about natural regeneration |
| Supply | 140, +2/s | Two full sessions, then about a minute to refill one |
| Rip-out | 10 damage | Escaping should be possible and cost something |
| Entrench | 7 s | Long enough to drag someone across a yard, short enough to stop being the fight |
| Spearer drain | 4/s + per interception | Eight Fireballs in a volley cost about half the bar |

## Design findings (November prototype)

> **Record.** The treatment finding was answered: the bed now heals 30/s with no cap. The ally-harm finding, in part: the harpoon's strike cannot finish an ally.

- **Natural regeneration competes with treatment.** Health regains 10/s after 6 s without damage. A 70-point
  session over 7 s is barely faster than walking away and waiting. Treatment is worth taking only mid-fight (when
  regeneration is paused) or with the patient's conditions removed. Options: make treatment faster (70 over 3.5 s);
  let a session also clear the regeneration delay; or have the cradle protect the patient from part of the incoming
  damage. I have not changed it; this is a balance decision.
- **Ally harm is open to abuse.** The harpoon, drag and slam hurt allies (`allyHarm`). A teammate can be dragged to
  death. The killfeed lines below lean into this, but in real matches it may need a floor (no ally kill from drag) or
  a Prowess penalty.
- **Enemies are held at the front, not loaded.** Loading enemies into the cradle (to treat them? to hold them?) is
  available as a flag but off; it has no clear purpose yet.
- **The harpoon is fine as a world anchor.** In the Practice Yard it caught a market stall's awning and held. That
  is correct, and it is a useful movement tool.

## Remaining work (November prototype)

> **Record.** Most of this list is done (multiplayer, pitch and roll, sound, the lying pose, mobile). What is still open is under [Open issues](#open-issues).

- No multiplayer entry. It works on a server room (the sim is shared) but nothing creates one outside the lab.
- The hull is one pool (600) with a wreck; no components, wreckage or repair in play yet.
- It does not pitch or roll with the ground. It cannot climb Castleward's castle ramp (32°, 4 m): it stops at the foot
  with its front wheels 0.88 m into the ramp. Firing over slopes cannot be judged until it can.
- No sound. Launch, reel, prongs, thrust, intercept and treatment all need cues.
- Remote players see riders through the DRAG-OON seated poses; the patient is laid back about the hips by the lab
  only. A proper lying pose is needed.
- The chassis collision is a 1.15 m circle; it misses the awning-height parts of the world.
- Mobile controls are not mapped.

## Rescue pass (2 December)

The question for this pass: would both players choose this rescue in a fight? Everything below is labelled by how it
was found. **Scripted** means a script drove it; **two-client** means two real Chrome clients on a real server with
real key and mouse input; nothing here is human play.

### The patient's say

- **Leaving the cradle.** Jump after 0.4 s in the cradle discharges the patient early (it was already in the sim).
  Verified with real input: in the sim through the room's input command, and two-client with a real Space press
  (guest left at 54 HP after 3.3 s; the operator saw "Perry left the cradle early").
- **Declining the line.** New: an ally with an ally's harpoon in them declines the rescue with a fresh Jump, entrenched
  or not. A Jump already held as the harpoon strikes does not count. They keep the wound; the line goes. Enemies
  cannot do this; Dash still tears out a plain harpoon, and Don't Take It Out! still holds them.
- **Protection.** For 3 s after declining or leaving the cradle, that carriage's harpoon passes through them and an
  ally's Medescision does them no harm (no attachment, no thrusts, no drag). Two-client: a second harpoon fired at
  once passed through.
- **What each side sees.** One line of plain text over the crosshair, nothing else:
  - speared by an ally: "An ally's harpoon is in you / Jump to cut the line";
  - speared by an enemy: "Harpooned / Dash away to tear it out" (or "the prongs are set" when entrenched);
  - in the cradle: "In the cradle · 17 / 70 / Jump to leave";
  - after: "Line declined" or "Left the cradle";
  - the operator, for a moment: "Perry cut the line", "Perry left the cradle early".
- **The patient's view.** Lying in the cradle, the first-person camera was inside the patient's own helm. It now sits
  just above and behind their head, turned with the mouse: they see the cradle, the operator and where they are going.

### The hull

The carriage's hull is in the fleet's own hit volumes, ray casts, blasts and damage dispatch (`fleetGeometry.mjs`), so
blades, spells and blasts reach it through the existing paths, only while a lab carriage exists. Oriented boxes from
the GLB: the body, four wheels and the launcher; the operator's station is left open, so a blade aimed at the operator
meets the operator. Its crew and their allies cannot hurt it. A hit only does damage (the old jolt, which paused a
treatment and stalled the winch, was removed 2026-12-08 at the user's request); at nothing it is wrecked (the authored full destruction plays and holds), the line parts and both riders are
thrown out. Two-client: an enemy's real sword took 22 off the hull. Hull 600 is unchanged.

### Retreat, rescue or early exit (scripted)

`node scripts/medescision-rescue-compare.mjs --pace <pace> --hp <hp> --model <model>`: a real Practice room in
Castleward's long east-west lane, stepped by the room, every participant acting through input commands. Nothing is
placed after the start and nothing aims for anyone. The ally is at 35 HP and has just broken off from an enemy 4 m
away (natural regeneration has restarted). The enemy holds that ground: it chases anything within 9 m, swings in reach
and throws a real Fireball every 3 s within 18 m. The carriage waits 22 m back down the lane. Natural regeneration and
treatment are tracked separately.

With the first comparison's values (`current`), at 35 HP:

| Case | Survived | Back in the fight | Lowest | Regen | Treatment | Harpoon | Enemy |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Retreat on foot | yes | 20.8 s at 70 HP | 7 | 83 | 0 | 0 | 48 |
| Rescue | **no**, 2.6 s | | 1 | 0 | 0 | 14 | 20 |
| Early Jump exit | **no**, 2.6 s | | 1 | 0 | 0 | 14 | 20 |
| Miss (0.16 rad wide) | **no**, 2.2 s | | 11 | 0 | 0 | 0 | 24 |
| Bad approach (into the fight) | **no**, 2.1 s | | 11 | 0 | 0 | 0 | 24 |

The enemy's first Fireball and its burn cost about 28. On foot the ally survives it at 7 HP. Speared, the harpoon's 14
comes first and the ally is still on the line (8.5 m/s winch) when the Fireball lands: dead before the cradle, which
would have drawn the burn out. With these values a 35 HP ally under fire should refuse the rescue every time.

Each lab variant changes one thing (`MEDESCISION_PACES`, chosen in the lab panel or with `selectPace`):

| Pace | Change | Rescue at 35 HP | Note |
| --- | --- | --- | --- |
| current | none | died at 2.6 s | |
| brisk | 70 over 3.5 s; regeneration may start when it ends | died at 2.6 s | they never reach the cradle |
| haul | allies wound in at 14 m/s | **12.1 s at 80 HP** | the cradle takes the burn out in time |
| spared | the harpoon cannot finish an ally | died at 2.6 s | the burn does it instead |
| **swift** | haul + spared | **12.1 s at 80 HP** | the lab default now |
| field | swift + brisk | 8.6 s at 57 HP | faster back, less health |

On swift at 35 HP: rescue 12.1 s back at 80 HP against retreat 20.8 s at 70 HP. Leaving the cradle after 2 s dies at
4.8 s (out at about 20 HP into the next Fireball). A miss or a bad approach is still fatal. At 50 HP everything
survives except the miss; on swift the early exit is back in 5.5 s at 12 HP, the bad approach in 12.9 s at 74 HP.
V2.2 gives the same results as V2.1.

What I changed, and why: the lab default is now **swift** (allies hauled at 14 m/s; the harpoon wounds but cannot
finish an ally). It is the smallest change that makes the rescue a real choice: when it goes well it is clearly
better than retreating; when the operator misses or drives into the fight, the patient dies. The wound stays (14).
The spared rule removes the worst case, the medic's own harpoon as the killing blow, without making the line safe.
Every other value is as it was. `current` is one click away.

### V2.2 in the game

See [medescision-model-review.md](medescision-model-review.md#v22-candidate-in-the-game). In short: the carriage's
geometry is now per model (`MEDESCISION_MODELS`, `selectModel`); V2.2's locators were measured in the game and match
Gemini's table; the visible tether origin is within 1 cm of the simulated one across the aim range; the rig contract
holds; and a measured pitch floor keeps the head off the front wheels and loading rails as it comes round, without
cutting the rear flank.

### What still needs two people

- Whether the prompts are noticed in a real fight, and whether Jump is the right key to decline (it is also a dodge).
- Whether the operator can tell an ally's health before firing (the harpoon wounds; spared stops it killing).
- Whether 3 s of protection is long enough to walk away, and short enough not to be abused.
- How it feels to be carried: the patient's camera, the speed, being flung.
- Whether enemies go for the hull, the operator or the patient.

## Body and rope pass (2 December, later)

The carriage is now a body and the harpoon's line a rope. Movement comes from what acts on it; nothing sets its
velocity to a wanted value. All values are provisional. "Scripted" means a script drove it (sim tests, sim measurements
in the real Castleward world, or headless Chrome through the game's input); none of it is human play.

### What changed

| Area | Now | Where |
| --- | --- | --- |
| Carriage | 3D velocity and a yaw rate; engine, brakes, rolling; a tyre friction circle (15 m/s² holding, 9 sliding, with scrub); gravity along slopes; ramps that throw it; walls with restitution and crash damage; ceilings; hard landings; per-axle ground (it rides a ramp with one wheel on it); a 0.65 m step at most; sub-steps of at most 0.3 m (no tunnelling); past top speed, scrub that grows with the excess | `medescisionBody.mjs` |
| Drifting | Not a mode: braking or driving hard while turning uses up the tyres' grip, they slide, the nose comes round faster than the travel, and speed is lost to scrub | body |
| Running into Spellblades | By closing speed at the point of contact (the carriage's turn included). Only a fresh impact (entering contact, or meeting 2 m/s harder) wounds: 3.2 per m/s over 4, up to 28; stagger over 7 m/s. Momentum is exchanged by mass (5 to 1): they are thrown, it slows. Guard facing it is resolved by the sword-guard rules with the impact as pressure (perfect guard parries and turns the carriage aside; a block takes 75% off; a broken guard 40%); a Dash slips it; Steel applies through `applyDamage`; allies are only pushed | body |
| Rope | Pulls only; slack pulls nothing. Taut, it takes up the separating speed of its ends split by inverse mass (traction counts for machines on the ground), with yaw on the carriage and a bounded turn on a machine from where it pulls. Wraps round up to four edges, each round the nearest clear edge of the solid in its way, and unwraps as the ends come back into line; a fifth obstruction, or one with no clear edge, snags and parts it. Winch: up to 260 force and 900 power (the faster it is already closing, the less it adds). Parts past 420 force for 0.12 s. Bent under load it wears | `medescisionRope.mjs` |
| Anchors | Every plain shot holds in terrain, Spellblades and machines. A machine anchor is kept in the machine's own frame and turns with it. Every target is pulled through one interface, so several ropes can pull one machine | rope |
| Masses | Spellblade 1, Fight-and-Flight 4, carriage 5, Bi-Bye-llista 9, SO-FIST 18, DRAG-OON 40, world fixed. On the ground every machine grips: it holds against a pull up to mass × 15 (Fight-and-Flight 60, Bi-Bye 135, SO-FIST 270, DRAG-OON 600), felt as the rope's tension smoothed over 0.4 s so a rope snapping taut is only a jolt. Past its grip it creeps toward the carriage at (pull − grip) ÷ mass ÷ 12, stopped by anything solid. The winch pulls 260, so it brings a Fight-and-Flight in, edges a Bi-Bye-llista along, and cannot shift a SO-FIST or DRAG-OON on its wheels at all: against those the carriage is the one hauled. Airborne they give way by mass | rope |
| Harpoon | Launcher pitch up to 72°. Retract 45 m/s. Winch: terrain 15, machines 12, allies 14 (the pace), enemies 8.5. Ready again 0.2 s after a grapple, 0.5 after a miss, 0.6 after a strike | `medescision.mjs` |
| What can break | Rope 60 HP (no Steel), hittable along its hanging shape including slack: cut, it is replaced in 4 s. Harpoon 90 HP, naturally Sheathed in Steel: destroyed, 6 s. Launcher 160 HP: out of action 8 s (no firing or winding), back at half. Both ends keep their momentum when a rope parts | main |
| Bed | 30 HP/s to full (the 'bed' pace, now the default), Supply 220 (+3/s), interrupted 0.5 s by a hit. Out of Supply the patient is set down after 1 s. Allies board it themselves from beside it (T), with or without a harpoon; Jump leaves. Infucision's healing (70 over 3 s) is separate | main |
| Spearer of Bad News | Fire held: 12 thrusts a second spread evenly over a cone round the aim (±26° across, ±16° up and down; a non-repeating pattern, so it stabs all over the area, never one spot), each a real 6 m reach that meets the first thing on it (a wall, the ground, a machine, a Spellblade: cover shields what is behind the thrusts it meets and no others), 1.5–3.5 damage by where on its stroke it lands (1.5 point-blank, full 3.5 from 2.8 m to 4.8 m, easing to 3.0 at full stretch; Steel turns it toward 1.5 through the shared mitigation), at full driving speed; allies pass through it unharmed; thrusts straight ahead shove it on. Charge drains 6/s while on (about 16 s from full). Attackers inside the area are guarded against (30% of a blow gets through); at the harpoon's point they are parried. Guard held: after 0.25 s, the interception posture caps the engine at 60% (not the speed it has) and picks off incoming projectiles as before. A thrust that meets a projectile strikes it down. DRAG-OON's flames are not projectiles, so the barrage does nothing to them. Every thrust has its own shik and a short layer for what it met (a Spellblade, Steel, metal, stone, wood, earth; nothing for air); interceptions and parries keep their own clang | main |
| Aim and slope | The carriage pitches and rolls with the ground, and the launcher's yaw and pitch limits are in the carriage's tilted frame (as drawn). The turntable converts the operator's world aim into that frame | main |
| Crosshair mark | While the harpoon is ready, a dark-rimmed ring on the world shows where the shot will land, with a dotted trail of its flight: the same flight the sim flies (launch speed plus the carriage's velocity, gravity, first contact). Green on terrain or a machine, amber on a Spellblade, grey when it would fall short | lab |
| Infucision | Up to three infusions chosen in the Armory (Fire, Frost, Gale, Steel, Spark), in order. Each press of U loads the next: one every 6 s, 25 Supply each, up to 3 aboard. All go off on the next Spellblade struck; a shot into terrain, a machine, or a miss comes home still loaded (a cut rope or a broken harpoon loses it). A further load of an element already aboard extends it (a longer Burn, Chill or Conduct; Gale shoves harder or adds a Tailwind use; Steel refreshes longer or decays slower). Loads on a returning harpoon count toward the three. The choices live in Infucision's information panel only. Release, with a loaded harpoon home, chooses rope on or off. Loose: 55 m/s, 30 m, delivers and is replaced in 1.75 s. The cradle still takes conditions off patients but no longer loads them | main |
| Infusions | Enemy: Fire bursts (16 in 4.2 m since 24 December) and burns (a Fireball's burn); Frost chills (a Frostfire's); Gale shoves them away from the carriage; Steel strips their Steel; Spark leaves Shocking Conduct (their next sword blow is stopped and shocks them). Ally: the treatment (70 over 3 s) and Fire: clears a Chill, the treatment over 1.5 s; Frost: puts out a Burn; Gale: Tailwind, the next jump (×1.2 speed) or dash (×1.5) carries further, then a slow fall until they land; Steel: refreshed if they have it, otherwise granted already wearing off over Steel's whole length (10 s); Spark: Jolt, spells and Dash ready again (provisional: the user is still deciding Spark's ally effect) | `medescisionInfusions.mjs`, `tailwind.mjs` |

### Measured (scripted)

| Check | Result |
| --- | --- |
| Grapple the ground from a standstill | faster than the engine (test) |
| Slingshot round a post at full speed | travel turned more than 57° keeping 70% of speed (test); in Castleward, round the tourney's west gatepost, 118-136° |
| Climb a ledge 4 m up by grappling the wall above it | leaves the ground and gets onto it (test) |
| Castle ramp (32°, 4 m) | climbed under power into the bailey from a standstill 3.5 m back; by grapple too |
| Grapple the ground from the air | pulled down harder than it falls (test) |
| Steering in the air (2026-12-09) | off a 2.4 m ramp at 14 m/s with full lock: path turned 36°, lands 1° off its nose at 14 m/s. Before: the nose turned 73° and the path 0°, so it landed sideways and scrubbed to 11.7 m/s (test) |
| Running vault (2026-12-09) | driven at 1.5, 2.5 and 3.2 m terraces at 14 m/s with the hook in the lip: up and over without slowing, on top at 14 m/s. Before: it hit the face (0 m/s), climbed, and left the top at 6 m/s about 2 s after firing (test) |
| A step at speed (2026-12-09) | onto a 1.2 m ledge at 14 m/s it lifts onto it. Before: the step's edge threw it 10 m/s upward, to 4.25 m (test) |
| Tumbling | It sits on its tyres' feet and hull corners round a centre of gravity 0.95 m up, with soft roll springs (short travel) and stiff pitch springs. Full lock at 14 m/s leans it about 2°; cornering grip alone cannot roll it on the flat. A sideways slam into a wall at 12 m/s rocks it to 33°; at 14 m/s it rolls right over. A kicker hands off: lands square. Kicker + Leap at the lip with the handbrake and the stick: a full front flip, back flip or barrel roll, landing on its wheels; without the Leap, about half a turn (onto its roof). Over: Leap rights it in about 0.5 s; left, it rights itself after 3 s (probes) |
| Leap | hop: 1.1 m, 0.72 s in the air at any speed; onto a 1.5 m ledge at full speed. Fling off an 8 m tower hooked at full speed: up to 3 m high, 20–24 m on at about 20 m/s. Fling off a ground hook ahead: a 17 m surge along the ground (tests and probe) |
| A real DRAG-OON thrown up and harpooned | gives way by its mass (about 1.6 m/s), turns toward the pull (0.25 rad); the carriage is hauled 9 m to it |
| Eight chained ground grapples on the flat | top speed 12.7 m/s (engine 10.5). Before the winch's power limit and the overspeed scrub: 26 m/s |
| Drift | braking into a turn at speed: sliding, 18-25° between heading and travel, speed lost |
| Running into a Spellblade at full speed | 21 damage, thrown at 5 m/s, carriage slowed from 10.5 to 8.4; no second wound from staying against them; blocked, parried, Dash and ally cases (tests) |
| Bed | boarded ally 30 → 58-61 HP in 0.7 s, full in about 3 s |
| Spearer barrage on a standing Spellblade (carriage held still), flat 2.5 a thrust (to 2026-12-08) | 27 DPS at 1 m, 14.4 at 2 m, 9.4 at 3 m, 5.6 at 4 m, 3.8 at 5 m (90% of thrusts land at 1 m, 13% at 5 m) |
| The same with the 1.5–3.5 stroke (2026-12-08) | 17 DPS at 1 m, 15 at 2 m, 13 at 3 m, 8 at 4 m, 5 at 5 m (mean over 1–5 m 11.7, was 12.0); strafing at 5 m/s 15/15/11/7/4; under full Steel 1.5 a thrust everywhere (16/9/6/3/2, as before's 1.58) |
| Spearer barrage on a SO-FIST hull from 7.5 m | about 15 DPS (1400 hull) |
| Interception posture while thrown through the air | 6 of 6 Fireballs, carriage speed kept |
| Loose Infucision at an ally 15 m away | treated where they stood, not pulled, harpoon replaced |
| Grounded machines on the rope (a second of the winch's full pull) | Fight-and-Flight 2.3 m, Bi-Bye-llista 0.44 m, SO-FIST and DRAG-OON 0 m. Winding in and reversing away from a SO-FIST for 4 s: SO-FIST 0 m (was 0.9 m), the carriage hauled 8–9 m |
| Crosshair mark against the real shot | predicted and actual landing points match (test); in game the ring is drawn at the predicted point |
| Drawn carriage against the sim on the castle ramp | tether origin 0.06 m from the sim's muzzle, up the ramp and across it (the same as on the flat); drawn pitch and roll within 0.1° of the sim's 32° |
| Spearer barrage on an ally inside its area | no damage (test) |
| Rope round two pillars | wraps both, pulls along its first bend, unwraps once the ends are back in line (test) |
| Rope cut, harpoon destroyed, launcher out | 4 s, 6 s and 8 s; boarding still works while the harpoon is replaced (tests) |
| Tests | 45 Medescision tests (27 for this pass); full suite 3623 pass |

### Decisions and concerns

- **Shots carry the carriage's speed.** A harpoon fired sideways at 10.5 m/s must be led (it inherits the carriage's
  velocity). That is physically right and makes the slingshot a skill; the crosshair mark now shows where it will land.
- **Heavy machines on the ground give a little.** The carriage still hauls itself to SO-FIST, Bi-Bye and DRAG-OON,
  but each is dragged toward it as it comes: a few tens of centimetres for DRAG-OON, more for the lighter machines.
  Enough to feel, not enough to tow a siege engine.
- **Allied harm, for discussion.** The harpoon wounds allies (it cannot finish them on the default pace), and drag
  and slam under Don't Take It Out! can still kill one. The Spearer barrage never hurts allies, and collisions only
  push them. Those two harpoon cases are the open griefing questions.
- **Critically wounded patients.** At very low health the harpoon leaves an ally on 1 HP and they are hauled in under
  fire; the 30 HP/s bed then recovers them quickly. Boarding without the harpoon avoids the wound altogether.
- **Point-blank barrage.** 27.5 DPS at 1.5 m is close to a good swordsman; it falls off fast with range, and the
  carriage's own impact shoves people out of that range. Watch it in play.
- **Steps and floors.** The carriage climbs at most 0.65 m per wheel (as a stride does); a solid's top is not ground in
  Castleward, so it cannot drive along walls, only grapple onto floors.

### Controls (and what mobile and bots would need)

Every input is one of: drive axes, aim yaw and pitch, fire (press and hold), release (press; with Spearer, hold for
the posture), Skill (press; with Infucision prepared, rope on or off), board (press, beside the bed), Jump (leave the
bed, decline a line). The room takes them as the same commands from a keyboard, a touch layout or a bot, so mobile
needs only buttons for fire, release, Skill and board beside the drive stick and aim; a bot can issue the same
commands. Neither is built.

### Not done

- Slope firing was checked on the castle ramp only.
- The rope wraps round edges in the horizontal; it does not wrap over a wall top or under an overhang.
- Multiple carriages: the architecture allows several ropes per machine; only one carriage exists in the lab.
- Sound, mobile buttons, bot behaviour, final durability and balance.

## Kill feed lines (live since 13 December)

"Perry" and "Rowan" are placeholders: the game puts in the real names of the fallen and the operator. The simulation keeps a short trail of what the carriage did to each
knight (`shared/sim/medescisionDeath.mjs`), and a death carries only what that trail proves
(`death.medescision = { operatorId, facts }`). The feed's lines wait on those facts
(`client/game/killFeedLines.mjs`, the `med_*` conditions). Nothing about damage, movement or rescue was changed for
them. The trail expires within seconds and never outlives the life it belongs to.

| Line | Fact | Said when |
| --- | --- | --- |
| Perry doesn't know about iatrogenics. | `harmed` | His own team's carriage killed him: its harpoon, drag or slam |
| Perry has heeled. | `heeled` | Killed by the drag, a slam, the carriage or the abyss with the harpoon still in him |
| Perry healed incorrectly. | `botched` | Killed in the cradle after an interruption, or within 7 s of Supply running out or the carriage being wrecked |
| Perry requested to dismiss treatment early. | `dismissed` | Left the cradle (or declined the harpoon) at half health or less, and died within 7 s |
| You forgot to cure Perry, Rowan. | `uncured` | An enemy killed him in the cradle or on the rope while Rowan was operating |
| Unleash, Perry! | `flung` | The same deaths as the fling, below |
| That was quite the fling, Perry. | `flung` | Thrown by Discharge, or let go of at 7.5 m/s or more, and never landed |
| Perry knew what he was getting into. | `boarded` | Climbed in himself, and died in the cradle or as the carriage was wrecked |
| Perry deserves it, he cut the line. | `cutLine` | Tore the harpoon out, declined it or cut the rope himself, and that killed him. Never when someone else cut it |
| Rowan shot Perry...what happened to Perry? | `shotIndirect` | An enemy killed within 5 s of the shot by the fall or by the Burn the harpoon carried, not by its wound |
| Don't worry Perry, you will receive a message shortly. | none | Now and then, killed by Spearer of Bad News |
| I have bad news for you, Perry... | none | Now and then, killed by Spearer of Bad News |
| Wait, Perry, why does the medical vehicle have a weapon? It shouldn't defend itself! | `struck` | Hit the carriage, and was killed by it within 10 s |
| Perry got acupunctured without the recovery part. | none | An enemy killed by the harpoon |
| Perry received Medicull treatment. | none | Now and then, killed by Medescision in any way |
| Perry became a medicold case. | `frosted` | Killed by the operator within 5 s of a harpoon loaded with Frost |
| Would it kill you to let Perry win, Rowan!? | none | Not Medescision's alone: five falls in a row to the same knight, whatever did it |

The operator also says "Unleash!" (`unleash`) on deliberately letting go of, or throwing, anybody at speed. It names
nobody, because a recording cannot. It needs a recording.

Attribution changed in one case. An **enemy** who falls into the abyss on the line, or within 5 s of being let go at
speed, is now the operator's kill, as any other shove into the abyss is. It used to count as nobody's. An ally's fall
is still nobody's.

### What cannot happen yet

- A thrown or released knight takes no damage from hitting a wall or the ground, so "quite the fling" is only about
  the abyss (or being caught by the carriage on the way). Landing damage would be a balance change.
- An ally keeps at least 1 HP through the harpoon's own wound at the live treatment pace, so "iatrogenics" comes from
  the drag and slam of Don't Take It Out!, not from the shot.

## Tests

`server/tests/medescision.test.mjs` (18 tests) and `server/tests/medescision-physics.test.mjs` (27 tests):

- the lab builds it only in Practice; it drives and steers; the operator is held in the seat;
- an ally is speared (14 damage), wound in, laid in the cradle, given a 70-point session and set down;
- an enemy is held at the front, never loaded, and released with their momentum;
- a Dash rips out a plain harpoon but not an entrenched one;
- Don't Take It Out! pays out slack, drags for damage and expires;
- a world anchor pulls the carriage;
- severing loses the harpoon for the longer reload;
- Spearer of Bad News intercepts a volley until Charge runs out; thrusts damage and propel;
- Infucision extracts a Burn, carries it, bursts first and is spent; an ally receives the session;
- snapshot fields;
- Jump leaves the cradle only after 0.4 s, then the patient is protected from a second harpoon;
- an ally declines with a fresh Jump, even entrenched, keeping the wound; protected from thrusts; an enemy cannot;
- the hull: an enemy's real sword through the blade path, a spell's ray, no pause or winch stall, crew immunity, the wreck;
- the brisk pace; the V2.2 geometry and its pitch floor.

## Evidence

From `scripts/medescision-lab-capture.mjs` in the Practice Yard (headless Chrome, real game build):

- operator chase view, aiming at a wounded ally;
- the harpoon in flight and embedded, with its tether;
- the patient in the cradle and the operator seated, from the side, front, rear and above, with a standing
  Spellblade for scale, and from gameplay distance;
- Don't Take It Out! dragging an enemy (foe 100 → 86, harpoon embedded and entrenched, carriage reversing);
- Spearer of Bad News meeting an eight-Fireball volley (8 interceptions, Charge 100 → 41);
- a prepared Infucision carrying the Burn drawn out of a patient;
- two frames of each of the model's 17 authored clips.

See [medescision-model-review.md](medescision-model-review.md) for the model and animation assessment.

## In the game (7 December)

Medescision is now a prototype machine like DRAG-OON: the user asked for it to be selectable in the game as a
prototype, not in public matchmaking.

### Where it appears

| Place | How |
| --- | --- |
| Siege Blades | With the prototype toggle on (solo against bots, or a private room: "EXPERIMENTAL MACHINES: DRAG-OON, MEDESCISION"), the machine picker offers a fifth card, MEDESCISION [EXP] (key 5). A public room refuses it on the server |
| Armory | Siege Workshop → the prototype button walks DRAG-OON → MEDESCISION → back. Its own loadout: the three Skills (`loadout.medescisionSkill`, sent with the other siege selections), the carriage's built-in abilities, controls and story. The workshop stage shows the V2.2 model, game-light calibrated |
| Practice | MACHINE: MEDESCISION [EXPERIMENTAL] in the Practice machine list. Build seats you; Dismantle removes it |

### How it plays in a match

- **One carriage per operator.** A match's carriages live in `room.medescisions` (by id), apart from the fleet
  (`room.machines`) and the Practice one (`room.medescision`). They are stepped, hit, snapshotted (`medescisions`) and
  drawn (`MedescisionView`, one renderer each) beside the fleet.
- **The seat is the machine.** In Siege Blades the operator cannot leave the seat (T does nothing); wrecking the
  carriage eliminates them; the round's reset clears every carriage and its riders.
- **Bots never take it.** It has no bot driver. A bot whose choice lands on it falls back to the rotation.
- **Against machines.** In Siege Blades everyone is in a machine, so the cradle rarely has a patient. There the
  carriage fights with the harpoon (grapples, hauls), Don't Take It Out!'s drag and swing, and the Spearer barrage.
  It hauls lighter machines toward it and is hauled to heavier ones; its body now stops against their hulls (it used
  to pass into them when wound in).
- **Its weak point is the operator.** The operator sits high and exposed, and a SO-FIST's piston reaches enemy
  operators as it does any enemy in its sweep: in the footage run, one punch took the operator from 100 to 10 while
  the hull was untouched. That is the design as written; whether a siege operator should be shielded is open.
- **HUD.** The shared machine gauge shows MEDESCISION's hull and its LAUNCHER part; the on-foot ability tray is hidden
  as in any machine; a small plate at the bottom right shows the harpoon, the bed, Supply, Charge and the Skill (now
  on E, with LMB, RMB and Space tiles beside it: see [A regular machine](#a-regular-machine-10-december)).

### Player-facing copy

The Armory's text for the three Skills and five built-in abilities is in `client/menu/siegeArmoryView.mjs`
(`MEDESCISION_MACHINE`, and the `dontTakeItOut` / `spearerOfBadNews` / `infucision` entries). It names what a player
sees and feels, with no tuning percentages. Short lines on the cards; the detail behind the information buttons;
the infusion choices only inside Infucision's information panel.

### Done in the December pass

- **Pilot** (`shared/sim/medescisionPilot.mjs`): one driver for every server actor on a carriage, through the
  operator's own controls and commands. It rescues wounded allies on foot (Infucision from far off), harpoons enemy
  machines and winds in (against anything heavy the carriage is the one hauled), lets go close and works the flank with
  Spearer of Bad News, and keeps a harpoon's range from an enemy on foot, firing when the predicted flight meets them,
  then Don't Take It Out! and a drag. It aims from the launcher's pivot with lead and drop, steers round solids and
  away from drops (corner rays, a detour heading, committed manoeuvres, a shuffle when boxed in), and uses the bots'
  navigation when the straight line is walled off.
- **Dr. Mal Practice**: Practice's hostile Medescision operator (Hostile Siege Operators menu), on a carriage of his
  own in `room.medescisions`, so the player's lab carriage is untouched. Learner, Skilled and Formidable change only
  how he decides.
- **Siege Blades bots** take a carriage in their rotation when the prototypes are on, with Spearer of Bad News.
- **Weight**: a grounded machine grips (mass × 15) against a smoothed pull; the winch cannot shift a SO-FIST or a
  DRAG-OON on its wheels.
- **Crosshair**: the client sends what is under the crosshair (`siegeTarget`, the camera's own ray) and the server
  points the launcher at it from the pivot, drop allowed for (`medescisionAimAt`). The landing mark sits on the
  crosshair.
- **Touch**: a mounted scheme like the SO-FIST's and the Bi-Bye-llista's, down at the right: HARPOON (hold: wind in),
  LET GO (or THROW the patient), SKILL, and LEAVE in Practice. The readout plate moves above them on touch screens.
- **Seat**: the plank seat back is cut out at load and replaced with an iron cage, so the chase camera sees the knight
  (until the V3 model's own cage back).
- **Operator exposure**: a machine's blow that reaches the seated operator is taken mostly by the hull (85%); blades
  and spells still reach them.
- **Fleet machines** stop against the carriage's hull (`getFleetSolids` includes carriages).
- **Lab target buttons** pick open, level ground the launcher can see.

### Still not done

- The V3 remodel (`medescision-remodel-brief.md`).
- Touch on a real phone: the scheme is built and tested in the browser only.
- The pilot has no answer to being harpooned itself and no use of Steel.
- `scripts/medescision-gameplay-footage.mjs` records the footage (a Siege Blades match against a bot, then a Practice
  rescue) in headless Chrome with real key input; the aim is set toward the target, since headless Chrome has no
  pointer lock.


## Pilot pass (8 December)

The pilot (`medescisionPilot.mjs`, Dr. Mal Practice and every Medescision bot) was rewritten to fight with the whole
carriage through the player's own inputs. It gets no extra speed, damage, aim or knowledge. What it does:

- **Leads**: it aims at where the target will be when the harpoon arrives (three passes of time of flight, the
  carriage's own velocity counted, since the harpoon inherits it), and checks the shot against a ghost of them at that
  point. A sharp pilot holds fire while they Dash.
- **Drives**: it uses the handbrake to come round, rams when closing fast on a foe who is not facing it with a guard up
  (and not when they are), and escapes along a heading it commits to.
- **Uses the rope on the world**: it vaults onto ledges 0.7–3.2 m up where its target is (hooking the lip, winding in
  against the face, letting the sim's vault heave it over, giving up after 3 s and marking that anchor bad), and hauls
  itself on when slow and far.
- **Drops on purpose**: it goes down off a platform only onto ground its target is standing on, never into the abyss,
  and never after a target who is falling.
- **Handles the edge**: it predicts its arc 0.8 s ahead. Near an edge it turns away if a hard turn either way keeps it
  on the ground, stops winding, and brakes and lets go of the rope only when it can't turn away. With a side already
  hanging over, it steers that side back on (unless a rope to the ground is already hauling it there).
- **Holds a hooked Spellblade**: with Don't Take It Out!, it entrenches at once, drives off to drag them, angled so
  the swing carries them toward a wall or a drop. It lets go when they are flung toward one, before the prongs give,
  or when the rope is worn. It winds in only while they trail behind a fast carriage on a long rope, never to its own
  seat. With a plain harpoon it lets go when they Dash, and reels a Spearer target into the barrage's reach.
- **Spearer of Bad News**: it uses the barrage within reach, and the interception stance when a projectile is coming
  and nobody is close.
- **Difficulty is judgment**: Learner, Skilled and Formidable keep their reaction, lead and aim error, and add a
  `craft` level that gates the decisions (vaults, hauls, chosen drops, Dash reading, wall and drop swings).

### Measured (scripted, no human play)

`scripts/medescision-pilot-trial.mjs` runs whole matches on the real arenas against an ordinary Spellblade bot
(BotController, spellblade skill) or a scripted runner who flees and Dashes at a flying harpoon. Formidable, 75 s,
6–16 matches a setup:

| Setup | Old pilot | New pilot |
| --- | --- | --- |
| Castleward, runner (Don't Take It Out!) | 51 dpm, no handbrake, no vaults | 104–116 dpm, handbrake ~5 s a match, drags and slams |
| High Grounds, runner (Don't Take It Out!) | 79 dpm | 159–184 dpm |
| Castleward, Spellblade bot (Don't Take It Out!) | operator down at 10.5 s | 11.6 s (16 matches) |
| High Grounds, Spellblade bot (Don't Take It Out!) | 25.8 s | 15.8 s (16 matches; 6–75 s) |
| Castleward / High Grounds, Spellblade bot (Spearer) | n/a | 50–55 s / 74–75 s |
| Falls off High Grounds | the old pilot needed `guardBrink` to avoid them | 0 in the last 48 matches |

Two falls found on the way and fixed: winding a hooked runner along a cliff (the brakes alone were no match for the
rope), and a carriage parked with a side over the edge, tugged off by its own haul rope.

Learner skips the rope work and the handbrake (no world shots, 0 s handbrake); Skilled sits between them.

**Finding, not fixed (Skill scope):** against the strongest Spellblade bot, Don't Take It Out! has no answer up
close. A hooked Spellblade walks up the slack rope to the seat, and their Fireball, burn and sword reach the operator
whatever the carriage does. Backing away (5.5 m/s) is slower than their sprint (11 m/s). Running flat out so the rope
comes taut behind made no measurable difference over 16 matches. Spearer of Bad News keeps them off and survives 4–6
times as long.

Tests: `server/tests/medescision-pilot.test.mjs` (vault onto 1.5 and 2.5 m terraces, a drop onto ground and none
into the abyss, whole matches on High Grounds and Castleward with no falls).

## A regular machine (10 December)

The user asked for it to go into the game as it stands. DRAG-OON stays the only prototype.

| Place | Now |
| --- | --- |
| Siege Blades | The draft's fourth card, MEDESCISION (key 4), in every room. With the prototype toggle on, DRAG-OON is the fifth. The server accepts it anywhere (`validSiegeClassForState`), and bots take it in their rotation of four |
| Armory | Its own Workshop tab in place of the old "DRAG-OON · FUTURE CONCEPT" placeholder; the prototype button walks DRAG-OON only. The stage shows V3.2, the model the game draws. The Skills heading names the real key (E here, U for the others). A LEAP row joined the built-in abilities, and the controls copy names Shift, Space and E |
| Practice | MEDESCISION (no tag) in the machine list and the hostile list (Dr. Mal Practice); its classification is FIELD RESCUE CARRIAGE |
| Private rooms | The toggle reads EXPERIMENTAL MACHINE: DRAG-OON |

The draft picker lays four cards in one row, or two over two on a narrow, tall screen.

### The control tiles

On desktop, three tiles stand before the Skill tile, in key order, each with its bound key and an icon that follows
what the button does now (`client/ui/medescisionControlTiles.mjs`, read from the carriage's snapshot):

| Tile | States |
| --- | --- |
| LMB | HARPOON (READY, IN FLIGHT, reload seconds, launcher down) · WIND IN (HOLD, WINDING, STALLED) (AUTOMATIC with a Spellblade on the line) · BARRAGE with Spearer of Bad News out |
| RMB | LET GO (— when there is nothing to let go of) · DISCHARGE with a patient aboard · TETHER (ROPE ON/OFF) with a loaded Infucision harpoon |
| SPACE | LEAP (READY, seconds, AIRBORNE) · FLING when hooked onto something that holds · RIGHT IT when overturned |

The snapshot's harpoon carries `winding` so WIND IN lights only while Attack is held. Touch keeps its own buttons (no
new ones: the screen has enough) but takes the same words and icons from the same view: LET GO gained its own glyph
(a parted rope), BRAKE a locked wheel, and THROW became DISCHARGE to match the Armory.

Tests: `client/ui/medescisionUi.test.mjs` (the tiles, the picker card, the Armory entry), `server/tests/medescision-siege.test.mjs`
(a public room accepts it, not DRAG-OON).

## The Skills rework (13 December)

What changed is in the [current specification](#current-specification-13-december); this is why, and what was measured.

- **The Skill button is the whole of Spearer.** Guard no longer braces; it lets go, discharges or chooses the rope, as it
  does with the other Skills. Press and release are sent at once for this Skill only, and the server times them, so a
  brief press that becomes a hold never puts it away first. Changing Skill still works by holding the button and
  stepping, but only in the first 0.3 s of a press, only by arrow key or swipe (A and D go on steering), and never when
  Spearer was already out.
- **The area, not the stabs, does the damage** (the user's call). Damage a second used to fall from 18 at the muzzle to 3
  at full reach, because the spread thinned the hits. It is now 9 to 12 everywhere in the cone.
- **The prongs' expiry lets a Spellblade go** rather than returning to retrieval: seven seconds of being dragged and then
  wound in anyway would be no escape at all. On a machine it returns to an ordinary harpoon, which the other side can
  shake by load. Terrain cannot be wronged, so it has no limit.
- **Infucision's limit is Supply**, shared with the cradle. A count would have refused the five-element harpoon.

Comparison with the version before it (`scripts/medescision-pilot-trial.mjs`, formidable pilot, three arenas, five seeds
each): damage a minute against a Spellblade bot 294 to 331 with Don't Take It Out!, 293 to 275 with Spearer, 310 to 336
with Infucision; damage taken 241 to 193, 131 to 78, 153 to 151. Against one that runs: 132 to 140, 167 to 130, 197 to 191.
Interception over a minute of steady fireballs, the operator bringing it back whenever it can: one every 2 s, 63% stopped
(was 43%); one a second 47% (38%); two a second 28% (25%); four a second 19% (18%).

Tests: `server/tests/medescision-skills.test.mjs`, and the area in `medescision-physics.test.mjs`.
