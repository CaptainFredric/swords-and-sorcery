#!/usr/bin/env node
// node scripts/render-menu-panoramas.mjs [duel practice open private settings]
// The scenes on the front door's buttons (client/menu-commands.css), built from the game's own kit and knights by
// scripts/lib/menuPanoramas.browser.mjs in a page of the game, and written as webp to client/assets/menu-commands/.
import { execFileSync } from 'node:child_process';
import { copyFile, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openGame } from './lib/browserGame.mjs';

const only = process.argv.slice(2), n = process.pid % 80, folder = await mkdtemp(join(tmpdir(), 'ss-panoramas-'));
const source = await readFile(new URL('./lib/menuPanoramas.browser.mjs', import.meta.url), 'utf8');
const game = await openGame({ name: 'panoramas', serverPort: 3500 + n, debugPort: 9700 + n });
try {
  const painted = await game.evaluate(`(async () => {
    const source = ${JSON.stringify(source)}.replace(/from '\\/client/g, "from '" + location.origin + '/client');
    const url = URL.createObjectURL(new Blob([source], { type: 'text/javascript' }));
    return (await import(url)).paintAll(${only.length ? JSON.stringify(only) : 'null'});
  })()`);
  for (const [name, picture] of Object.entries(painted)) {
    const png = join(folder, `${name}.png`), out = new URL(`../client/assets/menu-commands/${name}.webp`, import.meta.url).pathname;
    await writeFile(png, Buffer.from(picture, 'base64'));
    execFileSync('cwebp', ['-quiet', '-q', '80', '-alpha_q', '88', '-m', '6', png, '-o', out]);
    if (process.env.KEEP_PNG) await copyFile(png, join(process.env.KEEP_PNG, `${name}.png`));
    console.log(name, (await readFile(out)).length);
  }
} finally {
  await game.close();
  await rm(folder, { recursive: true, force: true });
}
process.exit(0);
