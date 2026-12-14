import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {siegeArmoryView} from './siegeArmoryView.mjs';

test('the Workshop tabs are the four regular machines; DRAG-OON is reached by the prototype button', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const nav = html.match(/<nav class="siege-machine-nav"[^>]*>([\s\S]*?)<\/nav>/)?.[1];
  assert.ok(nav, 'Workshop machine navigation exists');
  assert.deepEqual([...nav.matchAll(/data-siege-tab="([^"]+)"/g)].map(match => match[1]), ['soFist', 'biBye', 'fightFlight', 'medescision']);
  assert.match(html, /id="siege-experimental-dragoon-btn"[^>]*>DRAG-OON PROTOTYPE LOADOUT/);
  assert.equal(siegeArmoryView().length, 4);
  assert.ok(!siegeArmoryView().some(machine => /drag.?oon/i.test(machine.id)));
});
