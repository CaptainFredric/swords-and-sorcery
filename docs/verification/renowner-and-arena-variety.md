# Renowner and arena integration

The Rightful Renowner is Argon's sculpture (`assets/source/rightful-renowner`), cut into rigid pieces at his real joints by `tools/renowner/cut_renowner.py` and hung on a code-built rig (`client/worlds/renownerFigure.mjs`). The source file came already split, along ragged lines with nothing behind them, so his gauntlets and blade came apart when he moved. The script joins it into the one closed surface it started as, cuts it again at the waist, neck, shoulders, elbows and wrists, closes each cut, and writes `rightful-renowner.glb` (1.6 MB; the source is 6.3 MB). What a statue never needed is built in code: longer arms, the works in his joints, a grip for two hands, and a blade that is the same on both sides.

An all-code figure stood in for him for one day. It moved well and had no presence. Keep the sculpture.

There is one sword of one length. `shared/worlds/renownerGeometry.mjs` keys each attack as stances of the grip, and both the host's contact and the drawn blade read the same stances, so the sword hits where it is seen. The arms reach the grip by solving shoulder and elbow; `RenownerModel.overreach` says how far short they fall, and the tests hold it at nothing.

Restless Day has three attacks: a cut from overhead to the stone, one sweep most of the way round (the next comes back from the other side), and three coins from the slot in the plinth.

In Rampage to Renown it judges each cleared wave. The scenes are scripts of beats in `shared/sim/renownerJudgments.mjs`; the host plays them and says when one kills, and `client/worlds/judgmentStage.mjs` stages the beat it is on. Scenes share their opening beats, and a snapshot holds the verdict, the reward and the scene's name back until the beat that shows them.

`node scripts/film-judgments.mjs all` films every scene to `output/judgments`. The Court and Restless Day browser acceptance scripts exercise actual verdicts, settlement and siege state.

## Arena eligibility

Castleward and the Ruined Keep remain in their original modes. The Court of Merit adds a compact arena with a central approach and flank lanes around the columns. Blackbell Foundry uses the Chain Yard's neutral spawns with the center lane, elevated gantry and lower trench. These two maps enter Bot Duel, matchmade Duel rotation, private and public Free for All, and Practice. Their normal matches have no active trial or capture objectives.

High Grounds is available in Practice, Shared Practice and Inspection with local starts at the Crown Span. Repositioning targets the Crown Span, Western Canopy, Lower Root Shelf and Azure Siege Road through supported, unoccupied positions. Dummies can be summoned again near the selected area. Wheels and deployment still use ordinary clearance checks, so use the Crown Span or Siege Road for builds. High Grounds stays in its existing competitive team mode and remains outside ordinary Duel rotation. Outerworks stays a Breakthrough map because its long staged approach and asymmetric team positions lack a vetted neutral subarea. Restless Day and Edge of Victory retain their own world rules.

## Oubloodlet integration gate

Oubloodlet remains a proposed world. To register it, supply the art and a shared authoritative collision world with explicit floor heights, ramps or stairs, bridge solids and an abyss plane beneath the lowest recoverable ledges. Author Upper Ward galleries, Middle Ward crossings and Lower Ward passages with two traversable routes between each significant level. Provide neutral spawn sets, safe respawn sites, and navigation links validated in both directions at runtime movement limits. Test displacement onto recoverable lower shelves separately from lethal descent into the bottom pit. Any moving hoist or breakable crossing needs server owned collision and updated navigation before it can be part of a required route. Evaluate Duel and Bot Duel first. Free for All requires a wider spawn and recovery audit. This branch registers no Oubloodlet map.
