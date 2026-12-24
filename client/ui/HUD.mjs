import { edgeNextRing } from '../../shared/src/edgeBoundary.mjs';
import { edgePlace, ordinal } from '../../shared/src/edgePlaces.mjs';
import { FieldMap } from './fieldMap.mjs';
import {FLIGHT_REPEATER} from '../../shared/src/flightRepeaterAim.mjs';
import {highGroundsHudView} from './highGroundsHudView.mjs';
import { renownTrialsView } from './renownTrialsView.mjs';
import {restlessDayHudView, restlessContextPrompt} from './restlessDayHudView.mjs';
import {soFistHudView} from './soFistHudView.mjs';
import {dragOonHudView} from './dragOonHudView.mjs';
import {mountedSiegeSkillTile} from './mountedSiegeSkillTile.mjs';
import {medescisionControlTiles} from './medescisionControlTiles.mjs';
import {hellpingContextPrompt} from './hellpingContextPrompt.mjs';
import {biByeSweepCooldownView} from './biByeControlView.mjs';
import {BI_BYE_COMPONENTS} from '../../shared/sim/biByeComponents.mjs';
import {machineGaugeView, machineGaugeNumber} from './machineGaugeView.mjs';
import {fightFlightHudView} from './fightFlightHudView.mjs';
import { preparedSpellView } from '../game/preparedSpellSelector.mjs';
import { SPRINT } from '../../shared/src/movement.mjs';
import { compactCombatStatusDurationMs } from '../game/combatFeedbackTiming.mjs';
import { spellFor } from '../../shared/src/spells.mjs';
import { shieldTileView } from './shieldTileView.mjs';
import { steelStrength } from '../../shared/src/steel.mjs';
import { iconSvg } from './icons.mjs';
import { ultimateView } from './ultimateView.mjs';
import { STAGGER } from '../../shared/src/stagger.mjs';
import { practiceOverride } from '../../shared/src/practiceRecast.mjs';
import { ultimateFor } from '../../shared/src/ultimates.mjs';
import { WEATHERED_BLADE, weatherLeft } from '../../shared/src/weatheredBlade.mjs';
import { oneHitSteelFloorActive } from '../../shared/src/oneHitInfusions.mjs';
import { showRust } from './rustView.mjs';
import { biByeHudView, biByeDesktopInstruments } from './biByeHudView.mjs';
import { AfflictionPanel } from './AfflictionPanel.mjs';
import { SiegeMachinePicker } from './SiegeMachinePicker.mjs';
import {killFeedSpans} from '../game/killFeedColor.mjs';
import { siegePracticeMarks } from './siegePracticeMarks.mjs';

const HIT_MARKERS = Object.freeze({
  hit: { priority: 1, milliseconds: 160 },
  glance: { priority: 1, milliseconds: 160 },
  block: { priority: 2, milliseconds: 200 },
  break: { priority: 3, milliseconds: 240 },
  parry: { priority: 3, milliseconds: 240 },
  kill: { priority: 4, milliseconds: 320 },
});

export function duelScoreView(local, snapshot) {
  if (!local || snapshot?.tutorial || !['BOT_DUEL', 'DUEL'].includes(snapshot?.mode) || snapshot.players?.length !== 2) return null;
  const rival = snapshot.players.find(player => player.id !== local.id);
  if (!rival || !snapshot.players.some(player => player.id === local.id)) return null;
  return { mine: Math.max(0, local.kills ?? 0), theirs: Math.max(0, rival.kills ?? 0), rival: rival.name ?? 'Rival' };
}

// how long after Spells & Chivalry takes hold its prepared spells still say how to use them (s)
export const PREPARED_HINT_SEC = 2.5;

export function breakthroughHudView(local, snapshot, serverNow) {
  if (snapshot?.mode !== 'BREAKTHROUGH' || !snapshot.objective) return { visible: false };
  const obj = snapshot.objective;
  const myTeam = local?.team ?? 'ATTACKERS';
  const isAttacker = myTeam === 'ATTACKERS';
  const pct = Math.max(0, Math.min(100, Math.round((obj.progress ?? 0) * 100)));

  const isOvertime = Boolean(snapshot?.overtime || obj.overtime);
  const startedAt = Number.isFinite(snapshot?.matchStartedAt) ? snapshot.matchStartedAt : serverNow;
  const elapsed = Math.max(0, serverNow - startedAt);
  const length = Number.isFinite(snapshot?.matchSeconds) ? snapshot.matchSeconds : 300;
  const left = Math.max(0, length - elapsed);
  const mins = Math.floor(left / 60);
  const secs = Math.floor(left % 60).toString().padStart(2, '0');
  const clock = isOvertime ? 'OVERTIME' : `${mins}:${secs}`;

  let stateKey = 'idle';
  let stateLabel = isAttacker ? 'CAPTURE' : 'DEFEND';
  if (obj.completed) {
    stateKey = 'captured';
    stateLabel = 'CAPTURED';
  } else if (isOvertime) {
    stateKey = 'overtime';
    stateLabel = isAttacker ? 'OVERTIME · CAPTURE' : 'OVERTIME · DEFEND';
  } else if (obj.contested) {
    stateKey = 'contested';
    stateLabel = 'CONTESTED';
  } else if (obj.capturing) {
    stateKey = 'capturing';
    stateLabel = isAttacker ? 'CAPTURING' : 'LOSING GROUND';
  } else if (obj.decaying) {
    stateKey = 'decaying';
    stateLabel = isAttacker ? 'DECAYING' : 'RECLAIMING';
  } else if ((obj.defendersCount ?? 0) > 0) {
    stateKey = 'holding';
    stateLabel = isAttacker ? 'FORTIFIED' : 'HOLDING';
  }

  const dist = (local?.position && obj.position)
    ? Math.max(0, Math.round(Math.hypot(obj.position.x - local.position.x, obj.position.z - local.position.z)))
    : null;

  return {
    visible: true,
    team: myTeam,
    teamLabel: isAttacker ? 'ATTACKERS · AZURE' : 'DEFENDERS · CRIMSON',
    directive: isAttacker ? `Capture ${obj.name ?? 'the Objective'}` : `Defend ${obj.name ?? 'the Objective'}`,
    phaseLabel: `OBJECTIVE ${(obj.index ?? 0) + 1} OF ${obj.total ?? 2}`,
    objectiveName: (obj.name ?? 'OBJECTIVE').toUpperCase(),
    progressPct: pct,
    stateKey,
    stateLabel,
    attackersCount: obj.attackersCount ?? 0,
    defendersCount: obj.defendersCount ?? 0,
    clock,
    distanceMeters: dist,
  };
}

export function siegeBladesHudView(local, snapshot, serverNow) {
  if (snapshot?.mode !== 'SIEGE_BLADES' || !snapshot.siegeBlades) return { visible: false };
  const s = snapshot.siegeBlades;
  const myTeam = local?.team ?? 'ATTACKERS';
  const isAzure = myTeam === 'ATTACKERS';
  const scores = s.scores ?? { ATTACKERS: 0, DEFENDERS: 0 };
  const isResetting = s.roundResetCountdown != null;
  const countdownSec = isResetting ? Math.max(0, Math.ceil(s.roundResetCountdown)) : null;

  const roundStart = Number.isFinite(s.roundStartedAt) ? s.roundStartedAt : (Number.isFinite(snapshot?.matchStartedAt) ? snapshot.matchStartedAt : serverNow);
  const elapsed = Math.max(0, serverNow - roundStart);
  const length = Number.isFinite(snapshot?.matchSeconds) ? snapshot.matchSeconds : 180;
  const left = Math.max(0, length - elapsed);
  const mins = Math.floor(left / 60);
  const secs = Math.floor(left % 60).toString().padStart(2, '0');
  const clock = (snapshot?.overtime || s.overtimeActive) ? 'OVERTIME' : `${mins}:${secs}`;

  return {
    visible: true,
    format: s.format ?? 'MATCH',
    roundNumber: s.roundNumber ?? 1,
    matchRounds: s.matchRounds ?? 3,
    selectionEndsAt: s.selectionEndsAt ?? null,
    scores,
    myTeam,
    teamLabel: isAzure ? 'AZURE' : 'CRIMSON',
    isResetting,
    countdownSec,
    roundWinner: s.roundWinner ?? null,
    clashActive: Boolean(s.clashActive),
    overtimeActive: Boolean(s.overtimeActive),
    zone: s.zone ?? null,
    clock,
  };
}

/** What the fallen are told in Siege Blades, where nobody returns before the round does. */
export function siegeBladesOutText(snapshot, watching = null) {
  const s = snapshot?.siegeBlades;
  const last = s?.format === 'MATCH' && (s.roundNumber ?? 1) >= (s.matchRounds ?? 3);
  return `${last ? 'OUT FOR THE FINAL ROUND' : 'OUT UNTIL NEXT ROUND'}${watching ? ` · WATCHING ${watching.toUpperCase()}` : ''}`;
}

/** What a knight out of Edge of Victory is told: the place he took, and whom he is watching. */
export function edgeOutText(snapshot, local, watching = null) {
  const place = edgePlace(snapshot?.edgeOfVictory, local?.id);
  return `YOU FELL ${ordinal(place)} OF ${snapshot?.players?.length ?? 0}${watching ? ` · WATCHING ${String(watching).toUpperCase()}` : ''}`;
}

export function matchInfoText(snapshot, serverNow) {
  if (snapshot?.tutorial) return 'GREENER PASTURES  ·  TUTORIAL';
  if (snapshot?.mode === 'PRACTICE') return 'PRACTICE YARD  ·  UNTIMED';
  if (snapshot?.mode === 'EDGE_OF_VICTORY') {
    const edge=snapshot.edgeOfVictory;
    const elapsed=serverNow-(edge?.startedAt??serverNow),next=edge?.stages?edgeNextRing(elapsed,edge.stages,edge.center):null;
    const wait=next?Math.ceil(next.closesAt-elapsed):0;
    return (edge?.playersRemaining??snapshot.players?.filter(p=>p.alive).length??0)+' KNIGHTS STANDING · '+
      (!next?'THE LAST GROUND':wait>0?'BOUNDARY CLOSES IN '+wait:'BOUNDARY CLOSING');
  }
  if (snapshot?.suddenDeath) return 'SUDDEN DEATH';
  const startedAt = Number.isFinite(snapshot?.matchStartedAt) ? snapshot.matchStartedAt : serverNow;
  const elapsed = Math.max(0, serverNow - startedAt);
  const length = Number.isFinite(snapshot?.matchSeconds) ? snapshot.matchSeconds : 360;
  const left = Math.max(0, length - elapsed);
  const mins = Math.floor(left / 60);
  const secs = Math.floor(left % 60).toString().padStart(2, '0');
  const clockStr = (snapshot?.overtime || snapshot?.objective?.overtime) ? 'OVERTIME' : `${mins}:${secs}`;
  if (snapshot?.mode === 'RESTLESS_DAY') return `RESTLESS DAY · DAYLIGHT REMAINING · ${clockStr}`;
  if (snapshot?.mode === 'HIGH_GROUNDS') return `THE HIGH GROUNDS · TERRITORY · ${clockStr}`;
  if (snapshot?.mode === 'SIEGE_BLADES') {
    const s = snapshot.siegeBlades;
    const formatStr = s?.format === 'ENDLESS' ? 'ENDLESS EXHIBITION' : `${s?.matchRounds ?? 3} ROUNDS`;
    const roundStr = `ROUND ${s?.roundNumber ?? 1}`;
    const scoresStr = `AZURE ${s?.scores?.ATTACKERS ?? 0} · CRIMSON ${s?.scores?.DEFENDERS ?? 0}`;
    const roundStart = Number.isFinite(s?.roundStartedAt) ? s.roundStartedAt : (Number.isFinite(snapshot?.matchStartedAt) ? snapshot.matchStartedAt : serverNow);
    const roundSecs = Number.isFinite(snapshot?.matchSeconds) ? snapshot.matchSeconds : 180;
    const roundLeft = Math.max(0, roundSecs - Math.max(0, serverNow - roundStart));
    const sbClock = (snapshot?.overtime || s?.overtimeActive) ? 'OVERTIME' : `${Math.floor(roundLeft / 60)}:${Math.floor(roundLeft % 60).toString().padStart(2, '0')}`;
    if (Number.isFinite(s?.selectionEndsAt)) {
      return `CHOOSE YOUR SIEGE MACHINE · ROUND ${s.roundNumber} · ${scoresStr}`;
    }
    if (s?.roundResetCountdown != null) {
      return `ROUND COMPLETE · ${scoresStr}`;
    }
    if (s?.overtimeActive) {
      const contest = s.zone?.contested ? 'CONTESTED' : (s.zone?.controllingTeam ? `${s.zone.controllingTeam} ${s.zone.holdPercent}%` : 'UNCONTESTED');
      return `SIEGE BLADES · OVERTIME ZONE [${contest}] · ${scoresStr}`;
    }
    if (s?.clashActive) {
      return `⚡ CLASH START ⚡ · ${scoresStr}`;
    }
    return `SIEGE BLADES · ${formatStr} · ${roundStr} · ${scoresStr} · ${sbClock}`;
  }
  if (snapshot?.mode === 'BREAKTHROUGH') {
    const obj = snapshot.objective;
    const objName = obj?.name ?? 'OBJECTIVE';
    const pct = Math.round((obj?.progress ?? 0) * 100);
    const status = (snapshot?.overtime || obj?.overtime) ? 'OVERTIME' : obj?.contested ? 'CONTESTED' : `${pct}%`;
    return `BREAKTHROUGH  ·  ${objName.toUpperCase()} [${status}]  ·  ${clockStr}`;
  }
  return `FIRST TO ${snapshot?.scoreToWin ?? 10}  ·  ${mins}:${secs}`;
}

// words on the screen, written only when they change: the same words written again still make the page lay itself out
// again, and most of these are written every frame
function say(element, words) {
  const text = String(words ?? '');
  if (element.textContent !== text) element.textContent = text;
}

/** How much of a knight's health is gone past healing, as a share of the bar (0..100). */
export function scorchedShare(player) {
  const most = player?.maxHealth;
  return player?.alive !== false && Number.isFinite(most) && most < 99.5 ? Math.min(100, 100 - Math.max(0, most)) : 0;
}

