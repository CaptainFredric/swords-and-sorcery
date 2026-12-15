import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const css = readFileSync(new URL('../playability.css', import.meta.url), 'utf8');
const rule = (selector) => css.match(new RegExp(`(?:^|\\n)${selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*\\{([^}]*)\\}`))?.[1] ?? '';

test('the front door\'s caption sits in the open yard between the banner and WATCH THE YARD, never under either', () => {
  const caption = rule('.subtitle.menu-caption');
  // (its middle is the middle of the gap, and it is never wider than the gap)
  assert.match(caption, /--caption-from:\s*calc\(var\(--banner-left[^;]*\+ var\(--banner-width[^;]*\+ 40px\)/);
  assert.match(caption, /--caption-to:\s*calc\(100cqw - 300px\)/, 'the corner\'s buttons are under 300 px wide with their margin');
  assert.match(caption, /left:\s*calc\(\(var\(--caption-from\) \+ var\(--caption-to\)\) \/ 2\)/);
  assert.match(caption, /max-width:[^;]*calc\(var\(--caption-to\) - var\(--caption-from\)\)/);
  assert.doesNotMatch(caption, /left:\s*6\d%/, 'not the old two-thirds across, where the button sat over it');
  // a phone: across the open yard, raised clear of the button (46 px tall, 12 px off the foot of the screen)
  const touch = rule('.touch-ui .subtitle.menu-caption');
  assert.match(touch, /bottom:\s*calc\(var\(--safe-b, 0px\) \+ 68px\)/);
});
