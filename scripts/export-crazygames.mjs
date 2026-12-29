// The CrazyGames version: the same game, built for that site's rules (crazygames/README.md). Nothing under client/ or
// shared/ is changed for it: links and online play are left out here, at the build.
//   node scripts/export-crazygames.mjs             dist/crazygames/stabborn-crazygames.zip, ready to upload
//   node scripts/export-crazygames.mjs --preview   dist/crazygames-preview/, to play before it goes anywhere
import { readdir, readFile, writeFile, mkdir, rm, stat } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { gzipSync } from 'node:zlib';
import esbuild from 'esbuild';
import { assembleSoFistAsset } from './assemble-so-fist-v26.mjs';
import { redundantFallback } from './export-html5.mjs';

const root = path.resolve(import.meta.dirname, '..');
const preview = process.argv.includes('--preview');
const first = process.env.FIRST_VISIT || 'duel'; // duel, tutorial or menu
const out = path.join(root, preview ? 'dist/crazygames-preview' : 'dist/crazygames');
const site = path.join(out, 'site');
export const LIMITS = Object.freeze({ files: 1500, bytes: 250 * 1000 ** 2 });

// the few words that promise what this version leaves out
const REWRITES = [
  ['client/main.mjs', 'One on one. Fight a bot now or seek another player.', 'One on one, against a rival of your choosing.'],
  ['client/main.mjs', 'Train at your own pace, alone or with friends.', 'Train at your own pace.'],
  ['client/menu/ChallengesController.mjs', 'Duels against bots count, online or not: a feat mastered offline is paid the next time you are online. ', 'Duels against bots count. '],
  ['client/menu/ChallengesController.mjs', ' · RENOWN WHEN NEXT ONLINE', ''],
  ['client/menu/ChallengesController.mjs', 'WHEN NEXT ONLINE', 'EARNED'],
  ['client/main.mjs', 'Solo waves on the server with account Renown', 'Solo waves, paid in Renown'],
  ['client/main.mjs', ' Offline rehearsal awards no account Renown.', ''],
];
// and the three places where the game waits for its server to settle Renown: here crazygames/SoloLink.mjs does it, by the
// server's own rules
const SETTLED_HERE = [
  ['client/menu/RenownController.mjs', "online() { return this.socket.status === 'online' && this.socket.remote.profileReady; }", 'online() { return Boolean(this.profile); }'],
  ['client/network/LocalHost.mjs', 'if (message.renownTrial) message.renownTrial.rehearsal = true;', ''],
  ['client/network/LocalHost.mjs', "if (row) row.status = row.reward > 0 ? 'UNAVAILABLE' : 'NOT_AWARDED';", "if (row) row.status = row.reward > 0 ? this.payTrialWave(event.runId, row) : 'NOT_AWARDED';"],
  // (a wave takes a minute or so: at the website's rate a Rampage would pay five times what any other battle here does)
  ['shared/sim/renownTrials.mjs', 'const baseRenown = 6 + index * 4;', 'const baseRenown = 2 + index;'],
];
// the modules that this version has its own of
const OWN = ['shared/src/cosmetics.mjs', 'client/menu/renownView.mjs'];
const CHANGES = [...REWRITES, ...SETTLED_HERE];

