// Wraps the itch.io export (npm run export:html5) as a desktop app: node build.mjs [platform] [arch]
import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { packager } from '@electron/packager';

const [platform = 'win32', arch = 'x64'] = process.argv.slice(2);
const here = import.meta.dirname;
const dist = path.resolve(here, '../dist');
const stage = path.join(dist, 'desktop-stage');

await rm(stage, { recursive: true, force: true });
await mkdir(path.join(stage, 'game'), { recursive: true });
execFileSync('unzip', ['-qq', path.join(dist, 'html5/swords-and-sorcery-html5.zip'), '-d', path.join(stage, 'game')]);
for (const file of ['main.mjs', 'files.mjs']) await cp(path.join(here, file), path.join(stage, file));
const { name, productName, version, description, author, type, main, devDependencies } = JSON.parse(await readFile(path.join(here, 'package.json'), 'utf8'));
await writeFile(path.join(stage, 'package.json'), JSON.stringify({ name, productName, version, description, author, type, main }, null, 2));

const [folder] = await packager({
  dir: stage,
  out: path.join(dist, 'desktop'),
  platform,
  arch,
  overwrite: true,
  asar: true,
  prune: false,
  electronVersion: devDependencies.electron,
  icon: path.join(here, 'icon'),
  win32metadata: { CompanyName: author, FileDescription: productName, ProductName: productName },
});
await rm(stage, { recursive: true, force: true });
console.log(folder);
