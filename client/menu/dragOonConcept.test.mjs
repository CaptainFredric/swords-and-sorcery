import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {siegeArmoryView} from './siegeArmoryView.mjs';

test('the Workshop tabs include all five regular siege machines including DRAG-OON', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const nav = html.match(/<nav class="siege-machine-nav"[^>]*>([\s\S]*?)<\/nav>/)?.[1];
  assert.ok(nav, 'Workshop machine navigation exists');
  assert.deepEqual([...nav.matchAll(/data-siege-tab="([^"]+)"/g)].map(match => match[1]), ['soFist', 'biBye', 'fightFlight', 'medescision', 'dragOon']);
  assert.equal(siegeArmoryView().length, 5);
  assert.ok(siegeArmoryView().some(machine => machine.id === 'dragOon'));
});
