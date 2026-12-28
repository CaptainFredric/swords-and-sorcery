// The shipped Spellblade held to its recorded audit (scripts/lib/spellbladeAudit.mjs): a model change that tears a
// plate further, tears a new seam, or opens a line of sight through the body fails here, before anyone plays it.
// After a change that makes the model better, record the new limits: node scripts/audit-spellblade-model.mjs --record
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { auditBaseline, auditSpellblade, auditRegressions, AUDIT_BASELINE } from '../../scripts/lib/spellbladeAudit.mjs';
import { loadGlb } from '../../scripts/lib/glbPose.mjs';
import { drooped, facingPitch, levelled, LEVELLED, SLEEPING } from '../../scripts/lib/spellbladeHeadLevel.mjs';

const MODEL = fileURLToPath(new URL('../assets/characters/spellblade/spellblade.glb', import.meta.url));

test('the shipped Spellblade tears no plate further and opens no new line of sight through the body', () => {
  const baseline = JSON.parse(readFileSync(AUDIT_BASELINE, 'utf8'));
  const worse = auditRegressions(auditSpellblade(MODEL), baseline);
  assert.deepEqual(worse, [], 'the model got worse:\n  ' + worse.join('\n  '));
});

test('a shoulder plate takes nothing of the scarf or the trunk with it when it is struck off', () => {
  // (rustWear.mjs lets the whole mesh fall: all of it has to ride the pauldron's own bone)
  auditSpellblade(MODEL, { clips: ['Guard'], frames: 1, edit: (parts, names) => {
    for (const side of ['L', 'R']) {
      const { joints, weights } = part(parts, `Pauldron.${side}`), others = new Set();
      for (let i = 0; i < weights.length; i += 1) if (weights[i] > 0.01) others.add(names[joints[i]]);
      assert.deepEqual([...others], [`pauldron.${side}`]);
    }
  } });
});

// ---- does the audit see? the shipped knight spoiled six ways, each of which it must report ----
const SHORT = { clips: ['Guard', 'Overhead_Raise_Test'], frames: 4 };
const clean = auditBaseline(auditSpellblade(MODEL, SHORT));
const faults = (edit) => auditRegressions(auditSpellblade(MODEL, { ...SHORT, edit }), clean);
const part = (parts, name) => parts.find((p) => p.mesh === name);

test('left alone, the knight gives the audit nothing to report', () => assert.deepEqual(faults(null), []));

test('the audit sees a plate torn between two bones', () => {
  const worse = faults((parts, names) => {
    const { pos, joints, weights } = part(parts, 'Breastplate'), arm = names.indexOf('upper_arm.R');
    for (let v = 0; v < pos.length / 3; v += 1) if (pos[v * 3] > 0.12 && pos[v * 3 + 1] > 1.3) { joints.set([arm, 0, 0, 0], v * 4); weights.set([1, 0, 0, 0], v * 4); }
  });
  assert.ok(worse.some((line) => /^Breastplate .*upper_arm\.R.*tear/.test(line)), worse.join('\n'));
});

test('the audit sees daylight through the trunk', () => {
  const worse = faults((parts) => {
    for (const p of parts) if (/^(Breastplate|Undersuit|InnerSkeletonCore|Tabard)/.test(p.mesh)) {
      const kept = []; for (let t = 0; t < p.index.length; t += 3) { const y = [0, 1, 2].map((k) => p.pos[p.index[t + k] * 3 + 1]); if (Math.max(...y) < 1.2 || Math.min(...y) > 1.36) kept.push(...p.index.subarray(t, t + 3)); }
      p.index = Float32Array.from(kept);
    }
  });
  assert.ok(worse.some((line) => /lines of sight/.test(line)), worse.join('\n'));
});

test('the audit sees the undersuit standing through its armour', () => {
  const worse = faults((parts, names) => {
    // (the suit under the cuirass carried by the head instead: it no longer turns with the plate over it)
    const { pos, joints, weights } = part(parts, 'Undersuit'), hand = names.indexOf('spine'), head = names.indexOf('head');
    for (let v = 0; v < pos.length / 3; v += 1) if (Math.abs(pos[v * 3]) < 0.2 && pos[v * 3 + 1] > 1.0) { joints.set([head, hand, 0, 0], v * 4); weights.set([1, 0, 0, 0], v * 4); }
  });
  assert.ok(worse.some((line) => /^Breastplate: .*beneath it standing through/.test(line)), worse.join('\n'));
});

test('the audit sees a hole in the helmet, a helmet out of true, and a visor like a lamp', () => {
  const holed = faults((parts) => { const p = part(parts, 'HelmetShell'); p.index = p.index.subarray(0, p.index.length - 6); });
  assert.ok(holed.some((line) => /helmet is open/.test(line)), holed.join('\n'));
  const slanted = faults((parts) => { const { pos } = part(parts, 'HelmetShell'); for (let i = 0; i < pos.length; i += 3) if (pos[i] > 0.1) pos[i] += 0.004; });
  assert.ok(slanted.some((line) => /helmet is uneven/.test(line)), slanted.join('\n'));
  const glaring = faults((parts) => { const { pos } = part(parts, 'Visor'); for (let i = 0; i < pos.length; i += 3) pos[i] *= 1.4; });
  assert.ok(glaring.some((line) => /cm2 of light/.test(line)), glaring.join('\n'));
});

test('the shipped helmet is closed and even, and the clips a knight stands and walks in hold it level', () => {
  const now = auditSpellblade(MODEL, SHORT);
  assert.equal(now.helmet.open, 0);
  assert.equal(now.helmet.uneven, 0);
  for (const clip of LEVELLED) assert.ok(Math.abs(now.headUp[clip]) < 10, `${clip} holds the head ${now.headUp[clip]} degrees up`);
  assert.equal(levelled(-8), -8);                        // (a bowed head is left bowed)
  assert.ok(levelled(26) < 8 && levelled(26) > levelled(20));
  assert.match(auditRegressions({ ...now, headUp: { Idle: 25.5 } }, clean).join(), /head is held 25.5 degrees up/);
});

test('a sleeping knight\'s head hangs, chin toward the chest: never thrown back with his face to the sky', () => {
  const model = loadGlb(MODEL);
  for (const clip of SLEEPING) {
    const { duration } = model.clips.get(clip), at = (u) => facingPitch(model, clip, duration * u);
    for (let u = 0; u <= 1; u += 0.05) assert.ok(at(u) < 5, `${clip} at ${u.toFixed(2)}: ${at(u).toFixed(0)} degrees up`);
    assert.ok(at(0.99) < -15 && at(0.99) > -50, `${clip} ends at ${at(0.99).toFixed(0)}`);
  }
  assert.deepEqual([drooped(-10), drooped(0), Math.round(drooped(60))], [-10, 0, -33]);
});
