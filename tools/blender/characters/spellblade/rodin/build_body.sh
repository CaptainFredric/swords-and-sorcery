#!/usr/bin/env bash
# build_body.sh -- rebuild the game's Spellblade body from Rodin's sculpt (assets/source/rodin/) and put it on the
# production skeleton: the sculpt fitted to the rig, cut into rigid plates over a dark undersuit (plates.py), then its
# armour spliced into the GLB from before the rebuild (scripts/splice-spellblade-body.mjs), whose skeleton, clips,
# sword, cloth, flag and rune are kept as they are; and the first-person arms dressed in the same gauntlets
# (scripts/splice-spellblade-fp-arms.mjs). Then the audit. About a minute; writes nothing tracked without
# --install.
# Env: BLENDER (a Blender 4.5 binary; default: blender), RODIN_WORK (scratch folder; default: artifacts/rodin-body).
set -euo pipefail
HERE=$(cd "$(dirname "$0")" && pwd)
ROOT=$(cd "$HERE/../../../../.." && pwd)
B=${BLENDER:-blender}
WORK=${RODIN_WORK:-$ROOT/artifacts/rodin-body}
KIT=6157fb22f87caa884b28169e3e1f66317ef8cff3    # the kit source whose rig the sculpt is fitted to (as build.sh)
BASE=9c7b1a46102258e20e48a15c8286b076e04ab163   # main with the last GLB before the rebuild (sha256 98be28f2...)
mkdir -p "$WORK"
cd "$ROOT"
git show "$KIT:tools/blender/characters/spellblade/source/spellblade-third-person.blend" > "$WORK/kit-third-person.blend"
git show "$BASE:client/assets/characters/spellblade/spellblade.glb" > "$WORK/base.glb"
git show "$BASE:client/assets/characters/spellblade/spellblade-fp.glb" > "$WORK/base-fp.glb"
run() {
  "$B" "$@" > "$WORK/blender.log" 2>&1 || { tail -25 "$WORK/blender.log" >&2; echo "build_body.sh: Blender step failed" >&2; return 1; }
}
RODIN_PLATES=1 run "$WORK/kit-third-person.blend" --background --factory-startup --python-exit-code 1 \
  --python "$HERE/build_source.py" -- --out "$WORK/parts.blend" --work "$WORK" --stop-after parts
run "$WORK/parts.blend" --background --factory-startup --python-exit-code 1 \
  --python "$HERE/export_body.py" -- --work "$WORK" --out "$WORK/body.glb"
node scripts/splice-spellblade-body.mjs --base "$WORK/base.glb" --candidate "$WORK/body.glb" --out "$WORK/spellblade.glb" "$@" > "$WORK/splice.json"
# the first-person arms, dressed in the same gauntlets
node scripts/splice-spellblade-fp-arms.mjs --base "$WORK/base-fp.glb" --from "$WORK/spellblade.glb" --out "$WORK/spellblade-fp.glb" "$@" > "$WORK/splice-fp.json"
node scripts/audit-spellblade-model.mjs "$WORK/spellblade.glb"
echo "SPELLBLADE_BODY $WORK/spellblade.glb"
echo "SPELLBLADE_FP $WORK/spellblade-fp.glb"
