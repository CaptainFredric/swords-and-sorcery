#!/usr/bin/env node
// node scripts/render-chronicle-objects.mjs
// The small pictures on the Chronicles' shelves (client/menu/ChroniclesPage.mjs), taken of the objects themselves by
// scripts/lib/chronicleObjects.browser.mjs in a page of the game: client/assets/menu-commands/chronicle-objects.webp.
// Run it again when an object is added to client/menu/chronicles.mjs, or one of them is redrawn.
import { execFileSync } from 'node:child_process';
import { copyFile, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openGame } from './lib/browserGame.mjs';

const n = process.pid % 80, folder = await mkdtemp(join(tmpdir(), 'ss-chronicles-'));
const source = await readFile(new URL('./lib/chronicleObjects.browser.mjs', import.meta.url), 'utf8');
const game = await openGame({ name: 'chronicles', serverPort: 3500 + n, debugPort: 9700 + n });
try {
  const { picture, missing } = await game.evaluate(`(async () => {
    const source = ${JSON.stringify(source)}.replace(/from '\\/client/g, "from '" + location.origin + '/client');
    return (await import(URL.createObjectURL(new Blob([source], { type: 'text/javascript' })))).paint();
  })()`);
  if (missing.length) throw new Error(`not drawn: ${missing.join(', ')}`);
  const png = join(folder, 'sheet.png'), out = new URL('../client/assets/menu-commands/chronicle-objects.webp', import.meta.url).pathname;
  await writeFile(png, Buffer.from(picture, 'base64'));
  execFileSync('cwebp', ['-quiet', '-q', '82', '-alpha_q', '90', '-m', '6', png, '-o', out]);
  if (process.env.KEEP_PNG) await copyFile(png, join(process.env.KEEP_PNG, 'chronicle-objects.png'));
  console.log('chronicle-objects', (await readFile(out)).length);
} finally {
  await game.close();
  await rm(folder, { recursive: true, force: true });
}