export class HUD {
  constructor() {
    this.root = document.querySelector('#hud');
    this.healthValue = document.querySelector('#health-value');
    this.healthFill = document.querySelector('#health-fill');
    this.healthTrail = document.querySelector('#health-trail');
    this.guardBlock = document.querySelector('#guard-block');
    this.guardLabel = this.guardBlock.querySelector('span');
    this.guardFill = document.querySelector('#guard-fill');
    this.spell = document.querySelector('#spell-ability');
    this.spellLabel = this.spell.querySelector('em');
    this.spellIcon = this.spell.querySelector('.ability-icon');
    this.spellBadge = this.spell.querySelector('.ability-badge');
    this.burnEdge = document.querySelector('#afflict-burn');
    this.hurtEdge = document.querySelector('#hurt-edge');
    const map = document.querySelector('#field-map');
    this.fieldMap = map ? new FieldMap(map) : null;
    this.lowHealth = document.querySelector('#low-health');
    this.chillEdge = document.querySelector('#afflict-chill');
    this.healEdge = document.querySelector('#afflict-heal');
    this.dash = document.querySelector('#dash-ability');
    const dashIcon = this.dash?.querySelector('.ability-icon');
    if (dashIcon) dashIcon.innerHTML = iconSvg('dash');
    this.ultimate = document.querySelector('#ultimate-ability');
    const ultimateIcon = this.ultimate?.querySelector('.ability-icon');
    if (ultimateIcon) ultimateIcon.innerHTML = iconSvg('sunder');
    this.ultimateShown = 'sunder';
    this.ultimateReady = false;
    // The same standard cooldown tile follows the operator between all
    // three siege machines; it never replaces the Spellblade's own abilities.
    this.flightSkillTile=document.createElement('div');
    this.flightSkillTile.className='ability siege-skill-ability ready';
    this.flightSkillTile.hidden=true;
    this.flightSkillTile.innerHTML='<span class="ability-icon"></span><b>U</b><em>FIRE AWAY</em><strong>READY</strong>';
    // Medescision's harpoon, let go and Leap, on the same tiles, before its Skill (desktop; touch has its buttons)
    this.medescisionTiles=['fire','release','leap'].map((slot)=>{
      const tile=document.createElement('div');
      tile.className='ability siege-skill-ability med-control-ability ready';
      tile.dataset.medControl=slot;
      tile.hidden=true;
      tile.innerHTML='<span class="ability-icon"></span><b></b><em></em><strong></strong>';
      this.spell.parentElement?.append(tile);
      return tile;
    });
    this.spell.parentElement?.append(this.flightSkillTile);
    this.ballistaSweepTile=document.createElement('div');
    this.ballistaSweepTile.className='ability siege-skill-ability siege-sweep-ability ready';
    this.ballistaSweepTile.hidden=true;
    this.ballistaSweepTile.innerHTML='<span class="ability-icon"></span><b>E</b><em>SHARP TURN</em><strong>READY</strong>';
    this.ballistaSweepTile.querySelector('.ability-icon').innerHTML=iconSvg('siegeSweep');
    this.flightSkillTile.parentElement?.append(this.ballistaSweepTile);
    this.ballistaInstruments=document.createElement('div');
    this.ballistaInstruments.className='ballista-desktop-instruments';
    this.ballistaInstruments.hidden=true;
    this.ballistaInstruments.innerHTML=
      '<div class="bi-inst-chip" data-bi-inst="primary"><b>LMB</b><span data-bi-label>BOLT I</span><i data-bi-cd></i></div>'+
      '<div class="bi-inst-chip" data-bi-inst="deploy"><b>X</b><span data-bi-label>DEPLOY</span></div>'+
      '<div class="bi-inst-chip" data-bi-inst="secondary"><b>RMB</b><span data-bi-label>BOLT II</span></div>'+
      '<div class="bi-inst-chip" data-bi-inst="focus" hidden><b>B</b><span data-bi-label>MAIN</span></div>'+
      '<div class="bi-inst-chip" data-bi-inst="view"><b>Z</b><span data-bi-label>VIEW</span></div>';
    this.flightSkillTile.parentElement?.append(this.ballistaInstruments);
    this.staggerTrack = document.querySelector('#stagger-track');
    this.staggerFill = document.querySelector('#stagger-fill');
    this.armour = document.querySelector('#health-armour');
    this.healthScorched = document.querySelector('#health-scorched');
    this.armourPlates = [...(this.armour?.querySelectorAll('.armour-plate') ?? [])];
    this.armourShown = -1;
    this.matchInfo = document.querySelector('#match-info');
    this.duelScore = document.querySelector('#duel-score');
    this.duelMine = this.duelScore?.querySelector('[data-duel-mine]');
    this.duelTheirs = this.duelScore?.querySelector('[data-duel-theirs]');
    this.breakthroughHud = document.createElement('div');
    this.breakthroughHud.id = 'breakthrough-hud';
    this.breakthroughHud.className = 'breakthrough-hud hidden';
    this.breakthroughHud.innerHTML = `
      <div class="bt-header">
        <span class="bt-team-badge" data-bt-team>ATTACKERS</span>
        <span class="bt-phase" data-bt-phase>OBJECTIVE 1 OF 2</span>
        <span class="bt-clock" data-bt-clock>5:00</span>
      </div>
      <div class="bt-main">
        <strong class="bt-obj-name" data-bt-name>THE OUTER GATE</strong>
        <em class="bt-state-pill" data-bt-state>CAPTURE</em>
      </div>
      <div class="bt-bar-track"><div class="bt-bar-fill" data-bt-fill></div></div>
      <div class="bt-footer">
        <small data-bt-directive>Capture The Outer Gate</small>
        <small data-bt-counts></small>
      </div>
    `;
    if (this.root?.append) {
      this.root.append(this.breakthroughHud);
    } else {
      this.root?.appendChild?.(this.breakthroughHud);
    }

    this.objectiveWaypoint = document.createElement('div');
    this.objectiveWaypoint.id = 'objective-waypoint';
    this.objectiveWaypoint.className = 'objective-waypoint hidden';
    this.objectiveWaypoint.innerHTML = `<i class="wp-diamond"></i><b data-wp-name>OUTER GATE</b><span data-wp-meta>24m</span>`;
    if (this.root?.append) {
      this.root.append(this.objectiveWaypoint);
    } else {
      this.root?.appendChild?.(this.objectiveWaypoint);
    }

    this.rivalWaypoint = document.createElement('div');
    this.rivalWaypoint.id = 'rival-waypoint';
    this.rivalWaypoint.className = 'rival-waypoint hidden';
    this.rivalWaypoint.innerHTML = `<i class="rival-wp-pointer"></i><b data-rival-name>RIVAL</b><span data-rival-dist>34 m</span>`;
    if (this.root?.append) {
      this.root.append(this.rivalWaypoint);
    } else {
      this.root?.appendChild?.(this.rivalWaypoint);
    }
    this.feed = document.querySelector('#kill-feed');
    this.crosshair = document.querySelector('#crosshair');
    this.siegeSight=document.createElement('div');this.siegeSight.className='siege-sight';this.siegeSight.hidden=true;
    this.siegeSight.innerHTML='<div class="siege-primary"><svg viewBox="0 0 40 40" aria-hidden="true"><path class="main-mark" d="M13 10H8V30H13M27 10H32V30H27M11 14V26M29 14V26"/><path class="upper-mark" d="M20 9L31 20L20 31L9 20ZM20 5V9M20 31V35"/></svg><b></b><small></small></div><div class="siege-secondary" aria-hidden="true">⌄</div>';
    this.root.append(this.siegeSight);
    this.siegeContextPrompt=document.createElement('button');
    this.siegeContextPrompt.type='button';
    this.siegeContextPrompt.className='siege-context-prompt';
    this.siegeContextPrompt.hidden=true;
    this.siegeContextPrompt.disabled=true;
    this.siegeContextPrompt.innerHTML='<strong></strong><small></small>';
    this.siegeContextPrompt.addEventListener?.('click',()=>{
      if(!this.siegeContextPrompt.disabled&&this.siegeContextAction)
        this.onSiegeContextAction?.(this.siegeContextAction);
    });
    this.root.append(this.siegeContextPrompt);
    this.flash = document.querySelector('#status-flash');
    this.subtitleLine = document.querySelector('#subtitle');
    this.deathCard = document.querySelector('#death-card');
    this.deathKiller = document.querySelector('#death-killer');
    this.deathHow = document.querySelector('#death-how');
    this.deathLeft = document.querySelector('#death-left');
    this.deathTimer = document.querySelector('#death-timer');
    this.debug = document.querySelector('#debug');
    this.scoreboard = document.querySelector('#scoreboard');
    this.pointerHint = document.querySelector('#pointer-hint');
    this.displayedTrail = 100;
    this.feedTimers = [];
    this.preparedPanel = document.createElement('div');
    this.preparedPanel.className = 'prepared-spells';
    this.preparedPanel.hidden = true;
    this.siegeBladesHud = document.createElement('div');
    this.siegeBladesHud.id = 'siege-blades-hud';
    this.siegeBladesHud.className = 'siege-blades-hud hidden';
    this.siegeBladesHud.innerHTML = `
      <div class="sb-header">
        <span class="sb-badge" data-sb-format>ROUND 1 OF 3</span>
        <span class="sb-clock" data-sb-clock>3:00</span>
      </div>
      <div class="sb-score-row">
        <div class="sb-team-score sb-azure"><span class="sb-team-tag">AZURE</span><b data-sb-azure>0</b></div>
        <div class="sb-vs">VS</div>
        <div class="sb-team-score sb-crimson"><b data-sb-crimson>0</b><span class="sb-team-tag">CRIMSON</span></div>
      </div>
      <div class="sb-banner hidden" data-sb-banner></div>
      <div class="sb-overtime hidden" data-sb-overtime>
        <div class="sb-ot-title"><span>OVERTIME ENGAGEMENT ZONE</span><strong data-sb-ot-status>UNCONTESTED</strong></div>
        <div class="sb-ot-track"><div class="sb-ot-fill" data-sb-ot-fill style="width:0%"></div></div>
        <small class="sb-ot-hint hidden" data-sb-ot-hint>ALTITUDE LIMIT 4m · DESCENT REQUIRED TO CONTEST</small>
      </div>
    `;
    this.statusStack = document.createElement('div');
    this.statusStack.className = 'hud-status-stack';
    this.statusStack.append(this.matchInfo, this.duelScore, this.breakthroughHud, this.siegeBladesHud, this.preparedPanel);
    this.siegeMachinePicker = new SiegeMachinePicker(this.root, machine => this.onSiegeMachineChosen?.(machine), {
      selections: () => this.siegeSkillSelections?.() ?? {}, onSkill: (slot, skill) => this.onSiegeSkillPicked?.(slot, skill) });
    this.ballistaPanel = document.createElement('div');
    this.ballistaPanel.className = 'ballista-hud';
    this.ballistaPanel.hidden = true;
    this.ballistaPanel.innerHTML = '<strong></strong><span></span><label class=drive-pressure hidden>DRIVE PRESSURE <output></output><progress max=100></progress></label><small></small>';
    this.statusStack.append(this.ballistaPanel);
    this.uprootedOutriggersPanel=document.createElement('div');
    this.uprootedOutriggersPanel.className='uprooted-outriggers-indicator';
    this.uprootedOutriggersPanel.hidden=true;
    this.uprootedOutriggersPanel.setAttribute('role','status');
    this.uprootedOutriggersPanel.innerHTML='<strong>OUTRIGGERS UPROOTED</strong><span></span><progress max="1" value="1"></progress>';
    this.root.append(this.uprootedOutriggersPanel);
    // Flight instruments belong beside personal health, not in a second
    // six-column panel over the forward sightline. Skill readiness lives on
    // its actual button; the mounted machine gauge continues to show hull.
    this.flightChargeRail = document.createElement('div');
    this.flightChargeRail.className = 'flight-charge-rail';
    this.flightChargeRail.hidden = true;
    this.flightChargeRail.innerHTML = `
      <div class="flight-charge-heading"><span>FLIGHT CHARGE</span><output data-flight-charge>100</output></div>
      <div class="flight-charge-track"><div class="flight-charge-fill" data-flight-charge-fill></div></div>
      <div class="flight-mini-telemetry"><span>ALT <output data-flight-alt>0.0</output>m</span><span>SPIN <output data-flight-rpm>0</output> RPM</span><span class="flight-desktop-ammo">AMMO <output data-flight-ammo>${FLIGHT_REPEATER.capacity}</output></span></div>
      <small class="flight-inline-warning" hidden data-flight-warning></small>
    `;
    this.guardBlock.append(this.flightChargeRail);
    this.root.append(this.statusStack);
    this.afflictionPanel = new AfflictionPanel(this.root);
    this.trialPanel = document.createElement('div');
    this.trialPanel.className = 'renown-trial-hud';
    this.trialPanel.id = 'renown-trial-hud';
    this.trialPanel.hidden = true;
    this.trialPanel.setAttribute('role', 'status');
    this.trialPanel.setAttribute('aria-live', 'polite');
    this.trialPanel.innerHTML =
      '<small class="trial-header" data-trial-header></small>' +
      '<strong class="trial-title" data-trial-title></strong>' +
      '<output class="trial-clock" data-trial-clock></output>' +
      '<small class="trial-details" data-trial-details></small>' +
      '<q class="trial-line" data-trial-line hidden></q>' +
      '<small class="trial-footer" data-trial-footer></small>';
    this.root.append(this.trialPanel);
    this.machineGauge = document.createElement('div');
    this.machineGauge.className = 'machine-gauge';
    this.machineGauge.hidden = true;
    this.machineGauge.setAttribute('role','meter');
    // A faceted three-member structural arch for each independent flight
    // brace. No additional virtual hit points: every number is server HP.
    const flightBrace=(side,short)=>`
      <div class="flight-brace-widget flight-brace-${side}" data-brace-side="${side}">
        <svg class="flight-brace-arch" viewBox="0 0 76 45" aria-hidden="true">
          <path class="flight-brace-panel flight-brace-leg" d="M3 41 11 16 24 8 29 16 20 23 12 43Z"/>
          <path class="flight-brace-panel flight-brace-cap" d="M22 8H52L61 16 54 23H21L14 16Z"/>
          <path class="flight-brace-panel flight-brace-leg" d="M52 8 65 16 73 41 64 43 56 23 47 16Z"/>
          <path class="flight-brace-ridge" d="M11 40 18 20 24 15H51L58 20 65 40"/>
        </svg>
        <div class="flight-brace-reading"><span>${short} BRACE</span><b data-brace-hp>80/80</b></div>
        <div class="flight-brace-track"><i data-brace-fill></i></div>
      </div>`;
    // Compact miniature top-down schematic (reduces vertical footprint by ~48%
    // vs stacked text rows while preserving all 6 wheels + 4 outriggers + HP tooltips).
    const wheelSpots=[
      {id:'Wheel_FL',x:12,y:12},{id:'Wheel_FR',x:52,y:12},
      {id:'Wheel_ML',x:12,y:21},{id:'Wheel_MR',x:52,y:21},
      {id:'Wheel_RL',x:12,y:30},{id:'Wheel_RR',x:52,y:30},
    ];
    const stabSpots=[
      {id:'Stabilizer_FL',x:4,y:6,w:10,h:4,ax:17,ay:10},
      {id:'Stabilizer_FR',x:50,y:6,w:10,h:4,ax:47,ay:10},
      {id:'Stabilizer_RL',x:4,y:32,w:10,h:4,ax:17,ay:32},
      {id:'Stabilizer_RR',x:50,y:32,w:10,h:4,ax:47,ay:32},
    ];
    const bibyeSchematic=
      '<div class="bibye-parts bibye-schematic" data-bibye-parts data-mode="MOBILE" hidden>'+
        '<svg viewBox="0 0 64 42" class="bibye-schematic-svg" aria-hidden="true">'+
          '<path class="bibye-schem-bow" d="M18 11 Q32 3 46 11"/>'+
          '<rect class="bibye-schem-hull" x="21" y="9" width="22" height="24" rx="2"/>'+
          '<line class="bibye-schem-rail" x1="32" y1="4" x2="32" y2="36"/>'+
          stabSpots.map(s=>`<g class="bibye-part bibye-part-stab" data-part-id="${s.id}" data-part-state="intact" style="--ax:${s.ax}px;--ay:${s.ay}px"><rect x="${s.x}" y="${s.y}" width="${s.w}" height="${s.h}" rx="1.2"/></g>`).join('')+
          wheelSpots.map(w=>`<g class="bibye-part bibye-part-wheel" data-part-id="${w.id}" data-part-state="intact"><rect x="${w.x-3}" y="${w.y-3.5}" width="6" height="7" rx="1.2"/></g>`).join('')+
        '</svg>'+
      '</div>';
    this.partLastHp=new Map();
    this.partHitTimers=new Map();
    const dragoonDeckHtml =
      '<div class="dragoon-deck" data-dragoon-deck hidden>' +
        '<div class="dragoon-crew-pod" data-dragoon-crew>' +
          '<div class="dragoon-crew-grid">' +
            '<div class="dragoon-seat" data-seat="L1"><i></i><b>L1</b><svg viewBox="0 0 24 24" class="dragoon-inf-ring"><circle class="ring-bg" cx="12" cy="12" r="10"/><circle class="ring-arc" cx="12" cy="12" r="10"/></svg></div>' +
            '<div class="dragoon-seat" data-seat="R1"><i></i><b>R1</b><svg viewBox="0 0 24 24" class="dragoon-inf-ring"><circle class="ring-bg" cx="12" cy="12" r="10"/><circle class="ring-arc" cx="12" cy="12" r="10"/></svg></div>' +
            '<div class="dragoon-seat is-op" data-seat="OP"><i></i><b>OP</b><svg viewBox="0 0 24 24" class="dragoon-inf-ring"><circle class="ring-bg" cx="12" cy="12" r="10"/><circle class="ring-arc" cx="12" cy="12" r="10"/></svg></div>' +
            '<div class="dragoon-seat" data-seat="L2"><i></i><b>L2</b><svg viewBox="0 0 24 24" class="dragoon-inf-ring"><circle class="ring-bg" cx="12" cy="12" r="10"/><circle class="ring-arc" cx="12" cy="12" r="10"/></svg></div>' +
            '<div class="dragoon-seat" data-seat="R2"><i></i><b>R2</b><svg viewBox="0 0 24 24" class="dragoon-inf-ring"><circle class="ring-bg" cx="12" cy="12" r="10"/><circle class="ring-arc" cx="12" cy="12" r="10"/></svg></div>' +
          '</div>' +
          '<div class="dragoon-inf-strip" data-dragoon-infusions></div>' +
        '</div>' +
        '<div class="dragoon-bars">' +
          '<div class="dragoon-bar-row"><div class="dragoon-bar-head"><span>HULL</span><output data-dg-hull-val></output></div><div class="dragoon-track"><div class="dragoon-fill is-hull" data-dg-hull-fill></div></div></div>' +
          '<div class="dragoon-bar-row"><div class="dragoon-bar-head"><span>FUEL</span><output data-dg-fuel-val></output></div><div class="dragoon-track is-fuel"><div class="dragoon-fill is-fuel" data-dg-fuel-fill></div><div class="dragoon-fuel-disabled" data-dg-fuel-disabled></div></div></div>' +
          '<div class="dragoon-bar-row"><div class="dragoon-bar-head"><span>FURNACE</span><output data-dg-heat-val></output></div><div class="dragoon-track is-heat"><div class="dragoon-heat-overzone" data-dg-heat-overzone></div><div class="dragoon-fill is-heat" data-dg-heat-fill></div><div class="dragoon-fill is-heat-over" data-dg-heat-overfill></div><i class="dragoon-heat-danger-tick" data-dg-heat-tick></i></div></div>' +
          '<div class="dragoon-comp-strip" data-dragoon-comps></div>' +
        '</div>' +
        '<div class="dragoon-deck-actions" data-dragoon-actions>' +
          '<div class="dragoon-act" data-dg-act="spray"><em></em><b>LMB</b><small></small></div>' +
          '<div class="dragoon-act" data-dg-act="leap"><em></em><b>SPC</b><small></small></div>' +
          '<div class="dragoon-act" data-dg-act="steam"><em></em><b>RMB</b><small></small></div>' +
          '<div class="dragoon-act" data-dg-act="campFire"><em></em><b>C</b><small></small></div>' +
          '<div class="dragoon-act is-skill" data-dg-act="skill"><em></em><b>U</b><small></small></div>' +
          '<div class="dragoon-act is-rite" data-dg-act="rite" hidden><em></em><b>R</b><small></small></div>' +
          '<div class="dragoon-act is-pax" data-dg-act="leave" hidden><em></em><b>T</b><small>EVAC</small></div>' +
        '</div>' +
      '</div>';
    this.machineGauge.innerHTML =
      '<div class="machine-pitch"><i class="machine-pitch-line"></i><output data-ram-pitch>0°</output></div>'+ 
      '<small class="machine-piston" data-machine-piston></small>'+
      '<div class="machine-health-assembly">'+
        flightBrace('left','L')+
        '<div class="machine-health-main"><div class="machine-health-head"><b data-machine-name></b><output data-machine-hp></output></div>'+
        '<div class="machine-health-track"><div class="machine-health-fill" data-machine-fill></div></div>'+
        '<div class="flight-rotor-mini"><span>ROTOR <output data-flight-rotor-hp>100/100</output></span><div class="flight-rotor-track"><i data-flight-rotor-fill></i></div></div>'+
        '<div class="machine-reserves" data-machine-reserves>'+
          [0,1].map(i=>'<div class="machine-reserve" data-reserve="'+i+'"><span><b data-reserve-name></b> <output data-reserve-value></output></span><div class="machine-reserve-track"><i data-reserve-fill></i></div></div>').join('')+
        '</div>'+
        '</div>'+
        bibyeSchematic+
        flightBrace('right','R')+
        '<div class="machine-component"><div class="machine-health-head"><b data-component-name></b><output data-component-hp></output></div>'+
        '<div class="machine-health-track"><div class="machine-health-fill" data-component-fill></div></div></div>'+
      '</div>'+
      dragoonDeckHtml+
      '<small class="machine-gauge-context" data-machine-context></small>';
    this.root.append(this.machineGauge);
    // Track real wrapping as subtitles change, including multi-beat lines and
    // changes in viewport width. The health gauge reserves the measured room.
    this.captionResize = globalThis.ResizeObserver
      ? new ResizeObserver(() => this.#syncMachineCaptionClearance()) : null;
    this.captionResize?.observe(this.subtitleLine);
    // Health is anchored to the bottom safe area. Its ACTUAL wrapped height,
    // not a guessed number, reserves a separate subtitle lane above it.
    this.captionResize?.observe(this.machineGauge);
    this.laneResize = globalThis.ResizeObserver ? new ResizeObserver(() => this.#syncGaugeLane()) : null;
    globalThis.addEventListener?.('resize', () => this.#syncGaugeLane());
    this.driveHousing = document.createElement('div');
    this.driveHousing.className = 'drive-housing';
    this.driveHousing.hidden = true;
    this.driveHousing.innerHTML = '<div class="drive-housing-head"><b>DRIVE PRESSURE</b><output data-drive-value></output></div>'+
      '<div class="drive-housing-track"><div class="drive-housing-fill" data-drive-fill></div></div>';
    this.root.append(this.driveHousing);
    this.flightTargetMarker=document.createElement('div');
    this.flightTargetMarker.className='flight-target-marker';
    this.flightTargetMarker.hidden=true;
    this.flightTargetMarker.setAttribute('role','status');
    this.flightTargetMarker.innerHTML=
      '<div class="flight-target-brackets" aria-hidden="true"><i></i><i></i><i></i><i></i></div>'+
      '<strong class="flight-target-name"></strong><small class="flight-target-state"></small>'+
      '<span class="flight-target-pointer" aria-hidden="true"></span>';
    this.root.append(this.flightTargetMarker);
    this.preparedSelector = null;
    // with a mouse and keyboard, the prepared spells stand as a rack of tiles over the Q, E and R tiles (on touch they
    // keep their own place: the touch layout has no ability tiles)
    this.abilityRow = this.spell?.parentElement ?? null;
    if (this.abilityRow) this.laneResize?.observe(this.abilityRow);
    this.preparedDocked = false;
  }

  show() { this.root.classList.remove('hidden'); this.root.setAttribute('aria-hidden', 'false'); }
  hide() { this.root.classList.add('hidden'); this.root.setAttribute('aria-hidden', 'true'); this.clearHit(); this.afflictionPanel.clear(); this.siegeMachinePicker.hide(); this.root.classList.remove('siege-choosing'); globalThis.document?.body?.classList.remove('siege-drafting'); }
  cycleAfflictionDetails() { this.afflictionPanel.cycle(); }
  setPointerLocked(locked) {
    this.pointerHint.classList.toggle('hidden', Boolean(locked) || Boolean(this.suppressPointerHint));
    this.root.classList.toggle('pointer-locked', Boolean(locked));
  }

  setInspectionMode(active) {
    this.suppressPointerHint = Boolean(active);
    if (active) this.pointerHint?.classList.add('hidden');
  }

  update(local, snapshot, serverNow) {
    if (!local) { this.afflictionPanel.clear(); this.siegeMachinePicker.hide(); this.root.classList.remove('siege-choosing'); return; }
    const choosing = this.siegeMachinePicker.update(snapshot, local.id, serverNow);
    this.root.classList.toggle('siege-choosing', choosing);
    // (a Siege round opens on its draft, which names the arena: the full-screen arena gate would hide its first seconds)
    globalThis.document?.body?.classList.toggle('siege-drafting', choosing);
    this.afflictionPanel.update(local, serverNow);
    const hp = Math.max(0, Math.min(100, local.health));
    say(this.healthValue, String(Math.ceil(hp)));
    this.healthFill.style.width = `${hp}%`;
    // Health that cannot come back in this life, whatever took it: that much of the bar itself is burnt out, cracked
    // and molten (as the ground is that Flight Like Hell has flown over), and it flares as more of it goes.
    const lost = scorchedShare(local);
    if (this.healthScorched && lost !== this.lostHealth) {
      this.armour.classList.toggle('scorched', lost > 0);
      this.armour.style.setProperty('--lost', `${lost.toFixed(1)}%`);
      if (lost > (this.lostHealth ?? 0)) {
        this.armour.classList.remove('scorching'); void this.armour.offsetWidth; this.armour.classList.add('scorching');
      }
      this.lostHealth = lost;
    }
    // The invulnerable 1-HP segment is a real part of the health bar, not
    // an on-screen warning. Its state is the same pure rule as the host's.
    this.armour?.classList.toggle('steel-floor',oneHitSteelFloorActive(local,serverNow));
    this.displayedTrail += (hp - this.displayedTrail) * 0.035;
    if (!local.alive || hp <= 0) this.displayedTrail = 0;
    else if (hp < this.displayedTrail) this.displayedTrail = Math.max(hp, this.displayedTrail - 0.25);
    else this.displayedTrail = hp;
    this.healthTrail.style.width = `${this.displayedTrail}%`;
    // badly hurt: the edges of the view keep a slow pulse, stronger the lower it gets
    const low = local.alive && hp < 35 ? (35 - hp) / 35 : 0;
    if (this.lowHealth) {
      this.lowHealth.classList.toggle('on', low > 0);
      this.lowHealth.style.setProperty('--low', low.toFixed(2));
    }

    const guard = Math.max(0, Math.min(100, local.guardStamina));
    this.guardFill.style.width = `${guard}%`;
    say(this.guardLabel, (local.staggerUntil ?? 0) > serverNow ? 'GUARD · STAGGERED'
      : local.guarding && local.sprinting ? 'GUARD + SPRINT'
        : local.guarding ? 'GUARDING' : local.sprinting ? 'SPRINTING'
          : guard < SPRINT.restartStamina ? 'GUARD · WINDED' : 'GUARD · STAMINA');
    // balance lost: a thin bar under the stamina, filling toward the break (red and pulsing near it)
    const stagger = Math.max(0, Math.min(1, (local.stagger?.level ?? 0) / STAGGER.max));
    const breaks = stagger * STAGGER.max / (local.stagger?.max ?? STAGGER.max);
    if (this.staggerFill) {
      this.staggerFill.style.width = `${(stagger * 100).toFixed(1)}%`;
      this.staggerTrack.classList.toggle('shown', stagger > 0.01);
      this.staggerTrack.classList.toggle('warn', breaks >= 0.72);
      this.staggerTrack.classList.toggle('recovering', (local.stagger?.recoverUntil ?? -Infinity) > serverNow);
    }
    const inFlight = Boolean(local.alive && local.operatingFightFlightId);
    this.guardBlock.classList.toggle('faded', !inFlight && !local.guarding && !local.sprinting && guard >= 99.5 && stagger <= 0.01);
    this.guardBlock.classList.toggle('flight-persistent', inFlight);
    this.guardBlock.classList.toggle('sprinting', Boolean(local.sprinting));
    this.guardBlock.classList.toggle('winded', !local.sprinting && guard < SPRINT.restartStamina);

    // the Q tile shows whichever spell was carried in from the Armory; while it cools, the key is the gauntlet's (the
    // fist on the tile, the spell's own mark small in its corner, its cooldown still counting down)
    const spell = spellFor(local.spell);
    // (in the Practice Yard the key stays the spell's while it cools: it comes back after a moment)
    const practice = snapshot?.mode === 'PRACTICE' && !snapshot.tutorial;
    const prepared = preparedSpellView(local, serverNow);
    const currentPrepared = prepared.spells.find((entry) => entry.current);
    const cooling = !prepared.visible && !local.preparedSpellSelected && (local.spellReadyAt ?? 0) - serverNow > 0.01 && !practice;
    this.#preparedSpells(prepared);
    const shield = shieldTileView(local);
    const face = shield ? `${spell.id}:${shield.label}` : `${spell.id}:${cooling ? 'fist' : 'spell'}`;
    if (shield && this.spell.dataset.face !== face) {
      this.spell.dataset.face = face;
      this.spell.dataset.spell = spell.id;
      this.spell.classList.toggle('fist', shield.fist);
      say(this.spellLabel, shield.label);
      this.spellIcon.innerHTML = iconSvg(shield.icon);
      if (this.spellBadge) this.spellBadge.innerHTML = shield.badge ? iconSvg(shield.badge) : '';
    } else if (this.spell.dataset.face !== face) {
      this.spell.dataset.face = face;
      this.spell.dataset.spell = spell.id;
      this.spell.classList.toggle('fist', cooling);
      say(this.spellLabel, cooling ? 'GAUNTLET' : (spell.short ?? spell.label).toUpperCase());
      this.spellIcon.innerHTML = iconSvg(cooling ? 'gauntlet' : spell.id);
      if (this.spellBadge) this.spellBadge.innerHTML = cooling ? iconSvg(spell.id) : '';
    }
    this.#ability(this.spell, prepared.visible ? currentPrepared?.remaining ?? 0 : Math.max(0, (local.spellReadyAt ?? 0) - serverNow), spell.cooldownSec);
    if (shield) {
      // (no cooldown: the tile empties as the shield is worn away)
      say(this.spell.querySelector('strong'), shield.status);
      this.spell.style.setProperty('--cooldown', String(1 - shield.share));
      this.spell.classList.toggle('ready', !shield.fist);
    }
    this.spell.classList.toggle('shield-low', Boolean(shield && !shield.fist && shield.share < 0.35));
    this.spell.classList.toggle('prepared-current', prepared.visible);
    this.spell.classList.toggle('preselect', prepared.phase === 'startup');
    // Flight to the Valkyrie uses the very same configurable E binding, not
    // the Spellblade's ground Dash cooldown. Give it a real visible tile.
    const flightMachine=inFlight?(snapshot?.machines?.find(m=>m?.id===local.operatingFightFlightId)??snapshot?.fightFlight):null;
    const dashFace=inFlight?'flightDash':'dash';
    if(this.dash.dataset.face!==dashFace){
      this.dash.dataset.face=dashFace;
      this.dash.querySelector('.ability-icon').innerHTML=iconSvg(dashFace);
      say(this.dash.querySelector('em'), inFlight?'FLIGHT DASH':'DASH');
    }
    this.#ability(this.dash,inFlight?0:Math.max(0,local.dashReadyAt-serverNow));
    const flightDashActive=Boolean(inFlight&&flightMachine?.offensiveRun);
    this.dash.classList.toggle('active',flightDashActive);
    if(inFlight)say(this.dash.querySelector('strong'), flightDashActive?'DASHING':flightMachine?.runGroundPhase==='SPINUP'?'SPINNING':'READY');
    // the real cooldown counts down as in a match; the yard's mark says why the key works anyway
    this.spell.classList.toggle('practice', practiceOverride(local, 'spell', serverNow, practice));
    this.dash.classList.toggle('practice', !inFlight&&practiceOverride(local, 'dash', serverNow, practice));
    this.#ultimate(local, serverNow, practice);
    showRust(local, { tiles: [this.spell, inFlight ? null : this.dash], dash: this.dash, guard: this.guardTrack ??= document.querySelector('.guard-track'), balance: this.staggerTrack, health: this.armour });
    this.#weather(local, serverNow);
    this.#armour(steelStrength(local.steel, serverNow), local.steel?.calledAt);
    say(this.matchInfo, matchInfoText(snapshot, serverNow));
    this.fieldMap?.update(snapshot, local, serverNow, this.viewYaw ?? local.yaw ?? 0);
    if (snapshot?.mode === 'EDGE_OF_VICTORY' && local.alive && snapshot.edgeOfVictory?.pickups?.length) {
      const nearby = snapshot.edgeOfVictory.pickups.filter(p=>p.available&&p.kind==='spell')
        .map(p=>({...p,distance:Math.hypot(p.position.x-local.position.x,p.position.z-local.position.z)}))
        .sort((a,b)=>a.distance-b.distance)[0];
      if(nearby && nearby.distance<22) this.matchInfo.textContent += ' · '+nearby.spell.toUpperCase()+' '+Math.round(nearby.distance)+'m';
    }
    const siege = dragOonHudView(local,snapshot,serverNow,this.ballistaControls)??fightFlightHudView(local,snapshot,serverNow,this.ballistaControls)??soFistHudView(local,snapshot,serverNow,this.ballistaControls)??biByeHudView(local, snapshot, serverNow, this.ballistaControls);
    const inDragOon=Boolean(local?.alive&&(local.operatingDragOonId||local.aboardDragOonId));
    this.root.classList.toggle('ballista-mounted', Boolean(local?.alive && (local.operatingBallistaId||local.operatingRamId||local.operatingFightFlightId||inDragOon||local.operatingMedescisionId)));
    this.root.classList.toggle('flight-mounted', Boolean(local?.alive && local.operatingFightFlightId));
    this.root.classList.toggle('dragoon-mounted', inDragOon);
    this.root.classList.toggle('medescision-mounted', Boolean(local?.alive && local.operatingMedescisionId));
    this.root.classList.toggle('dragoon-passenger', Boolean(local?.alive && local.aboardDragOonId));
    const gauge = machineGaugeView(local, snapshot, serverNow, this.ballistaControls);
    this.root.classList.toggle('ram-mounted', gauge?.kind === 'ram' || gauge?.kind === 'dragoon');
    const gaugeVisibilityChanged = this.machineGauge.hidden !== !gauge;
    this.machineGauge.hidden = !gauge;
    if (gaugeVisibilityChanged) this.#syncMachineCaptionClearance();
    if (gaugeVisibilityChanged || (gauge && this.machineGauge.dataset.kind !== gauge.kind)) this.#gaugeLaneDue = true;
    this.driveHousing.hidden = !gauge?.pressure || gauge?.kind === 'dragoon';
    if (this.#gaugeLaneDue) { this.#gaugeLaneDue = false; queueMicrotask(() => this.#syncGaugeLane()); }
    if (gauge) {
      const el = this.machineGauge;
      el.classList.toggle('gauge-new', el.dataset.machineId !== String(gauge.id));
      el.dataset.kind = gauge.kind;
      el.dataset.machineId = String(gauge.id);
      el.dataset.component = gauge.component ? gauge.component.label : 'none';
      el.dataset.componentState = gauge.component?.state ?? 'none';
      say(el.querySelector('[data-machine-name]'), gauge.title);
      say(el.querySelector('[data-machine-hp]'), machineGaugeNumber(gauge.health) + '/' + machineGaugeNumber(gauge.maxHealth));
      el.querySelector('[data-machine-fill]').style.width = gauge.percent.toFixed(2) + '%';
      say(el.querySelector('[data-machine-context]'), gauge.context);
      say(el.querySelector('[data-machine-piston]'), gauge.piston);
      el.setAttribute('aria-valuemin', '0');
      el.setAttribute('aria-valuemax', String(gauge.maxHealth));
      el.setAttribute('aria-valuenow', String(gauge.health));
      el.setAttribute('aria-label', gauge.title + ' ' +
        machineGaugeNumber(gauge.health) + ' of ' + machineGaugeNumber(gauge.maxHealth) + ' HP');
      if (gauge.component) {
        say(el.querySelector('[data-component-name]'), gauge.component.label);
        say(el.querySelector('[data-component-hp]'), machineGaugeNumber(gauge.component.health) + '/' + machineGaugeNumber(gauge.component.maxHealth));
        el.querySelector('[data-component-fill]').style.width = gauge.component.percent.toFixed(2) + '%';
      }
      if(gauge.kind==='ballista'){
        const parts=el.querySelector('[data-bibye-parts]');
        parts.hidden=!(gauge.parts?.wheels?.length||gauge.parts?.stabilizers?.length);
        parts.dataset.mode=gauge.mode??'MOBILE';
        for(const part of [...(gauge.parts?.wheels??[]),...(gauge.parts?.stabilizers??[])]){
          const widget=parts.querySelector('[data-part-id="'+part.id+'"]');
          if(!widget)continue;
          const prevHp=this.partLastHp.get(part.id);
          if(prevHp!=null&&part.health<prevHp){
            widget.classList.add('part-hit');
            clearTimeout(this.partHitTimers.get(part.id));
            this.partHitTimers.set(part.id,setTimeout(()=>widget.classList.remove('part-hit'),650));
          }
          this.partLastHp.set(part.id,part.health);
          widget.dataset.partState=part.state;
          const fill=widget.querySelector('[data-part-fill]');
          if(fill)fill.style.width=part.percent.toFixed(2)+'%';
          widget.style.setProperty('--hp-frac',(part.percent/100).toFixed(3));
          const label=part.id.replace('_',' ')+' · '+
            machineGaugeNumber(part.health)+'/'+machineGaugeNumber(part.maxHealth)+' HP';
          widget.setAttribute('title',label);
          widget.setAttribute('aria-label',label);
        }
      }
      if(gauge.kind==='flight'){
        for(const [side,data] of Object.entries(gauge.braces??{})){
          const arch=el.querySelector('[data-brace-side="'+side+'"]');
          if(!arch||!data)continue;
          arch.dataset.state=data.state;
          arch.style.setProperty('--brace-steel',Math.max(0,Math.min(1,data.steel??0)).toFixed(3));
          arch.setAttribute('aria-label',data.label+' '+machineGaugeNumber(data.health)+
            ' of '+machineGaugeNumber(data.maxHealth)+' HP');
          say(arch.querySelector('[data-brace-hp]'), machineGaugeNumber(data.health)+'/'+machineGaugeNumber(data.maxHealth));
          arch.querySelector('[data-brace-fill]').style.width=data.percent.toFixed(2)+'%';
        }
        const rotor=gauge.component;
        if(rotor){
          say(el.querySelector('[data-flight-rotor-hp]'), machineGaugeNumber(rotor.health)+'/'+machineGaugeNumber(rotor.maxHealth));
          el.querySelector('[data-flight-rotor-fill]').style.width=rotor.percent.toFixed(2)+'%';
        }
      }
      if (gauge.reserves) {
        gauge.reserves.forEach((meter, i) => {
          const row = el.querySelector('[data-reserve="' + i + '"]');
          if (!row) return;
          row.dataset.name = meter.label.toLowerCase();
          say(row.querySelector('[data-reserve-name]'), meter.label);
          say(row.querySelector('[data-reserve-value]'), machineGaugeNumber(meter.value) + '/' + machineGaugeNumber(meter.max));
          row.querySelector('[data-reserve-fill]').style.width = meter.percent.toFixed(2) + '%';
          row.setAttribute('aria-label', meter.label + ' ' + machineGaugeNumber(meter.value) + ' of ' + machineGaugeNumber(meter.max));
        });
      }
      if (gauge.kind === 'ram') {
        const pitch = Math.round(gauge.pitch);
        say(el.querySelector('[data-ram-pitch]'), (pitch > 0 ? '+' : '') + pitch + '°');
        el.style.setProperty('--ram-pitch', Math.max(-10, Math.min(50, gauge.pitch)).toFixed(2) + 'deg');
      }
      if (gauge.pressure && gauge.kind !== 'dragoon') {
        this.driveHousing.dataset.kind = gauge.kind;
        this.driveHousing.classList.toggle('overheated', Boolean(gauge.pressure.overheated));
        say(this.driveHousing.querySelector('.drive-housing-head b'), gauge.pressure.label ?? 'DRIVE PRESSURE');
        say(this.driveHousing.querySelector('[data-drive-value]'), machineGaugeNumber(gauge.pressure.value) + '/' + machineGaugeNumber(gauge.pressure.max));
        this.driveHousing.querySelector('[data-drive-fill]').style.width = gauge.pressure.percent.toFixed(2) + '%';
      }
      const dgDeck = el.querySelector('[data-dragoon-deck]');
      const dgAsm = el.querySelector('.machine-health-assembly');
      if (dgDeck && dgAsm) {
        const isDg = gauge.kind === 'dragoon' && Boolean(gauge.deck);
        dgDeck.hidden = !isDg;
        dgAsm.hidden = isDg;
        if (isDg) this.#renderDragOonDeck(dgDeck, gauge.deck);
      }
    }
    const isFlight = Boolean(siege?.isFlight);
    const medMine=local?.alive&&local.operatingMedescisionId&&!this.ballistaControls?.touch
      ?(snapshot?.medescisions?.find((m)=>m.id===local.operatingMedescisionId)
        ??(snapshot?.medescision?.id===local.operatingMedescisionId?snapshot.medescision:null)):null;
    const medTiles=medescisionControlTiles(medMine,this.ballistaControls?.bindings);
    this.medescisionTiles.forEach((tile,i)=>{
      const view=medTiles?.[i];
      tile.hidden=!view;
      if(!view)return;
      if(tile.dataset.icon!==view.icon){tile.dataset.icon=view.icon;tile.querySelector('.ability-icon').innerHTML=iconSvg(view.icon);}
      say(tile.querySelector('b'), view.key);
      say(tile.querySelector('em'), view.name);
      this.#ability(tile,view.remaining,view.total);
      say(tile.querySelector('strong'), view.state);
      tile.classList.toggle('active',view.active);
      tile.classList.toggle('blocked',view.blocked);
      tile.title=view.hint;
    });
    const mountedSkill=mountedSiegeSkillTile(local,snapshot,serverNow);
    this.flightSkillTile.hidden=!mountedSkill || gauge?.kind === 'dragoon';
    if(mountedSkill){
      const tile=this.flightSkillTile;
      const glyph=isFlight&&siege.skillIcon?siege.skillIcon:mountedSkill.icon;
      if(tile.dataset.icon!==glyph){
        tile.dataset.icon=glyph;
        tile.querySelector('.ability-icon').innerHTML=iconSvg(glyph);
      }
      say(tile.querySelector('em'), mountedSkill.name);
      // (Medescision's Skill is on its Dash key, E, as well: that is the one shown)
      const binds=this.ballistaControls?.bindings;
      const bound=mountedSkill.kind==='medescision'?(binds?.dash?.[0]??'KeyE'):binds?.siegeSkill?.[0];
      say(tile.querySelector('b'), bound?bound.replace(/^Key/,'').replace(/^Digit/,''):'U');
      this.#ability(tile,mountedSkill.active?0:mountedSkill.remaining,mountedSkill.total);
      tile.classList.toggle('active',mountedSkill.active);
      tile.classList.toggle('blocked',Boolean(mountedSkill.blocked));
      tile.classList.toggle('wide-name',mountedSkill.kind==='medescision');
      say(tile.querySelector('strong'), mountedSkill.state==='COOLDOWN'
        ?'COOLING':mountedSkill.state);
      tile.title=mountedSkill.hint;
    }
    // Mounted players already have HP/parts, U Skill and E Sharp Turn tiles.
    // The old 330px black instruction placard obscured the forward aim.
    this.ballistaPanel.hidden = !siege || Boolean(local.operatingBallistaId) ||
      Boolean(local.operatingRamId) || isFlight || gauge?.kind === 'ram' || gauge?.kind === 'dragoon';
    const prompt=hellpingContextPrompt(local,snapshot,this.ballistaControls?.bindings,serverNow)??restlessContextPrompt(local,snapshot,this.ballistaControls?.bindings);
    this.siegeContextPrompt.hidden=!prompt;
    this.siegeContextAction=prompt?.action??null;
    this.siegeContextPrompt.disabled=!prompt?.action;
    this.siegeContextPrompt.classList.toggle('is-actionable',Boolean(prompt?.action));
    if(prompt){
      this.siegeContextPrompt.dataset.kind=prompt.kind;
      this.siegeContextPrompt.setAttribute('aria-label',prompt.label+' · '+prompt.detail);
      say(this.siegeContextPrompt.querySelector('strong'), prompt.label);
      say(this.siegeContextPrompt.querySelector('small'), prompt.detail);
    }
    const bow=local.alive&&local.operatingBallistaId?(snapshot?.machines?.find(m=>m?.id===local.operatingBallistaId)??snapshot?.bibyeBallista):null;
    this.ballistaSweepTile.hidden=!bow;
    if(bow){
      const sweep=biByeSweepCooldownView(bow,serverNow);
      this.#ability(this.ballistaSweepTile,sweep.remaining,sweep.total);
      const key=this.ballistaControls?.bindings?.siegeSweep?.[0];
      say(this.ballistaSweepTile.querySelector('b'), key
        ?key.replace(/^Key/,'').replace(/^Digit/,''):'E');
      const active=Boolean(bow.sweep);
      this.ballistaSweepTile.classList.toggle('active',active);
      say(this.ballistaSweepTile.querySelector('strong'), active?(bow.sweep.phase==='settle'?'SETTLING':'TURNING'):
        sweep.remaining>.01?sweep.remaining.toFixed(1)+'s':'READY');
      this.ballistaSweepTile.title='A Sharp Turn · shares Bolt II recovery';
    }
    const inst=bow?biByeDesktopInstruments(bow,serverNow,this.ballistaControls):null;
    this.ballistaInstruments.hidden=!inst||Boolean(this.ballistaControls?.touch);
    if(inst&&!this.ballistaControls?.touch){
      const setChip=(name,keyTxt,labelTxt,{cd=0,disabled=false,hidden=false,state=''}={})=>{
        const chip=this.ballistaInstruments.querySelector(`[data-bi-inst="${name}"]`);
        if(!chip)return;
        chip.hidden=hidden;
        if(hidden)return;
        say(chip.querySelector('b'), keyTxt);
        say(chip.querySelector('[data-bi-label]'), labelTxt);
        chip.classList.toggle('is-disabled',Boolean(disabled));
        chip.dataset.state=state;
        const bar=chip.querySelector('[data-bi-cd]');
        if(bar)bar.style.setProperty('--cd',String(Math.max(0,Math.min(1,cd))));
      };
      setChip('primary',inst.primary.key,inst.primary.label,{
        cd:inst.primary.total>0?inst.primary.remaining/inst.primary.total:0,
        state:inst.primary.busy?'busy':inst.primary.remaining>.01?'cooling':'ready',
      });
      setChip('deploy',inst.deploy.key,inst.deploy.label,{
        disabled:inst.deploy.disabled,state:inst.deploy.state.toLowerCase(),
      });
      setChip('secondary',inst.secondary.key,inst.secondary.label,{
        state:inst.secondary.remaining>.01?'cooling':'ready',
      });
      setChip('focus',inst.secondary.focusKey,inst.secondary.focusTarget+' FOCUS',{
        hidden:!inst.secondary.focusAvailable,
      });
      setChip('view',inst.view.key,inst.view.label);
    }
    // the Practice Yard: a machine's attack and Skill go on regardless; the brass ∞ says so (siegePracticeMarks.mjs)
    const yard=siegePracticeMarks(local,snapshot,serverNow);
    this.medescisionTiles[0]?.classList.toggle('practice',yard.attack);
    this.flightSkillTile.classList.toggle('practice',yard.skill&&!this.flightSkillTile.hidden);
    this.ballistaInstruments.querySelector('[data-bi-inst="primary"]')?.classList.toggle('siege-practice',yard.attack);
    this.ballistaInstruments.querySelector('[data-bi-inst="secondary"]')?.classList.toggle('siege-practice',yard.skill);
    this.flightChargeRail?.querySelector('.flight-desktop-ammo')?.classList.toggle('siege-practice',yard.attack&&isFlight);
    this.root.querySelector('[data-dg-act="spray"]')?.classList.toggle('siege-practice',yard.attack);
    this.root.querySelector('[data-dg-act="skill"]')?.classList.toggle('siege-practice',yard.skill);
    this.root.querySelector('[data-dg-act="steam"]')?.classList.toggle('siege-practice',Boolean(yard.steam));
    const rowWidthNow=this.abilityRow?.offsetWidth??0;
    if(rowWidthNow!==this.lastAbilityRowWidth){
      this.lastAbilityRowWidth=rowWidthNow;
      this.#syncGaugeLane();
    }
    this.flightChargeRail.hidden = !siege || !isFlight;
    const uprootedBallista=local?.alive&&local.operatingBallistaId
      ? (snapshot?.machines?.find(m=>m&&m.id===local.operatingBallistaId)??snapshot?.bibyeBallista):null;
    const uprootedUntil=uprootedBallista?.outriggersDislodgedUntil;
    const uprootedVisible=uprootedBallista&&
      Number.isFinite(uprootedUntil)&&uprootedUntil>serverNow;
    this.uprootedOutriggersPanel.hidden=!uprootedVisible;
    if(uprootedVisible){
      say(this.uprootedOutriggersPanel.querySelector('span'), uprootedBallista.mode==='RETRACTING'
          ?'SUPPORTS TORN FREE · FALLING TO WHEELS'
          :'MOBILE MODE · REDEPLOY RECOVERING');
      const at=Number.isFinite(uprootedBallista.outriggersDislodgedAt)
        ?uprootedBallista.outriggersDislodgedAt:serverNow;
      const fraction=Math.max(0,Math.min(1,(uprootedUntil-serverNow)/Math.max(.01,uprootedUntil-at)));
      this.uprootedOutriggersPanel.querySelector('progress').value=fraction;
    }
    if (siege && !isFlight) {
      say(this.ballistaPanel.querySelector('strong'), siege.title);
      say(this.ballistaPanel.querySelector('span'), siege.status);
      say(this.ballistaPanel.querySelector('small'), siege.controls);
      const pressure=this.ballistaPanel.querySelector('.drive-pressure');
      pressure.firstChild.nodeValue=(siege.pressureLabel??'DRIVE PRESSURE')+' ';
      pressure.hidden=siege.pressure==null;
      if(siege.pressure!=null){say(pressure.querySelector('output'), Math.ceil(siege.pressure));pressure.querySelector('progress').value=siege.pressure;}
    } else if (siege && isFlight) {
      say(this.flightChargeRail.querySelector('[data-flight-alt]'), siege.alt);
      say(this.flightChargeRail.querySelector('[data-flight-charge]'), siege.charge);
      this.flightChargeRail.classList.toggle('low',siege.charge<=15);
      this.flightChargeRail.querySelector('[data-flight-charge-fill]').style.width =
        (100 * siege.charge / Math.max(1,siege.maxCharge)).toFixed(2) + '%';
      say(this.flightChargeRail.querySelector('[data-flight-rpm]'), siege.rotorRPM);
      say(this.flightChargeRail.querySelector('[data-flight-ammo]'), siege.ammo);
      const warn = this.flightChargeRail.querySelector('[data-flight-warning]');
      warn.hidden = !siege.warning;
      if (siege.warning) say(warn, siege.warning);
    }
    const trialView = renownTrialsView(snapshot, serverNow);
    this.trialPanel.hidden = !trialView.visible;
    if (trialView.visible) {
      const combat = trialView.stage === 'COMBAT';
      const parent = combat ? this.statusStack : this.root;
      if (this.trialPanel.parentElement !== parent) parent.append(this.trialPanel);
      this.trialPanel.setAttribute('aria-live', combat ? 'off' : 'polite');
      this.trialPanel.classList.toggle('ceremony', trialView.ceremony);
      this.trialPanel.classList.toggle('overtime', trialView.overtime);
      this.trialPanel.dataset.cue = trialView.stage;
      for (const [selector, value] of [
        ['[data-trial-header]', trialView.header],
        ['[data-trial-title]', trialView.title],
        ['[data-trial-clock]', trialView.clock],
        ['[data-trial-details]', trialView.details],
        ['[data-trial-footer]', trialView.footer],
      ]) say(this.trialPanel.querySelector(selector), value);
      const spoken = this.trialPanel.querySelector('[data-trial-line]');
      spoken.hidden = !trialView.line;
      say(spoken, trialView.line || '');
    }
    const duel = duelScoreView(local, snapshot);
    if (this.duelScore) {
      this.duelScore.classList.toggle('hidden', !duel);
      if (duel) {
        say(this.duelMine, String(duel.mine));
        say(this.duelTheirs, String(duel.theirs));
        this.duelScore.setAttribute('aria-label', `You ${duel.mine}, ${duel.rival} ${duel.theirs}`);
      }
    }
    const btView = snapshot.mode==='RESTLESS_DAY'?restlessDayHudView(local,snapshot,serverNow,this.ballistaControls?.bindings):snapshot.mode==='HIGH_GROUNDS' ? highGroundsHudView(local,snapshot,serverNow) : breakthroughHudView(local, snapshot, serverNow);
    const sbView = siegeBladesHudView(local, snapshot, serverNow);
    this.siegeBladesHud?.classList.toggle('hidden', !sbView.visible);
    if (sbView.visible) {
      this.matchInfo.classList.add('hidden');
      this.breakthroughHud.classList.add('hidden');
      if (this.duelScore) this.duelScore.classList.add('hidden');

      const formatLabel = sbView.format === 'ENDLESS'
        ? `ROUND ${sbView.roundNumber} · ENDLESS EXHIBITION`
        : `ROUND ${sbView.roundNumber} OF ${sbView.matchRounds}`;
      say(this.siegeBladesHud.querySelector('[data-sb-format]'), formatLabel);
      say(this.siegeBladesHud.querySelector('[data-sb-clock]'), sbView.clock);
      say(this.siegeBladesHud.querySelector('[data-sb-azure]'), String(sbView.scores.ATTACKERS ?? 0));
      say(this.siegeBladesHud.querySelector('[data-sb-crimson]'), String(sbView.scores.DEFENDERS ?? 0));

      const bannerEl = this.siegeBladesHud.querySelector('[data-sb-banner]');
      if (sbView.isResetting) {
        bannerEl.classList.remove('hidden');
        bannerEl.className = 'sb-banner sb-countdown';
        const winTeam = sbView.roundWinner === 'ATTACKERS' ? 'AZURE' : sbView.roundWinner === 'DEFENDERS' ? 'CRIMSON' : sbView.roundWinner === 'DRAW' ? 'DRAW' : null;
        say(bannerEl, winTeam === 'DRAW' ? `ROUND ENDED IN A DRAW · NEXT ROUND IN ${sbView.countdownSec}s...` : winTeam ? `ROUND WON BY ${winTeam} · NEXT ROUND IN ${sbView.countdownSec}s...` : `NEXT ROUND IN ${sbView.countdownSec}s...`);
      } else if (Number.isFinite(sbView.selectionEndsAt)) {
        bannerEl.classList.remove('hidden');
        bannerEl.className = 'sb-banner sb-countdown';
        say(bannerEl, 'CHOOSE YOUR MACHINE');
      } else if (sbView.clashActive) {
        bannerEl.classList.remove('hidden');
        bannerEl.className = 'sb-banner sb-clash';
        say(bannerEl, '⚡ CLASH START ⚡');
      } else {
        bannerEl.classList.add('hidden');
      }

      const otEl = this.siegeBladesHud.querySelector('[data-sb-overtime]');
      if (sbView.overtimeActive && sbView.zone) {
        otEl.classList.remove('hidden');
        const statusEl = otEl.querySelector('[data-sb-ot-status]');
        const fillEl = otEl.querySelector('[data-sb-ot-fill]');
        const hintEl = otEl.querySelector('[data-sb-ot-hint]');
        const isContested = sbView.zone.contested;
        const ctrl = sbView.zone.controllingTeam;
        const pct = sbView.zone.holdPercent ?? 0;
        say(statusEl, isContested ? 'CONTESTED' : ctrl ? `${ctrl === 'ATTACKERS' ? 'AZURE' : 'CRIMSON'} HOLDING (${pct}%)` : 'UNCONTESTED');
        fillEl.style.width = `${pct}%`;
        fillEl.dataset.team = ctrl ?? '';

        const m = snapshot.machines ? Object.values(snapshot.machines).find(mach => mach.operatorId === local?.id) : null;
        if (m && (m.class === 'fight-and-flight' || m.kind === 'flight' || m.type === 'fight-and-flight' || m.rotorHP !== undefined)) {
          const limit = sbView.zone.altitudeLimit ?? 4.0;
          const high = (m.y ?? 0) > limit + 0.2;
          say(hintEl, `ALTITUDE LIMIT ${limit.toFixed(1)}m · DESCENT REQUIRED TO CONTEST`);
          hintEl.classList.toggle('hidden', !high);
        } else {
          hintEl.classList.add('hidden');
        }
      } else {
        otEl.classList.add('hidden');
      }
    } else {
      this.matchInfo.classList.toggle('hidden', btView.visible || snapshot.mode === 'RENOWN_TRIALS');
      this.breakthroughHud.classList.toggle('hidden', !btView.visible);
    }
    if (btView.visible && !sbView.visible) {
      this.breakthroughHud.dataset.team = btView.team;
      this.breakthroughHud.dataset.state = btView.stateKey;
      this.breakthroughHud.dataset.mode = btView.mode??'breakthrough';
      say(this.breakthroughHud.querySelector('[data-bt-team]'), btView.teamLabel);
      say(this.breakthroughHud.querySelector('[data-bt-phase]'), btView.phaseLabel);
      say(this.breakthroughHud.querySelector('[data-bt-clock]'), btView.clock);
      say(this.breakthroughHud.querySelector('[data-bt-name]'), btView.objectiveName);
      say(this.breakthroughHud.querySelector('[data-bt-state]'), (btView.mode==='high-grounds'||btView.mode==='restless-day')
        ? `${btView.stateLabel}${btView.mode==='high-grounds'&&btView.progressPct?' ·'+btView.progressPct+'%':''}`
        : `${btView.stateLabel} ·${btView.progressPct}%`);
      this.breakthroughHud.querySelector('[data-bt-fill]').style.width = `${btView.progressPct}%`;
      say(this.breakthroughHud.querySelector('[data-bt-directive]'), (btView.mode==='high-grounds'||btView.mode==='restless-day')
        ? btView.directive : `${btView.directive} · [V] Mark`);
      const counts = [];
      if (btView.attackersCount > 0) counts.push(`▲ ${btView.attackersCount} ATT`);
      if (btView.defendersCount > 0) counts.push(`⛨ ${btView.defendersCount} DEF`);
      say(this.breakthroughHud.querySelector('[data-bt-counts]'), (btView.mode==='high-grounds'||btView.mode==='restless-day')
        ? btView.footer : counts.join(' · ') || (btView.distanceMeters !== null ? `${btView.distanceMeters}m away` : ''));
    } else {
      this.objectiveWaypoint.classList.add('hidden');
    }

    // The Renowner's contact impact has its own lethal presentation. Do not
    // cover the ceremony with the ordinary respawn/death panel.
    const trialJudgment = snapshot.mode === 'RENOWN_TRIALS'
      && snapshot.renownTrial?.phase === 'JUDGMENT';
    this.deathCard.classList.toggle('hidden', local.alive || trialJudgment);
    if (!local.alive) this.deathTimer.textContent = snapshot.mode === 'RENOWN_TRIALS'
      ? 'RUN ENDED' : snapshot?.mode === 'EDGE_OF_VICTORY'
      ? edgeOutText(snapshot, local, this.watchingName) : snapshot?.mode === 'SIEGE_BLADES'
      ? siegeBladesOutText(snapshot, this.watchingName) : Math.max(0, local.respawnAt - serverNow).toFixed(1);
  }

  setPreparedSelector(view) {
    this.preparedSelector = view;
    if (this.preparedView) this.#preparedSpells(this.preparedView);
  }

  setPreparedInputMode(mode) {
    this.preparedInputMode = mode;
    if (this.preparedView) this.#preparedSpells(this.preparedView);
  }

  #preparedSpells(view) {
    this.preparedView = view;
    this.preparedPanel.hidden = !view.visible;
    if (!view.visible) { this.preparedSelector = null; return; }
    const docked = this.preparedInputMode !== 'touch' && Boolean(this.abilityRow);
    if (docked !== this.preparedDocked) {
      this.preparedDocked = docked;
      (docked ? this.abilityRow : this.statusStack).append(this.preparedPanel);
      this.preparedPanel.classList.toggle('docked', docked);
    }
    this.preparedPanel.classList.toggle('selecting', Boolean(this.preparedSelector));
    const keyboard = this.preparedInputMode !== 'touch' || this.preparedSelector?.mode === 'keyboard';
    this.preparedPanel.dataset.input = keyboard ? 'keyboard' : 'touch';
    this.preparedPanel.classList.toggle('cancelled', Boolean(!keyboard && this.preparedSelector && !this.preparedSelector.highlight));
    const signature = view.spells.map(entry => entry.id).join(':');
    if (signature !== this.preparedSignature) {
      this.preparedSignature = signature;
      this.preparedPanel.innerHTML = '<small><span>Spells & Chivalry</span><b></b></small><div class="prepared-spell-row"></div><em></em>';
      this.preparedHeader = this.preparedPanel.querySelector('small>span');
      this.preparedTimer = this.preparedPanel.querySelector('small>b');
      this.preparedHint = this.preparedPanel.querySelector('em');
      const row = this.preparedPanel.querySelector('.prepared-spell-row');
      this.preparedSlots = new Map();
      for (const entry of view.spells) {
        const tile = document.createElement('div');
        tile.className = 'prepared-spell';
        tile.dataset.spell = entry.id;
        tile.innerHTML = `<kbd></kbd>${iconSvg(entry.id)}<span>${entry.spell.short ?? entry.spell.label}</span><b></b><i></i>`;
        row.append(tile);
        this.preparedSlots.set(entry.id, tile);
      }
    }
    const current = view.spells.find(entry => entry.current);
    const alternates = view.spells.filter(entry => !entry.current);
    const order = (keyboard ? view.spells : [alternates[0], current, alternates[1]].filter(Boolean)).map(entry => entry.id);
    if (this.preparedOrder?.join(':') !== order.join(':')) {
      const row = this.preparedPanel.querySelector('.prepared-spell-row');
      for (const id of order) row.append(this.preparedSlots.get(id));
      this.preparedOrder = order;
    }
    const activeSec = ultimateFor('chivalry').activeSec;
    this.preparedHeader.textContent = keyboard && this.preparedSelector ? 'CHOOSE A PREPARED SPELL' : view.phase === 'startup' ? 'Prepare your spells' : 'Spells & Chivalry';
    // (docked, the R tile beside it already counts Chivalry down)
    this.preparedTimer.textContent = view.phase === 'active' && !docked ? `${view.left.toFixed(1)}s` : '';
    this.preparedPanel.style.setProperty('--chivalry-left', `${Math.min(100, view.left / activeSec * 100)}%`);
    // how to use them, while that is worth saying: preparing, choosing, and the first moments of it
    const fresh = view.phase === 'active' && view.left > activeSec - PREPARED_HINT_SEC;
    this.preparedPanel.classList.toggle('quiet', docked && view.phase === 'active' && !fresh && !this.preparedSelector);
    for (const entry of view.spells) {
      const tile = this.preparedSlots.get(entry.id);
      const highlighted = this.preparedSelector?.highlight === entry.id;
      const status = view.phase === 'startup' ? 'PRESELECT' : entry.available ? 'READY' : entry.remaining > 0.01 ? `${entry.remaining.toFixed(1)}s` : 'GATHER';
      tile.classList.toggle('current', entry.current);
      tile.classList.toggle('highlighted', highlighted);
      tile.classList.toggle('cooling', !entry.available);
      // (its cooldown shades the tile from the top, as the ability tiles' do)
      tile.style.setProperty('--cooldown', String(Math.min(1, entry.remaining / Math.max(0.1, entry.spell.cooldownSec ?? 1))));
      tile.querySelector('kbd').textContent = String(view.spells.indexOf(entry) + 1);
      tile.querySelector('b').textContent = status;
      tile.querySelector('i').textContent = highlighted ? 'SELECTED' : entry.current ? 'EQUIPPED' : '';
      tile.setAttribute('aria-label', `${entry.spell.label}, ${status}${entry.current ? ', equipped' : ''}${highlighted ? ', selected' : ''}`);
    }
    const highlighted = view.spells.find(entry => entry.id === this.preparedSelector?.highlight);
    this.preparedHint.textContent = keyboard
      ? this.preparedSelector ? view.phase === 'startup' ? 'PRESS 1, 2 OR 3 TO PRESELECT' : 'PRESS 1, 2 OR 3 TO CAST · Q OR ESC TO CLOSE' : view.phase === 'startup' ? 'HOLD Q, THEN 1 / 2 / 3 TO PRESELECT' : 'TAP Q TO CAST · HOLD Q, THEN 1 / 2 / 3 TO CHOOSE AND CAST'
      : this.preparedSelector
      ? highlighted ? `${view.phase === 'startup' ? 'RELEASE TO PRESELECT' : highlighted.available ? 'RELEASE TO CAST' : 'RELEASE TO CHOOSE · UNAVAILABLE'} · ESC TO CANCEL` : 'RELEASE TO CANCEL'
      : view.phase === 'startup' ? 'HOLD Q TO PRESELECT' : 'TAP Q TO CAST · HOLD Q TO CHOOSE';
  }

  /** A swing in Spells & Chivalry has readied a cooling spell: its tiles flash. */
  spellRefreshed(id) {
    for (const tile of [this.preparedSlots?.get(id), this.spell, document.querySelector('.touch-btn[data-action="spell"]')].filter(Boolean)) {
      tile.classList.remove('refreshed');
      void tile.offsetWidth;
      tile.classList.add('refreshed');
      clearTimeout(tile.refreshedTimer);
      tile.refreshedTimer = setTimeout(() => tile.classList.remove('refreshed'), 340);
    }
  }

  /** A key pressed that can do nothing yet (the spell cooling with nobody in reach of the gauntlet): the tile says so. */
  denied(ability) {
    const element = ability === 'spell' ? this.spell : ability === 'dash' ? this.dash : ability === 'ultimate' ? this.ultimate : null;
    if (!element) return;
    const touch = document.querySelector(`.touch-btn[data-action="${ability}"]`);
    for (const tile of [element, touch].filter(Boolean)) {
      tile.classList.remove('denied');
      void tile.offsetWidth;
      tile.classList.add('denied');
      clearTimeout(tile.deniedTimer);
      tile.deniedTimer = setTimeout(() => tile.classList.remove('denied'), 320);
    }
  }

  /** While the spell cools, whether its key would throw the gauntlet now (dimmed while the sword has the hand). */
  setFistReady(ready) {
    this.spell.classList.toggle('fist-held', !ready);
  }

  /**
   * A blow taken: the edges of the view redden, as deep as the blow was heavy (`amount` damage) and deeper on the side
   * it came from (`side`: -1 its left .. 1 its right), easing back over most of a second.
   */
  hurt({ amount = 10, side = 0 } = {}) {
    if (!this.hurtEdge) return;
    this.hurtEdge.style.setProperty('--hurt', Math.min(0.85, 0.3 + amount / 55).toFixed(2));
    this.hurtEdge.style.setProperty('--hx', Math.max(-1, Math.min(1, side)).toFixed(2));
    this.hurtEdge.classList.remove('struck');
    void this.hurtEdge.offsetWidth;
    this.hurtEdge.classList.add('struck');
  }

  /**
   * A blow landing on my hardened plate: the frame jolts and flashes, as bright as the armour is strong, throws
   * sparks where the health ends, and what it turned aside (`turned`, damage) rises off it. `full`: the blow's own
   * clang (a quick follow-on only jolts it).
   */
  steelStruck({ strength = 1, turned = 0, full = true, health = null } = {}) {
    if (!this.armour) return;
    this.armour.classList.remove('struck');
    void this.armour.offsetWidth;
    this.armour.classList.add('struck');
    clearTimeout(this.armourStruckTimer);
    this.armourStruckTimer = setTimeout(() => this.armour.classList.remove('struck'), 160);
    if (!full) return;
    const at = Math.max(4, Math.min(96, Number.isFinite(health) ? health : 50));
    const sparks = Math.round(3 + 9 * Math.max(0, Math.min(1, strength)));
    for (let i = 0; i < sparks; i += 1) {
      const spark = document.createElement('i');
      spark.className = 'armour-spark';
      const up = i % 2 === 0;
      const reach = 10 + 26 * strength * Math.random();
      spark.style.left = `calc(${at}% + ${(Math.random() - 0.5) * 14}px)`;
      spark.style.top = up ? '-5px' : 'calc(100% + 2px)';
      spark.style.setProperty('--dx', `${(Math.random() - 0.5) * 2 * reach}px`);
      spark.style.setProperty('--dy', `${(up ? -1 : 1) * (4 + reach * Math.random())}px`);
      this.armour.append(spark);
      setTimeout(() => spark.remove(), 420);
    }
    if (turned >= 1) {
      const word = document.createElement('b');
      word.className = 'armour-turned';
      word.style.left = `${Math.min(72, at)}%`;
      word.innerHTML = `⛨ ${Math.round(turned)}<small>GLANCING</small>`;
      this.armour.append(word);
      setTimeout(() => word.remove(), 950);
    }
  }

  // Sheathed in Steel round the health bar: each of the five plates holds a fifth of the armour's strength, the
  // right-hand ones wearing first, and one worn through breaks away and falls; freshly called, they slam on
  #armour(strength, calledAt) {
    if (!this.armour) return;
    const shown = Math.round(strength * 200) / 200;
    const recalled = Number.isFinite(calledAt) && calledAt !== this.armourCalledAt;
    if (shown === this.armourShown && !recalled) return;
    this.armourShown = shown;
    this.armour.classList.toggle('sheathed', shown > 0);
    this.armour.style.setProperty('--steel', shown.toFixed(3));
    this.armourWas ??= this.armourPlates.map(() => 0);
    this.armourPlates.forEach((plate, i) => {
      const p = Math.max(0, Math.min(1, shown * this.armourPlates.length - i));
      if (!recalled && this.armourWas[i] > 0 && p <= 0) this.#breakPlate(plate, this.armourWas[i]);
      this.armourWas[i] = p;
      plate.style.setProperty('--p', p.toFixed(3));
      plate.classList.toggle('cracked', shown > 0 && p < 0.5);
    });
    if (recalled) {
      this.armourCalledAt = calledAt;
      this.armour.classList.remove('called');
      void this.armour.offsetWidth;
      this.armour.classList.add('called');
    }
  }

  // a plate worn through: a copy of it as it last was breaks away and falls
  #breakPlate(plate, p) {
    const fragment = plate.cloneNode(false);
    fragment.classList.add('armour-fragment');
    fragment.classList.add('cracked');
    // Freeze the source plate's actual local geometry before appending the copy.
    // Sibling selectors no longer identify its position once it becomes debris.
    Object.assign(fragment.style, {
      left: `${plate.offsetLeft}px`, top: `${plate.offsetTop}px`,
      width: `${plate.offsetWidth}px`, height: `${plate.offsetHeight}px`,
      right: 'auto', bottom: 'auto',
    });
    fragment.style.setProperty('--p', Math.max(0.35, p).toFixed(3));
    fragment.style.setProperty('--dx', `${4 + Math.random() * 8}px`);
    fragment.style.setProperty('--turn', `${(Math.random() < 0.5 ? -1 : 1) * (14 + Math.random() * 20)}deg`);
    this.armour.append(fragment);
    setTimeout(() => fragment.remove(), 720);
  }

  // the ultimate's tile: its shade drains as prowess is earned; full, it glows (and says so once); while it runs, its
  // seconds count down
  #ultimate(local, serverNow, practice = false) {
    if (!this.ultimate) return;
    const view = ultimateView(local, serverNow, { practice });
    const tile = this.ultimate;
    // (the tile is the ultimate carried: its own mark and name)
    const mark = view.icon ?? view.ultimate.id;
    if (this.ultimateShown !== mark) {
      this.ultimateShown = mark;
      tile.dataset.ultimate = view.ultimate.id;
      tile.querySelector('.ability-icon').innerHTML = iconSvg(mark, 'sunder');
    }
    // its name; while a Vortex runs, what it has been steered to (BLADE, FIRE), and the tile takes that on
    const word = view.word ?? (view.ultimate.short ?? view.ultimate.label).toUpperCase();
    const name = tile.querySelector('em');
    if (name.textContent !== word) name.textContent = word;
    tile.dataset.action=view.action??'ultimate';
    tile.setAttribute('aria-label',view.action==='detonate'
      ? 'Detonate the flying Gale wave':(view.ultimate.short ?? view.ultimate.label).toUpperCase());
    const emphasis = view.emphasis ?? '';
    if ((tile.dataset.emphasis ?? '') !== emphasis) tile.dataset.emphasis = emphasis;
    if ((tile.dataset.danced ?? '') !== (view.element ?? '')) tile.dataset.danced = view.element ?? '';
    // (while it runs: how much of its stretch is left, as a ring drawn round the tile)
    tile.style.setProperty('--left', view.state === 'active' ? view.charge.toFixed(3) : '0');
    tile.classList.toggle('ready', view.state === 'ready');
    tile.classList.toggle('practice', practice&&view.state==='ready');
    tile.classList.toggle('practice-meter', practice&&view.state==='ready');
    tile.classList.toggle('cooling', view.state === 'charging' || view.state === 'locked');
    tile.classList.toggle('active', view.state === 'active' || view.state === 'bracing');
    // (running, it is lit, not shaded: what is left of it is the ring round it)
    tile.style.setProperty('--cooldown', view.state === 'charging' || view.state === 'locked' || (practice&&view.state==='ready') ? String(1 - view.charge) : '0');
    const prowess = Math.max(0, Math.min(100, local.prowess ?? 0));
    tile.style.setProperty('--prowess', `${prowess.toFixed(1)}%`);
    tile.style.setProperty('--prowess-fraction', (prowess / 100).toFixed(3));
    const inFlight = Boolean(local?.alive && local.operatingFightFlightId);
    const flightDashDraining = Boolean(inFlight && local.offensiveRun);
    tile.classList.toggle('prowess-draining', flightDashDraining);
    if (practice && prowess >= 98 && (this.lastProwess ?? 100) < 60) {
      tile.classList.remove('practice-refill');
      void tile.offsetWidth;
      tile.classList.add('practice-refill');
    }
    this.lastProwess = prowess;
    const value = tile.querySelector('strong');
    if (value.textContent !== view.label) value.textContent = view.label;
    const ready = view.state === 'ready';
    if (ready && !this.ultimateReady) this.onUltimateReady?.();
    this.ultimateReady = ready;
  }

