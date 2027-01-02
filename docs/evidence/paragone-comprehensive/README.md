# Paragone combat and camera review

Based on main through #745. This pass keeps the overhead transformation, bell, voice work, hymn, mobile sprint channel, Practice repeat options, and third-person default. The extended spell takes the place of the Exemplified fireball. The Attack companion and the Riposte pursuit are retired.

## Practice Yard footage

| Capture | What to watch |
| --- | --- |
| [Projected sword](spell.mp4) · [quarter-turn](lift.jpg) | The caster stays behind the sword shoulder from the draw through the upward cut, even when the entire opposing team gets hit. Watch the diagonals alternate through the growing column. The two twisting strands draw onto the edges of the blade, the tip glints, then the opponent lifts as steel rings over the boom. |
| [Struck opponent](opponent.jpg) | Follow a first-person target into the opponent replay and back to their own hands. Captured before the blade and camera revision. |
| [Spin finish](spin.jpg) · [paired cuts](fourth.mp4) | The loose, shoulders-up finish before the ghost separates. The two blades cover opposing sectors on three evenly spaced beats. |
| [Dash](dash.jpg) | Follow the knight from behind through the other scenery. The castle is already ahead when he brakes. |
| [Realm](sprint.jpg) | The front cut, translucent steps, incision, and split revealing the Yard. |
| [Jump](jump.jpg) | The ground recedes and the wake follows the knight up. |
| [Plunge](plunge.jpg) | Look up from the ground, follow the flare down and check the return behind the smoke. |
| [Guard](guard.jpg) | The camera rises over the grounded knight. The inner ring moves with the defender. |
| [Armed touch layout](touch.jpg) | The second sprint channel, Plunge, and action costs. Taken before the last change from a fire icon to a sword on BLADE. |

These are inspection-mode renders in Castleward using the real game, a local simulation and software WebGL. The videos play at simulation speed. Frames were sampled with the Yard clock stepped and held between samples. They do not measure live frame rate. The clips use separately rendered game effects on the action timeline, without the hymn, voice or match mix. The strips are chronological samples at unequal intervals. The world captures include the letterbox drawn from the runtime's cinema state. Only the touch screenshot includes the browser HUD. Some captures predate final polish to the hand, return slash and HUD.

## Combat decisions

| Action | Server rule |
| --- | --- |
| Ordinary combo | Keep the 4.4 m thrust and 2.8 m circular reach, with the enlarged Technique track calibrated to that circle. First contact refreshes Dash, second refreshes Spell, third refreshes Technique. Multiple targets cannot pay one swing twice. The elemental wave and its trail use the carried element's colour. |
| Reunion | The three opposed pairs are spaced 247.5 ms apart. The ghost never chooses a target. Only the returning thrust earns duration in place of Dash. First credit is 1.32 s, multiplied by 0.8 each repetition. Kill credit and reunion credit share the 5.28 s ceiling. The internal balance retains fractions, the audible end moves by whole 2.64 s phrases, and the finale stays locked. |
| Exemplified Attack | One four-second memory per caster, held at the strike location. Test entering bodies against the saved world-space blade intervals. A stationary occupant cannot trigger a replay. The first new entry or re-entry triggers one replay for 14 against everyone then in the saved path, subject to guard and line of sight. |
| Rigid Riposte | After the brief set, a 1.6 s brace intercepts one eligible hit. A sword, punch or gauntlet can recoil the attacker. Fireball, Frostfire and Conduct do not stagger a distant caster. No automatic dash. Siege and ultimate damage bypass this protection. |
| Cutting Corners | 0.12 s to release. Two additional fixed-area cuts for 4 each. The next ordinary chain within 3 s starts on the spin with +3 damage. One Technique refresh per phrase prevents rapid resets. Ordinary Paragone Whirl uses 56% of the old turn duration. |
| Sword Throw | Full draw enables the impale and retrieval. The return uses small movement checks and drops a passenger at a wall, abrupt height change, loss of eligibility or expiry of the transformation. |
| Dash | Up to 0.75 s of server-timed charge for 2.8–4.5 times normal carry. Charge extends the travel shot by at most 0.14 s. The scenery loop is local. Collision and damage use the actual path. |
| Realm | Deal 8 on entry and 18 on exit with one hit per target across the return and trail. Aim controls slope up to 0.75 with a 12 m rise cap. Travel consumes 35 stamina/s. Attack, a short right-side tap, releasing Sprint or exhaustion starts the exit. A look drag keeps travelling. |
| Jump and Plunge | A delayed 4 m wake lifts nearby enemies. Plunge scales from 23 core damage and 5.5 m radius toward 31 and 7.3 m with diminishing returns. |
| Guard and Plunge emblem | Active Guard deals 4 every half second. Intercepting a qualifying strike or projectile within the moving 2.4 m cover costs 18 stamina. Exhaustion ends protection without the closing push. Both moves leave a six-second, non-damaging sword zone affecting the caster too. Overlaps form a union. Walking, jumping, guarding and ordinary swordplay remain available. Existing transformations continue. |

## Projected sword

The opening lasts 0.72 s. The corridor extends from 12 to 28 m after projection, with steering limited to 1.25 rad/s, limited movement and airborne drift. The attack has 18 cuts at 450 BPM, each dealing 1.5 damage or draining 2.5 guard stamina on a block. Standing in all 18 takes 27 HP before the lift. Distant targets are hit only once the blade reaches them. At 3.12 s the aim locks. The translucent blade turns from the locked aim to vertical (90° from level) over 3.29–3.39 s, deals 26 once and costs a blocking defender 18 stamina. The simulation tests the angles between ticks. A quarter-second camera shake decays over the impact. Reduced motion disables it. The cast frees at 3.81 s and costs 4 s of hymn balance subject to the finale rules.

The caster always keeps a rear view. The exceptional 1.08 s replay for struck opponents requires actual final hits on every other active combatant. An untouched ally, protected opponent or blocked hit prevents it. Spectators and already defeated or disconnected players do not count. The camera is a short presentation of confirmed contact. It uses scaled spectral copies of the victims on the blade and follows the real airborne knight. It never relocates a target for the shot or inflicts a second hit. Reduced motion bypasses the orbit.

## Review limits

- The opponent replay begins after hit confirmation. The blade briefly reprises the lift while the affected bodies are already launched in the simulation. The copies take the hit pose and tumble. They do not run around or provide an escape window.
- The HUD mask is timed to the sword choreography. It does not trace individual blade pixels. The smaller elemental spell and the crescent remain separate gameplay objects.
- Judge the force and legibility of the opening projection, the sense of scale on the sword, the final hand alignment, the overlapping colours in the palace, and the music balance in live play. Low ceilings, latency, crowded teams and hardware touch performance need human playtesting.

- The videos show the caster in third person. The last thrust partly overlaps the knight from behind. The opponent strip shows first-person recovery. Uninvolved-player exclusion was checked in simulation only. The touch screenshot uses emulation.

## Verification

The single full `npm run verify` attempt passed 4,824 of 4,827 tests. The armed Spell control still expected FLAME in a touch test. That assertion and the control icon now match BLADE. Two camera assertions were fixed upstream in 7a68e38f. After rebasing, all 352 focused tests including the three previously failing files passed, and the browser import check passed. Separate runs of the HTML5 suite (22 passed) and smoke check passed. The entire suite has not been rerun on the rebased commit.

The 450 BPM revision passed 72 focused tests and the browser import check. The spell clip samples all 18 beats and the upward cut at 30 Hz. Startup and recovery use fewer samples. Its audio is the isolated Spell sound sequence.
