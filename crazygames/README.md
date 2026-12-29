# The CrazyGames version

The same Stabborn, built for CrazyGames' rules. Nothing under `client/` or `shared/` changes for it, so the website and
itch.io versions stay as they are.

    node scripts/export-crazygames.mjs            # dist/crazygames/stabborn-crazygames.zip, ready to upload
    node scripts/export-crazygames.mjs --preview  # dist/crazygames-preview/, to try first

`FIRST_VISIT=duel`, `tutorial` or `menu` sets what a new player opens on. The default is a first duel against the Squire
with the controls on screen. When that duel ends, LEARN TO FIGHT offers the voiced tutorial beside playing on, and it is
the first choice for a player who lost. A returning player gets the menu.

What differs from the website:

- Solo only. Online rooms, seeking other players and Free-for-All need the multiplayer server, so they are left out. The
  game contacts nothing but CrazyGames.
- Renown, cloth, heralds and feats are kept in the player's browser (`BrowserWallet.mjs`). `platform.js` also copies them,
  with the rest of the player's record, to CrazyGames' data module, so a signed-in player finds them on another computer.
  **Tick "Progress Save" in the submission form**, or that copy is refused and the save stays in the one browser.
- Every battle fought to its end pays Renown (`renownPay.mjs`): 4 a minute, half as much again for a win, nothing for
  leaving early. The first three battles of a day pay double and the next three half as much again; after that the pay is
  the ordinary one, with no limit. A Rampage's waves pay less than on the website, so that it is not five times the pay
  of everything else. The end screen shows how close the next color is, and six more colors (`cosmetics.mjs`) follow the
  game's own five. The website and the server keep their own rules.
- No links to itch.io, Buy Me a Coffee or YouTube (their rule).
- Models travel gzipped (`platform.js` unpacks them): a new player downloads about 12 to 14 MB before the first duel.
- `platform.js` tells the CrazyGames SDK when play starts and stops, and follows the site's mute.
- Nothing is smaller than 11 px in their smallest frame (800 x 450).
- A computer with 4 GB of memory starts on Smooth graphics, one with four cores on Balanced.

`node --test crazygames/save.test.mjs` checks the save. `scripts/check-crazygames.mjs` plays the build in Chrome, and `.github/workflows/crazygames.yml` runs it on each push that
touches these files. `scripts/render-crazygames-covers.mjs` takes the cover pictures set out in `covers.json`; the title
is added afterwards, and the finished covers are in `covers/`.
