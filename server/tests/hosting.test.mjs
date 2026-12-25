import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PLAY_URL, appUrl, inviteUrl } from '../../client/appUrl.mjs';
import { gameServerUrl } from '../../client/network/GameSocket.mjs';

test('the game finds its own files from the server root and from a sub-path (GitHub Pages)', () => {
  const saved = globalThis.document;
  try {
    globalThis.document = { baseURI: 'https://captainfredric.github.io/swords-and-sorcery/' };
    assert.equal(appUrl('/client/assets/voice/manifest.json'), 'https://captainfredric.github.io/swords-and-sorcery/client/assets/voice/manifest.json');
    globalThis.document = { baseURI: 'https://swords-and-sorcery.onrender.com/?room=ABCDE' };
    assert.equal(appUrl('/client/assets/characters/spellblade/spellblade.glb?v=abc'), 'https://swords-and-sorcery.onrender.com/client/assets/characters/spellblade/spellblade.glb?v=abc');
    assert.equal(appUrl('https://cdn.example/x.js'), 'https://cdn.example/x.js', 'absolute URLs are left alone');
  } finally {
    globalThis.document = saved;
  }
});

test('the client plays on its own host unless the page names a game server', () => {
  const page = (content) => ({ querySelector: (selector) => (content && selector === 'meta[name="ss-game-server"]' ? { content } : null) });
  assert.equal(gameServerUrl(page(null), { protocol: 'https:', host: 'swords-and-sorcery.onrender.com' }), 'wss://swords-and-sorcery.onrender.com/ws');
  assert.equal(gameServerUrl(page(null), { protocol: 'http:', host: 'localhost:3001' }), 'ws://localhost:3001/ws');
  assert.equal(gameServerUrl(page('wss://swords-and-sorcery.onrender.com/ws'), { protocol: 'https:', host: 'captainfredric.github.io' }), 'wss://swords-and-sorcery.onrender.com/ws');
});

test('an invite opens the GitHub version, wherever the host plays, and lands on the server the room is on', async () => {
  const server = 'wss://swords-and-sorcery.onrender.com/ws';
  for (const page of [
    'https://captainfredric.github.io/swords-and-sorcery/?room=OLD22&debug',
    'https://swords-and-sorcery.onrender.com/',
    'https://html-classic.itch.zone/html/1/index.html',
    'stabborn://game/',
  ]) assert.equal(inviteUrl('K7QXM', { server, page }), `${PLAY_URL}?room=K7QXM`, page);
  // a copy with its own server shares its own page
  assert.equal(inviteUrl('K7QXM', { server: 'ws://localhost:3001/ws', page: 'http://localhost:3001/?room=OLD22#x' }), 'http://localhost:3001/?room=K7QXM');
  assert.equal(inviteUrl('K7QXM', { server: 'wss://a-fork.example/ws', page: 'https://a-fork.example/' }), 'https://a-fork.example/?room=K7QXM');

  // the GitHub version really plays on that server, and it is the one every published build names
  const read = (file) => readFile(new URL(`../../${file}`, import.meta.url), 'utf8');
  assert.match(await read('.github/workflows/pages.yml'), new RegExp(`GAME_SERVER: ${server}\\s`));
  assert.ok((await read('scripts/export-html5.mjs')).includes(`'${server}'`));
});
