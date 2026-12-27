#!/usr/bin/env node
// node scripts/render-chronicle-objects.mjs
// The small pictures on the Chronicles' shelves (client/menu/ChroniclesPage.mjs), taken of the objects themselves by
// scripts/lib/chronicleObjects.browser.mjs in a page of the game: client/assets/menu-commands/chronicle-objects.webp,
// and beside them the record of which is which, client/menu/chronicleSheet.mjs. Run it again when an object is added to client/menu/chronicles.mjs, or one of them is redrawn.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFile, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chroniclePictureInputs } from './lib/chroniclePictureInputs.mjs';
import { openGame } from './lib/browserGame.mjs';

const inputs = chroniclePictureInputs();
const n = process.pid % 80, folder = await mkdtemp(join(tmpdir(), 'ss-chronicles-'));
const source = await readFile(new URL('./lib/chronicleObjects.browser.mjs', import.meta.url), 'utf8');
const game = await openGame({ name: 'chronicles', serverPort: 3500 + n, debugPort: 9700 + n });
try {
  const { picture, missing, pictured } = await game.evaluate(`(async () => {
    const source = ${JSON.stringify(source)}.replace(/from '\\/client/g, "from '" + location.origin + '/client');
    return (await import(URL.createObjectURL(new Blob([source], { type: 'text/javascript' })))).paint();
  })()`);
  if (missing.length) throw new Error(`not drawn: ${missing.join(', ')}`);
  const png = join(folder, 'sheet.png'), out = new URL('../client/assets/menu-commands/chronicle-objects.webp', import.meta.url).pathname;
  await writeFile(png, Buffer.from(picture, 'base64'));
  execFileSync('cwebp', ['-quiet', '-q', '82', '-alpha_q', '90', '-m', '6', png, '-o', out]);
  await writeFile(new URL('../client/menu/chronicleSheet.mjs', import.meta.url), `// Written by scripts/render-chronicle-objects.mjs: do not edit. Whose picture is where on
// client/assets/menu-commands/chronicle-objects.webp, row by row, and the picture this is the record of.
export const PICTURE_INPUTS = '${inputs}';
export const PICTURE = '${createHash('sha256').update(await readFile(out)).digest('hex').slice(0, 16)}';
export const PICTURED = Object.freeze([
${pictured.map((id) => `  '${id}',`).join('\n')}
]);
`);
  if (process.env.KEEP_PNG) await copyFile(png, join(process.env.KEEP_PNG, 'chronicle-objects.png'));
  console.log('chronicle-objects', (await readFile(out)).length);
} finally {
  await game.close();
  await rm(folder, { recursive: true, force: true });
}
