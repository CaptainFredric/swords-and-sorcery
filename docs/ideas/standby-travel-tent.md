# Standby / Travel Tent — Design & Mechanics Spec

**Status:** In Castleward and playable in Practice, built from the facet kit (no `.glb` / `.blend`). See the roadmap entry for what is checked. The mechanics below include ideas not taken up yet.
**Related roadmap entry:** [Castleward 3D asset roadmap](../art/castleward-3d-asset-roadmap.md) ("Finish first — Standby / Travel Tent").

## Core Gag & Identity

Mechanically, the pair of tents behaves like a one-way or paired **portal / travel link**. Narratively, there is **no teleportation magic whatsoever**.

When a Spellblade walks into the **entry tent**, they simply vanish into its dark interior. Coincidentally, a **completely different Spellblade** walks out of the **destination tent** at the same time — and the player's camera/control seamlessly switches to that second Spellblade. By sheer coincidence, that second Spellblade happens to be carrying **all of the exact same items, weapons, spells, loadout, and state** as the first, giving a complete semblance of continuity.

The joke is played completely straight: no purple swirling portals, no arcane flash, no explanation text telling the player they switched people. It is just two mundane military tents and an absurd coincidence.

## Asset & Signage Specification

Consolidated from [README.md](../../README.md), [castleward-3d-asset-roadmap.md](../art/castleward-3d-asset-roadmap.md), and creator handoff notes:

- **Form:** Modest, mundane **beige wedge-shaped military tent** (distinct from the larger team-colored procedural `pavilion` camp tents in `shared/worlds/props.mjs`).
- **Interior:** Real, usable doorway leading into a **dark interior** deep enough to cleanly conceal the handoff/control swap.
- **Scale & clearance:** Full Spellblade doorway clearance (minimum ~2.1 m vertical, ~1.4 m horizontal) with matching interior/exterior collision so the player physically walks inside rather than colliding against a flat front wall.
- **Entry tent signage:**
  - Header sign: **`STANDBY, SPELLBLADE`**
  - Doorway placard: small **`ENTER`** sign
- **Destination / exit tent signage:**
  - Same practical beige wedge tent design.
  - Doorway placard: small **`EXIT`** sign **only** on the actual usable doorway.
  - **Rejected wording:** Never use **`STANDOUT, SPELLBLADE`** (expressly rejected).
