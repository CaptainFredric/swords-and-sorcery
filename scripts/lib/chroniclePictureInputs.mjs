// Only needed by the renderer and tests. Keep Node and the source reads out of the game.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { CHRONICLE_ENTRIES, CHRONICLE_SHEET } from '../../client/menu/chronicles.mjs';
import { MODE_HERALDRY } from '../../client/menu/modeHeraldry.mjs';
import { EDGE_FINDS } from '../../shared/src/edgeFinds.mjs';

// Check what was drawn separately from the encoded pixels. Captions and lore beside a model
// can change without a render, but titles printed on covers are part of the artwork.
export function chroniclePictureInputs() {
  const entries = CHRONICLE_ENTRIES.map(({ id, shows }) => {
    const find = EDGE_FINDS[id];
    if (find) return [id, shows, find.form, find.kind, find.form === 'book' ? find.title : null];
    if (shows === 'mode') return [id, shows, MODE_HERALDRY[id.slice('mode:'.length)].emblem];
    return [id, shows];
  });
  const hash = createHash('sha256').update(JSON.stringify([CHRONICLE_SHEET, entries]));
  for (const file of [
    './chronicleObjects.browser.mjs',
    '../../client/menu/chronicleStand.mjs',
    '../../client/menu/modeStandard.mjs',
    '../../client/menu/placeModel.mjs',
    '../../client/menu/tentExhibit.mjs',
    '../../client/worlds/renownerFigure.mjs',
    '../../client/worlds/edgeFindModels.mjs',
  ]) {
    hash.update(readFileSync(new URL(file, import.meta.url), 'utf8').replaceAll('\r\n', '\n'));
  }
  return hash.digest('hex').slice(0, 16);
}