  // what a Disaster of all five has left on my sword (weatheredBlade.mjs): a pip for each cut to come, in its element's
  // colour, the next one first and largest
  #weather(local, serverNow) {
    if (!this.ultimate) return;
    const blade = local?.alive ? local.weatheredBlade : null, left = weatherLeft(blade, serverNow), shown = left ? WEATHERED_BLADE.order.slice(-left).join(' ') : '';
    this.weatherShown ??= '';
    if (shown === this.weatherShown) return;
    this.weatherShown = shown;
    let row = this.weatherRow;
    // (beside the tiles, not in one: a tile is dimmed while its meter fills, and clips what stands over it)
    if (!row) { row = this.weatherRow = document.createElement('div'); row.className = 'blade-weather'; this.ultimate.parentElement?.append(row); }
    row.setAttribute('aria-label', shown ? `On the next cuts: ${shown.replaceAll(' ', ', ')}` : '');
    row.replaceChildren(...(shown ? shown.split(' ') : []).map((element) => Object.assign(document.createElement('i'), { className: element })));
  }

  #ability(element, remaining, cooldownSec = 5) {
    const value = element.querySelector('strong');
    const ready = remaining <= 0.01;
    element.classList.toggle('ready', ready);
    element.classList.toggle('cooling', !ready);
    say(value, ready ? 'READY' : `${remaining.toFixed(1)}s`);
    element.style.setProperty('--cooldown', String(Math.min(1, remaining / cooldownSec)));
  }

  /** My own afflictions at the edges of the view: burning (on or off), chill 0..1 (fading as it thaws). */
  setAfflictions({ burning = false, chill = 0, healing = false } = {}) {
    this.healEdge?.classList.toggle('on', Boolean(healing));
    this.burnEdge.classList.toggle('on', Boolean(burning));
    this.chillEdge.style.opacity = String(Math.max(0, Math.min(1, chill)));
  }

  flashText(text, kind = '', durationMs = null, hint = null) {
    this.flash.textContent = text;
    // (a smaller line under it, for the once it is worth saying: how a Vortex is steered)
    if (hint) {
      const small = document.createElement('small');
      small.textContent = hint;
      this.flash.append(small);
    }
    this.flash.className = `status-flash show ${kind}`;
    clearTimeout(this.flashTimer);
    this.#syncStatusCaptionLane();
    const duration = compactCombatStatusDurationMs(text,durationMs);
    this.flashTimer = setTimeout(() => { this.flash.className = 'status-flash'; }, duration);
  }

  #syncStatusCaptionLane() {
    if (!this.subtitleLine || !this.flash || !this.root ||
      typeof globalThis.getComputedStyle !== 'function') return;
    const style=globalThis.getComputedStyle(this.subtitleLine);
    const bottom=Number.parseFloat(style.bottom);
    // Subtitles may be a single line, several cues, or raised above a siege
    // machine. Read the actual caption height rather than guessing a fixed
    // offset that overlaps dialogue on small landscape screens.
    const isDialogue=this.subtitleLine.classList.contains('show') &&
      !this.subtitleLine.classList.contains('menu-caption') &&
      !this.subtitleLine.classList.contains('end-caption');
    const height=isDialogue
      ?Math.ceil(this.subtitleLine.offsetHeight??this.subtitleLine.getBoundingClientRect?.()?.height??26)
      :26;
    const rise=Math.max(0,Number.isFinite(bottom)?bottom:112)+height+9;
    this.root.style.setProperty('--status-caption-bottom',Math.ceil(rise)+'px');
    this.root.style.setProperty('--death-caption-bottom',isDialogue?Math.ceil(rise+5)+'px':'0px');
  }

  /**
   * The machine gauge sits bottom-centre between the ability tiles: with four tiles (a flier's Q, E, R and Skill) on a
   * 1280-wide screen the 410 px gauge ran over the last tile. It narrows to the lane the tiles leave, or, where that
   * lane is too narrow to read, stands just above them. Measured in the HUD's own layout units, as ScreenTurn may rotate
   * the whole page.
   */
  #syncGaugeLane() {
    const gauge = this.machineGauge, row = this.abilityRow, root = this.root;
    if (!gauge?.style) return;
    const offset = (element) => { let x = 0, y = 0; for (let e = element; e; e = e.offsetParent) { x += e.offsetLeft; y += e.offsetTop; } return [x, y]; };
    let reach = 0, rise = 0;
    if (!gauge.hidden && row?.offsetParent && row.offsetWidth > 4) {
      const [rootX, rootY] = offset(root), [x, y] = offset(row);
      const left = x - rootX, top = y - rootY, width = root.offsetWidth, height = root.offsetHeight;
      // (only tiles in the gauge's band, along the bottom, compete with it)
      if (top + row.offsetHeight > height - Math.max(gauge.offsetHeight, 40) - 4) {
        reach = left + row.offsetWidth / 2 < width / 2 ? left + row.offsetWidth : width - left;
        rise = height - top + 8;
      }
    }
    const lane = (root.offsetWidth ?? 0) - 2 * reach - 24;
    gauge.style.setProperty('--gauge-lane', reach && lane >= 280 ? `${Math.floor(lane)}px` : 'none');
    const lift = reach && lane < 280 ? Math.ceil(rise + 10) : 0;
    gauge.style.setProperty('--gauge-lift', `${lift}px`);
    // (a raised gauge raises the subtitle lane above it too)
    if (lift !== this.gaugeLift) { this.gaugeLift = lift; this.#syncMachineCaptionClearance(); }
  }

  #gaugeLaneDue = false;

  #syncMachineCaptionClearance() {
    // CSS ScreenTurn can rotate the ENTIRE game 90 degrees on portrait-locked
    // phones. getBoundingClientRect().height is then the gauge's WIDTH.
    // offsetHeight stays in the game's unrotated layout coordinates, exactly
    // the units required by the subtitle's CSS bottom inset.
    const mounted=!this.machineGauge?.hidden;
    const gaugeHeight=mounted
      ?Math.ceil(this.machineGauge?.offsetHeight??this.machineGauge?.getBoundingClientRect?.()?.height??0):0;
    // (plus the lift that stands it above the ability tiles, where it has been raised: see #syncGaugeLane)
    const height=mounted?Math.max(30,gaugeHeight)+(this.gaugeLift??0):0;
    this.root?.style?.setProperty?.('--siege-gauge-height',height+'px');
    // Keep this informational height for inspector/screenshots; captions are
    // outside the health assembly rather than lifting the assembly itself.
    const captionHeight=this.subtitleLine?.classList?.contains('show')
      ?Math.ceil(this.subtitleLine?.offsetHeight??this.subtitleLine?.getBoundingClientRect?.()?.height??0):0;
    this.machineGauge?.style.setProperty('--machine-caption-height',captionHeight+'px');
    this.#syncStatusCaptionLane();
  }

  /**
   * A Spellblade's words as he says them: `delay` seconds from now, for as long as he says them (and a breath after).
   * name: whose they are (none for my own); a new line takes the place of the last. cues: a line said a beat at a time
   * ([{ at, text }]: seconds into it), each beat's words in place of the last as he gets to it, never before.
   */
  subtitle({ text, name = null, delay = 0, seconds = 2, speaker = null, cues = [] } = {}) {
    const line = this.subtitleLine;
    if (!line || !text) return;
    clearTimeout(this.subtitleShow);
    clearTimeout(this.subtitleHide);
    this.#clearCues();
    // (whose words are waiting to be shown, and then whose are up: a speaker cut off takes theirs away)
    this.subtitlePending = speaker;
    this.subtitleShow = setTimeout(() => {
      this.subtitlePending = null;
      this.speechShown = null;
      this.subtitleSpeaker = speaker;
      line.replaceChildren();
      if (name) {
        const who = document.createElement('b');
        who.textContent = name;
        line.append(who);
      }
      const words = document.createElement('span');
      words.textContent = text;
      line.append(words);
      line.classList.toggle('mine', !name);
      line.classList.add('show');
      this.#syncMachineCaptionClearance();
      this.subtitleHide = setTimeout(() => {
        line.classList.remove('show');
        this.#syncMachineCaptionClearance();
      }, (seconds + 0.9) * 1000);
      this.subtitleCues = cues.map((cue) => setTimeout(() => {
        words.textContent = cue.text;
        this.#syncMachineCaptionClearance();
      }, Math.max(0, cue.at) * 1000));
    }, Math.max(0, delay) * 1000);
  }

  /**
   * The phrase a long speech has got to (voiceLecture.mjs), given every frame while it can be heard: { text, name,
   * speaker }, or null for none. It only has the caption while nobody else needs it: another knight's words take it, and
   * when they are done the speech is written again from wherever it has got to.
   */
  speechCaption(said, speaker = said?.speaker ?? null) {
    const line = this.subtitleLine;
    if (!line) return;
    const shown = this.speechShown;
    if (!said) {
      if (shown && shown.speaker === speaker) {
        this.speechShown = null;
        this.subtitleSpeaker = null;
        line.classList.remove('show');
        this.#syncMachineCaptionClearance();
      }
      return;
    }
    if (shown ? shown.speaker === speaker && shown.text === said.text : line.classList.contains('show')) return;
    this.speechShown = { speaker, text: said.text };
    this.subtitleSpeaker = speaker;
    line.replaceChildren();
    if (said.name) {
      const who = document.createElement('b');
      who.textContent = said.name;
      line.append(who);
    }
    const words = document.createElement('span');
    words.textContent = said.text;
    line.append(words);
    line.classList.toggle('mine', !said.name);
    line.classList.add('show');
    this.#syncMachineCaptionClearance();
  }

  // the beats of a line not yet reached: never shown once it is over or cut off
  #clearCues() {
    for (const cue of this.subtitleCues ?? []) clearTimeout(cue);
    this.subtitleCues = [];
  }

  /** `speaker` is still saying it (a line that goes round and round): his caption stays, if it is the one up. */
  subtitleHold(speaker, seconds) {
    const line = this.subtitleLine;
    if (!line || this.subtitleSpeaker !== speaker || this.speechShown || !line.classList.contains('show')) return;
    clearTimeout(this.subtitleHide);
    this.subtitleHide = setTimeout(() => {
      line.classList.remove('show');
      this.#syncMachineCaptionClearance();
    }, seconds * 1000);
  }

  /**
   * `speaker` stopped speaking before their line was done (felled, or cut off by something else they say): their
   * caption fades as it always does, now, and one still waiting to be shown never is. Anyone else's stays.
   */
  subtitleCut(speaker) {
    const line = this.subtitleLine;
    if (!line || speaker === null || speaker === undefined) return;
    if (this.subtitlePending === speaker) {
      clearTimeout(this.subtitleShow);
      this.subtitlePending = null;
    }
    if (this.subtitleSpeaker === speaker && line.classList.contains('show')) {
      clearTimeout(this.subtitleHide);
      this.#clearCues();
      line.classList.remove('show');
      this.#syncMachineCaptionClearance();
      this.subtitleSpeaker = null;
    }
  }

  hit(kind = 'hit', { afterPaint = false } = {}) {
    const marker = HIT_MARKERS[kind];
    if (!marker || (HIT_MARKERS[this.hitKind]?.priority ?? 0) > marker.priority) return;
    this.clearHit();
    this.hitKind = kind;
    this.crosshair.classList.add(kind);
    const begin=()=>{this.hitFrame=null;this.hitTimer=setTimeout(()=>this.clearHit(),marker.milliseconds);};
    // Frost's first impact frame can be busy. Give the visible confirmation its
    // full lifetime after that draw, rather than spending it while rendering.
    if(afterPaint&&globalThis.requestAnimationFrame)this.hitFrame=requestAnimationFrame(begin);
    else begin();
  }

  setBiByeSight(view){
    this.siegeSight.hidden=!view;
    this.crosshair.classList.toggle('clear-reference',Boolean(view));
    if(!view)return;
    const node=this.siegeSight.querySelector('.siege-primary'),secondary=this.siegeSight.querySelector('.siege-secondary');
    node.hidden=false;
    node.querySelector('svg').style.visibility=view.primary?'visible':'hidden';
    this.siegeSight.dataset.weapon=view.weapon;
    this.siegeSight.style.opacity=String(view.blend);
    node.style.transform=`translate(${view.primary?.x??0}px,${view.primary?.y??0}px)`;
    const label=node.querySelector('b');if(label.textContent!==view.weapon)label.textContent=view.weapon;
    const limit=view.limits.length?view.limits.some(x=>x==='left'||x==='right')?'TRAVERSE LIMIT':'ELEVATION LIMIT':view.limited?'AIM LIMIT':!view.primary?'AXIS OUT OF VIEW':view.primary.blocked?'OBSTRUCTED':'';
    const status=node.querySelector('small');if(status.textContent!==limit)status.textContent=limit;
    node.classList.toggle('limited',Boolean(limit));
    // Converging rays often coincide. Suppress their duplicate mark instead of
    // inventing an offset; a visibly separated upper axis gets a small chevron.
    const s=view.secondary,p=view.primary,d=s&&p?Math.hypot(s.x-p.x,s.y-p.y):0;
    secondary.hidden=!(d>=10&&d<=90);
    if(!secondary.hidden)secondary.style.transform=`translate(${s.x}px,${s.y}px)`;
  }

  setFlightTargetMarker(marker) {
    const element=this.flightTargetMarker;
    if(!element)return;
    element.hidden=!marker;
    if(!marker)return;
    element.style.left=`${(marker.x*100).toFixed(2)}%`;
    element.style.top=`${(marker.y*100).toFixed(2)}%`;
    element.dataset.state=marker.state??'locked';
    element.dataset.clamped=marker.clamped?'true':'false';
    element.style.setProperty('--target-angle',`${Number.isFinite(marker.angle)?marker.angle:0}deg`);
    const state=marker.state==='preview'?
      marker.previewDetail==='noClearShot'?'MARKED · NO SHOT':
      marker.previewDetail==='outOfTraverse'?'MARKED · OUT OF ARC':'FIRE TO LOCK':
      marker.state==='noClearShot'?'NO CLEAR SHOT':
      marker.state==='outOfTraverse'?'OUT OF ARC':
      marker.state==='sightLost'?'SIGNAL LOST':'LOCKED';
    element.querySelector('.flight-target-name').textContent=marker.name??'TARGET';
    element.querySelector('.flight-target-state').textContent=state;
    element.setAttribute('aria-label',`${marker.name??'Target'}: ${state}`);
  }

  setFlightSight(sight) {
    if (!this.flightSight) {
      this.flightSight = document.createElement('div');
      this.flightSight.className = 'flight-sight';
      this.flightSight.innerHTML = '<span class="flight-aim-limit">AIM LIMITED</span><div class="flight-true-aim" hidden><svg viewBox="0 0 16 16" width="16" height="16"><circle cx="8" cy="8" r="3" fill="none" stroke="#eed39b" stroke-width="1.5"/><line x1="8" y1="1" x2="8" y2="15" stroke="#eed39b" stroke-width="1"/><line x1="1" y1="8" x2="15" y2="8" stroke="#eed39b" stroke-width="1"/></svg></div>';
      this.root.append(this.flightSight);
    }
    this.flightSight.hidden = !sight;
    if (!sight) return;
    this.flightSight.classList.toggle('limited', Boolean(sight.limited));
    const label = this.flightSight.querySelector('.flight-aim-limit');
    if (label) {
      label.textContent = sight.limitReason ?? 'AIM LIMITED';
    }
    const trueAim = this.flightSight.querySelector('.flight-true-aim');
    if (trueAim) {
      if (sight.limited && sight.trueAim) {
        trueAim.hidden = false;
        trueAim.style.transform = `translate(${sight.trueAim.x}px, ${sight.trueAim.y}px)`;
      } else {
        trueAim.hidden = true;
      }
    }
  }

  recoilCrosshair() {
    this.crosshair.classList.add('recoil');
    clearTimeout(this.recoilTimer);
    this.recoilTimer = setTimeout(() => {
      this.crosshair.classList.remove('recoil');
    }, 150);
  }

  clearHit() {
    if(this.hitFrame!=null)globalThis.cancelAnimationFrame?.(this.hitFrame);
    this.hitFrame=null;
    clearTimeout(this.hitTimer);
    this.hitTimer = null;
    this.hitKind = null;
    this.crosshair.classList.remove(...Object.keys(HIT_MARKERS));
  }

  addFeed(text, kind = '', key = null, infusions = [], staySec = 3.4) {
    // Keyed updates let an ongoing Blister Ballet add each new fallen name
    // to ONE living feed entry. Other deaths still receive independent lines.
    // Cause and elemental accents are authored as DOM text nodes, never HTML.
    // Server player names and arbitrary killfeed prose cannot inject markup.
    let line=key?[...this.feed.children].find(node=>node.dataset?.feedKey===key):null;
    if(!line){
      line=document.createElement('div');
      if(key)line.dataset.feedKey=key;
      this.feed.prepend(line);
    }
    const long = text.length > 220 && staySec > 3.4;
    line.className=`feed-line ${kind} tone-${kind}${long?' is-long':''}`;
    const spans=killFeedSpans(text,infusions);
    // Clearing textContent also clears old colored spans on a keyed update.
    // No labels or new prose are added: the original text is unchanged.
    line.textContent=spans.length?'':text;
    const node=({text:words,className,background,letters})=>{
      const span=document.createElement('span');
      span.className=className;
      if(background)span.style.backgroundImage=background;
      if(letters)for(const letter of letters)span.appendChild(node(letter));
      else span.textContent=words;
      return span;
    };
    for(const part of spans)line.appendChild(node(part));
    if (long) {
      const body=document.createElement('span');
      body.className='feed-long-copy';
      line.textContent='';
      if (spans.length) for(const part of spans)body.appendChild(node(part));
      else body.textContent=text;
      line.appendChild(body);
    }
    line.classList.remove('fade');
    if(line.feedFadeTimer!=null)clearTimeout(line.feedFadeTimer);
    if(line.feedRemoveTimer!=null)clearTimeout(line.feedRemoveTimer);
    // (full: the oldest goes, but not one meant to stay while there is another to lose)
    line.feedStays=staySec>3.4;
    while(this.feed.children.length>5)([...this.feed.children].reverse().find(node=>!node.feedStays)??this.feed.lastElementChild).remove();
    line.feedFadeTimer=setTimeout(()=>line.classList.add('fade'),staySec*1000);
    line.feedRemoveTimer=setTimeout(()=>line.remove(),staySec*1000+700);
    return line;
  }

  #renderDragOonDeck(deckEl, d) {
    deckEl.dataset.role = d.role;
    deckEl.classList.toggle('is-rite-relevant', Boolean(d.riteRelevant));
    deckEl.classList.toggle('is-rite-eligible', Boolean(d.rite.eligible));
    deckEl.classList.toggle('is-heat-danger', Boolean(d.heat.danger));
    deckEl.classList.toggle('is-sealed', Boolean(d.sealed));

    // Hull, Fuel (filled + available + hatched disabled penalty), & Heat (64% normal / 36% overpressure)
    deckEl.querySelector('[data-dg-hull-val]').textContent = `${Math.ceil(d.hull.value)}/${d.hull.max}`;
    deckEl.querySelector('[data-dg-hull-fill]').style.width = `${d.hull.pct.toFixed(2)}%`;

    deckEl.querySelector('[data-dg-fuel-val]').textContent = d.fuel.overheated
      ? `${Math.round(d.fuel.value)}/${Math.round(d.fuel.effectiveMax)} (${d.fuel.max})`
      : `${Math.round(d.fuel.value)}/${d.fuel.max}`;
    deckEl.querySelector('[data-dg-fuel-fill]').style.width = `${d.fuel.fillPct.toFixed(2)}%`;
    deckEl.querySelector('[data-dg-fuel-disabled]').style.width = `${d.fuel.disabledPct.toFixed(2)}%`;

    deckEl.querySelector('[data-dg-heat-val]').textContent = d.heat.danger
      ? `DANGER ${Math.round(d.heat.value)}`
      : `${Math.round(d.heat.value)}/${d.heat.brimming ? d.heat.overMax : d.heat.normalMax}`;
    deckEl.querySelector('[data-dg-heat-fill]').style.width = `${d.heat.normalFillPct.toFixed(2)}%`;
    deckEl.querySelector('[data-dg-heat-overfill]').style.width = `${d.heat.overFillPct.toFixed(2)}%`;
    deckEl.querySelector('[data-dg-heat-overzone]').style.width = `${d.heat.overShare}%`;
    deckEl.querySelector('[data-dg-heat-tick]').style.left = `${d.heat.crewDangerTickPct.toFixed(1)}%`;

    // 5-position spatial crew & Rite commitments
    const elGlyph = { fire: 'fireball', frost: 'frostfire', gale: 'gale', lightning: 'line_of_conduct', steel: 'steel' };
    for (const [slotId, seat] of Object.entries(d.seats)) {
      const node = deckEl.querySelector(`[data-seat="${slotId}"]`);
      if (!node) continue;
      if (!seat) { node.hidden = true; continue; }
      node.hidden = false;
      node.dataset.occupied = seat.occupied ? 'true' : 'false';
      node.dataset.self = seat.isSelf ? 'true' : 'false';
      node.dataset.element = seat.element ?? 'none';
      node.classList.toggle('is-heat-trauma', Boolean(seat.occupied && seat.heatPulse));
      node.classList.toggle('is-chivalry', Boolean(d.riteRelevant && seat.chivalryReady));
      node.classList.toggle('is-committed', Boolean(d.riteRelevant && seat.committed));
      const iconHost = node.querySelector('i');
      const wantIcon = seat.occupied ? (slotId === 'OP' ? 'ram' : (elGlyph[seat.element] ?? 'spell')) : '';
      if (iconHost.dataset.icon !== wantIcon) {
        iconHost.dataset.icon = wantIcon;
        iconHost.innerHTML = wantIcon ? iconSvg(wantIcon) : '';
      }
      node.setAttribute('title', `${slotId}: ${seat.occupied ? seat.name + (seat.element ? ' (' + seat.element.toUpperCase() + ')' : '') : 'Empty'}`);
    }

    // Active elemental infusion badges with tier 1 / tier 2 circular arc indicators
    const infHost = deckEl.querySelector('[data-dragoon-infusions]');
    const infKey = d.infusions.map(i => `${i.element}:${i.tier}`).join('|');
    if (infHost.dataset.key !== infKey) {
      infHost.dataset.key = infKey;
      infHost.replaceChildren();
      for (const inf of d.infusions) {
        const badge = document.createElement('span');
        badge.className = `dragoon-inf-pip tier-${inf.tier} el-${inf.element}`;
        badge.setAttribute('title', `${inf.element.toUpperCase()} ${inf.tier === 2 ? 'FULL' : 'HALF'}`);
        badge.innerHTML = `${iconSvg(elGlyph[inf.element] ?? 'fireball')}<i></i>`;
        infHost.appendChild(badge);
      }
    }

    // Compact component condition strip (wheels + cannons + drive)
    const compHost = deckEl.querySelector('[data-dragoon-comps]');
    if (compHost && d.components) {
      const c = d.components;
      const compKey = `${c.drive.state}|${c.cannons.state}|${c.wheels.map(w => w.state).join(',')}`;
      if (compHost.dataset.key !== compKey) {
        compHost.dataset.key = compKey;
        const wheelDots = c.wheels.map(w => `<i class="dg-comp-dot st-${w.state}" title="${w.id}: ${Math.ceil(w.health)}/${w.maxHealth}"></i>`).join('');
        compHost.innerHTML =
          `<span class="dg-comp-grp" title="Drive ${Math.ceil(c.drive.health)}/${c.drive.maxHealth}"><b>DRV</b><i class="dg-comp-bar st-${c.drive.state}"></i></span>` +
          `<span class="dg-comp-grp" title="Cannons ${Math.ceil(c.cannons.health)}/${c.cannons.maxHealth}"><b>GUN</b><i class="dg-comp-bar st-${c.cannons.state}"></i></span>` +
          `<span class="dg-comp-grp is-wheels" title="Wheels ${c.wheelsAlive}/${c.wheelsTotal}"><b>WHL</b><span class="dg-wheel-dots">${wheelDots}</span></span>`;
      }
    }

    if (this.ballistaControls?.touch) return;

    // Compact ability & skill dock (desktop only)
    const setAct = (name, icon, keyTxt, statusTxt, { cdPct = 0, chargePct = 0, charging = false, extinguished = false, active = false, hidden = false, ready = true } = {}) => {
      const box = deckEl.querySelector(`[data-dg-act="${name}"]`);
      if (!box) return;
      box.hidden = Boolean(hidden);
      if (hidden) return;
      const em = box.querySelector('em');
      if (em.dataset.icon !== icon) { em.dataset.icon = icon; em.innerHTML = iconSvg(icon); }
      box.querySelector('b').textContent = keyTxt;
      box.querySelector('small').textContent = statusTxt;
      box.classList.toggle('is-active', Boolean(active));
      box.classList.toggle('is-charging', Boolean(charging));
      box.classList.toggle('is-extinguished', Boolean(extinguished));
      box.classList.toggle('is-cooling', cdPct > 0.01);
      box.classList.toggle('is-unready', !ready);
      box.style.setProperty('--cd', String(Math.max(0, Math.min(1, cdPct))));
      box.style.setProperty('--charge', String(Math.max(0, Math.min(1, chargePct))));
    };

    const isPax = d.role === 'passenger';
    const ab = d.abilities;
    setAct('spray', ab.spray.icon, ab.spray.key, ab.spray.active ? 'ON' : 'SPRAY', { active: ab.spray.active, ready: !ab.spray.disabled, hidden: isPax });
    const leapTxt = ab.leap.charging ? `${Math.round((ab.leap.charge ?? 0) * 100)}%`
      : ab.leap.remaining > 0.05 ? `${ab.leap.remaining.toFixed(0)}s` : 'LEAP';
    setAct('leap', ab.leap.icon, ab.leap.key, leapTxt, {
      cdPct: ab.leap.remaining / ab.leap.total,
      chargePct: ab.leap.charge ?? 0,
      charging: ab.leap.charging,
      active: ab.leap.active,
      ready: !ab.leap.airLocked && ab.leap.remaining <= 0.05 && !d.sealed && !d.rite?.active,
      hidden: isPax,
    });
    setAct('steam', ab.steam.icon, ab.steam.key, ab.steam.remaining > 0.05 ? `${ab.steam.remaining.toFixed(0)}s` : 'STEAM', {
      cdPct: ab.steam.remaining / ab.steam.total, ready: !ab.steam.disabled && ab.steam.remaining <= 0.05, hidden: isPax,
    });
    const campTxt = ab.campFire.active
      ? (ab.campFire.flamesActive ? 'LIT' : 'OUT')
      : ab.campFire.remaining > 0.05 ? `${ab.campFire.remaining.toFixed(0)}s` : 'CAMP';
    setAct('campFire', ab.campFire.icon, ab.campFire.key, campTxt, {
      cdPct: ab.campFire.remaining / Math.max(0.1, ab.campFire.total),
      active: ab.campFire.active && ab.campFire.flamesActive,
      extinguished: ab.campFire.extinguished,
      ready: !ab.campFire.airLocked && !d.rite?.active && (ab.campFire.active || ab.campFire.remaining <= 0.05),
      hidden: isPax,
    });
    const skName = ab.skill.shortName ?? 'SKILL';
    const skTxt = ab.skill.active ? `${skName}`
      : ab.skill.remaining > 0.05 ? `${ab.skill.remaining.toFixed(0)}s` : skName;
    setAct('skill', ab.skill.icon, ab.skill.key, skTxt, {
      cdPct: ab.skill.remaining / ab.skill.total, active: ab.skill.active, ready: !ab.skill.airLocked && !d.rite?.active && (ab.skill.active || ab.skill.remaining <= 0.05), hidden: isPax,
    });
    const riteStateText = d.rite.active ? `${d.rite.remaining.toFixed(1)}s`
      : d.rite.eligible ? (isPax ? 'READY' : 'ASCEND')
      : d.rite.committed ? 'OPT-IN'
      : `${d.rite.committedCount}/${d.rite.participantCount}`;
    setAct('rite', 'riteOfAscension', d.rite.key, riteStateText, {
      hidden: !d.riteRelevant,
      active: d.rite.active || d.rite.eligible,
      ready: d.rite.eligible || d.rite.committed || d.rite.active,
    });
    setAct('leave', 'eject', d.leaveKey, d.transition ? `${d.transition.remaining.toFixed(1)}s` : 'LEAVE', {
      hidden: !isPax && !d.transition,
      active: Boolean(d.transition),
    });
  }

  /** Who felled me, how, and how close it was (deathCam.deathCardText). */
  setDeath({ name, how = '', left = '' } = {}) {
    const kicker = document.getElementById('death-kicker');
    const soloBanner = name === 'ASCENDED' || name === 'ALL ABORT!' || name === 'OVERPRESSURE' || name === 'MACHINE DESTROYED';
    if (kicker) kicker.hidden = soloBanner;
    this.deathKiller.textContent = name || 'THE ABYSS';
    if (this.deathHow) this.deathHow.textContent = how;
    if (this.deathLeft) {
      this.deathLeft.textContent = left;
      this.deathLeft.hidden = !left;
    }
  }

  /** The teammate whose fight I am watching while I am out of the round (null: nobody). */
  setWatching(name) {
    this.watchingName = name || null;
  }

  updateObjectiveWaypoint(screenPos, local, snapshot) {
    if (!this.objectiveWaypoint) return;
    if (!screenPos || snapshot?.mode !== 'BREAKTHROUGH' || !snapshot.objective || !local?.alive) {
      this.objectiveWaypoint.classList.add('hidden');
      return;
    }
    const obj = snapshot.objective;
    const dist = Math.max(0, Math.round(Math.hypot(obj.position.x - local.position.x, obj.position.z - local.position.z)));
    if (dist <= obj.radius && !screenPos.clamped) {
      this.objectiveWaypoint.classList.add('hidden');
      return;
    }
    const myTeam = local?.team ?? 'ATTACKERS';
    const isAttacker = myTeam === 'ATTACKERS';
    this.objectiveWaypoint.classList.remove('hidden');
    this.objectiveWaypoint.style.left = `${(screenPos.x * 100).toFixed(1)}%`;
    this.objectiveWaypoint.style.top = `${(screenPos.y * 100).toFixed(1)}%`;
    this.objectiveWaypoint.dataset.team = myTeam;
    this.objectiveWaypoint.dataset.clamped = screenPos.clamped ? 'true' : 'false';
    if (Number.isFinite(screenPos.angle)) {
      this.objectiveWaypoint.style.setProperty('--wp-angle', `${screenPos.angle.toFixed(1)}deg`);
    }
    this.objectiveWaypoint.dataset.state = obj.contested ? 'contested' : obj.capturing ? 'capturing' : 'idle';
    this.objectiveWaypoint.querySelector('[data-wp-name]').textContent = (obj.name ?? 'OBJECTIVE').toUpperCase();
    const pct = Math.round((obj.progress ?? 0) * 100);
    this.objectiveWaypoint.querySelector('[data-wp-meta]').textContent = obj.contested
      ? `CONTESTED · ${dist}m`
      : pct > 0
        ? `${isAttacker ? 'CAPTURING' : 'LOSING'} ${pct}% · ${dist}m`
        : `${dist}m`;
  }

  /** Where my thrown sword is (GameRuntime's #swordMarker), or null. */
  updateSwordWaypoint(marker) {
    if (!marker && !this.swordWaypoint) return;
    if (!this.swordWaypoint) {
      this.swordWaypoint = document.createElement('div');
      this.swordWaypoint.id = 'sword-waypoint';
      this.swordWaypoint.className = 'rival-waypoint sword-waypoint hidden';
      this.swordWaypoint.innerHTML = '<i class="rival-wp-pointer"></i><b></b><span></span>';
      this.root?.append?.(this.swordWaypoint);
    }
    const el = this.swordWaypoint;
    el.classList.toggle('hidden', !marker);
    if (!marker) return;
    el.style.left = `${(marker.x * 100).toFixed(1)}%`;
    el.style.top = `${(marker.y * 100).toFixed(1)}%`;
    el.dataset.clamped = marker.clamped ? 'true' : 'false';
    el.dataset.lost = marker.lost ? 'true' : 'false';
    if (Number.isFinite(marker.angle)) el.style.setProperty('--wp-angle', `${marker.angle.toFixed(1)}deg`);
    el.children[1].textContent = marker.lost ? marker.word : `SWORD · ${marker.word}`;
    el.children[2].textContent = Number.isFinite(marker.dist) ? `${marker.dist} m` : '';
  }

  updateRivalWaypoint(marker) {
    if (!this.rivalWaypoint) return;
    if (!marker) {
      this.rivalWaypoint.classList.add('hidden');
      return;
    }
    this.rivalWaypoint.classList.remove('hidden');
    this.rivalWaypoint.style.left = `${(marker.x * 100).toFixed(1)}%`;
    this.rivalWaypoint.style.top = `${(marker.y * 100).toFixed(1)}%`;
    this.rivalWaypoint.dataset.clamped = marker.clamped ? 'true' : 'false';
    this.rivalWaypoint.dataset.passage = marker.name === 'PASSAGE' ? 'true' : 'false';
    if (marker.passageKind) {
      this.rivalWaypoint.dataset.passageKind = marker.passageKind;
    } else {
      delete this.rivalWaypoint.dataset.passageKind;
    }
    if (Number.isFinite(marker.angle)) {
      this.rivalWaypoint.style.setProperty('--wp-angle', `${marker.angle.toFixed(1)}deg`);
    }
    const nameEl = this.rivalWaypoint.querySelector('[data-rival-name]');
    if (nameEl) {
      let label = marker.name ?? 'RIVAL';
      if (marker.name === 'PASSAGE') {
        if (marker.passageKind === 'bridge') label = 'BRIDGE CROSSING';
        else if (marker.passageKind === 'lane') label = 'MILL LANE';
        else if (marker.passageKind === 'roofs') label = 'UP TO THE ROOFS';
        else label = 'GATEWAY TO RIVAL';
      }
      nameEl.textContent = label;
    }
    const distEl = this.rivalWaypoint.querySelector('[data-rival-dist]');
    if (distEl) distEl.textContent = Number.isFinite(marker.dist) ? `${Math.round(marker.dist)} m` : '';
  }

  setScoreboard(snapshot, visible) {
    this.scoreboard.classList.toggle('hidden', !visible);
    if (!visible) return;
    if (snapshot.mode === 'BREAKTHROUGH' || snapshot.mode === 'HIGH_GROUNDS' || snapshot.mode === 'RESTLESS_DAY') {
      const attackers = snapshot.players.filter((p) => p.team === 'ATTACKERS').sort((a, b) => b.kills - a.kills || a.deaths - b.deaths);
      const defenders = snapshot.players.filter((p) => p.team === 'DEFENDERS').sort((a, b) => b.kills - a.kills || a.deaths - b.deaths);
      const renderTeam = (title, list, cls) => `<h4 class="sb-team-head ${cls}">${title}</h4>` + list.map((p) =>
        `<div class="sb-row ${cls}"><span>${escapeHtml(p.name)}${p.actorKind === 'bot' ? ' <small>[BOT]</small>' : ''}</span><b>${p.kills} K</b><em>${p.deaths} D · ${p.parries ?? 0} P</em></div>`
      ).join('');
      const worldTitle = snapshot.mode === 'RESTLESS_DAY' ? 'RESTLESS DAY' : snapshot.mode === 'HIGH_GROUNDS' ? 'THE HIGH GROUNDS' : snapshot.worldId === 'blackbell-foundry' ? 'BLACKBELL FOUNDRY' : snapshot.worldId === 'outerworks' ? 'THE OUTERWORKS' : 'BASTION BREACH';
      this.scoreboard.innerHTML = `<h3>${snapshot.mode === 'RESTLESS_DAY' ? 'SIEGE' : snapshot.mode === 'HIGH_GROUNDS' ? 'TERRITORY' : 'BREAKTHROUGH'} · ${worldTitle}</h3>${renderTeam('ATTACKERS · AZURE HOST', attackers, 'team-att')}${renderTeam('DEFENDERS · CRIMSON GUARD', defenders, 'team-def')}`;
      return;

    }
    if (snapshot.mode === 'EDGE_OF_VICTORY') {
      const edge=snapshot.edgeOfVictory,ordered=[...snapshot.players].sort((a,b)=>edgePlace(edge,a.id)-edgePlace(edge,b.id)||b.kills-a.kills);
      this.scoreboard.innerHTML='<h3>EDGE OF VICTORY · LAST KNIGHT STANDING</h3>'+ordered.map(p=>
        '<div><span>'+escapeHtml(p.name)+'</span><b>'+(p.alive?'STANDING':ordinal(edgePlace(edge,p.id)))+'</b><em>'+p.kills+' K</em></div>').join('');
      return;
    }
    const sorted = [...snapshot.players].sort((a, b) => b.kills - a.kills || a.deaths - b.deaths);
    this.scoreboard.innerHTML = `<h3>SCOREBOARD</h3>${sorted.map((p) => `<div><span>${escapeHtml(p.name)}</span><b>${p.kills}</b><em>${p.deaths} deaths</em></div>`).join('')}`;
  }

  setDebug(data, visible) {
    this.debug.classList.toggle('hidden', !visible);
    if (!visible) return;
    this.debug.textContent = [
      `FPS ${data.fps.toFixed(0)}`,
      `PING ${data.ping}ms`,
      `TICK ${data.tick}`,
      `POS ${data.position.x.toFixed(1)} ${data.position.y.toFixed(1)} ${data.position.z.toFixed(1)}`,
      `ROOM ${data.room}`,
      `${data.players} PLAYERS · ${data.state}`,
      `PRED ERR ${data.predictionError.toFixed(2)}m`,
      `DRAW ${data.drawCalls ?? '-'} · TRIS ${Number.isFinite(data.triangles) ? `${(data.triangles / 1000).toFixed(1)}k` : '-'}`,
    ].join('\n');
  }
}

function escapeHtml(value) {
  return String(value).replace(/[&<>'"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' })[c]);
}
