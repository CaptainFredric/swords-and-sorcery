# Standby / Travel Tent — Design & Mechanics Spec

**Status:** Design concept (no standalone `.glb` / `.blend` asset found in the repo or locally; not yet implemented in simulation).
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
3. **Exit Choreography:**
   - Spellblade B walks straight forward out of the destination tent's `EXIT` doorway with matching momentum/heading relative to the exit flap, keeping the player in uninterrupted control as soon as they clear the flap.
   - Outside observers at the destination simply see a Spellblade stride out of the `EXIT` tent as if they had been waiting inside.
4. **Multiplayer, Bots & Edge Cases:**
   - **Per-player transition lock / cooldown** so a player cannot re-trigger the exit tent immediately on emergence (or bounce infinitely between paired tents).
   - **One-way vs. paired:** Confirm whether each destination tent is strictly `EXIT`-only (as implied by the single `EXIT` placard) or can accept a return entry.
   - **Occupied tent:** Queue or briefly stagger simultaneous exits so two emerging Spellblades don't spawn inside each other.
   - **Projectiles & attacks:** Tent walls block exterior sightlines/projectiles around the interior swap pocket; decide whether players inside the brief transition beat are briefly untargetable or follow ordinary collision.
   - **Camera parity:** Works cleanly in both first-person and third-person views (no clipping through tent canvas during the interior handoff).
   - **Bot awareness:** Add tent entrance/exit links to nav metadata only if bots should intentionally use the tents; otherwise keep bots routing around them.

## Optional Flavor / Future Polish Ideas

- A muffled tent-flap rustle and quiet bootsteps during the dark beat (zero teleport whoosh or magic chime).
- In rare/future moments, Spellblade A's subtle lingering presence (e.g., sitting/waiting inside, or faint muffled grumble) — played deadpan, never explaining the joke.
- A tiny **Waitlist / Standby** clipboard or cot prop inside the dark tent just barely visible as you enter.
- A deadpan narrator/subtitle variant only if recorded by the creator later (no invented placeholder lines).

## Related Existing Assets in the Repo

- **Procedural camp tent (`tent`):** `shared/worlds/props.mjs` (`3.4 × 3.4 × 2.6 m` solid box) rendered via `pavilion()` in `client/worlds/kit/worldProps.mjs`. Good for army camp dressing, **not** the walkable Standby / Travel Tent.
- **Procedural archery target (`target`):** `shared/worlds/props.mjs` (`1.2 × 0.6 × 1.6 m` straw target) rendered via `archeryTarget()`.
- **Functional Practice Yard dummy / St. Perry the Prodigious:** Existing bot-driven combat dummy in `shared/sim/practice.mjs`. The planned physical timber-and-straw **training dummy** `.glb` prop (roadmap #7) has **not** yet been delivered or added to the repo.