const plugin = {
  name: 'crazygames',
  setup(build) {
    const vendor = path.join(root, 'client/vendor/three');
    build.onResolve({ filter: /^three$/ }, () => ({ path: path.join(vendor, 'build/three.module.min.js') }));
    build.onResolve({ filter: /^three\/addons\// }, (args) => ({ path: path.join(vendor, 'examples/jsm', args.path.slice('three/addons/'.length)) }));
    build.onResolve({ filter: /\/network\/GameLink\.mjs$/ }, (args) => (args.importer.endsWith('SoloLink.mjs') ? null : { path: path.join(root, 'crazygames/SoloLink.mjs') }));
    build.onResolve({ filter: /\/(cosmetics|renownView)\.mjs$/ }, (args) => {
      const asked = path.relative(root, path.resolve(args.resolveDir, args.path)).split(path.sep).join('/');
      return OWN.includes(asked) && !args.importer.includes(`${path.sep}crazygames${path.sep}`) ? { path: path.join(root, 'crazygames', path.basename(asked)) } : null;
    });
    // (server/src/ProfileStore.mjs names three Node modules for its disk; in the browser its rules are all that is used)
    build.onResolve({ filter: /^node:(fs|path|crypto)$/ }, (args) => ({ path: args.path, namespace: 'no-node' }));
    build.onLoad({ filter: /.*/, namespace: 'no-node' }, () => ({ contents: 'export default {};' }));
    for (const file of new Set(CHANGES.map(([name]) => name))) {
      build.onLoad({ filter: new RegExp(`${file.replace(/[./]/g, '\\$&')}$`) }, async (args) => {
        let contents = await readFile(args.path, 'utf8');
        for (const [, from, to] of CHANGES.filter(([name]) => name === file)) {
          if (!contents.includes(from)) throw new Error(`${file} no longer says "${from}"`);
          contents = contents.replaceAll(from, to);
        }
        return { contents, loader: 'js' };
      });
    }
  },
};

export function portalHtml(html, { first: opens, packed, preview: trial }) {
  const swap = (from, to) => {
    if (!(from instanceof RegExp ? from.test(html) : html.includes(from))) throw new Error(`index.html no longer has ${from}`);
    html = html.replace(from, to);
  };
  swap(/\s*<script type="importmap">[\s\S]*?<\/script>/, '');
  html = html.replace(/\s*<(?:meta (?:property="og:|name="twitter:)|link rel="manifest")[^>]*>/g, '');
  // (hidden here, but the page's own code still looks them up: they stay, and lead nowhere)
  html = html.replace(/ href="https:\/\/(?:captainfredric\.itch\.io|buymeacoffee\.com)[^"]*" target="_blank"/g, '');
  swap('Train at your own pace, alone or with friends.', 'Train at your own pace.');
  swap(/<p><b>\+20<\/b> for a Duel[\s\S]*?<\/p>\s*<p>Bot Duels played on this device[\s\S]*?<\/p>/,
    `<p>Every battle fought to its end pays: <b>4</b> Renown a minute, and half as much again for a win. Leaving early pays nothing.</p>
              <p>Your first three battles of the day pay double. The next three pay half as much again. Rampage waves and challenges also earn Renown.</p>`);
  swap('<p id="renown-reward" role="status"></p>', '<p id="renown-reward" role="status"></p>\n        <p id="renown-next" hidden><span></span><b><i></i></b></p>');
  swap('Challenge another player or fight a bot', 'Fight a bot, one on one');
  swap('</head>', `  <link rel="stylesheet" href="crazygames.css" />
  <script>globalThis.STABBORN_PORTAL=${JSON.stringify({ first: opens, packed, ...(trial ? { preview: true } : {}) })}</script>
  <script src="https://sdk.crazygames.com/crazygames-sdk-v3.js" data-crazygames-sdk async></script>
  <script src="platform.js"></script>
  <link rel="modulepreload" href="game.js" />
</head>`);
  // (platform.js starts the game, once it has the player's save)
  swap('<script type="module" src="client/main.mjs"></script>', '');
  const outside = html.match(/https?:\/\/(?!sdk\.crazygames\.com|www\.w3\.org)[^"'\s<]+/g);
  if (outside) throw new Error(`Outside links left in the page: ${outside.join(', ')}`);
  return html;
}

async function listing(directory) {
  const names = [];
  for (const entry of (await readdir(path.join(root, directory), { withFileTypes: true })).sort((a, b) => (a.name < b.name ? -1 : 1))) {
    if (entry.name.startsWith('.')) continue;
    const relative = `${directory}/${entry.name}`;
    if (entry.isDirectory()) names.push(...await listing(relative)); else names.push(relative);
  }
  return names;
}

assembleSoFistAsset('glb');
await rm(out, { recursive: true, force: true });
await mkdir(site, { recursive: true });
await esbuild.build({ entryPoints: [path.join(root, 'client/main.mjs')], outfile: path.join(site, 'game.js'), bundle: true, format: 'esm', target: 'es2022', platform: 'browser', minify: true, plugins: [plugin], logLevel: 'warning' });

const styles = (await listing('client')).filter((name) => name.endsWith('.css') && !name.startsWith('client/lab/'));
const page = await readFile(path.join(root, 'client/index.html'), 'utf8');
const said = [await readFile(path.join(site, 'game.js'), 'utf8'), page, ...await Promise.all(styles.map((name) => readFile(path.join(root, name), 'utf8')))].join('\n');
const assets = await listing('client/assets');
const everything = new Set(assets);
const packed = {}, left = [];
const save = async (relative, bytes) => { await mkdir(path.dirname(path.join(site, relative)), { recursive: true }); await writeFile(path.join(site, relative), bytes); };
for (const name of assets) {
  const extension = path.extname(name), stem = path.basename(name, extension);
  if (!/^\.(json|svg|png|jpe?g|webp|glb|m4a|mp3|ogg|wav)$/.test(extension) || redundantFallback(name, everything)) continue;
  if (extension === '.mp3' && everything.has(name.replace(/\.mp3$/, '.m4a'))) continue;
  if (extension === '.json' && path.basename(name) !== 'manifest.json' && !name.startsWith('client/assets/characters/')) continue;
  // (models and pictures the game no longer names anywhere: older versions kept for reference)
  if (/^\.(glb|png|jpe?g)$/.test(extension) && !said.includes(stem)) { left.push(name); continue; }
  const bytes = await readFile(path.join(root, name));
  if (extension === '.glb' && !preview) {
    packed[name] = bytes.length;
    await save(`${name}.bin`, gzipSync(bytes, { level: 9 }));
  } else await save(name, bytes);
}
for (const name of [...styles, ...(await listing('client/vendor/fonts')).filter((file) => /\.(woff2|txt)$/.test(file)), 'client/vendor/three/LICENSE.txt']) await save(name, await readFile(path.join(root, name)));
for (const name of ['platform.js', 'crazygames.css']) await save(name, await readFile(path.join(root, 'crazygames', name)));
await save('index.html', portalHtml(page, { first, packed, preview }));

const files = [];
const walk = async (directory) => {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const full = path.join(directory, entry.name);
    if (entry.isDirectory()) await walk(full); else files.push({ path: path.relative(site, full), size: (await stat(full)).size });
  }
};
await walk(site);
files.sort((a, b) => (a.path < b.path ? -1 : 1));
const bytes = files.reduce((total, file) => total + file.size, 0);
if (files.length > LIMITS.files || bytes > LIMITS.bytes) throw new Error(`CrazyGames limits: ${files.length} files, ${bytes} bytes`);
let zip = null;
if (!preview) {
  zip = path.join(out, 'stabborn-crazygames.zip');
  execFileSync('zip', ['-X', '-q', zip, '-@'], { cwd: site, input: `${files.map((file) => file.path).join('\n')}\n` });
}
const report = { revision: execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim(), first, files: files.length, bytes, zipBytes: zip ? (await stat(zip)).size : null, left, entries: files };
await writeFile(path.join(out, 'report.json'), `${JSON.stringify(report, null, 2)}\n`);
console.log(`${files.length} files, ${(bytes / 1e6).toFixed(1)} MB${zip ? `, ${(report.zipBytes / 1e6).toFixed(1)} MB zipped` : ''}; game.js ${(files.find((file) => file.path === 'game.js').size / 1e6).toFixed(2)} MB; left out ${left.length} unused files`);