- **Avoid confusion:** Distinct from the larger Reinforcement / Field Tent (item #11 on the 3D asset roadmap).

## Proposed Simulation & Control-Handoff Mechanics

1. **Trigger (Entry):**
   - Entering the entry tent's dark interior trigger volume (beyond the doorway plane, obscured from outside sightlines) initiates the transition.
   - Outside observers see Spellblade A walk through the `ENTER` flap and disappear into the dark tent.
2. **Authoritative Transition (No Portal VFX):**
   - Preserve continuity of player-owned gameplay state on the emerging Spellblade B so the swap functions mechanically like a portal:
     - HP, Guard Stamina, Prowess, cooldowns, active buffs/afflictions (including whether a **Left Unspeared** harpoon / tether behavior should sever on tent swap — decide explicitly during implementation), equipped sword/spells/loadout, held objective/carry rules, team, and kills/score.
   - Optionally treat the emerging Spellblade as a fresh actor identity on the world layer (so any persistent world attachments like stuck arrows or footprints stay with A inside the tent, while the player's camera, input, and HUD cleanly transfer to B).
   - Brief **dark interior beat** (~0.15–0.35 s, or immediate cross-cut inside the dark flap) hides any camera snap so it feels completely natural.
3. **Exit Choreography & Camera Fly-Over:**
   - No portal flash or black-screen magic cut: after Spellblade A disappears inside `ENTER`, the camera can **rapidly fly across the map** straight to the destination `EXIT` tent (replacing or complementing the brief `0.22 s` interior beat in the initial prototype).
   - Spellblade B walks straight forward out of the destination tent's `EXIT` doorway with matching momentum/heading relative to the exit flap, keeping the player in uninterrupted control as soon as they clear the flap.
   - Outside observers at the destination simply see a Spellblade stride out of the `EXIT` tent as if they had been waiting inside.
   - Calling the destination tent's sole usable flap `EXIT` playfully misleads the player while remaining literally true.
4. **Multiplayer, Bots & Edge Cases:**
   - **Per-player transition lock / cooldown** so a player cannot re-trigger the exit tent immediately on emergence (or bounce infinitely between paired tents).
   - **One-way vs. paired:** Confirm whether each destination tent is strictly `EXIT`-only (as implied by the single `EXIT` placard) or can accept a return entry.
   - **Occupied tent:** Queue or briefly stagger simultaneous exits so two emerging Spellblades don't spawn inside each other.
   - **Projectiles & attacks:** Tent walls block exterior sightlines/projectiles around the interior swap pocket; decide whether players inside the brief transition beat are briefly untargetable or follow ordinary collision.
   - **Camera parity:** Works cleanly in both first-person and third-person views (no clipping through tent canvas during the interior handoff).
   - **Bot awareness:** Add tent entrance/exit links to nav metadata only if bots should intentionally use the tents; otherwise keep bots routing around them.

## Optional Flavor / Future Polish Ideas

- A muffled tent-flap rustle and quiet bootsteps during the transition (zero teleport whoosh or magic chime).
- **Spectator reveal:** Spellblade A occasionally exits the departure tent a few seconds later, stretches, and wanders off in the background.
- A tiny **Waitlist / Standby** clipboard or cot prop inside the dark tent just barely visible as you enter.
- A deadpan narrator/subtitle variant only if recorded by the creator later (no invented placeholder lines).

## Related Models & ChatGPT Thread Findings ("Improve Medescision Design")

Recovered from the signed-in ChatGPT thread:
- **Standby Tent source reference:** A **20,000-triangle** tent model generated in October (Oct 17) was referenced in the thread, though not attached there. Signage should be added separately in Blender/game so one tent mesh serves both `STANDBY, SPELLBLADE` / `ENTER` and `EXIT`.
- **Three attached Rodin GLB reconstructions** (unrigged single meshes with `2048×2048` PBR textures, in attached ZIPs `c922ddd7-f760-44b3-a882-9b02a79454b0.zip`, `0c53f722-0bd6-4e13-a5d0-6f0d039aab4a.zip`, `e0105bde-d3de-48b1-aad8-b0dd1aa5fe35.zip`):
  1. **Mechanical Sparring Apparatus** (training dummy) — `30,000` triangles, `13.82 MB` PBR. Freestanding wooden central post, padded burgundy torso target, iron helm cap, two symmetrical articulated padded arms with pin joints, circular iron-bound rotating socket, four-foot braced stand (no weapons, shield, or lettering). Planned for deterministic sweeps/strikes/parry reactions, *Rigid Riposte* practice, and *Prowess*/*Guard*/damage measurement.
  2. **Arcane Engineering Forge** — `20,000` triangles, `10.39 MB` PBR (separate unassigned emissive texture; frontage along Z).
  3. **Equipment Requisition Station** — `20,000` triangles, `11.33 MB` PBR (static asset; shallow sockets, unseparated chest lids).
- **Additional generated 2×2 sheet:** **Movable siege mantlet** (prompted at the end of the thread).

## Related Existing Assets in the Repo

- **Procedural camp tent (`tent`):** `shared/worlds/props.mjs` (`3.4 × 3.4 × 2.6 m` solid box) rendered via `pavilion()` in `client/worlds/kit/worldProps.mjs`. Good for army camp dressing, **not** the walkable Standby / Travel Tent.
- **Procedural archery target (`target`):** `shared/worlds/props.mjs` (`1.2 × 0.6 × 1.6 m` straw target) rendered via `archeryTarget()`.
- **Functional Practice Yard dummy / St. Perry the Prodigious:** Existing bot-driven combat dummy in `shared/sim/practice.mjs`. The planned physical timber-and-straw **training dummy** `.glb` prop (roadmap #7) has **not** yet been delivered or added to the repo.
