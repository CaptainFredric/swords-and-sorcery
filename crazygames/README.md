# The CrazyGames version

The same Stabborn, built for CrazyGames' rules. Nothing under `client/` or `shared/` changes for it, so the website and
itch.io versions stay as they are.

    node scripts/export-crazygames.mjs            # dist/crazygames/stabborn-crazygames.zip, ready to upload
    node scripts/export-crazygames.mjs --preview  # dist/crazygames-preview/, to try first

`FIRST_VISIT=duel`, `tutorial` or `menu` sets what a new player opens on. The default is a first duel against the Squire
with the controls on screen. A returning player gets the menu.

What differs from the website:

- Solo only. Online rooms, seeking other players, Free-for-All, Renown and cloth unlocks need the multiplayer server, so
  they are left out. The game contacts nothing but CrazyGames.
- No links to itch.io, Buy Me a Coffee or YouTube (their rule).
- Models travel gzipped (`platform.js` unpacks them): a new player downloads about 12 to 14 MB before the first duel.
- `platform.js` tells the CrazyGames SDK when play starts and stops, and follows the site's mute.
- Nothing is smaller than 11 px in their smallest frame (800 x 450).
- A computer with 4 GB of memory starts on Smooth graphics, one with four cores on Balanced.

`scripts/check-crazygames.mjs` plays the build in Chrome, and `.github/workflows/crazygames.yml` runs it on each push that
touches these files. `scripts/render-crazygames-covers.mjs` takes the cover pictures set out in `covers.json`; the title
is added afterwards, and the finished covers are in `covers/`.
