// Fail fast when Castleward's browser entrypoint imports a nonexistent local
// module or asks it for an export that does not exist. A syntax-only check
// cannot catch either error; GitHub Pages must not publish such a client.
// Bare specifiers (notably Three.js) are provided by the browser import map: each one used must be in it, or the browser
// refuses the whole graph.
import { readFileSync } from 'node:fs';
import { build } from 'esbuild';

const mapped = JSON.parse(readFileSync('client/index.html', 'utf8').match(/<script type="importmap">([\s\S]*?)<\/script>/)[1]).imports;
const known = (path) => path in mapped || Object.keys(mapped).some((key) => key.endsWith('/') && path.startsWith(key));

try {
  const { metafile } = await build({
    entryPoints: ['client/main.mjs'],
    bundle: true,
    platform: 'browser',
    format: 'esm',
    packages: 'external',
    write: false,
    metafile: true,
    logLevel: 'silent',
  });
  const missing = Object.entries(metafile.inputs).flatMap(([file, { imports }]) => imports.filter((i) => i.external && /^[^./]/.test(i.path) && !/^(https?|node|data):/.test(i.path) && !known(i.path)).map((i) => ({ text: `${file}: "${i.path}" is not in client/index.html's import map` })));
  if (missing.length) throw Object.assign(new Error('unmapped imports'), { errors: missing });
  console.log('Browser module graph OK');
} catch (error) {
  console.error('Browser module graph FAILED: Castleward may never reach the main menu.');
  for (const item of error.errors ?? []) {
    const at = item.location ? `${item.location.file}:${item.location.line}:${item.location.column}` : '';
    console.error(at, item.text);
  }
  if (!error.errors?.length) console.error(error);
  process.exitCode = 1;
}
