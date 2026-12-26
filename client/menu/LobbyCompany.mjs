import * as THREE from 'three';
import { createSpellbladeAsset } from '../game/SpellbladeAssets.mjs';
import { createSpellbladeRig } from '../game/SpellbladeFallback.mjs';
import { resolveSpellbladeAnimationPlan } from '../game/spellbladeAnimationPlan.mjs';
import { idleMoment, idlePose } from './menuIdle.mjs';

// The menu's knight stays on his mark. Stand the others beside him, then
// behind him in staggered ranks. Only connected players have a place here.
export class LobbyCompany {
  constructor(stage, hero, container) {
    this.stage = stage;
    this.hero = hero;
    this.container = container;
    this.members = new Map();
    this.point = new THREE.Vector3();
  }

  sync(players, self) {
    const people = players.filter(p => p.connected && p.actorKind === 'human');
    for (const [id, member] of this.members) {
      if (people.some(p => p.id === id)) continue;
      this.members.delete(id);
      member.label.remove();
      if (member.root !== this.hero) member.root.removeFromParent();
      member.asset?.dispose();
    }
    let slot = 0;
    for (const player of people) {
      const local = player.id === self;
      const index = local ? 0 : ++slot;
      let member = this.members.get(player.id);
      if (!member) {
        const label = this.container.ownerDocument.createElement('span');
        label.className = 'company-name';
        label.setAttribute('aria-hidden', 'true');
        this.container.append(label);
        const root = local ? this.hero : new THREE.Group();
        member = { root, label, phase: 2.73 * index };
        this.members.set(player.id, member);
        if (!local) {
          this.stage.add(root);
          this.load(player.id, member);
        }
      }
      member.player = player;
      member.label.textContent = player.name;
      member.label.classList.toggle('ready', Boolean(player.lobbyReady));
      member.label.classList.toggle('local', local);
      if (local) continue;
      const rank = Math.floor(index / 3);
      const side = [0, -1, 1][index % 3];
      // Turn the ranks toward the lobby camera, which sits a little to
      // the side of the main menu camera. Offset alternate rows by half a seat.
      const pitch = 1.65 + rank * 0.24;
      const x = (side - (rank % 2) * 0.5) * pitch;
      const depth = rank * 2.15 + Math.abs(side) * 0.38;
      member.root.position.set(x - depth * 0.16, 0, -depth - x * 0.16);
      member.root.rotation.y = Math.PI - 0.18 - x * 0.09;
      member.asset?.setCloth(player.cloth ?? 'crimson');
      member.asset?.setEmblem(player.emblem ?? 'grimoirelee');
    }
  }

  async load(id, member) {
    const asset = await createSpellbladeAsset({ kind: 'thirdPerson' }).catch(() => null);
    if (this.members.get(id) !== member) {
      asset?.dispose();
      return;
    }
    if (!asset) {
      const rig = createSpellbladeRig(0);
      rig.scale.setScalar(0.92);
      member.root.add(rig);
      member.fallback = rig;
      return;
    }
    member.asset = asset;
    asset.setCloth(member.player.cloth ?? 'crimson');
    asset.setEmblem(member.player.emblem ?? 'grimoirelee');
    asset.root.traverse(o => { if (o.isMesh) o.castShadow = o.receiveShadow = true; });
    member.root.add(asset.root);
  }

  update(camera, t, dt, quiet) {
    if (!this.members.size) return;
    camera.updateMatrixWorld();
    for (const { root, label, phase, asset, fallback } of this.members.values()) {
      const time = quiet ? phase : t + phase;
      if (asset) {
        const plan = resolveSpellbladeAnimationPlan({ state: 'idle', localTime: time });
        plan.motion = { extra: idlePose(quiet ? null : idleMoment(time)).rotations };
        asset.animator.apply(plan, dt);
      } else if (fallback) fallback.rotation.z = 0.018 * Math.sin(time * 1.7);
      root.getWorldPosition(this.point);
      this.point.y += 2.04;
      this.point.project(camera);
      label.hidden = this.point.z > 1 || (root !== this.hero && !asset && !fallback);
      label.style.left = (50 + this.point.x * 50) + '%';
      label.style.top = (50 - this.point.y * 50) + '%';
    }
  }
}
