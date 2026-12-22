# Stabborn — official title change

Decision: December 16, 2026. The title is Stabborn (S-T-A-B-B-O-R-N), combining stab, stubborn and possibly stab-born. This is a public title change, not a world or gameplay redesign. Trademark clearance has not been established.

## Keep stable

- Castleward remains the named arena and fictional institution/place: its yard, hall, engineers, Herald, gate, Castleward Longsword and Castleward Crimson are not alternate game titles. Preserve Grimoirelee, Castle Chronicles and all established mechanics and proper names.
- The Spellblade's recorded "I am the master... of SWORDS & SORCERY!!!" is an in-world boast, not a title card. Preserve the recording, subtitle and music timing.
- Keep world IDs, storage keys, network messages, package identifiers, URLs, Render service, itch slug, Butler channel, artifact names, paths and historical records. No migration needed for a display-only change.
- Keep the existing heraldic icon and portrait assets. The runtime title is live text in the existing inscription typeface; the cover HTML is a source template, not a regenerated raster asset.

## Release gates

- Run npm run verify on a full checkout and confirm the PR checks. Exercise menu, loading, tutorial opening and ending, credits, field reference, arena labels, lobby, duel and matchmaking, landscape mobile at 844x390 and 568x320 and portrait rotation. Verify an existing installed PWA, existing saved loadout/settings/Renown and a two-client multiplayer join/reconnect against the unchanged service. No runtime test or physical-device test was executed by the rebrand author.
- Search the whole branch with git grep -inE 'castle[[:space:]]*ward|swords[[:space:]]*(&|&amp;|and)[[:space:]]*sorcery' and inspect split title markup, binary images/video, audio and external listings separately. GitHub's indexed search is default-branch-only and capped; the author inspected and re-fetched the primary player-facing files, not every tracked file.
- Regenerate current promotional header/cover/trailer from appropriate existing sources: replace the old title lettering only, preserve crest, character, composition and palette. Retain dated media, provenance manifests and historical prompts unchanged; add new files and record actual hashes/provenance. The previous artwork is not a new Stabborn image.
- External itch.io title, draft devlog, creator/support pages, metadata previews and any published assets must be checked and updated separately; keep slugs and links unchanged. No external publication has been performed.
- The legacy about page still describes the early base build; rebrand applied without rewriting its gameplay claims. Treat broader copy modernization as separate work.

