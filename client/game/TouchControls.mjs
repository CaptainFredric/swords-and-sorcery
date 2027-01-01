import { ladderReach, restlessWallForPlacement, throwableLadder, RESTLESS_DAY_RULES } from '../../shared/sim/restlessDayMode.mjs';
import { nearestMachine } from '../ui/nearestMachine.mjs';
import { galeSwipeMode } from '../../shared/src/galeModes.mjs';
import {soFistOperator,soFistEntry} from '../../shared/sim/soFistication.mjs';
import {flightMountReach,ramMountReach,ballistaMountReach} from '../../shared/src/siegeMountReach.mjs';
import {soFistTiming} from '../../shared/sim/soFistGeometry.mjs';
import {BI_BYE_WEAPONS} from '../../shared/sim/biByeWeapons.mjs';
import {FLIGHT_REPEATER} from '../../shared/src/flightRepeaterAim.mjs';
import { biByeCondition } from '../../shared/sim/biByeComponents.mjs';
import { PreparedSpellSelector, preparedSpellView } from './preparedSpellSelector.mjs';
import { MOVEMENT } from '../../shared/src/movement.mjs';
import { combatActionPolicy } from '../../shared/src/combatActionPolicy.mjs';
import {ascensionValkyrieReady} from '../../shared/src/flightTerminalPolicy.mjs';
import { spellFor } from '../../shared/src/spells.mjs';
import { shieldTileView } from '../ui/shieldTileView.mjs';
import { isDeliberateTap, lookDelta, footStick, stickVector, touchLayerPoint, TOUCH } from './touchControlsModel.mjs';
import { screenTurn } from '../ui/screenTurn.mjs';
import { layPhoneLanes } from '../ui/phoneLanes.mjs';
import { ICONS, iconSvg } from '../ui/icons.mjs';
import { ultimateView } from '../ui/ultimateView.mjs';
import { ultimatePicture } from '../ui/greatMarks.mjs';
import { dressDisaster } from '../ui/disasterTile.mjs';
import { balletTurns, dressSunder, spinMark } from '../ui/ultimateTiles.mjs';
import { siegeSkillControlLabel } from '../ui/siegeSkillView.mjs';
// how far a thumb travels sideways across the Skill button to swap the machine's Skill (px)
const SKILL_SWIPE_PX = 34;
import { biByeModeButton, biByeSkillIcon, biByeCombatView, biByeSweepCooldownView } from '../ui/biByeControlView.mjs';
import { practiceOverride } from '../../shared/src/practiceRecast.mjs';
import { loadTouchLayout, applyLayoutItem, clearLayoutItem, mountedTouchLayout, layoutForMode, clearTouchButtonOverlap } from './touchLayout.mjs';
import { SIEGE_SKILL_NAMES as MEDESCISION_SKILL_NAMES } from '../../shared/src/siegeLoadout.mjs';
import { medescisionFireControl, medescisionReleaseControl, medescisionLeapControl } from '../ui/medescisionControlTiles.mjs';
import { medescisionSkillTile, mountedSiegeSkillTile } from '../ui/mountedSiegeSkillTile.mjs';
// (the Skill button's word when it is ready: what pressing it does)
const MEDESCISION_TOUCH_SKILL = Object.freeze({ dontTakeItOut: 'PRONGS', spearerOfBadNews: 'SPEARER', infucision: 'INFUSE' });
// (and what it waits on, in a word that fits the button: the desktop tile's words, shortened)
const MEDESCISION_TOUCH_STATE = Object.freeze({ 'HOOK FIRST': 'NO HOOK', 'PRONGS SET': 'SET', INTERCEPTING: 'DEFEND', THRUSTING: 'THRUST', PREPARING: 'PREPARE', 'WIND HOME': 'NOT HOME', 'NO CHARGE': 'NO CHARGE',
  'NO SUPPLY': 'NO SUPPLY' });
import { dragOonTouchControlsView } from '../ui/dragOonHudView.mjs';
import { touchMotionIndicator, TOUCH_MOTION_LABELS } from './touchMotionIndicator.mjs';
import { VALKYRIE_RITUAL_POINTS,VALKYRIE_RITUAL_PATH,
  buildValkyrieRitualGeometry,ritualStartNear,createValkyrieRitual,
  advanceValkyrieRitual,ritualDistanceFraction }
  from './terminalDiveGesture.mjs';
import { siegePracticeMarks } from '../ui/siegePracticeMarks.mjs';
import { cracksOn, rustTile, shatterThumbs } from '../ui/rustView.mjs';
import { mayPlunge } from '../../shared/src/plunge.mjs';
import { brokenOff } from '../../shared/src/rust.mjs';
import { endhanceSaid, exemplifyAvailable, exemplifyArmed, championAct, moveCost } from '../../shared/src/champion.mjs';

// On-screen controls for phones and tablets. They drive the same InputController actions as the mouse and
// keyboard, so the server, prediction and animation see no difference between the two.
//
// Left of STICK_ZONE: a fixed visual movement stick, steered by thumb displacement. Everywhere else: drag to look. Attack and Guard also turn the view
// while held, so a thumb can swing and aim in one motion. The Ultimate
// thumb can also steer ANY held Full Lightning teleport, independently
// of Gale. Camera look is free in 3D, while Lightning-only travel stays
// ground-locked. Touch position tracking and actual look both start at DOWN:
// do not lose the first swipe waiting for the host's held-state snapshot.

const STICK_ZONE = 0.42;
const aimDragAction=(action,flight,disaster=false,ram=false)=>
  ['attack','guard','spell','dash','technique','siegeSkill'].includes(action)||
  (action==='jump'&&!ram)||
  (flight&&action==='siegeWeapon')||
  (action==='ultimate'&&!flight&&disaster);
// a quick tap must stay pressed for at least two input sends (50 ms apart) to reach the server
const JUMP_LATCH_MS = 150;
// Tap for a discrete rotor Hop; sustained Jump, without an initial Hop,
// drives continuous powered ascent. A release during the tap window is the
// ONLY ordinary Jump gesture that sends flightHop.
const FLIGHT_TAP_MS = 170;
const FLIGHT_LOOK_DRAG_PX = 14;

const BUTTONS = [
  { action: 'attack', label: 'ATTACK' },
  { action: 'guard', label: 'GUARD' },
  { action: 'dash', label: 'DASH', cooldown: { key: 'dashReadyAt', seconds: MOVEMENT.dashCooldown } },
  // the spell carried from the Armory (its icon, name and cooldown follow the spell)
  { action: 'spell', label: 'FIREBALL', icon: 'fireball', cooldown: { key: 'spellReadyAt', seconds: 4 } },
  { action: 'jump', label: 'JUMP' },
  { action: 'technique', label: 'TECHNIQUE', icon:'attack', cooldown:{key:'swordTechniqueReadyAt',seconds:10} },
  { action: 'sprint', label: 'SPRINT' },
  // (a toggle, and only for a deliberate tap on it: see #up)
  { action: 'crouch', label: 'CROUCH' },
  // the gauntlet on its own, spell or no spell: hidden unless asked for in the settings
  { action: 'gauntlet', label: 'FIST' },
  { action: 'ramFlick', label: 'FLICK', icon: 'gauntlet' },
  // the ultimate: its shade drains as prowess is earned; full, it glows
  { action: 'ultimate', label: 'SUNDER', icon: 'sunder' },
  { action: 'pause', label: 'MENU' },
  { action: 'scores', label: 'SCORES' },
  { action: 'practiceTools', label: 'TOOLS' },
  { action: 'interact', label: 'MOUNT' },
  { action: 'deploy', label: 'DEPLOY' },
  { action: 'siegeView', label: 'VIEW' },
  { action: 'siegeWeapon', label: 'UPPER' },
  { action: 'siegeSkill', label: 'SKILL' },
  { action: 'siegeSweep', label: 'SWEEP', icon: 'siegeSweep' },
  { action: 'siegeBoth', label: 'BOTH', icon: 'siegeBoth' },
  { action: 'flightRise', label: 'RISE', icon: 'rise' },
  { action: 'flightLower', label: 'LOWER', icon: 'lower' },
];

const PERSISTENT_TOUCH_ACTIONS = new Set(['pause', 'scores', 'practiceTools']);
const ROLE_CONTROL_VISIBILITY = {
  onFoot: new Set(['attack', 'guard', 'dash', 'jump', 'crouch', 'sprint', 'spell', 'ultimate', 'technique', 'gauntlet', 'siegeView']),
  dragOp: new Set(['attack', 'guard', 'jump', 'crouch', 'siegeSkill', 'ultimate', 'interact', 'siegeView']),
  dragPax: new Set(['spell', 'ultimate', 'interact', 'siegeView']),
  ballista: new Set(['attack', 'guard', 'jump', 'crouch', 'sprint', 'dash', 'ultimate', 'siegeSkill', 'siegeSweep', 'interact', 'siegeView']),
  ram: new Set(['attack', 'guard', 'jump', 'crouch', 'sprint', 'dash', 'ultimate', 'ramFlick', 'siegeSkill', 'interact', 'siegeView']),
  flight: new Set(['attack', 'guard', 'jump', 'crouch', 'sprint', 'dash', 'ultimate', 'siegeSkill', 'siegeWeapon', 'interact', 'siegeView']),
  // Medescision: the harpoon, letting go, the Leap (Jump), the handbrake (Sprint), the Skill, Prowess/Ultimate, gunner View, and leaving the seat
  medescision: new Set(['attack', 'guard', 'jump', 'sprint', 'siegeSkill', 'ultimate', 'interact', 'siegeView']),
};

const svg = (icon) => iconSvg(icon);

// where a finger is in the game's own frame (the game may be lying sideways on a screen that stays upright)
function gamePoint(event, layer) {
  const point = touchLayerPoint(
    event.clientX, event.clientY,
    layer.getBoundingClientRect?.(),
    { width: layer.clientWidth, height: layer.clientHeight },
    screenTurn?.angle ?? 0,
  );
  // A minimal non-DOM test harness has no element rect. Real browsers always provide one.
  return point ?? (screenTurn ? screenTurn.point(event.clientX, event.clientY) : { x: event.clientX, y: event.clientY });
}

export class TouchControls {
  constructor(root, input) {
    this.input = input;
    this.socket = input?.socket ?? null;
    this.active = false;
    this.dragLeapHeld = false;
    this.dragOpMounted = false;
    this.dragPaxMounted = false;
    this.dragMounted = false;
    this.dragPaxSpellEligible = false;
    this.stick = null;
    this.look = null;
    this.deniedButtons = new Set();
    this.held = new Map();   // pointerId -> action for held buttons
    // Bolt owns its original finger until release; passing over another
    // button must never issue an unrequested Hop while firing.
    this.stickState = { forward: 0, right: 0, sprint: false };
    this.stickSprintRequested = false;
    this.techniqueGesture=null;
    this.techniqueTapReleases=new Set();
    this.sprintLatched = false;this.chargeHeld=false;
    this.valkyrieTouchLatched = new Map();
    this.ritual=null;
    this.ritualVisual=null;
    this.ritualGlowTimer=null;
    this.valkyrieReason='';
    this.valkyriePreview=false;
    this.valkyrieGeometry=null;
    this.valkyrieGeometryKey='';
    this.flightRiseHeld = false;
    this.flightLowerHeld = false;
    this.flightRiseSources = new Set();
    this.flightLowerSources = new Set();
    this.flightRailPointer = null;
    this.jumpHeld = false;
    this.flightJumpDownAt = null;
    this.flightJumpDragged = false;
    this.flightJumpOrigin = null;
    this.jumpUntil = 0;
    this.ramLowerHeld = false;
    // Raise/Lower fingers tilt their front by default. An outward swipe
    // commits that same pointer to upper hydraulic lift until release.
    this.ramTiltGestures = new Map();
    this.layouts = loadTouchLayout();
    this.previewMode = null;

    this.layer = document.createElement('div');
    this.layer.className = 'touch-controls';
    this.layer.innerHTML = `
      <div class="touch-stick">
        <svg class="touch-stick-shell" viewBox="0 0 112 162" preserveAspectRatio="none" aria-hidden="true">
          <path class="touch-cavity-normal" d="M24 60V16Q24 2 38 2H74Q88 2 88 16V60A56 56 0 1 1 24 60Z"/>
          <path class="touch-cavity-reverse" d="M24 60V16Q24 2 38 2H74Q88 2 88 16V60A56 56 0 0 1 88 152V196Q88 210 74 210H38Q24 210 24 196V152A56 56 0 0 1 24 60Z"/>
          <g class="touch-rupture-cracks">
            <path d="M51 6l-8 17 8 9-11 14 7 12M68 8l-9 16 8 13-10 17M29 34l14 9M84 27l-16 11"/>
          </g>
          <path class="touch-rupture-boundary" d="M24 60l13-5 11 6 11-7 11 5 18-5"/>
        </svg>
        <div class="touch-stick-knob"></div>
        <div class="touch-motion-guide" data-motion="idle" aria-hidden="true">
          <span class="touch-motion-label"></span>
          <div class="touch-motion-well">
            <svg viewBox="0 0 20 13" aria-hidden="true"><path d="M3 10L10 3l7 7"/></svg>
            <svg viewBox="0 0 20 13" aria-hidden="true"><path d="M3 10L10 3l7 7"/></svg>
            <svg viewBox="0 0 20 13" aria-hidden="true"><path d="M3 10L10 3l7 7"/></svg>
          </div>
        </div>
        <div class="touch-flight-rail" role="slider" aria-label="Flight ascent and descent" aria-orientation="vertical" aria-valuemin="-1" aria-valuemax="1" aria-valuenow="0" tabindex="-1">
          <span class="touch-flight-rail-arrow" aria-hidden="true">↑</span>
          <span class="touch-flight-rail-thumb" aria-hidden="true"></span>
          <span class="touch-flight-rail-arrow" aria-hidden="true">↓</span>
        </div>
      </div>
      ${BUTTONS.map(({ action, label, icon = action, cooldown }) => `
        <div class="touch-btn touch-${action}" data-action="${action}" role="button" aria-label="${label}">
          <div class="touch-face">${svg(icon)}<span>${label}</span>${action === 'siegeWeapon' ? '<b class="touch-bolt-ammo" aria-hidden="true"></b>' : ''}${action === 'dash' ? '<small class="touch-status"></small>' : ''}${(cooldown||['attack','guard','jump','crouch','ramFlick','siegeSkill','siegeSweep','interact','ultimate'].includes(action)) ? '<i class="touch-cooldown"></i><b class="touch-timer"></b>' : ''}</div>
        </div>`).join('')}`;
    root.append(this.layer);
    // (what the screen's own notches and corners leave: measured, never seen)
    this.safeArea=document.createElement('div');this.safeArea.className='touch-safe-area';this.layer.append(this.safeArea);
    // Ammo badge lives inside the Bolt face (including custom layouts).
    // A read-only, full-layer ink overlay connects the ACTUAL four Flight
    // buttons. It never becomes a fifth movable control or intercepts taps.
    // The original Jump finger is captured by the existing touch layer.
    this.valkyrieStencil=document.createElement('div');
    this.valkyrieStencil.className='touch-valkyrie-stencil';
    this.valkyrieStencil.dataset.action='valkyrieStencil';
    this.valkyrieStencil.hidden=true;
    this.valkyrieStencil.setAttribute('aria-label','Terminal Dive: trace Dagaz, diagonally rise, sweep across and back, release to commit');
    this.valkyrieStencil.innerHTML=`
      <svg viewBox="0 0 240 240" aria-hidden="true" preserveAspectRatio="none">
        <path class="touch-valkyrie-ghost" d="${VALKYRIE_RITUAL_PATH}"/>
        <path class="touch-valkyrie-ink" pathLength="1" d="${VALKYRIE_RITUAL_PATH}"/>
        ${VALKYRIE_RITUAL_POINTS.slice(1).map((p,i)=>{
          const a=VALKYRIE_RITUAL_POINTS[i];
          return `<path class="touch-valkyrie-segment ritual-stage-${i}"
            d="M${a[0]} ${a[1]} L${p[0]} ${p[1]}"/>`;
        }).join('')}
        <text class="touch-valkyrie-glyph" x="151" y="112">ᛞ</text>
      </svg>
      <span class="touch-valkyrie-status" role="status" aria-live="polite"></span>`;
    this.layer.append(this.valkyrieStencil);
    this.valkyrieInk=this.valkyrieStencil.querySelector('.touch-valkyrie-ink');
    this.valkyrieStatus=this.valkyrieStencil.querySelector('.touch-valkyrie-status');
    this.valkyrieLines=VALKYRIE_RITUAL_POINTS.slice(1).map((p,i)=>
      this.valkyrieStencil.querySelector('.ritual-stage-'+i));
    this.galeGesture = null;
    this.galeHoldTimer = null;
    this.galeIndicator = document.createElement('div');
    this.galeIndicator.className = 'touch-gale-indicator';
    this.galeIndicator.innerHTML = `
      <div class="touch-gale-capsule touch-gale-burst" data-option="burst">
        <svg viewBox="0 0 16 16" class="gale-chevrons-up"><path d="M3 11l5-5 5 5M3 6l5-5 5 5"/></svg>
        <span>BURST</span>
      </div>
      <div class="touch-gale-label" data-option="label">GALE · BALANCED</div>
      <div class="touch-gale-capsule touch-gale-sustained" data-option="sustained">
        <svg viewBox="0 0 16 16" class="gale-chevrons-down"><path d="M3 5l5 5 5-5M3 10l5 5 5-5"/></svg>
        <span>SUSTAINED</span>
      </div>
    `;
    this.layer.append(this.galeIndicator);
    this.galeBurstCapsule = this.galeIndicator.querySelector('.touch-gale-burst');
    this.galeSustainedCapsule = this.galeIndicator.querySelector('.touch-gale-sustained');
    this.galeModeLabel = this.galeIndicator.querySelector('.touch-gale-label');
    this.preparedFan = document.createElement('div');
    this.preparedFan.className = 'touch-prepared-fan';
    this.preparedFan.hidden = true;
    this.layer.append(this.preparedFan);
    // Opt-in, read-only mobile diagnostics (?touchDebug=1): no control interception.
    // If hardware-specific pointer cancellation persists, screenshots show which
    // boundary lost the input rather than only showing a highlighted joystick.
    this.touchDebug = new URLSearchParams(globalThis.location?.search ?? '').has('touchDebug')
      ? document.createElement('pre') : null;
    this.touchDebugEvent = 'waiting';
    this.touchDebugMoves = 0;
    if (this.touchDebug) {
      this.touchDebug.style.cssText = 'position:absolute;left:42%;bottom:80px;z-index:30;pointer-events:none;'
        + 'background:#080a09dd;color:#bdedb8;border:1px solid #7aa277;padding:7px;'
        + 'font:12px/1.3 monospace;white-space:pre;max-width:55%;user-select:none';
      this.layer.append(this.touchDebug);
    }
    this.stickBase = this.layer.querySelector('.touch-stick');
    this.stickShell = this.layer.querySelector('.touch-stick-shell');
    this.ramReverseAvailable = false;
    this.stickKnob = this.layer.querySelector('.touch-stick-knob');
    this.flightRail = this.layer.querySelector('.touch-flight-rail');
    this.flightRailThumb = this.layer.querySelector('.touch-flight-rail-thumb');
    this.motionGuide = this.layer.querySelector('.touch-motion-guide');
    this.motionLabel = this.layer.querySelector('.touch-motion-label');
    this.buttons = Object.fromEntries(BUTTONS.map(({ action }) => [action, this.layer.querySelector(`[data-action="${action}"]`)]));
    this.boltAmmoPill=this.buttons.siegeWeapon.querySelector('.touch-bolt-ammo');
    this.cooldowns = BUTTONS.filter((button) => button.cooldown).map(({ action, cooldown }) => ({
      element: this.buttons[action],
      timer: this.buttons[action].querySelector('.touch-timer'),
      ...cooldown,
    }));
    this.buttons.practiceTools.hidden = true;
    this.buttons.practiceTools.setAttribute('aria-label', 'Practice tools');
    if (this.buttons.interact) this.buttons.interact.hidden = true;
    if (this.buttons.deploy) this.buttons.deploy.hidden = true;
    if (this.buttons.siegeView) this.buttons.siegeView.hidden = true;
    if (this.buttons.siegeWeapon) this.buttons.siegeWeapon.hidden = true;
    if (this.buttons.siegeSkill) this.buttons.siegeSkill.hidden = true;
    if (this.buttons.siegeBoth) this.buttons.siegeBoth.hidden = true;
    if (this.buttons.flightRise) this.buttons.flightRise.hidden = true;
    if (this.buttons.flightLower) this.buttons.flightLower.hidden = true;
    this.applyLayout(this.layouts);
    this.gauntletShown = false;

    this.layer.addEventListener('pointerdown', this.#down);
    this.layer.addEventListener('pointermove', this.#move);
    this.layer.addEventListener('pointerup', this.#up);
    this.layer.addEventListener('pointercancel', this.#up);
    this.layer.addEventListener('lostpointercapture', this.#up);
    this.layer.addEventListener('contextmenu', (event) => event.preventDefault());
    // Embedded mobile browsers may fail pointer capture when a drag crosses an overlay
    // or browser chrome. Recover movement/end events delivered outside the touch layer.
    const insideLayer = target => Boolean(target && typeof Node !== 'undefined' && target instanceof Node && this.layer.contains?.(target));
    this.onWindowStickMove = (event) => {
      if (this.stick?.id === event.pointerId && !insideLayer(event.target)) this.#moveStick(event);
      if (this.flightRailPointer === event.pointerId && !insideLayer(event.target)) this.#moveFlightRail(event);
      if ((this.held.has(event.pointerId)||this.ritual?.pointerId===event.pointerId)
        && !insideLayer(event.target)) this.#move(event);
    };
    this.onWindowStickEnd = (event) => {
      if ((this.stick?.id === event.pointerId || this.flightRailPointer === event.pointerId ||
        this.held.has(event.pointerId)||this.ritual?.pointerId===event.pointerId)
        && !insideLayer(event.target)) this.#up(event);
    };
    window.addEventListener('pointermove', this.onWindowStickMove, { capture: true });
    window.addEventListener('pointerup', this.onWindowStickEnd, { capture: true });
    window.addEventListener('pointercancel', this.onWindowStickEnd, { capture: true });

    // A cancelled gesture is usually reported by pointercancel/lostpointercapture; leaving
    // the app or rotating it can also strand a captured thumb on some mobile browsers.
    // Android's fullscreen UI can briefly blur a still-visible page as the thumb
    // presses. Do not discard the gesture; pointercancel/lost capture and a genuinely
    // hidden document still end it safely.
    this.onBlur = () => {
      this.touchDebugEvent = document.hidden ? 'blur-hidden' : 'blur-visible';
      if (document.hidden) this.reset();
      else this.#resetFlightRail();
    };
    this.onVisibilityChange = () => {
      this.touchDebugEvent = document.hidden ? 'visibility-hidden' : 'visibility-visible';
      if (document.hidden) this.reset();
    };
    window.addEventListener('blur', this.onBlur);
    document.addEventListener('visibilitychange', this.onVisibilityChange);
    this.offScreenTurn = screenTurn?.onChange(() => { this.touchDebugEvent = 'rotation'; this.reset(); });
    // Native orientation can change with ScreenTurn still in auto mode. End the
    // old pointers across that axis change, while keeping small browser resizes live.
    this.orientationQuery = window.matchMedia?.('(orientation: portrait)');
    this.onOrientationChange = () => { this.touchDebugEvent = 'rotation'; this.reset(); };
    this.orientationQuery?.addEventListener('change', this.onOrientationChange);

    // the prompts name taps instead of clicks and Esc
    const hints = [
      ['#pointer-hint', 'TAP TO ENTER THE ARENA'],
      ['.practice-tools-unlocked-hint', 'TAP ARENA TO RESUME'],
      ['.practice-tools-locked-hint', 'TAP TARGET ICON FOR TOOLS'],
    ];
    for (const [selector, text] of hints) {
      const element = document.querySelector(selector);
      if (element) element.textContent = text;
    }
  }

  /** The buttons' size as a share of their natural size (a setting). */
  setScale(scale) {
    this.layer.style.setProperty('--ts', String(scale));
    this.#syncValkyrieGeometry();
  }

  applyLayout(layouts = this.layouts) {
    this.layouts = layouts;
    const mode = this.previewMode ?? (this.dragMounted ? 'dragOon' : this.flightMounted ? 'flight' : this.ramMounted ? 'ram':
      this.ballistaMounted ? 'ballista' : this.medMounted ? 'medescision' : 'onFoot');
    const layout = layoutForMode(layouts,mode)??(this.mounted?
      mountedTouchLayout(layouts.onFoot,layouts.handedness):layouts.onFoot);
    // The motion well is a child of the stick: edited, moved, or mirrored
    // joystick placements carry the feedback with them automatically.
    this.stickBase.classList.toggle('motion-mirrored', Boolean(layout?.stick?.right != null));
    for(const element of [this.stickBase,this.valkyrieStencil,...Object.values(this.buttons)])clearLayoutItem(element);
    if (layout) {
      for (const [action, placement] of Object.entries(layout)) {
        if(action==='valkyrieStencil')continue; // obsolete saved overlay anchor
        const element = action === 'stick' ? this.stickBase : this.buttons[action];
        if (element) applyLayoutItem(element, mode!=='onFoot'?{...placement,custom:true}:placement);
      }
    }
    if (layouts.opacity !== undefined) {
      this.setCustomOpacity(layouts.opacity);
    }
    this.#syncValkyrieGeometry();
  }

  // Custom saved layouts can put the mounted Steel orb directly on PRIME.
  // Preserve custom coordinates in storage; render a small, temporary offset
  // to Steel only when two ACTUAL hit rectangles intersect. The hit target
  // itself moves, so the apparent and clickable positions remain identical.
  #clearMountedSteelSkillOverlap() {
    const steel=this.buttons.spell,prime=this.buttons.siegeSkill;
    if(!steel||!prime)return;
    // Never relocate a button while a finger is interacting with touch controls.
    if(this.held.size>0||this.stick||this.look)return;
    if(!this.active||!this.mountedSteelEligible||!this.mounted||this.dragMounted||
       this.layer.classList.contains('touch-layout-editing')||this.previewMode){
      steel.style.translate='';return;
    }
    const now=globalThis.performance?.now?.()??0;
    if(now<(this.steelClearanceNextAt??0))return;
    this.steelClearanceNextAt=now+220;
    steel.style.translate='';
    if(steel.hidden||prime.hidden)return;
    if(globalThis.getComputedStyle?.(steel)?.display==='none'||
       globalThis.getComputedStyle?.(prime)?.display==='none')return;
    // ScreenTurn rotates the entire game shell 90 degrees on portrait-locked
    // phones. Viewport getBoundingClientRect coordinates are then rotated,
    // while CSS translate offsets are NOT. Use native game-layout pixels for
    // both the target rectangles and the displacement.
    const rect=(element,centered=false)=>{
      if(!Number.isFinite(element?.offsetLeft)||!Number.isFinite(element?.offsetTop)||
         !Number.isFinite(element?.offsetWidth)||!Number.isFinite(element?.offsetHeight))return null;
      const left=element.offsetLeft-(centered?element.offsetWidth*.5:0);
      return {left,right:left+element.offsetWidth,
        top:element.offsetTop,bottom:element.offsetTop+element.offsetHeight};
    };
    const moving=rect(steel),fixed=rect(prime);
    if(!moving||!fixed)return;
    const bounds={left:0,top:0,right:this.layer.clientWidth,bottom:this.layer.clientHeight};
    const other=Object.values(this.buttons).filter(button=>button!==steel&&button!==prime&&
      !button.hidden&&globalThis.getComputedStyle?.(button)?.display!=='none')
      .map(button=>rect(button)).filter(Boolean);
    // Both caption and machine health are centered via CSS translateX.
    // Their offsetLeft is the anchor BEFORE that transform, so subtract
    // half of their width when turning them into collision obstacles.
    for(const selector of ['#subtitle','.machine-gauge']){
      const element=globalThis.document?.querySelector?.(selector);
      if(!element||element.hidden||
         globalThis.getComputedStyle?.(element)?.display==='none')continue;
      if(selector==='#subtitle'&&!element.classList.contains('show'))continue;
      const obstacle=rect(element,true);
      if(obstacle)other.push(obstacle);
    }
    const shift=clearTouchButtonOverlap(moving,fixed,bounds,other);
    if(shift&&(shift.dx||shift.dy))
      steel.style.translate=`${Math.round(shift.dx)}px ${Math.round(shift.dy)}px`;
  }

  // The killfeed and a Spellblade's captions are read in whatever room the controls, the seat's instruments and the
  // objective leave, wherever a player has put his buttons (ui/phoneLanes.mjs finds it). A few times a second is plenty.
  #syncPhoneLanes() {
    const hudEl=globalThis.document?.querySelector?.('#hud');
    if(!hudEl?.style?.setProperty||!this.active||this.previewMode)return;
    const now=globalThis.performance?.now?.()??0,seat=this.layer.className;
    if(now<(this.lanesNextAt??0)&&seat===this.lanesSeat)return;
    this.lanesNextAt=now+220;this.lanesSeat=seat;
    let topLeftRight=0;
    const shown=Object.entries(this.buttons).filter(([,btn])=>btn&&!btn.hidden&&globalThis.getComputedStyle?.(btn)?.display!=='none');
    for(const [action,btn] of shown){
      if(action!=='practiceTools'&&Number.isFinite(btn.offsetTop)&&Number.isFinite(btn.offsetLeft)&&Number.isFinite(btn.offsetWidth)&&
         btn.offsetTop<64&&btn.offsetLeft<180)topLeftRight=Math.max(topLeftRight,btn.offsetLeft+btn.offsetWidth);
    }
    // (in a lesson there is no Scores button: the bars take its room)
    const least=globalThis.getComputedStyle?.(this.buttons.scores)?.display==='none'?58:104;
    hudEl.style.setProperty('--touch-health-left',Math.max(least,topLeftRight>0?Math.ceil(topLeftRight+10):least)+'px');
    if(!hudEl.ownerDocument||!this.safeArea?.getBoundingClientRect)return;
    this.lanes=layPhoneLanes({hud:hudEl,inset:this.safeArea,last:this.lanes??null,
      controls:[...shown.map(([,btn])=>btn),this.stickBase,this.flightRail]});
  }

  setCustomOpacity(opacity) {
    this.layer.style.setProperty('--touch-opacity', String(opacity));
  }

  previewEditMode(mode) {
    this.previewMode = mode;
    const activeMode=mode??(this.dragMounted?'dragOon':this.flightMounted?'flight':this.ramMounted?'ram':
      this.ballistaMounted?'ballista':this.medMounted?'medescision':'onFoot');
    const medescision=activeMode==='medescision';
    const dragOon=activeMode==='dragOon',flight=activeMode==='flight',ram=activeMode==='ram',
      ballista=activeMode==='ballista',mounted=flight||ram||ballista||dragOon||medescision;
    this.layer.classList.toggle('touch-medescision',medescision);
    this.layer.classList.toggle('touch-dragoon',dragOon);
    this.layer.classList.toggle('touch-dragoon-operator',dragOon);
    this.layer.classList.toggle('touch-dragoon-passenger',false);
    this.layer.classList.toggle('touch-flight',flight);
    this.layer.classList.toggle('touch-ram',ram);
    this.layer.classList.toggle('touch-ballista',ballista);
    this.layer.classList.toggle('touch-mounted',mounted);
    if (this.stickBase) this.stickBase.hidden = false;
    // Give each editor page its real mounted controls regardless of the
    // current player state. None of these preview presses reach gameplay.
    if(mode){
      const visible=dragOon?['attack','guard','jump','crouch','siegeSkill','ultimate','spell','interact','siegeView','pause','scores','practiceTools']:
        flight?['attack','guard','dash','jump','ultimate','siegeSkill','siegeWeapon','spell','interact','siegeView','pause','scores','practiceTools']:
        ram?['attack','ramFlick','dash','jump','crouch','siegeSkill','spell','interact','siegeView','pause','scores','practiceTools']:
        medescision?['attack','guard','jump','sprint','siegeSkill','interact','siegeView','pause','scores','practiceTools']:
        ballista?['attack','siegeSkill','siegeSweep','siegeWeapon','siegeBoth','deploy','spell','interact','siegeView','pause','scores','practiceTools']:
        ['attack','guard','dash','jump','spell','ultimate','technique','crouch','gauntlet','interact','siegeView','pause','scores','practiceTools'];
      for(const [action,button]of Object.entries(this.buttons))
        button.hidden=!visible.includes(action);
      if (dragOon) {
        for (const [act, iconName] of [['attack', 'desolationSpray'], ['guard', 'steamTheTeam'], ['jump', 'fuelsTheLimit'], ['crouch', 'campFire'], ['ultimate', 'riteOfAscension']]) {
          const btn = this.buttons[act];
          const svgEl = btn?.querySelector?.('svg');
          if (btn && svgEl && ICONS[iconName] && btn.dataset.icon !== iconName) {
            svgEl.innerHTML = ICONS[iconName];
            btn.dataset.icon = iconName;
          }
        }
      }
      this.layer.classList.toggle('mounted-steel-available',mounted&&!medescision);
      // (its buttons by the names they have in the seat; the other pages', by theirs again)
      const seat={attack:'HARPOON',guard:'LET GO',jump:'LEAP',sprint:'BRAKE',siegeSkill:'SKILL'};
      for(const action of Object.keys(seat)){
        const span=this.buttons[action]?.querySelector?.('span');
        if(!span)continue;
        this.previewNames??={};
        if(medescision){this.previewNames[action]??=span.textContent;span.textContent=seat[action];}
        else if(this.previewNames[action]!=null){span.textContent=this.previewNames[action];delete this.previewNames[action];}
      }
    } else {
      for(const [action,name]of Object.entries(this.previewNames??{})){const span=this.buttons[action]?.querySelector?.('span');if(span)span.textContent=name;}
      this.previewNames={};
      this.#applyRoleVisibility(activeMode);
    }
    this.valkyrieStencil.hidden=activeMode!=='flight';
    this.valkyrieStencil.classList.toggle('preview',Boolean(mode)&&flight);
    this.applyLayout(this.layouts);
  }

  // shown and listening only while the player is in the arena (the touch version of pointer lock)
  setActive(active) {
    this.active = Boolean(active);
    this.layer.classList.toggle('active', this.active || this.deadNavigationEnabled);
    if (!this.active) this.reset();
  }

  // Shown only in actual Practice sessions, independent of operator/mount state.
  setPracticeToolsAvailable(available) {
    this.buttons.practiceTools.hidden = !available;
  }

  setInspectionFlight(active) {
    if (this.inspectionFlight === Boolean(active)) return;
    this.reset();
    this.inspectionFlight = Boolean(active);
    this.layer.classList.toggle('inspection-flight', this.inspectionFlight);
    this.buttons.jump.querySelector('span').textContent = active ? 'UP' : 'JUMP';
    this.buttons.crouch.querySelector('span').textContent = active ? 'DOWN' : 'CROUCH';
    this.buttons.sprint.querySelector('span').textContent = active ? 'FAST' : 'SPRINT';
    this.buttons.jump.setAttribute('aria-label',active?'Fly up':'JUMP');
    this.buttons.crouch.setAttribute('aria-label',active?'Fly down':'CROUCH');
    this.buttons.sprint.setAttribute('aria-label',active?'Camera fast mode':'SPRINT');
    if(active){this.ramMounted=false;this.layer.classList.remove('touch-mounted','touch-ram');this.#setMotionIndicator('idle');}
  }

  reset({ keepStick = false } = {}) {
    this.#clearValkyrieRitual();
    this.#setMotionIndicator('idle');
    this.input.onAimCancelled?.();
    if (this.galeGesture?.mode !== 'balanced' && this.galeGesture) this.input.selectGaleMode?.('balanced');
    this.galeGesture = null;
    this.#hideGaleIndicator();
    this.viewGesture=null;
    this.#cancelPreparedTouch();
    if (!this.ballistaMounted && !this.ramMounted && !this.flightMounted && this.buttons.spell) {
      this.buttons.spell.hidden = false;
    }
    for (const [pointerId, action] of this.held) this.#release(action, pointerId, true);
    this.held.clear();
    this.buttons.jump?.classList.remove('pressed');
    this.#resetFlightRail();
    this.flightRiseSources.clear();
    this.flightRiseHeld = false;
    this.flightLowerSources.clear();
    this.flightLowerHeld = false;
    this.input.flightDash?.(false, 'touch');
    this.input.flightUltimate?.(false, 'touch');
    this.input.flightFire?.(false, 'touch');
    if (this.input.flightEjectHeld) this.input.flightEject?.(false, true);
    for (const [id, latched] of this.valkyrieTouchLatched) {
      if (latched.dash) this.input.flightDash?.(false, 'touch');
      if (latched.ultimate) this.input.flightUltimate?.(false, 'touch');
    }
    this.valkyrieTouchLatched.clear();
    if (!keepStick) this.#endStick();
    if (this.look) this.#gateHeld('look', false, `touch-look:${this.look.id}`, false);
    this.look = null;
    this.sprintLatched = false;this.chargeHeld=false;
    this.crouchLatched = false;
    this.flightCrouchHeld = false;
    this.crouchTap = null;
    if(this.techniqueGesture?.timer)clearTimeout(this.techniqueGesture.timer);
    this.techniqueGesture=null;
    for(const id of this.techniqueTapReleases)this.input.technique(false,`touch:${id}`);
    this.techniqueTapReleases.clear();
    this.viewGesture = null;
    this.jumpHeld = false;
    if (this.dragLeapHeld) {
      this.dragLeapHeld = false;
      (this.socket ?? this.input?.socket)?.send?.({ type: 'dragOonLeap', down: false });
    }
    this.flightJumpDownAt = null;
    this.flightJumpDragged = false;
    this.flightJumpOrigin = null;
    this.jumpUntil = 0;
    this.ramLowerHeld = false;
    this.ramTiltGestures.clear();
    this.buttons.sprint.classList.remove('on');
    this.buttons.crouch?.classList.remove('on');
  }

  movement() {
    if (!this.active) {
      this.#showTouchDebug(null);
      return null;
    }
    const moveAllowed = this.#gateHeld('move', Boolean(this.stick), 'touch-stick', false);
    this.stickState.sprint = this.#gateHeld('sprint', this.stickSprintRequested, 'touch-stick', false);
    const moving = Math.abs(this.stickState.forward) + Math.abs(this.stickState.right) > 0;
    const pitchUp=[...this.ramTiltGestures.values()].some(g=>g.action==='jump'&&!g.lift);
    const pitchDown=[...this.ramTiltGestures.values()].some(g=>g.action==='crouch'&&!g.lift);
    const raise=[...this.ramTiltGestures.values()].some(g=>g.action==='jump'&&g.lift);
    const lower=[...this.ramTiltGestures.values()].some(g=>g.action==='crouch'&&g.lift);
    // Only an actual quick RELEASE fires Hop. A still-held Jump rises
    // continuously after the short intent threshold; it never first Hops.
    const ritualJump=Boolean(this.ritual?.startedOnJump&&!this.ritual.completed&&
      this.ritual.index===0&&this.ritual.segmentProgress<.08);
    const heldFlightJump=Boolean(this.flightMounted&&this.flightJumpDownAt!=null&&
      (this.jumpHeld||ritualJump)&&performance.now()-this.flightJumpDownAt>=FLIGHT_TAP_MS);
    const result = {
      ...(this.stick ? {realmSprint:Boolean((this.realmReady || this.inRealm) && this.stickState.realm)} : {}),
      forward: (moveAllowed && !this.dragPaxMounted) ? this.stickState.forward : 0,
      right: (moveAllowed && !this.dragPaxMounted) ? this.stickState.right : 0,
      jump: this.ramMounted || this.dragPaxMounted ? false :
        this.dragOpMounted ? Boolean(this.jumpHeld) :
        !this.flightMounted&&(this.jumpHeld || (!this.inspectionFlight && performance.now() < this.jumpUntil)),
      flightRise: Boolean(this.flightMounted&&(this.flightRiseHeld||heldFlightJump)),
      flightLower: Boolean(this.flightMounted&&this.flightLowerHeld&&!heldFlightJump),
      ramRaise: Boolean(this.ramMounted && raise),
      ramLower: Boolean(this.ramMounted && lower),
      ramPitchUp: Boolean(this.ramMounted && pitchUp),
      ramPitchDown: Boolean(this.ramMounted && pitchDown),
      // (Medescision's handbrake is its BRAKE button alone: the stick pushed to its edge is full speed)
      sprint: this.flightMounted || this.dragMounted ? false : this.medMounted ? Boolean(this.chargeHeld) : this.ramMounted
        ? Boolean(this.chargeHeld || (moveAllowed && this.stickState.sprint))
        : Boolean(moveAllowed && (this.stickState.sprint || this.#gateHeld('sprint', this.sprintLatched && moving, 'touch-latch', false))),
      crouch: this.inspectionFlight ? Boolean(this.flightCrouchHeld) :
        this.flightMounted || this.dragMounted || this.ramMounted ? false :
        Boolean(this.crouchLatched) || this.#plungePulse(),
    };
    this.#showTouchDebug(result);
    return result;
  }

  // the Crouch button pressed in the air: let up for a moment, whatever it was, and down for long enough to be heard
  #plungePulse() {
    const since = performance.now() - (this.plungePulseAt ?? Infinity);
    return since >= 0 && since < 140;
  }

  #showTouchDebug(result) {
    if (!this.touchDebug) return;
    const num = value => Number(value ?? 0).toFixed(2);
    this.touchDebug.textContent =
      `TOUCH ${this.touchDebugEvent} | moves ${this.touchDebugMoves}\n`
      + `active ${Number(this.active)} focus ${Number(Boolean(this.input.touchFocus))} enabled ${Number(Boolean(this.input.enabled))} held ${Number(Boolean(this.stick))}\n`
      + `raw F${num(this.stickState.forward)} R${num(this.stickState.right)} | output F${num(result?.forward)} R${num(result?.right)}`;
  }

  // best effort: full screen hides the browser bars, and Android can then hold landscape
  enterImmersive() {
    const root = document.documentElement;
    const request = root.requestFullscreen ?? root.webkitRequestFullscreen;
    if (!document.fullscreenElement && !document.webkitFullscreenElement && request) {
      Promise.resolve(request.call(root, { navigationUI: 'hide' }))
        .then(() => screen.orientation?.lock?.('landscape'))
        .catch(() => {});
    }
  }

  update(local, serverNow, { practice = false, snapshot = null, onFootThirdPerson = false } = {}) {
    // (Practice: a swipe across the siege Skill button steps through the machine's Skills; anywhere else it only aims)
    this.practice = Boolean(practice);
    const options=exemplifyAvailable(local,serverNow);
    const armed=exemplifyArmed(local,serverNow);
    this.projectedBlade=armed && options.includes('spell');
    this.inRealm=championAct(local,serverNow)?.kind==='sprint';
    const ready=armed && options.includes('sprint');
    if (ready && !this.realmReady) this.stickState.realm=false;
    this.realmReady=ready;
    this.stickBase.classList.toggle('realm-ready',ready || this.inRealm);
    this.layer.classList.toggle('empower-ready',options.length>0);
    this.layer.classList.toggle('empower-armed',armed);
    for (const key of ['attack','guard','dash','spell','technique','jump','crouch']) {
      const kind=key==='crouch'||(key==='jump'&&!local?.grounded)?'plunge':key;
      const tile=this.buttons[key];
      if (armed && options.includes(kind)) tile.dataset.empower='✦ '+moveCost(local.ultimateState,kind,serverNow)+'s';
      else delete tile.dataset.empower;
    }
    const down=Boolean(local&&!local.alive);
    // (felled lacking integrity, they go to pieces with the rest of his screen: ui/rustView.mjs)
    if(down&&!this.deadNavigationEnabled&&local.deathByRust)shatterThumbs(this.layer);
    this.deadNavigationEnabled=down;
    this.layer.classList.toggle('dead-navigation',this.deadNavigationEnabled);
    this.layer.classList.toggle('active',this.active||this.deadNavigationEnabled);
    // The workshop is a real per-machine preview. Live snapshots must not
    // repaint hidden actions or restore the currently mounted machine while
    // the player edits Ballista, Ram, Flight or on-foot controls.
    if (this.layer.classList.contains('touch-layout-editing')) return;
    if (this.inspectionFlight) return;
    if (!local) {
      this.tutorialActive = false;
      this.#clearMountedRoles();
      return;
    }
    // The real equipped infusion is already in the latest snapshot before
    // the held Ultimate acknowledgment arrives. Use it to grant immediate
    // thumb-look during a legitimate Full Lightning press, not just Gale+Lightning.
    this.fullLightningEquipped=Boolean(local.alive &&
      local.ultimate==='one_hit_of_wonders' &&
      (local.ultimateState?.preparedTiers?.lightning ??
        local.practiceOneHit?.stages?.lightning ??
        local.oneHitInfusions?.lightning)===2);
    this.fullGaleEquipped=Boolean(local.alive &&
      local.ultimate==='one_hit_of_wonders' &&
      (local.ultimateState?.preparedTiers?.gale ??
        local.practiceOneHit?.stages?.gale ??
        local.oneHitInfusions?.gale)===2);
    this.stickBase.classList.toggle('rupture-blocked',Boolean(local.tornGround));
    this.galeAvailable = local.spell === 'gale' && (practice || (local.spellReadyAt ?? 0) <= serverNow || local.castingSpell === 'gale');
    this.prepared = preparedSpellView(local, serverNow);
    this.input.updatePreparedSpells(local, serverNow);
    if (!this.prepared.visible) this.#cancelPreparedTouch();
    this.layer.classList.toggle('chivalry-prepared', this.prepared.visible);

    // (each the one he is on, or the nearest free one)
    const bl = nearestMachine(local, snapshot, 'ballista', local.alive ? local.operatingBallistaId : null, snapshot?.bibyeBallista);
    const fb = nearestMachine(local, snapshot, 'flight', local.alive ? local.operatingFightFlightId : null, snapshot?.fightFlight);
    const rb = nearestMachine(local, snapshot, 'ram', local.alive ? local.operatingRamId : null, snapshot?.soFistication);
    const dragOp = Boolean(local.alive && local.operatingDragOonId);
    const dragPax = Boolean(local.alive && !dragOp && local.aboardDragOonId);
    const drag = dragOp || dragPax;
    const db = (drag ? (snapshot?.machines?.find(m => m?.id === (local.operatingDragOonId || local.aboardDragOonId))) : null)
      || snapshot?.dragOon || snapshot?.machines?.find(m => m?.kind === 'dragoon' && m.health > 0 && !m.retired);
    const ram = Boolean(local.alive && local.operatingRamId);
    const flight = Boolean(local.alive && local.operatingFightFlightId);
    const inTutorial = Boolean(snapshot?.tutorial);
    this.tutorialActive = inTutorial;
    const mounted = Boolean(local.alive && (local.operatingBallistaId || local.operatingRamId || local.operatingFightFlightId || drag));
    this.buttons.technique.hidden=mounted||inTutorial||local.technique===null;
    // (and none in Edge of Victory until one is found, whatever else shows or hides the buttons of the moment)
    this.buttons.technique.classList.toggle('not-carried',local.technique===null);
    const label=this.buttons.technique.querySelector('span');
    if(label)label.textContent=local.technique==='whirl_wind'?'CUT':local.technique==='to_the_point'?local.looseSword?'NO SWORD':'THROW':'RIPOSTE';
    const machine = drag ? db : flight ? fb : ram ? rb : bl;
    const machineAlive = Boolean(machine && (machine.health ?? 0) > 0 && machine.mode !== 'DESTROYED' && !machine.retired);
    const hasBaseSteel = local.spell === 'steel';
    const hasPreparedSteel = Boolean(this.prepared?.visible && this.prepared.spells?.some((s) => s.id === 'steel'));
    const canMountedSteel = Boolean(mounted && !drag && machineAlive && (hasBaseSteel || hasPreparedSteel));
    this.layer.classList.toggle('mounted-steel-available', canMountedSteel);
    this.mountedSteelEligible = canMountedSteel;

    if (drag && db) {
      // DRAG-OON manages its own role-specific spell, cooldown and steel ward state.
      this.buttons.spell?.classList.remove('fist', 'frost', 'gale', 'steel', 'coreflagration', 'steel-ward-active');
    } else if (mounted) {
      if (canMountedSteel) {
        this.buttons.spell.hidden = false;
        this.buttons.spell.classList.remove('fist', 'frost', 'gale', 'coreflagration');
        this.buttons.spell.classList.add('steel');
        const svgEl = this.buttons.spell.querySelector('svg');
        if (svgEl && this.buttons.spell.dataset.face !== 'steel:mounted') {
          svgEl.innerHTML = ICONS.steel;
          this.buttons.spell.dataset.face = 'steel:mounted';
          this.buttons.spell.dataset.spell = 'steel';
        }
        const badge = this.buttons.spell.querySelector('.touch-badge');
        if (badge) badge.innerHTML = '';

        const wardActive = Boolean(machine?.siegeSteel && machine.siegeSteel.state !== 'expired' && serverNow < machine.siegeSteel.protectionUntil);
        this.buttons.spell.classList.toggle('steel-ward-active', wardActive);

        let remaining = 0;
        if (hasPreparedSteel && !hasBaseSteel) {
          const entry = this.prepared.spells.find((s) => s.id === 'steel');
          remaining = entry?.remaining ?? 0;
        } else {
          remaining = Math.max(0, (local.spellReadyAt ?? 0) - serverNow);
        }
        if (practice) remaining = 0;

        this.buttons.spell.classList.toggle('cooling', remaining > 0.01);
        const timer = this.buttons.spell.querySelector('.touch-timer');
        const span = this.buttons.spell.querySelector('span');

        if (wardActive) {
          if (span) span.textContent = 'WARD';
          if (timer) timer.textContent = '';
          this.buttons.spell.setAttribute('aria-label', 'Sheathe in Steel: ward active');
          this.buttons.spell.setAttribute('aria-disabled', 'true');
          this.buttons.spell.style.setProperty('--cooldown', '0');
        } else if (remaining > 0.01) {
          if (span) span.textContent = 'STEEL';
          if (timer) timer.textContent = remaining.toFixed(remaining < 1 ? 1 : 0);
          this.buttons.spell.setAttribute('aria-label', `Sheathe in Steel: ${Math.ceil(remaining)}s cooldown`);
          this.buttons.spell.setAttribute('aria-disabled', 'true');
          this.buttons.spell.style.setProperty('--cooldown', String(Math.min(1, remaining / 10)));
        } else {
          if (span) span.textContent = 'STEEL';
          if (timer) timer.textContent = '';
          this.buttons.spell.setAttribute('aria-label', 'Sheathe in Steel');
          this.buttons.spell.setAttribute('aria-disabled', 'false');
          this.buttons.spell.style.setProperty('--cooldown', '0');
        }
      } else {
        this.buttons.spell.hidden = true;
        this.buttons.spell.classList.remove('steel-ward-active');
      }
    } else {
      this.buttons.spell.hidden = false;
      this.buttons.spell.classList.remove('steel-ward-active');
      if (this.projectedBlade) this.#showSpell({id:'projectedBlade',cooldownSec:1,short:'BLADE',label:'Projected Sword'},false,null,false,local);
      else this.#showSpell(spellFor(local.spell), local.spell === null || !this.prepared.visible && !local.preparedSpellSelected && (local.spellReadyAt ?? 0) - serverNow > 0.01 && !practice, shieldTileView(local), local.spell === null, local);
    }
    if (this.preparedTouch) this.#showPreparedTouch();
    // the Practice Yard: the real cooldown shown, and a mark while the button works anyway
    this.buttons.spell?.classList.toggle('practice', practiceOverride(local, 'spell', serverNow, practice));
    this.buttons.dash?.classList.toggle('practice', practiceOverride(local, 'dash', serverNow, practice));
    this.buttons.technique?.classList.toggle('practice', !inTutorial&&!local.swordTechnique&&practiceOverride(local,'technique',serverNow,practice));
    // and a machine's: its attack (the Flight's crossbow is its BOLT button) and its Skill go on regardless
    const yard = siegePracticeMarks(local, snapshot, serverNow);
    const yardFire = local?.operatingFightFlightId ? this.buttons.siegeWeapon : (local?.operatingRamId ? null : this.buttons.attack);
    for (const button of [this.buttons.attack, this.buttons.siegeWeapon]) button?.classList.toggle('practice', button === yardFire && yard.attack);
    this.buttons.siegeSkill?.classList.toggle('practice', yard.skill);
    // (Drag-oon's Steam the Team is on the Guard button)
    this.buttons.guard?.classList.toggle('practice', Boolean(local?.operatingDragOonId && yard.steam));
    for (const { element, timer, key, seconds } of this.cooldowns) {
      if (this.flightMounted && element === this.buttons.dash) {
        element.classList.remove('cooling');
        try { element.style?.removeProperty?.('--cooldown'); } catch {}
        element.style?.setProperty?.('--cooldown', '0');
        if (timer) timer.textContent = '';
        continue;
      }
      if (mounted && element === this.buttons.spell) {
        continue;
      }
      const preparedCurrent = key === 'spellReadyAt' && this.prepared.visible ? this.prepared.spells.find((spell) => spell.current) : null;
      const remaining = key==='spellReadyAt' && this.projectedBlade ? 0 : preparedCurrent?.remaining ?? Math.max(0, (local[key] ?? 0) - serverNow);
      const ready = remaining <= 0.01;
      element.classList.toggle('cooling', !ready);
      element.style.setProperty('--cooldown', String(Math.min(1, remaining / seconds)));
      timer.textContent = ready ? '' : remaining.toFixed(remaining < 1 ? 1 : 0);
    }
    for (const { element } of this.cooldowns) { const ability = element === this.buttons.dash ? 'dash' : element === this.buttons.technique ? 'technique' : 'spell'; rustTile(element, mounted ? 0 : cracksOn(local, ability), !mounted && brokenOff(local, ability)); }
    this.buttons.sprint.classList.toggle('sprinting', Boolean(local.sprinting));
    this.buttons.crouch?.classList.toggle('crouched', !drag && Boolean(local.crouched));
    // its word says what it is doing: CROUCH to go down, DOWN while it holds the knight low
    if (!drag) {
      this.plungeOffered = (armed && options.includes('plunge')) || (local.grounded === false && !local.slide && mayPlunge(local,serverNow));
      this.buttons.crouch?.classList.toggle('plunge', this.plungeOffered);
      const crouchWord = this.plungeOffered || local.plunge ? 'PLUNGE' : this.crouchLatched ? 'DOWN' : 'CROUCH';
      this.crouchWord = crouchWord;
      const crouchLabel = this.buttons.crouch?.querySelector('span');
      if (crouchLabel && crouchLabel.textContent !== crouchWord) crouchLabel.textContent = crouchWord;
    }
    this.buttons.guard.classList.toggle('drained', !drag && (local.guardStamina ?? 100) < 1);
    if (!drag) this.#showUltimate(local, serverNow, practice);

    // Ballista touch controls (Mount / Dismount / Deploy / Pack)
    if (this.buttons.interact || this.buttons.deploy) {
      const bx = bl?.position?.x ?? bl?.x;
      const bz = bl?.position?.z ?? bl?.z;
      const dragOp=Boolean(local.alive&&local.operatingDragOonId),
        dragPax=Boolean(local.alive&&!dragOp&&local.aboardDragOonId),
        drag=dragOp||dragPax,
        db=(drag?(snapshot?.machines?.find(m=>m?.id===(local.operatingDragOonId||local.aboardDragOonId))):null)||
          snapshot?.dragOon||snapshot?.machines?.find(m=>m?.kind==='dragoon'&&m.health>0&&!m.retired);
      const nearDragOon=Boolean(local.alive&&!drag&&db&&db.health>0&&!db.retired&&
        !db.campFire?.sealed&&(!db.team||db.team===local.team)&&
        Math.hypot((db.x??0)-local.position.x,(db.z??0)-local.position.z)<=5.2);
      const ram=Boolean(local.alive&&local.operatingRamId),flight=Boolean(local.alive&&local.operatingFightFlightId),
        ballista=Boolean(local.alive&&local.operatingBallistaId),
        med=Boolean(local.alive&&local.operatingMedescisionId),
        ms=med?[snapshot?.medescision,...(snapshot?.medescisions??[])].find(c=>c?.id===local.operatingMedescisionId)??null:null,
        station=rb?soFistOperator(rb):null;
      // The same world-space boarding envelope drives the touch affordance
      // AND authoritative mounting. High Grounds has elevated decks sharing
      // X/Z: never invite a mount from a different floor, and never hide a
      // valid approach just because its distance exceeds an old UI-only 2.5m.
      const nearFlight=Boolean(local.alive&&fb&&fb.health>0&&!fb.retired&&
        !fb.operatorId&&(!fb.team||fb.team===local.team)&&
        flightMountReach(local,fb));
      const nearRam=Boolean(local.alive&&rb&&rb.health>0&&!rb.retired&&
        !rb.operatorId&&(!rb.team||rb.team===local.team)&&
        ramMountReach(local,rb,soFistEntry(rb),station));
      const meds=[snapshot?.medescision,...(snapshot?.medescisions??[])].filter(Boolean);
      const nearMedSeat=Boolean(local.alive&&!med&&!local.medescisionPatientOf&&meds.some(m=>
        m.mode!=='DESTROYED'&&(m.health??0)>0&&!m.operatorId&&(!m.team||!local.team||m.team===local.team)&&
        Math.hypot((m.x??0)-local.position.x,(m.z??0)-local.position.z)<=6));
      const nearMedBed=Boolean(!nearMedSeat&&local.alive&&!med&&!local.medescisionPatientOf&&meds.some(m=>{
        if(m.mode==='DESTROYED'||!(m.health>0)||!m.operatorId||m.patient)return false;
        const op=snapshot?.players?.find(p=>p.id===m.operatorId);
        const allied=Boolean((m.team&&local.team&&m.team===local.team)||(op?.medescisionCrew&&local.medescisionCrew));
        return allied&&Math.hypot((m.x??0)-local.position.x,(m.z??0)-local.position.z)<=4.5;
      }));
      const nearMed=nearMedSeat||nearMedBed;
      const mounted = Boolean(local.alive && (local.operatingBallistaId||local.operatingRamId||local.operatingFightFlightId||drag||med));
      const carryingLadder = Boolean(local.alive && !mounted && local.restlessCarrying);
      const nearRestlessLadder = !mounted && !carryingLadder && local.alive && snapshot?.mode === 'RESTLESS_DAY' && local.team === 'ATTACKERS'
        ? (snapshot.modeState?.ladders ?? [])
            .filter(l => l && (l.state === 'available' || l.state === 'deployed'))
            .map(l => ({ ladder: l, d: ladderReach(l, local) }))
            .filter(x => x.d <= RESTLESS_DAY_RULES.interactRange)
            .sort((a, b) => a.d - b.d)[0]?.ladder ?? null
        : null;
      const throwLadder = !mounted && local.alive && snapshot?.mode === 'RESTLESS_DAY' && local.team === 'DEFENDERS'
        ? throwableLadder(snapshot.modeState, local) : null;
      this.layer.classList.toggle('restless-carrying', carryingLadder);
      const layoutChanged=this.mounted!==mounted||this.flightMounted!==flight||this.medMounted!==med||
        this.ramMounted!==ram||this.ballistaMounted!==ballista||this.dragMounted!==drag||
        this.dragOpMounted!==dragOp||this.dragPaxMounted!==dragPax;
      if((this.ramMounted!==undefined&&this.ramMounted!==ram)||this.flightMounted!==flight||(this.medMounted!==undefined&&this.medMounted!==med)||
        this.dragMounted!==drag||(drag&&this.dragOpMounted!==dragOp))this.reset({keepStick:Boolean(mounted&&ram&&local.alive)});
      if(!local.alive && (this.valkyrieTouchLatched.size > 0 || this.held.size > 0)) this.reset();
      this.ramMounted=ram;this.ballistaMounted=ballista;this.medMounted=med;
      this.flightMounted=flight;this.dragMounted=drag;this.dragOpMounted=dragOp;this.dragPaxMounted=dragPax;this.mounted=mounted;
      if(this.stick&&layoutChanged)this.#moveStick({clientX:this.stick.lastClientX??this.stick.clientX,clientY:this.stick.lastClientY??this.stick.clientY});
      const reverseAvailable=Boolean(ram&&rb?.reverseChargeAvailable);
      if(this.ramReverseAvailable!==reverseAvailable){
        this.ramReverseAvailable=reverseAvailable;
        this.stickBase.classList.toggle('reverse-charge-available',reverseAvailable);
        this.stickShell?.setAttribute('viewBox',reverseAvailable?'0 0 112 212':'0 0 112 162');
        // A held thumb may not move on the exact frame the Skill expires:
        // recalculate its sprint intent immediately with the new permission.
        if(this.stick)this.#moveStick({clientX:this.stick.lastClientX??this.stick.clientX,
          clientY:this.stick.lastClientY??this.stick.clientY});
      }
      const drivePressure=String(Math.max(0,Math.min(1,(rb?.drivePressure??rb?.pressure??0)/100)));
      this.motionGuide.style.setProperty('--drive-pressure',drivePressure);
      this.stickBase.style.setProperty('--drive-pressure',drivePressure);
      if(layoutChanged)this.applyLayout(this.layouts);
      this.layer.classList.toggle('touch-ram',ram);
      if(this.buttons.ramFlick){
        this.buttons.ramFlick.hidden=!ram;
        this.buttons.ramFlick.setAttribute('aria-label','Finger Flick · one targeted strike · shares piston recovery');
      }
      this.layer.classList.toggle('touch-ballista',ballista);
      this.layer.classList.toggle('touch-medescision',med);
      this.layer.classList.toggle('touch-flight',flight);
      this.layer.classList.toggle('touch-dragoon',drag);
      this.layer.classList.toggle('touch-dragoon-operator',dragOp);
      this.layer.classList.toggle('touch-dragoon-passenger',dragPax);
      this.layer.classList.toggle('touch-mounted', mounted);
      // Sweep is a Ballista-only action. Never leave its touch target in the
      // Flight corner, including on first mount or after editing layouts.
      this.buttons.siegeSweep.hidden=!ballista;
      // Mounted weapon recovery uses the same dark shade/fill as spell
      // cooldowns. The controls own this information, not the giant status
      // banner in the middle of the Ballista's sightline.
      const setMountedRecovery=(button,remaining,total,{showTimer=true}={})=>{
        if(!button)return;
        const value=Math.max(0,remaining);
        button.classList.toggle('cooling',value>.01);
        button.style.setProperty('--cooldown',String(Math.min(1,value/Math.max(.1,total))));
        const timer=button.querySelector('.touch-timer');
        if(timer)timer.textContent=(showTimer&&value>.01)?value.toFixed(value<2&&!Number.isInteger(value)?1:value<1?1:0):'';
      };
      if (drag && db) {
        this.#clearDragOonFlightStates();
        this.#applyRoleVisibility(dragOp ? 'dragOp' : 'dragPax');
        this.#syncDragOonTouch(local, db, serverNow, practice, setMountedRecovery);
      } else {
        this.#clearDragOonState();
        this.#applyRoleVisibility(flight ? 'flight' : ram ? 'ram' : ballista ? 'ballista' : med ? 'medescision' : 'onFoot');
        // (a match's seat is the machine: only Practice lets its operator step down)
        if (med && this.buttons.interact) this.buttons.interact.hidden = snapshot?.mode !== 'PRACTICE';
        this.stickBase.hidden = false;
        this.dragPaxSpellEligible = false;
        // the Skill's shade drains over its real cooldown, as the desktop tile's does (mountedSiegeSkillTile), the
        // Practice Yard's ∞ included: the yard lets it go again early, the shade still says how long it really has
        const skillTile=mountedSiegeSkillTile(local,snapshot,serverNow);
        const skillShade=skillTile&&!skillTile.active?{remaining:skillTile.remaining,total:skillTile.total}:{remaining:0,total:1};
        if(ballista&&bl){
          const first=Math.max(0,(bl.smallBoltReadyAt??serverNow)-serverNow);
          // (Bolt II's reload shades it too, whichever of the two has further to go)
          const reload={remaining:bl.mainBoltLoaded===false?Math.max(0,(bl.reloadEndsAt??serverNow)-serverNow):0,
            total:bl.reloadSec??BI_BYE_WEAPONS.heavyReload};
          const share=(x)=>x.remaining/Math.max(.1,x.total);
          const second=share(reload)>share(skillShade)?reload:skillShade;
          setMountedRecovery(this.buttons.attack,first,bl.upperRecockSec??BI_BYE_WEAPONS.upperRecock);
          setMountedRecovery(this.buttons.siegeSkill,second.remaining,second.total,{showTimer:false});
          const sweep=biByeSweepCooldownView(bl,serverNow);
          setMountedRecovery(this.buttons.siegeSweep,sweep.remaining,sweep.total);
          this.buttons.siegeSweep?.setAttribute('aria-label',sweep.remaining>.01
            ? `A Sharp Turn: ${Math.ceil(sweep.remaining)} seconds cooldown`
            : 'A Sharp Turn: Sweep ready');
        }else if(ram&&rb){
          const cycle=soFistTiming(rb).cycle;
          const piston=Math.max(0,cycle-Math.max(0,serverNow-(rb.strikeAt??-Infinity)));
          const flick=Math.max(0,cycle-Math.max(0,serverNow-(rb.flickAt??-Infinity)));
          // Both attacks spend one four-second mechanical cycle; neither button
          // should appear ready while the other has the piston drive committed.
          const recovery=Math.max(piston,flick);
          setMountedRecovery(this.buttons.attack,recovery,cycle);
          setMountedRecovery(this.buttons.ramFlick,recovery,cycle);
          setMountedRecovery(this.buttons.dash,Math.max(0,(rb.shuntReadyAt??0)-serverNow),5.5);
          setMountedRecovery(this.buttons.siegeSkill,skillShade.remaining,skillShade.total,{showTimer:false});
        }else if(med&&ms){
          // the harpoon's reload (and a launcher put out of action) shade HARPOON like any recovering weapon
          const h=ms.harpoon??{};
          const down=ms.launcher?.downFor??0;
          setMountedRecovery(this.buttons.attack,down||(h.state==='reloading'?(h.reloadIn??0):0),down?8:Math.max(.2,h.reloadTotal??1));
          setMountedRecovery(this.buttons.siegeSkill,skillShade.remaining,skillShade.total,{showTimer:false});
          setMountedRecovery(this.buttons.guard,0,1);
          setMountedRecovery(this.buttons.jump,ms.leapIn??0,Math.max(.5,ms.leapTotal??1.8));
        }else if(flight&&fb){
          // Fire Away / Narrow / Ascension use the same recovering ink as
          // spells, not a separate READY panel. Active Skills have no shade.
          setMountedRecovery(this.buttons.siegeSkill,skillShade.remaining,skillShade.total,{showTimer:false});
        }else{
          for(const action of ['attack','guard','jump','crouch','interact','ramFlick','siegeSkill','siegeSweep'])
            setMountedRecovery(this.buttons[action],0,1);
        }
        const modeButton=biByeModeButton(bl),combat=biByeCombatView(bl,serverNow);
        const flightSkillId=fb?.skill?.id??'fireAwayImRightHere';
        const flightSkillIcon=flightSkillId==='narrowToOne'?'narrowToOne':
          flightSkillId==='doNotStopMyAscension'?'doNotStopMyAscension':'fireAway';
        const flightSkillName=flightSkillId==='narrowToOne'?'Narrow to One':
          flightSkillId==='doNotStopMyAscension'?'Do Not Stop My Ascension!':"Fire Away? I'm Right Here.";
        const flightSkillShort=flightSkillId==='narrowToOne'?'NARROW':
          flightSkillId==='doNotStopMyAscension'?'ASCEND':'FIRE AWAY';
        // (Medescision's: the same view as the desktop tiles, so both name and draw each button alike)
        const medFire=med?medescisionFireControl(ms):null,medRelease=med?medescisionReleaseControl(ms):null,medLeap=med?medescisionLeapControl(ms):null;
        for(const [action,name] of [['attack',med?medFire.icon:mounted&&!flight?(ram?'ram':combat.primary.icon):'attack'],['dash',flight?'flightDash':'dash'],['crouch',ram?'lower':'crouch'],['guard',med?medRelease.icon:'guard'],['jump',med?medLeap.icon:'jump'],['sprint',med?'medBrake':'sprint'],['siegeSkill',med?(ms?.skillId??'dontTakeItOut'):flight?flightSkillIcon:ram?(rb?.skill?.id==='longArmToTheJaw'?'longArmToTheJaw':rb?.skill?.id==='hellpingHand'?'hellpingHand':'beatToThePunch'):biByeSkillIcon(bl,serverNow)],['siegeBoth','boltBoth'],['siegeSweep','siegeSweep'],['deploy',ballista?modeButton.icon:'deploy'],['siegeWeapon',flight?'repeater':'siegeWeapon'],['interact',mounted?'eject':'interact']]){
          const button=this.buttons[action];if(button&&button.dataset.icon!==name){
            button.querySelector('svg').innerHTML=ICONS[name];button.dataset.icon=name;
          }
        }
        const airborne = Boolean(flight && !fb?.grounded);
        this.layer.classList.toggle('airborne', airborne);
        if (this.buttons.flightRise) this.buttons.flightRise.hidden = true;
        if (this.buttons.flightLower) this.buttons.flightLower.hidden = true;
        const liftUp=ram&&[...this.ramTiltGestures.values()].some(g=>g.lift&&g.action==='jump');
        const liftDown=ram&&[...this.ramTiltGestures.values()].some(g=>g.lift&&g.action==='crouch');
        const grd=this.buttons.guard?.querySelector('span');if(grd&&grd.textContent!=='GUARD')grd.textContent='GUARD';
        if(!mounted){this.buttons.guard?.setAttribute('aria-label','Guard');this.buttons.guard?.setAttribute('aria-disabled','false');}
        if(!med)this.buttons.jump.querySelector('span').textContent=ram?(liftUp?'LIFT UP':'RAISE'):'JUMP'; // (Medescision's: LEAP / FLING / RIGHT IT, below)
        this.buttons.crouch.querySelector('span').textContent=ram?(liftDown?'LIFT DOWN':'LOWER'):this.crouchWord??'CROUCH';
        this.buttons.jump.setAttribute('aria-label',liftUp?'Raising entire hydraulic assembly':
          ram?'Hold to tilt front upward; swipe upward while held to lift upper assembly':med?'Leap':'Jump');
        this.buttons.crouch.setAttribute('aria-label',liftDown?'Lowering entire hydraulic assembly':
          ram?'Hold to tilt front downward; swipe downward while held to lower upper assembly':'Crouch');
        this.buttons.sprint.querySelector('span').textContent=ram?'CHARGE':'SPRINT';
        this.mounted=mounted;
        this.#setMotionIndicator(touchMotionIndicator(local, snapshot, {
           active: this.active, inspectionFlight: this.inspectionFlight,
         }));
        this.motionGuide.dataset.chargeDirection=String(ram&&rb?.charging?(rb?.chargeDirection??0):0);
        this.motionLabel.textContent=ram&&rb?.charging&&rb?.chargeDirection<0
          ?'CHARGING · REVERSE':TOUCH_MOTION_LABELS[this.motionGuide.dataset.motion]??'';

        if (flight) {
          this.buttons.attack?.setAttribute('aria-label','Sword attack');
          const atkLabel = this.buttons.attack?.querySelector('span');
          if (atkLabel && atkLabel.textContent !== 'SWORD') atkLabel.textContent = 'SWORD';
          const guardUnavailable = airborne && !combatActionPolicy(local, serverNow).concurrent;
          this.buttons.guard?.classList.toggle('airborne-forbidden', guardUnavailable);
          this.buttons.guard?.setAttribute('aria-disabled',guardUnavailable?'true':'false');
          this.buttons.guard?.setAttribute('aria-label', guardUnavailable ? 'Guard unavailable while airborne' : 'Guard');

          const dashBtn = this.buttons.dash;
          if (dashBtn) {
            const dashGrounded = !airborne;
            const spool=fb?.runGroundPhase;
            const dashNoProwess = (local.prowess ?? 0) <= 0;
            const dashNoRotor = (fb?.rotorHP ?? 0) <= 0;
            const offensiveActive = Boolean(fb?.offensiveRun);
            const valkyriePrep = Boolean(fb?.terminalPrep?.phase === 'holding');
            dashBtn.classList.toggle('flight-grounded', false);
            dashBtn.classList.toggle('flight-spinning',Boolean(spool));
            dashBtn.classList.toggle('flight-no-prowess', dashNoProwess);
            dashBtn.classList.toggle('flight-no-rotor', dashNoRotor);
            dashBtn.classList.toggle('flight-dash-active', offensiveActive);
            dashBtn.classList.toggle('valkyrie-prep', valkyriePrep);
            const dashSpan=dashBtn.querySelector('span');
            if(dashSpan&&dashSpan.textContent!=='DASH')dashSpan.textContent='DASH';
            const status=dashBtn.querySelector('.touch-status');
            if(status)status.textContent=spool==='SPINUP'?'SPIN 450':spool==='ASCENT'?'LIFT':
              dashNoRotor?'ROTOR':dashNoProwess&&!offensiveActive?'METER':'';
            dashBtn.setAttribute('aria-label', valkyriePrep ? 'Hold Dash + Ultimate for one second to commit Ascension Valkyrie Dive' :
              spool==='SPINUP'?'Spooling rotor to 450 RPM for ground Dash':
              spool==='ASCENT'?'Taking off for ground Dash':
              dashNoRotor?'Rotor destroyed':dashNoProwess?'Dash requires Prowess':
              offensiveActive?'Offensive Flight Run Active':
              dashGrounded?'Hold Dash to spin up and take off':'Hold Dash for Prowess-powered offensive run');
          }

          const practiceValkyrie=snapshot?.mode==='PRACTICE'&&!snapshot?.tutorial&&local.actorKind==='human';
          const valkyrieReady=flight&&ascensionValkyrieReady(fb,local,serverNow,{practice:practiceValkyrie});
          const valkyriePreview=Boolean(flight&&local.alive&&fb?.health>0&&
            !fb?.retired&&!fb?.terminalDive&&!fb?.terminalDiveSpent&&
            fb?.skill?.id==='doNotStopMyAscension');
          this.valkyrieEligible=valkyrieReady;
          this.valkyriePreview=valkyriePreview;
          this.valkyrieReason=valkyrieReady?'READY':
            fb?.terminalDiveSpent?'ALREADY USED':
            !fb?.rotorHP?'ROTOR DAMAGED':
            !fb?.flightCharge?'RECHARGE ROTOR':
            fb?.skill?.phase!=='active'?'ACTIVATE ASCENSION':
            local.ultimate!=='chivalry'?'EQUIP CHIVALRY':
            local.ultimateState?'CHIVALRY IN USE':
            (!practiceValkyrie&&(local.prowess??0)<100)?'FILL CHIVALRY METER':'NOT READY';
          this.valkyrieStencil.hidden=!(valkyriePreview||this.previewMode==='flight');
          this.valkyrieStencil.classList.toggle('ready',valkyrieReady);
          this.valkyrieStencil.classList.toggle('unready',!valkyrieReady);
          this.#syncValkyrieGeometry();
          if(!valkyriePreview&&this.previewMode!=='flight')this.#clearValkyrieRitual();
          else if(!this.ritual&&!this.ritualVisual)
            this.valkyrieStatus.textContent=valkyrieReady?'ᛞ · TRACE FROM JUMP':
              'ᛞ · '+this.valkyrieReason;
          const uBtn = this.buttons.ultimate;
          if (uBtn) {
            const valkyriePrep = Boolean(fb?.terminalPrep?.phase === 'holding');
            uBtn.classList.toggle('valkyrie-ready', valkyrieReady);
            uBtn.classList.toggle('valkyrie-prep', valkyriePrep);
            if (valkyriePrep) {
              const remaining = Math.max(0, (fb.terminalPrep.until - serverNow)).toFixed(1);
              uBtn.querySelector('span').textContent = `DIVE ${remaining}s`;
              uBtn.setAttribute('aria-label', `Committing Valkyrie Dive: ${remaining}s remaining`);
            }
          }
        } else if (med) {
          // Medescision: what each button does now, in the desktop tiles' words (medescisionControlTiles.mjs)
          const set=(button,text,label)=>{const span=button?.querySelector('span');if(span&&span.textContent!==text)span.textContent=text;button?.setAttribute('aria-label',label);};
          const fire=medescisionFireControl(ms),release=medescisionReleaseControl(ms),leap=medescisionLeapControl(ms);
          const skill=medescisionSkillTile(ms);
          // (the Skill's label: what it does now when ready, else what it waits on; its full name on the aria label)
          const skillLabel=!skill?'SKILL':skill.state==='READY'?MEDESCISION_TOUCH_SKILL[ms?.skillId]??'SKILL':skill.state==='COOLDOWN'?MEDESCISION_TOUCH_SKILL[ms?.skillId]
            :MEDESCISION_TOUCH_STATE[skill.state]??skill.state.replace('NEXT ','+').replace('HELD ','');
          set(this.buttons.attack,fire.name,fire.hint);
          set(this.buttons.guard,release.name,release.hint);
          set(this.buttons.jump,leap.name,leap.hint);
          set(this.buttons.sprint,'BRAKE','Handbrake (hold): lock the wheels and slide');
          set(this.buttons.siegeSkill,skillLabel,skill?.hint??MEDESCISION_SKILL_NAMES[ms?.skillId]??'Skill');
          // its cooldowns (the harpoon's reload, the Leap, an infusion's draw) fill as the desktop tiles' do; a button
          // that cannot act now is dimmed, one in use is lit
          for(const [button,view] of [[this.buttons.attack,fire],[this.buttons.guard,release],[this.buttons.jump,leap],[this.buttons.siegeSkill,skill]]){
            if(!button)continue;
            setMountedRecovery(button,view?.remaining??0,view?.total??1,{showTimer:button!==this.buttons.siegeSkill});
            button.classList.toggle('med-blocked',Boolean(view?.blocked)&&!((view?.remaining??0)>0));
            button.classList.toggle('med-active',Boolean(view?.active));
          }
          this.buttons.sprint?.classList.toggle('med-active',Boolean(ms?.handbrake));
          set(this.buttons.interact,'LEAVE','Leave the carriage');
          this.#clearDragOonFlightStates();
        } else if (ram) {
          const atkLabel = this.buttons.attack?.querySelector('span');
          if(atkLabel)atkLabel.textContent='PISTON';
          this.buttons.attack.setAttribute('aria-label','Ram piston attack');
          const dashBtn = this.buttons.dash;
          if (dashBtn) {
            dashBtn.hidden = false;
            dashBtn.querySelector('span').textContent = 'SHUNT';
            const lowPressure = (rb?.pressure ?? 0) < 18;
            dashBtn.classList.toggle('flight-no-prowess', lowPressure);
            dashBtn.setAttribute('aria-label', lowPressure ? 'Shunt unavailable: low Drive Pressure' : 'Shunt forward burst · costs 18 Drive Pressure');
          }
          this.#clearDragOonFlightStates();
        } else {
          const atkLabel = this.buttons.attack?.querySelector('span');
          if(atkLabel)atkLabel.textContent=mounted?combat.primary.label:'ATTACK';
          this.buttons.attack.setAttribute('aria-label',ballista?combat.primary.description:'Attack');
          this.#clearDragOonFlightStates();
          this.buttons.dash.querySelector('span').textContent='DASH';
          const status=this.buttons.dash.querySelector('.touch-status');if(status)status.textContent='';
        }

        if(this.buttons.siegeSkill&&!med){
          const button=this.buttons.siegeSkill,machine=flight?fb:ram?rb:bl,skill=machine?.skill,remaining=Math.max(0,(skill?.readyAt??0)-serverNow);
          const rawLabel=flight?(skill?.phase==='active'?(flightSkillId==='narrowToOne'?(skill.trackingState==='noClearShot'?'NO SHOT':skill.trackingState==='sightLost'?'SIGHT LOST':skill.trackingState==='locked'?'LOCKED':skill.trackingState==='preview'?'MARKED':'ACQUIRE'):
            flightSkillId==='doNotStopMyAscension'?'CHARGE':'FIRE AWAY'):
            flightSkillShort):siegeSkillControlLabel(machine,serverNow);
          const readyLabel=ram?(skill?.id==='longArmToTheJaw'?'LAUNCH':skill?.id==='hellpingHand'?'OPEN HAND':'PRIME')
            :(skill?.id==='lookAroundAndFindOut'?'SPIN':skill?.id==='coldHowTouching'?'ACTIVATE':'PRIME II');
          // Keep the skill button free of numeric countdowns; the sweeping shade carries cooldown progress.
          const label=/^\d+(?:\.\d+)?s$/i.test(rawLabel)?readyLabel:rawLabel;
          button.hidden=!mounted;button.querySelector('span').textContent=label==='II PREPARING'?'II PREP':label==='II RELEASING'?'II RELEASE':label;
          button.setAttribute('aria-label',`${flight?flightSkillName:ram?(skill?.id==='longArmToTheJaw'?'Long Arm to the Jaw':skill?.id==='hellpingHand'?'HELLping Hand':'Beat to the Punch'):(skill?.id==='coldHowTouching'?'Cold, How Touching':skill?.id==='lookAroundAndFindOut'?'Look Around and Find Out':'Bolt to the Occasion')}: ${skill?.phase==='primed'&&ram?'primed, increasingly unstable':remaining>0&&skill?.phase==='idle'?Math.ceil(remaining)+' seconds cooldown':label}`);
          if (flight) {
            const firing = Boolean(fb?.lastShotAt && (serverNow - fb.lastShotAt) < 0.16) || this.input?.flightFireHeld;
            button.classList.toggle('firing', firing);
            button.classList.toggle('repeater-active', firing);
            button.classList.toggle('skill-active', skill?.phase === 'active');
          } else {
            button.classList.remove('firing', 'repeater-active', 'skill-active');
          }
        }
        if(this.buttons.siegeBoth){
          const secondary=ballista?combat.secondary:null;
          this.buttons.siegeBoth.hidden=!secondary;
          this.buttons.siegeBoth.dataset.volley=secondary??'';
          this.buttons.siegeBoth.setAttribute('aria-label',combat.secondaryDescription??'Combined volley unavailable');
        }
        const near=Boolean(local.alive&&bl&&bl.health>0&&
          bl.mode!=='DESTROYED'&&!bl.retired&&!bl.operatorId&&
          (!bl.team||bl.team===local.team)&&ballistaMountReach(local,bl));
        if (this.buttons.siegeView) {
          const onFoot=!mounted;
          this.buttons.siegeView.hidden=!local.alive;
          this.buttons.siegeView.querySelector('span').textContent=onFoot||ram||flight||med?'VIEW':'VIEW ↑';
          this.buttons.siegeView.classList.toggle('on',onFoot&&onFootThirdPerson);
          this.buttons.siegeView.setAttribute('aria-pressed',String(onFoot&&onFootThirdPerson));
          this.buttons.siegeView.setAttribute('aria-label',onFoot
            ? `Spellblade view: ${onFootThirdPerson?'third person':'first person'}. Tap to switch.`
            : ram?'Change ram view':flight?'Change flying machine view':med?'Switch between third-person and gunner view'
            :'Tap to change ballista view. Swipe up to zoom, and again to zoom closer. Tap to return.');
          if(!local.alive)this.viewGesture=null;
        }
        if (this.buttons.siegeWeapon) {
          this.buttons.siegeWeapon.hidden = !mounted || ram || (!flight&&bl?.mode !== 'DEPLOYED');
          const next = flight?'BOLT':bl?.weaponFocus === 'MAIN' ? 'UPPER' : 'MAIN';
          this.buttons.siegeWeapon.querySelector('span').textContent = next;
          if(this.boltAmmoPill){
            this.boltAmmoPill.textContent=flight?Math.max(0,Math.floor(fb?.ammo??0))+'/'+FLIGHT_REPEATER.capacity:'';
          }
          this.buttons.siegeWeapon.setAttribute('aria-label',flight?`Hold to fire the left-hand repeating crossbow; ammo ${Math.max(0,Math.floor(fb?.ammo??0))} of ${FLIGHT_REPEATER.capacity}`:`Control ${next.toLowerCase()} launcher${next === 'UPPER' ? ' and cancel alignment' : ''}`);
        }

        if (mounted) {
          if (this.buttons.interact) {
            this.buttons.interact.hidden = false;
            delete this.buttons.interact.dataset.mountTarget;
            const label = this.buttons.interact.querySelector('span');
            const text = flight ? 'EJECT' : 'LEAVE';
            if (label && label.textContent !== text) label.textContent = text;
            this.buttons.interact.setAttribute('aria-label',flight?'Tap to eject into clear space; hold to brake before ejecting':ram?'Leave ram':med?'Leave the carriage':'Dismount ballista');
            this.buttons.interact.classList.toggle('terminal-locked', Boolean(fb?.terminalDive));
          }
          if (this.buttons.deploy) {
            const possible=Boolean(ballista&&bl&&biByeCondition(bl).canDeploy);
            this.buttons.deploy.hidden=!ballista||(!possible&&!modeButton.disabled);
            const label=this.buttons.deploy.querySelector('span');
            if(label&&label.textContent!==modeButton.label)label.textContent=modeButton.label;
            this.buttons.deploy.setAttribute('aria-label',modeButton.disabled?modeButton.label+' in progress':modeButton.label==='MOBILE'?'Pack into mobile configuration':'Deploy heavy siege mode');
            this.buttons.deploy.setAttribute('aria-disabled',modeButton.disabled?'true':'false');
          }
        } else if (nearDragOon||nearFlight||nearRam||nearMed||(near && bl?.mode !== 'DESTROYED')) {
          if (this.buttons.interact) {
            this.buttons.interact.hidden = false;
            const label = this.buttons.interact.querySelector('span');
            const text = nearMedBed ? 'BOARD' : 'MOUNT';
            if (label && label.textContent !== text) label.textContent = text;
            this.buttons.interact.dataset.mountTarget = nearDragOon ? 'drag-oon'
              : nearFlight ? 'fight-and-flight'
              : nearRam ? 'so-fist-ication'
              : nearMed ? 'medescision' : 'bi-bye-llista';
            this.buttons.interact.setAttribute('aria-label',nearDragOon?'Board DRAG-OON':nearFlight?'Mount Fight-and-Flight':nearRam?'Operate ram':nearMedBed?'Board Medescision bed':nearMed?'Mount Medescision':'Mount ballista');
          }
          if (this.buttons.deploy) this.buttons.deploy.hidden = true;
        } else if (this.offeredFind) {
          if (this.buttons.interact) {
            this.buttons.interact.hidden = false;
            delete this.buttons.interact.dataset.mountTarget;
            const label = this.buttons.interact.querySelector('span'), text = this.offeredFind.kind === 'rest' ? 'REST' : 'TAKE';
            if (label && label.textContent !== text) label.textContent = text;
            this.buttons.interact.setAttribute('aria-label', text === 'REST' ? 'Lie down on the pillow' : 'Take what lies here and put down what you carry');
          }
          if (this.buttons.deploy) this.buttons.deploy.hidden = true;
        } else if (carryingLadder || nearRestlessLadder || throwLadder) {
          if (this.buttons.interact) {
            this.buttons.interact.hidden = false;
            delete this.buttons.interact.dataset.mountTarget;
            const label = this.buttons.interact.querySelector('span');
            const phase = snapshot?.modeState?.phase ?? 0;
            const canPlace = carryingLadder && local.position && restlessWallForPlacement(local)?.index === phase;
            const text = carryingLadder ? (canPlace ? 'PLACE' : 'DROP')
              : throwLadder ? 'THROW' : nearRestlessLadder.state === 'deployed' ? 'TAKE' : 'LADDER';
            if (label && label.textContent !== text) label.textContent = text;
            this.buttons.interact.setAttribute('aria-label', carryingLadder
              ? (canPlace ? 'Place siege ladder against curtain wall' : 'Set down siege ladder')
              : throwLadder ? 'Throw the siege ladder down from the wall' : nearRestlessLadder.state === 'deployed' ? 'Retrieve siege ladder from curtain' : 'Pick up siege ladder');
          }
          if (this.buttons.deploy) this.buttons.deploy.hidden = true;
        } else {
          if (this.buttons.interact) {
            this.buttons.interact.hidden = true;
            delete this.buttons.interact.dataset.mountTarget;
          }
          if (this.buttons.deploy) this.buttons.deploy.hidden = true;
        }
      }
    }
    this.#clearMountedSteelSkillOverlap();
    this.#clearMountViewOverlap();
    this.#syncPhoneLanes();
  }

  // Protect saved layouts too; use unrotated CSS coordinates on phones
  // whose game shell is turned sideways. Do not alter saved preferences.
  #clearMountViewOverlap() {
    const mount=this.buttons.interact,view=this.buttons.siegeView;
    if(!mount||!view)return;
    // Never relocate a button under a player's active finger.
    if(this.held.size>0||this.stick||this.look)return;
    mount.style.translate='';
    if(!this.active||this.mounted||mount.hidden||view.hidden||this.previewMode||
       this.layer.classList.contains('touch-layout-editing'))return;
    const rect=b=>Number.isFinite(b?.offsetLeft)&&Number.isFinite(b?.offsetTop)&&b.offsetWidth>0&&b.offsetHeight>0?
      {left:b.offsetLeft,top:b.offsetTop,right:b.offsetLeft+b.offsetWidth,bottom:b.offsetTop+b.offsetHeight}:null;
    const moving=rect(mount),fixed=rect(view);
    if(!moving||!fixed)return;
    const bounds={left:0,top:0,right:this.layer.clientWidth,bottom:this.layer.clientHeight};
    const others=Object.values(this.buttons).filter(b=>b!==mount&&b!==view&&!b.hidden&&
      globalThis.getComputedStyle?.(b)?.display!=='none').map(rect).filter(Boolean);
    const shift=clearTouchButtonOverlap(moving,fixed,bounds,others);
    if(shift&&(shift.dx||shift.dy))mount.style.translate=`${Math.round(shift.dx)}px ${Math.round(shift.dy)}px`;
  }

  #clearDragOonFlightStates() {
    this.valkyrieEligible=false;
    this.valkyriePreview=false;
    this.valkyrieStencil.hidden=this.previewMode!=='flight';
    this.valkyrieStencil.classList.toggle('ready',false);
    this.valkyrieStencil.classList.toggle('unready',true);
    this.#clearValkyrieRitual();
    this.buttons.guard?.classList.remove('airborne-forbidden');
    this.buttons.dash?.classList.remove('flight-grounded', 'flight-no-prowess', 'flight-no-rotor', 'flight-dash-active', 'flight-spinning', 'valkyrie-prep');
    this.buttons.ultimate?.classList.remove('valkyrie-ready', 'valkyrie-prep');
  }

  #applyRoleVisibility(role) {
    const key = role === 'dragOon' ? 'dragOp' : role;
    const allowed = ROLE_CONTROL_VISIBILITY[key] ?? ROLE_CONTROL_VISIBILITY.onFoot;
    const hideTutorialTechnique = Boolean(this.tutorialActive && !this.previewMode);
    for (const [action, btn] of Object.entries(this.buttons)) {
      if (!btn || PERSISTENT_TOUCH_ACTIONS.has(action)) continue;
      // Dynamic mount-conditional buttons keep existing per-frame logic in mounted branches;
      // when returning on foot, reconcile every base action deterministically.
      if (key !== 'onFoot' && ['spell', 'deploy', 'siegeBoth', 'siegeWeapon'].includes(action)) continue;
      const shouldHide = !allowed.has(action) || (hideTutorialTechnique && action === 'technique');
      if (btn.hidden !== shouldHide) btn.hidden = shouldHide;
    }
    if (this.stickBase) {
      const stickHidden = key === 'dragPax';
      if (this.stickBase.hidden !== stickHidden) this.stickBase.hidden = stickHidden;
    }
  }

  #clearMountedRoles() {
    this.#clearDragOonState();
    this.#clearDragOonFlightStates();
    this.ramMounted = false;
    this.ballistaMounted = false;
    this.medMounted = false;
    this.flightMounted = false;
    this.dragMounted = false;
    this.dragOpMounted = false;
    this.dragPaxMounted = false;
    this.mounted = false;
    this.dragPaxSpellEligible = false;
    this.layer.classList.remove(
      'touch-mounted', 'touch-ram', 'touch-ballista', 'touch-medescision', 'touch-flight',
      'touch-dragoon', 'touch-dragoon-operator', 'touch-dragoon-passenger',
      'airborne', 'mounted-steel-available',
    );
    this.#applyRoleVisibility('onFoot');
  }

  #clearDragOonState() {
    for (const action of ['attack', 'guard', 'jump', 'crouch', 'siegeSkill', 'ultimate', 'spell', 'interact', 'siegeView']) {
      const btn = this.buttons[action];
      if (!btn) continue;
      btn.classList.remove(
        'active', 'charging', 'flight-rise-ready', 'campfire-lit', 'campfire-out', 'campfire-reopening',
        'skill-suspended', 'skill-active', 'rite-active', 'rite-committed', 'rite-eligible',
        'aperture-sealed', 'evacuating', 'is-disabled', 'on',
      );
      if (action === 'jump') btn.style?.setProperty?.('--charge', '0');
    }
    this.buttons.ultimate?.removeAttribute?.('aria-disabled');
    this.buttons.crouch?.removeAttribute?.('aria-disabled');
    this.buttons.siegeSkill?.removeAttribute?.('aria-disabled');
    this.buttons.interact?.removeAttribute?.('aria-disabled');
    this.buttons.attack?.removeAttribute?.('aria-disabled');
    this.buttons.guard?.removeAttribute?.('aria-disabled');
    this.buttons.jump?.removeAttribute?.('aria-disabled');
    this.buttons.spell?.removeAttribute?.('aria-disabled');
    if (this.buttons.ultimate?.dataset) {
      delete this.buttons.ultimate.dataset.rite;
    }
    if (this.buttons.spell?.dataset?.face?.includes?.(':dragoon-pax:')) {
      delete this.buttons.spell.dataset.face;
    }
  }

  #syncDragOonTouch(local, db, serverNow, practice, setMountedRecovery) {
    const view = dragOonTouchControlsView(local, db, serverNow, {
      practice,
      practiceToolsVisible: !this.buttons.practiceTools?.hidden,
    });
    if (!view) return;

    this.layer.classList.toggle('airborne', Boolean(!db.grounded && view.isOp));
    if (this.buttons.flightRise) this.buttons.flightRise.hidden = true;
    if (this.buttons.flightLower) this.buttons.flightLower.hidden = true;
    if (this.buttons.ramFlick) this.buttons.ramFlick.hidden = true;
    if (this.buttons.siegeBoth) this.buttons.siegeBoth.hidden = true;
    if (this.buttons.siegeSweep) this.buttons.siegeSweep.hidden = true;
    if (this.buttons.deploy) this.buttons.deploy.hidden = true;
    if (this.buttons.siegeWeapon) this.buttons.siegeWeapon.hidden = true;

    // Operator retains movement joystick; Passenger hides all movement and weapon surfaces.
    if (this.stickBase) this.stickBase.hidden = view.isPax;
    for (const hiddenAction of ['dash', 'sprint', 'gauntlet', 'technique']) {
      const btn = this.buttons[hiddenAction];
      if (btn) btn.hidden = true;
    }
    if (view.isOp) {
      this.buttons.spell.hidden = true;
      this.dragPaxSpellEligible = false;
    } else {
      for (const opAction of ['attack', 'guard', 'jump', 'crouch', 'siegeSkill']) {
        if (this.buttons[opAction]) this.buttons[opAction].hidden = true;
      }
      this.dragPaxSpellEligible = Boolean(view.actions.spell && !view.actions.spell.disabled);
    }

    const paintButton = (action, spec) => {
      const btn = this.buttons[action];
      if (!btn) return;
      if (!spec || !spec.visible) {
        btn.hidden = true;
        return;
      }
      btn.hidden = false;
      if (spec.icon && btn.dataset.icon !== spec.icon) {
        const svgEl = btn.querySelector('svg');
        // (a picture that filled the button, a Disaster's or a Sunder's, is taken out whole: its frame is not a mark's)
        if (svgEl?.classList?.contains('disaster-art')) svgEl.replaceWith(document.createRange().createContextualFragment(iconSvg(spec.icon)));
        else if (svgEl && ICONS[spec.icon]) svgEl.innerHTML = ICONS[spec.icon];
        btn.dataset.icon = spec.icon;
      }
      const span = btn.querySelector('span');
      if (span && spec.label != null && span.textContent !== spec.label) span.textContent = spec.label;
      if (spec.ariaLabel) btn.setAttribute('aria-label', spec.ariaLabel);
      btn.setAttribute('aria-disabled', spec.disabled ? 'true' : 'false');
      btn.classList.toggle('is-disabled', Boolean(spec.disabled));
      if (spec.total != null) setMountedRecovery(btn, spec.remaining ?? 0, spec.total, { showTimer: btn !== this.buttons.siegeSkill });
    };

    paintButton('siegeView', view.actions.siegeView);
    paintButton('interact', view.actions.interact);
    this.buttons.interact?.classList.toggle('evacuating', Boolean(view.actions.interact?.active));
    if (this.buttons.interact?.dataset) delete this.buttons.interact.dataset.mountTarget;

    paintButton('ultimate', view.actions.ultimate);
    const uBtn = this.buttons.ultimate;
    const uSpec = view.actions.ultimate;
    if (uBtn && uSpec) {
      dressDisaster(uBtn, null, { carried: false });
      dressSunder(uBtn, { carried: false }); spinMark(uBtn, 0, { still: true });
      uBtn.dataset.action = 'ultimate';
      uBtn.dataset.ultimate = uSpec.icon ?? 'chivalry';
      uBtn.dataset.rite = uSpec.active ? 'active' : uSpec.eligible ? 'eligible' : uSpec.committed ? 'committed' : 'idle';
      uBtn.classList.toggle('active', Boolean(uSpec.active));
      uBtn.classList.toggle('rite-active', Boolean(uSpec.active));
      uBtn.classList.toggle('rite-eligible', Boolean(uSpec.eligible));
      uBtn.classList.toggle('rite-committed', Boolean(uSpec.committed));
      uBtn.classList.toggle('ready', Boolean(uSpec.committed || uSpec.eligible));
      uBtn.classList.remove('charging', 'practice', 'practice-meter', 'prowess-draining');
      delete uBtn.dataset.prowessValue;
      uBtn.style?.removeProperty?.('--practice-prowess-label');
      uBtn.style?.setProperty?.('--left', uSpec.active ? String(Math.max(0, Math.min(1, (uSpec.remaining ?? 0) / Math.max(0.1, uSpec.total ?? 8)))) : '0');
    }

    if (view.isOp) {
      paintButton('attack', view.actions.attack);
      this.buttons.attack?.classList.toggle('active', Boolean(view.actions.attack?.active));

      paintButton('guard', view.actions.guard);

      paintButton('jump', view.actions.jump);
      const jBtn = this.buttons.jump;
      const jSpec = view.actions.jump;
      if (jBtn && jSpec) {
        jBtn.classList.toggle('charging', Boolean(jSpec.charging));
        jBtn.classList.toggle('flight-rise-ready', Boolean(jSpec.flightRiseReady));
        jBtn.style?.setProperty?.('--charge', (jSpec.charge ?? 0).toFixed(3));
      }

      paintButton('crouch', view.actions.crouch);
      const cBtn = this.buttons.crouch;
      const cSpec = view.actions.crouch;
      if (cBtn && cSpec) {
        cBtn.classList.toggle('campfire-lit', cSpec.campState === 'lit');
        cBtn.classList.toggle('campfire-out', cSpec.campState === 'out');
        cBtn.classList.toggle('campfire-reopening', cSpec.campState === 'reopening');
        cBtn.classList.toggle('on', cSpec.campState === 'lit');
      }

      paintButton('siegeSkill', view.actions.siegeSkill);
      const sBtn = this.buttons.siegeSkill;
      const sSpec = view.actions.siegeSkill;
      if (sBtn && sSpec) {
        sBtn.classList.toggle('skill-active', Boolean(sSpec.active));
        sBtn.classList.toggle('skill-suspended', Boolean(sSpec.suspended));
        sBtn.classList.remove('firing', 'repeater-active');
      }
      this.#setMotionIndicator(touchMotionIndicator(local, this.latestSnapshot, {
        active: this.active, inspectionFlight: this.inspectionFlight,
      }));
      this.motionGuide.dataset.chargeDirection = '0';
      this.motionLabel.textContent = TOUCH_MOTION_LABELS[this.motionGuide.dataset.motion] ?? '';
    } else if (view.isPax) {
      paintButton('spell', view.actions.spell);
      const spBtn = this.buttons.spell;
      const spSpec = view.actions.spell;
      if (spBtn && spSpec) {
        spBtn.dataset.spell = spSpec.spellId;
        spBtn.dataset.face = `${spSpec.spellId}:dragoon-pax:${spSpec.sealed ? 'sealed' : spSpec.wardActive ? 'ward' : 'open'}`;
        spBtn.classList.remove('fist', 'frost', 'gale', 'steel', 'coreflagration');
        spBtn.classList.toggle('frost', spSpec.spellId === 'frostfire');
        spBtn.classList.toggle('gale', spSpec.spellId === 'gale');
        spBtn.classList.toggle('steel', spSpec.spellId === 'steel');
        spBtn.classList.toggle('coreflagration', spSpec.spellId === 'coreflagration');
        spBtn.classList.toggle('steel-ward-active', Boolean(spSpec.wardActive));
        spBtn.classList.toggle('aperture-sealed', Boolean(spSpec.sealed));
        const badge = spBtn.querySelector('.touch-badge');
        if (badge) badge.innerHTML = '';
      }
    }
  }

  #setMotionIndicator(mode) {
    const next = TOUCH_MOTION_LABELS[mode] === undefined ? 'idle' : mode;
    if (this.motionGuide.dataset.motion === next) return;
    this.motionGuide.dataset.motion = next;
    this.motionGuide.classList.toggle('active', next !== 'idle');
    this.stickBase.classList.toggle('motion-active', next !== 'idle');
    this.motionLabel.textContent = TOUCH_MOTION_LABELS[next];
  }

  // the ultimate's button: filling with prowess, glowing when full, lit while it is active
  #showUltimate(local, serverNow, practice = false) {
    const button = this.buttons.ultimate;
    if (!button) return;
    button.classList.toggle('not-carried', local.ultimate === null);
    if (local.ultimate === null) return;
    const view = ultimateView(local, serverNow, { practice });
    // (the button is the ultimate carried: its own mark and name)
    const mark = view.icon ?? view.ultimate.id;
    if ((button.dataset.danced ?? '') !== (view.element ?? '')) button.dataset.danced = view.element ?? '';
    const shown = view.great ? `${mark}:great` : mark;
    if (button.dataset.icon !== shown || button.dataset.ultimate !== view.ultimate.id) {
      button.dataset.ultimate = view.ultimate.id;
      button.dataset.icon = shown;
      const name = (view.ultimate.short ?? view.ultimate.label).toUpperCase();
      button.setAttribute('aria-label', name);
      button.querySelector('svg')?.replaceWith(document.createRange().createContextualFragment(ultimatePicture(mark, view.great)));
    }
    dressDisaster(button, local, { carried: mark === 'one_hit_of_wonders', round: true });
    dressSunder(button, { carried: mark === 'sunder', active: view.state === 'active' });
    spinMark(button, balletTurns(local.ultimateState, serverNow));
    // All Full Lightning charges have free thumb-look. The label clarifies
    // that only a simultaneous Full Gale permits AIRBORNE teleport movement.
    // A second finger can still drag the ordinary look area instead.
    const teleportAim = local.ultimateState?.id === 'one_hit_of_wonders' &&
      local.ultimateState.phase === 'startup' &&
      local.ultimateState.preparedTiers?.lightning === 2 &&
      Number.isFinite(local.ultimateState.teleportHoldAt);
    const aerialTravel=teleportAim&&local.ultimateState.preparedTiers?.gale===2;
    button.classList.toggle('teleport-aim',teleportAim);
    button.setAttribute('aria-label',teleportAim
      ? aerialTravel
        ? 'Drag to look freely and teleport in 3D with Full Gale and Full Lightning'
        : 'Drag to look freely; Full Lightning teleports along the ground, even when you look up'
      : view.action==='detonate'?'Detonate the flying Gale wave':
        (view.ultimate.short ?? view.ultimate.label).toUpperCase());
    button.dataset.action=view.action??'ultimate';
    // Its normal Ultimate word comes back as soon as the held aim ends.
    const hint=exemplifyArmed(local,serverNow)?'ARMED':exemplifyAvailable(local,serverNow).length?'ENHANCE':null;
    if(hint) button.setAttribute('aria-label',hint==='ARMED'?'Next highlighted move enhanced. Tap to cancel':'Tap to enhance your next move');
    const word = hint ?? (teleportAim ? 'DRAG TO AIM' : view.piece && local.ultimateState.piece.used ? view.label : view.endhanced ? 'GREATER' : // (short: it is a small round button)
      (view.word ?? (view.ultimate.short ?? view.ultimate.label).toUpperCase()));
    const label = button.querySelector('span');
    if (label.textContent !== word) label.textContent = word;
    // (the Disaster's picture is its name: its word is shown only when it asks for something)
    button.classList.toggle('asks', teleportAim || Boolean(view.word));
    const emphasis = view.emphasis ?? '';
    if ((button.dataset.emphasis ?? '') !== emphasis) button.dataset.emphasis = emphasis;
    button.style.setProperty('--left', view.state === 'active' ? view.charge.toFixed(3) : '0');
    button.classList.toggle('endhanced', Boolean(view.endhanced));
    button.classList.toggle('great', Boolean(view.great));
    button.classList.toggle('charging', view.state === 'charging' || view.state === 'locked');
    button.classList.toggle('ready', view.state === 'ready');
    button.classList.toggle('practice',practice&&view.state==='ready');
    button.classList.toggle('practice-meter',practice&&view.state==='ready');
    if(practice){button.dataset.prowessValue='true';button.style.setProperty('--practice-prowess-label',JSON.stringify(Math.floor(Math.max(0,Math.min(100,local.prowess??0)))+'%'));}
    else {delete button.dataset.prowessValue;button.style?.removeProperty?.('--practice-prowess-label');}
    button.classList.toggle('active', view.state === 'active' || view.state === 'bracing');
    button.style.setProperty('--charge', view.charge.toFixed(3));
    const prowess = Math.max(0, Math.min(100, local.prowess ?? 0));
    button.style.setProperty('--prowess', `${prowess.toFixed(1)}%`);
    button.style.setProperty('--prowess-fraction', (prowess / 100).toFixed(3));
    const inFlight = Boolean(local?.alive && (this.input?.mountedFlight || this.flightMounted));
    const activeFlight = inFlight ? (this.latestSnapshot?.machines?.find(m => m?.id === local.operatingFightFlightId) ?? this.latestSnapshot?.fightFlight) : null;
    const flightDashDraining = Boolean(inFlight && activeFlight?.offensiveRun);
    button.classList.toggle('prowess-draining', flightDashDraining);
    if (practice && prowess >= 98 && (this.lastTouchProwess ?? 100) < 60) {
      button.classList.remove('practice-refill');
      void button.offsetWidth;
      button.classList.add('practice-refill');
    }
    this.lastTouchProwess = prowess;
  }

  /**
   * While the spell cools its button is the gauntlet's (the fist on it, the spell's own mark small in its corner, the
   * cooldown still counting down); `ready`: the fist can be thrown now (dimmed while the sword has the hand).
   */
  setFistReady(ready) {
    this.buttons.spell?.classList.toggle('fist-held', !ready);
  }

  /** The gauntlet's own button (a setting; hidden unless asked for). */
  setGauntletButton(shown) {
    this.gauntletShown = Boolean(shown);
    this.layer.classList.toggle('gauntlet-on', this.gauntletShown);
    if (this.buttons?.gauntlet) {
      this.buttons.gauntlet.hidden = Boolean(this.mounted);
    }
  }

  // the spell button wears the carried spell, or, while that cools, the gauntlet
  #showSpell(spell, cooling, shield = null, bare = false, local = null) {
    const button = this.buttons.spell;
    if (!button) return;
    button.hidden = false;
    button.classList.toggle('shield-low', Boolean(shield && !shield.fist && shield.share < 0.35));
    if (shield) {
      // (a shield in the spell's place: what the key does with it, and how much of it is left)
      button.style?.setProperty?.('--cooldown', String(1 - shield.share));
      button.setAttribute('aria-label', shield.words.toUpperCase());
    }
    const called = spell.kind === 'pledge' ? endhanceSaid(local) : (spell.short ?? spell.label).toUpperCase();
    const face = shield ? `${spell.id}:${shield.label}` : bare ? 'none' : `${spell.id}:${cooling ? 'fist' : called}`;
    if (button.dataset.face === face) return;
    button.dataset.face = face;
    button.dataset.spell = spell.id;
    button.classList.toggle('frost', spell.id === 'frostfire');
    button.classList.toggle('gale', spell.id === 'gale');
    button.classList.toggle('steel', spell.id === 'steel');
    button.classList.toggle('prowess', spell.id === 'more_prowess');
    button.classList.toggle('life', spell.id === 'let_life_loose');
    button.classList.toggle('proof', spell.id === 'endhance');
    button.classList.toggle('cannon', spell.id === 'cannonize');
    button.classList.toggle('coreflagration', spell.id === 'coreflagration');
    button.classList.toggle('fist', Boolean(shield ? shield.fist : cooling));
    if (!shield) button.setAttribute('aria-label', bare ? 'GAUNTLET' : cooling ? `GAUNTLET (${spell.label.toUpperCase()} RECHARGING)` : spell.label.toUpperCase());
    button.setAttribute('aria-disabled', 'false');
    button.querySelector('span').textContent = shield ? shield.short : cooling ? 'FIST' : called;
    button.querySelector('svg').innerHTML = ICONS[shield ? shield.icon : cooling ? 'gauntlet' : spell.id === 'projectedBlade' ? 'attack' : spell.id] ?? ICONS.fireball;
    let badge = button.querySelector('.touch-badge');
    if (!badge) {
      badge = document.createElement('i');
      badge.className = 'touch-badge';
      button.append(badge);
    }
    badge.innerHTML = shield?.badge ? iconSvg(shield.badge) : !shield && cooling && !bare ? iconSvg(spell.id) : '';
    const cooldown = this.cooldowns.find((entry) => entry.element === button);
    if (cooldown) cooldown.seconds = spell.cooldownSec;
  }

  dispose() {
    this.reset();
    window.removeEventListener('pointermove', this.onWindowStickMove, { capture: true });
    window.removeEventListener('pointerup', this.onWindowStickEnd, { capture: true });
    window.removeEventListener('pointercancel', this.onWindowStickEnd, { capture: true });
    window.removeEventListener('blur', this.onBlur);
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
    this.offScreenTurn?.();
    this.orientationQuery?.removeEventListener('change', this.onOrientationChange);
    this.layer.remove();
  }

  // Build the actual button-to-button path in the same coordinate frame used
  // by mobile pointer events, including ScreenTurn and user-customized buttons.
  #syncValkyrieGeometry() {
    const width=this.layer.clientWidth,height=this.layer.clientHeight;
    if(!(width>0&&height>0)||!this.buttons)return;
    const layerRect=this.layer.getBoundingClientRect?.();
    const layout=this.layouts?.flight??{};
    const centers={};
    for(const action of ['jump','ultimate','dash','siegeSkill']){
      const rect=this.buttons[action]?.getBoundingClientRect?.();
      let point=null;
      if(rect&&rect.width>0&&rect.height>0&&layerRect?.width>0&&layerRect?.height>0){
        point=touchLayerPoint(rect.left+rect.width/2,rect.top+rect.height/2,
          layerRect,{width,height},screenTurn?.angle??0);
      }
      // Headless tests and a one-frame pre-layout pass use saved button
      // positions; the real browser always measures the live rectangles.
      if(!point){
        const p=layout[action];
        if(!p)return;
        const w=p.width??p.size??56,h=p.height??p.size??56;
        point={x:Number.isFinite(p.left)?p.left+w/2:width-(p.right??14)-w/2,
          y:Number.isFinite(p.top)?p.top+h/2:height-(p.bottom??140)-h/2};
      }
      centers[action]=point;
    }
    const geometry=buildValkyrieRitualGeometry(centers,{width,height});
    if(!geometry)return;
    const key=[width,height,...geometry.points.flatMap(p=>p.map(v=>Math.round(v)))].join(',');
    if(key===this.valkyrieGeometryKey)return;
    if(this.ritual){
      // Buttons can pulse/scale a fraction of a pixel as they animate.
      // Freeze the path under an active thumb; cancel only a meaningful
      // resize, rotation or deliberate workshop relocation.
      const prev=this.valkyrieGeometry;
      const materiallyMoved=width!==prev?.width||height!==prev?.height||
        geometry.points.slice(0,4).some((p,i)=>Math.hypot(
          p[0]-prev.points[i][0],p[1]-prev.points[i][1])>12);
      if(!materiallyMoved)return;
      this.#clearValkyrieRitual();
    }
    this.valkyrieGeometryKey=key;
    this.valkyrieGeometry=geometry;
    this.valkyrieStencil.querySelector('svg')?.setAttribute('viewBox',
      `0 0 ${width} ${height}`);
    this.valkyrieStencil.querySelector('.touch-valkyrie-ghost')?.setAttribute('d',geometry.guidePath);
    this.valkyrieInk?.setAttribute('d',geometry.path);
    if(this.valkyrieStatus?.style){
      this.valkyrieStatus.style.left=`${Math.max(8,Math.min(width-230,geometry.center[0]-115))}px`;
      this.valkyrieStatus.style.top=`${Math.max(7,geometry.center[1]-87)}px`;
    }
    const glyph=this.valkyrieStencil.querySelector('.touch-valkyrie-glyph');
    glyph?.setAttribute('x',String(geometry.center[0]));
    glyph?.setAttribute('y',String(geometry.center[1]+8));
    for(let i=0;i<this.valkyrieLines.length;i++){
      const a=geometry.points[i],b=geometry.points[i+1],line=this.valkyrieLines[i];
      if(a&&b&&line)line.setAttribute('d',`M${a.join(' ')} L${b.join(' ')}`);
    }
  }

  #ritualPoint(event) {
    return gamePoint(event,this.layer);
  }

  #paintValkyrieRitual() {
    const g=this.ritual??this.ritualVisual;
    const progress=g?ritualDistanceFraction(g):0;
    this.valkyrieStencil?.style?.setProperty('--ritual-progress',String(progress));
    this.valkyrieStencil?.classList?.toggle('drawing',Boolean(g));
    this.valkyrieStencil?.classList?.toggle('complete',Boolean(g?.completed));
    if(this.valkyrieInk){
      this.valkyrieInk.setAttribute('d',g?.variant==='left-first'
        ?this.valkyrieGeometry?.reversePath??VALKYRIE_RITUAL_PATH
        :this.valkyrieGeometry?.path??VALKYRIE_RITUAL_PATH);
      if(this.valkyrieInk.style)this.valkyrieInk.style.strokeDasharray=`${progress} 1`;
    }
    // The recognizer accepts off-path thumb movement, but the overlay only
    // illuminates the canonical rune's completed portions. Never render raw
    // pointer travel here: it makes crossing diagonals turn into a bright blob.
    if(this.valkyrieStatus&&g&&!g.completed)
      this.valkyrieStatus.textContent=`ᛞ · TRACE ${Math.round(progress*100)}%`;
    for(let i=0;i<this.valkyrieLines.length;i++){
      const line=this.valkyrieLines[i];if(!line)continue;
      const points=g?.points??this.valkyrieGeometry?.points;
      if(points?.[i]&&points?.[i+1])line.setAttribute('d',`M${points[i].join(' ')} L${points[i+1].join(' ')}`);
      const amount=g?i<g.index?1:i===g.index?g.segmentProgress:0:0;
      line.style.strokeOpacity=String(.05+.95*amount);
      line.style.strokeWidth=String(2+2.4*amount);
    }
  }
  #clearValkyrieRitual() {
    if(this.ritual?.startedOnJump){this.flightJumpDownAt=null;this.buttons.jump?.classList.remove('pressed');}
    this.ritual=null;
    this.ritualVisual=null;
    if(this.ritualGlowTimer!==null){
      clearTimeout(this.ritualGlowTimer);this.ritualGlowTimer=null;
    }
    if(this.valkyrieStencil)this.#paintValkyrieRitual();
  }
  #ritualStart(event) {
    if(event.pointerType==='mouse'||!this.flightMounted||
      !this.valkyriePreview||this.ritual||
      this.layer.classList.contains('touch-layout-editing'))return false;
    // Only Jump can start Dagaz. The other buttons must remain actionable.
    if(event.target.closest?.('[data-action]')?.dataset.action!=='jump')return false;
    this.#syncValkyrieGeometry();
    const point=this.#ritualPoint(event);
    const jumpRect=this.buttons.jump?.getBoundingClientRect?.();
    const tolerance=Math.max(39,Math.min(75,(jumpRect?.width??60)*.6+10));
    if(!ritualStartNear(point,this.valkyrieGeometry?.points,tolerance))return false;
    this.#clearValkyrieRitual();
    event.preventDefault();
    try{this.layer.setPointerCapture?.(event.pointerId);}catch{}
    this.flightJumpDownAt=performance.now();
    this.ritual={...createValkyrieRitual(event.pointerId,performance.now(),
      this.valkyrieGeometry.points,this.valkyrieGeometry.reversePoints),
      startedOnJump:true,startPoint:point,startClientX:event.clientX,startClientY:event.clientY};
    this.buttons.jump?.classList.add('pressed'); // (it is still Jump under the thumb: it lights like any press)
    this.#paintValkyrieRitual();
    return true;
  }
  #ritualMove(event) {
    const g=this.ritual;if(!g||g.pointerId!==event.pointerId)return false;
    event.preventDefault();
    // A visible Dagaz guide must not monopolize Jump forever. An off-path
    // drag is ordinary camera steering; a stroke following its first diagonal
    // continues to draw the rune. Convert without creating a flightHop.
    if(g.index===0&&g.segmentProgress<.08&&!g.completed){
      const p=this.#ritualPoint(event),first=g.points[0],next=g.points[1];
      const dx=next[0]-first[0],dy=next[1]-first[1];
      const length=Math.hypot(dx,dy)||1;
      const off=Math.abs((p.x-first[0])*dy-(p.y-first[1])*dx)/length;
      if(off>54&&Math.hypot(p.x-first[0],p.y-first[1])>64){
        this.ritual=null;this.ritualVisual=null;this.#paintValkyrieRitual();
        this.#press('jump',event);
        this.flightJumpDownAt=g.startedAt;
        this.flightJumpDragged=true;
        const aim=this.aim?.get(event.pointerId);
        if(aim){aim.clientX=g.startClientX;aim.clientY=g.startClientY;}
        return false; // continue through ordinary #move camera handling
      }
    }
    // Native coalesced pointer samples capture fast diagonal and crossing
    // strokes that browsers otherwise deliver as one enormous final move.
    const events=typeof event.getCoalescedEvents==='function'?
      event.getCoalescedEvents():[];
    const samples=events.length?events:[event];
    let next=g;
    const now=performance.now();
    for(const sample of samples){
      const at=this.#ritualPoint(sample);if(!at)continue;
      const from=next.last??[at.x,at.y];
      const length=Math.hypot(at.x-from[0],at.y-from[1]);
      const steps=Math.max(1,Math.min(96,Math.ceil(length/5)));
      if(!next.completed)for(let i=1;i<=steps;i++){
        const point={x:from[0]+(at.x-from[0])*i/steps,
          y:from[1]+(at.y-from[1])*i/steps};
        const advanced=advanceValkyrieRitual(next,point,now);
        // An off-path sample should not strand the gesture: retain its actual
        // location as the next interpolation origin, so the user can rejoin.
        if(advanced)next=advanced;
        if(next.completed)break;
      }
      next={...next,last:[at.x,at.y]};
    }
    this.ritual=next;
    this.#paintValkyrieRitual();
    if(next.completed)this.valkyrieStatus.textContent=this.valkyrieEligible?
      'ᛞ · RELEASE TO COMMIT':'ᛞ · '+(this.valkyrieReason||'NOT READY');
    return true;
  }

  #ritualEnd(event) {
    const g=this.ritual;if(!g||g.pointerId!==event.pointerId)return false;
    event.preventDefault();
    if(event.type==='pointerup'&&g.startedOnJump&&!g.completed&&
       g.index===0&&g.segmentProgress<.08&&
       performance.now()-g.startedAt<FLIGHT_TAP_MS){
      this.input.flightHop?.();
    }
    // The final horizontal sweep merely ARMS the ritual. Only a deliberate
    // release commits, never pointercancel, loss of focus or a partial trace.
    if(event.type==='pointerup'&&g.completed&&this.valkyrieEligible){
      this.input.flightTerminalRitual?.();
      this.valkyrieStatus.textContent='ᛞ · VALKYRIE!';
    }
    // Show the partial or complete stroke briefly AFTER the thumb lifts.
    this.ritual=null;this.flightJumpDownAt=null;this.ritualVisual=g;
    this.buttons.jump?.classList.remove('pressed');
    this.#paintValkyrieRitual();
    if(this.ritualGlowTimer!==null)clearTimeout(this.ritualGlowTimer);
    this.ritualGlowTimer=setTimeout(()=>{
      this.ritualGlowTimer=null;this.ritualVisual=null;
      this.#paintValkyrieRitual();
      if(this.valkyrieStatus&&!this.ritual)
        this.valkyrieStatus.textContent=this.valkyrieEligible?
          'ᛞ · TRACE FROM JUMP':'ᛞ · '+(this.valkyrieReason||'NOT READY');
    },850);
    return true;
  }

  #down = (event) => {
    this.touchDebugEvent = 'down';
    if (!this.active && !this.deadNavigationEnabled) return;
    if (!this.active && this.deadNavigationEnabled &&
       !event.target.closest?.('.touch-pause,.touch-practiceTools'))return;
    // A pointer owns the action it STARTED on. A thumb sliding across Dash
    // cannot be promoted from a look, stick, rail, or other held gesture.
    // Distinct fingers can still press Dash and Ultimate together.
    if (this.held.has(event.pointerId) || this.stick?.id === event.pointerId ||
        this.look?.id === event.pointerId || this.flightRailPointer === event.pointerId) return;
    if (event.target.closest?.('.touch-flight-rail') && this.flightMounted) {
      event.preventDefault();
      if (this.flightRailPointer !== null) return;
      try { this.layer.setPointerCapture?.(event.pointerId); } catch {}
      this.flightRailPointer = event.pointerId;
      this.#moveFlightRail(event);
      return;
    }
    // The ritual is a gesture on the independent stencil. Its first point
    // can coincide with Jump, so offer it before ordinary button dispatch.
    // Unrelated taps still fall through; brief Jump taps are restored in
    // #ritualEnd instead of firing Dash/Ultimate accidentally.
    if (this.#ritualStart(event)) return;
    const isMouse = event.pointerType === 'mouse';
    let button = event.target.closest?.('[data-action]');
    if (button && (button.hidden || globalThis.getComputedStyle?.(button)?.display === 'none')) {
      button = null;
    }
    // Favor the real hydraulic touch rectangle if customized controls overlap
    // the Leave button: no hydraulic press may become a dismount.
    if(this.ramMounted&&!isMouse&&button?.dataset.action==='interact'){
      const x=event.clientX,y=event.clientY;
      const hydraulic=[this.buttons.jump,this.buttons.crouch].filter(b=>{
        if(b.hidden)return false;
        const rect=b.getBoundingClientRect?.();
        return rect&&x>=rect.left&&x<=rect.right&&y>=rect.top&&y<=rect.bottom;
      });
      if(hydraulic.length){
        button=hydraulic.sort((a,b)=>{
          const dist=q=>{const v=q.getBoundingClientRect();return Math.hypot(x-(v.left+v.right)/2,y-(v.top+v.bottom)/2);};
          return dist(a)-dist(b);
        })[0];
      }
    }
    if (button) {
      event.preventDefault();
      // keep the finger's moves and release even when it slides off its button (the pointer may already be gone)
      try { this.layer.setPointerCapture?.(event.pointerId); } catch { /* released before we could capture it */ }
      this.#press(button.dataset.action, event);
      return;
    }
    if (isMouse) {
      this.input.requestPointerLock?.({ mouse: true });
      const code = `Mouse${event.button ?? 0}`;
      this.input.handleMouseButtonDown?.(code);
      return;
    }
    event.preventDefault();
    // keep the finger's moves and release even when it slides off its button (the pointer may already be gone)
    try { this.layer.setPointerCapture?.(event.pointerId); } catch { /* released before we could capture it */ }
    const point = gamePoint(event, this.layer);
    // The ring is a real touch target. It does not float when pressed; a
    // resized/fullscreen mobile viewport cannot teleport the player's control.
    const onStick = !this.dragPaxMounted && event.target.closest?.('.touch-stick');
    // The shell extends outside the ring, including on user-mirrored layouts.
    // A fresh press on either portion of that SAME channel owns the stick.
    const shell = !this.dragPaxMounted ? this.stickShell?.getBoundingClientRect?.() : null;
    const inShell=Boolean(shell&&event.clientX>=shell.left&&event.clientX<=shell.right&&
      event.clientY>=shell.top&&event.clientY<=shell.bottom);
    if (!this.dragPaxMounted && (onStick || inShell || (point.x >= 0 && point.x < this.layer.clientWidth * STICK_ZONE
      && point.y >= 0 && point.y <= this.layer.clientHeight))) {
      // If the browser lost a previous finger's release, a fresh press on the visible
      // ring can reclaim movement instead of leaving the joystick stranded.
      if (onStick && this.stick && this.stick.id !== event.pointerId) this.#endStick();
      if (!this.stick) this.#startStick(event, point);
    } else if (!this.look) {
      this.look = { id: event.pointerId, realmTap:this.inRealm && point.x > this.layer.clientWidth / 2, down:event.timeStamp, x0:event.clientX,y0:event.clientY, clientX:event.clientX, clientY:event.clientY };
      this.#gateHeld('look', true, `touch-look:${event.pointerId}`, false);
    }
  };

  #move = (event) => {
    if(this.#ritualMove(event))return;
    if (this.practice && this.skillSwipe?.id === event.pointerId && !this.skillSwipe.swapped) {
      const point = gamePoint(event, this.layer), dx = point.x - this.skillSwipe.x, dy = point.y - this.skillSwipe.y;
      if (Math.abs(dx) >= SKILL_SWIPE_PX && Math.abs(dx) > Math.abs(dy) * 1.3 && this.input.swapSkill?.(dx < 0 ? -1 : 1)) this.skillSwipe.swapped = true;
    }
    if (this.flightRailPointer === event.pointerId) { this.#moveFlightRail(event); return; }
    if (event.pointerType === 'mouse' && !this.held.has(event.pointerId)) return;
    if(this.viewGesture?.id===event.pointerId){
      const point=gamePoint(event,this.layer),g=this.viewGesture,dx=point.x-g.x,dy=g.y-point.y;
      g.travel=Math.max(g.travel,Math.hypot(dx,dy));
      if(!g.zoomed&&(this.ballistaMounted||this.ramMounted||this.flightMounted||this.dragMounted)&&dy>=32&&dy>Math.abs(dx)*1.25){g.zoomed=true;this.input.onAction?.('siegeZoom',true);}
      return;
    }
    if (this.galeGesture?.id === event.pointerId) {
      const point = gamePoint(event, this.layer), g = this.galeGesture;
      const dx = point.x - g.x;
      const dy = point.y - g.y;
      const mode = galeSwipeMode(dx, dy, g.mode);
      if (mode !== g.mode) {
        g.mode = mode;
        this.input.selectGaleMode?.(mode);
      }
      this.#showGaleIndicator(g.mode, dx, dy);
      // The Gale thumb only picks Burst/Sustained: the view holds where it was (a swipe up never aims at the sky,
      // down never at the feet), and the gust goes out where you were looking. The other thumb still looks.
      // (its tracker keeps the finger's place, so nothing lurches once it lets go)
      const tracker = this.aim?.get(event.pointerId);
      if (tracker) { tracker.clientX = event.clientX; tracker.clientY = event.clientY; }
      return;
    }
    if (this.preparedTouch?.id === event.pointerId) {
      const point = gamePoint(event, this.layer);
      const gesture = this.preparedTouch;
      gesture.selector.move(point.x - gesture.x, point.y - gesture.y);
      this.#showPreparedTouch();
      return;
    }
    if(this.ramMounted&&this.ramTiltGestures.has(event.pointerId)){
      const gesture=this.ramTiltGestures.get(event.pointerId);
      // Physical displacement survives layout resizing. ScreenTurn supplies
      // game-space orientation on sideways phones, as for the movement stick.
      const delta=screenTurn?.vector(event.clientX-gesture.clientX,
        event.clientY-gesture.clientY)??{x:event.clientX-gesture.clientX,y:event.clientY-gesture.clientY};
      const vertical=gesture.action==='jump'?-delta.y:delta.y;
      if(!gesture.lift&&vertical>=32&&vertical>Math.abs(delta.x)*1.15){
        gesture.lift=true;
        this.buttons[gesture.action]?.classList.add('ram-lift');
      }
      return;
    }
    if (this.stick?.id === event.pointerId) {
      this.#moveStick(event);
      return;
    }
    if(this.look?.id===event.pointerId && Math.hypot(event.clientX-this.look.x0,event.clientY-this.look.y0)>10)this.look.realmTap=false;
    const looking = this.look?.id === event.pointerId ? this.look : null;
    const held = this.held.get(event.pointerId);
    if(held==='technique'&&this.techniqueGesture?.id===event.pointerId&&
       !this.techniqueGesture.engaged){
      const p=gamePoint(event,this.layer),g=this.techniqueGesture;
      if(Math.hypot(p.x-g.x,p.y-g.y)>16){
        g.cancelled=true;
        if(g.timer){clearTimeout(g.timer);g.timer=null;}
      }
    }
    // Cross-button pointer capture never turns a firing swipe into a Hop.
    if(this.flightMounted&&held==='jump'&&this.flightJumpOrigin){
      const d=Math.hypot(event.clientX-this.flightJumpOrigin.x,
        event.clientY-this.flightJumpOrigin.y);
      if(d>FLIGHT_LOOK_DRAG_PX)this.flightJumpDragged=true;
    }
    const aiming = aimDragAction(held,this.flightMounted,true,this.ramMounted) ? this.aim?.get(event.pointerId) : null;
    const tracker = looking ?? aiming;
    if (!tracker) return;
    const delta=screenTurn?.vector(event.clientX-tracker.clientX,event.clientY-tracker.clientY)??{x:event.clientX-tracker.clientX,y:event.clientY-tracker.clientY};
    const { yaw, pitch } = lookDelta(delta.x,delta.y);
    // Always absorb the finger's latest position, including during the
    // first few frames before a held-teleport snapshot arrives. Otherwise
    // the first acknowledged frame would lurch by the ENTIRE old drag.
    tracker.clientX=event.clientX;tracker.clientY=event.clientY;
    // Ordinary Ultimates and mounted flight keep their gesture semantics.
    // Full Lightning makes the held thumb a look trackpad regardless of
    // Gale's tier. Full Gale only affects the legal TELEPORT trajectory.
    // Locally equipped tiers let the first swipe work before host ack;
    // authoritative held state remains the source of actual teleport legality.
    if(held==='ultimate'&&
      !(this.input.ultimateGesture==='charge'&&
        (this.input.disasterThreeDAim||this.fullLightningEquipped||this.fullGaleEquipped) ||
        (this.fullGaleEquipped&&Number.isFinite(this.input.oneHitAimUntil))))return;
    if (!this.#gateHeld('look', true, `touch-look:${event.pointerId}`, false)) return;
    const look = this.input.look ?? { touch: 1, invertY: false };
    this.input.turn(yaw * look.touch, pitch * look.touch * (look.invertY ? -1 : 1));
  };

  #up = (event) => {
    // Real touchscreens implicitly capture a pointer on the original child
    // button. Moving that capture to the controls layer can emit a bubbling
    // lostpointercapture for the child when the first move is processed.
    // That is a transfer, NOT a finger release; synthetic PointerEvent tests
    // do not reproduce it. Only loss of the layer's own capture ends input.
    // Implicitly captured CHILD buttons can lose capture when the layer takes
    // ownership. That transfer is not a release for any held action. A real
    // loss of the layer's capture (or pointercancel) still cancels normally.
    if(event.type==='lostpointercapture'&&event.target!==this.layer&&
      (this.ritual?.pointerId===event.pointerId||this.held.has(event.pointerId))&&
      this.layer.hasPointerCapture?.(event.pointerId)!==false)return;
    this.touchDebugEvent = event.type;
    if(this.#ritualEnd(event))return;
    if (this.flightRailPointer === event.pointerId) this.#resetFlightRail();
    if(event.type!=='pointerup'&&(this.look?.id===event.pointerId||this.viewGesture?.id===event.pointerId||this.aim?.has(event.pointerId)))this.input.onAimCancelled?.();
    if (event.pointerType === 'mouse' && !this.held.has(event.pointerId)) {
      const button = typeof event.button === 'number' && event.button >= 0 ? event.button : 0;
      this.input.handleMouseButtonUp?.(`Mouse${button}`);
      return;
    }
    this.#gateHeld('look', false, `touch-look:${event.pointerId}`, false);
    if (this.galeGesture?.id === event.pointerId) {
      const g = this.galeGesture, point = gamePoint(event, this.layer);
      const mode = event.type === 'pointerup' ? galeSwipeMode(point.x-g.x, point.y-g.y, g.mode) : 'balanced';
      if (mode !== g.mode) this.input.selectGaleMode?.(mode);
      this.galeGesture = null;
      this.#hideGaleIndicator();
      delete this.buttons.spell.dataset.face;
    }
    if (this.preparedTouch?.id === event.pointerId) {
      const point = gamePoint(event, this.layer);
      const gesture = this.preparedTouch;
      const chosen = gesture.selector.move(point.x - gesture.x, point.y - gesture.y);
      this.#cancelPreparedTouch();
      if (event.type === 'pointerup') {
        if (this.mounted) {
          if (gesture.mountedSteel || chosen === 'steel' || Math.hypot(point.x - gesture.x, point.y - gesture.y) <= 22) {
            this.input.usePreparedSpell('steel');
          }
        } else if (chosen) {
          this.input.usePreparedSpell(chosen);
        }
      }
    }
    if (this.stick?.id === event.pointerId) this.#endStick();
    if (this.look?.id === event.pointerId) {
      if(this.inRealm && this.look.realmTap && event.type==='pointerup' && event.timeStamp-this.look.down<260 &&
          Math.hypot(event.clientX-this.look.x0,event.clientY-this.look.y0)<=10){
        this.input.socket.attack(true);this.input.socket.attack(false);
      }
      this.look=null;
    }
    const action = this.held.get(event.pointerId);

    if(action==='siegeView'&&this.viewGesture?.id===event.pointerId){
      const g=this.viewGesture;this.viewGesture=null;
      if(event.type==='pointerup'&&!g.zoomed&&g.travel<18&&this.input.enabled)this.input.onAction?.('siegeView',true);
    }
    // crouch toggles only for a deliberate tap: pressed on the button and lifted soon after, without sliding off it (a
    // finger passing over it while steering or looking belongs to the stick or the view, and never reaches it at all)
    if (action === 'crouch' && !this.ramMounted && !this.flightMounted && !this.inspectionFlight && this.crouchTap?.id === event.pointerId) {
      const point = gamePoint(event, this.layer);
      const tap = this.crouchTap;
      this.crouchTap = null;
      if (isDeliberateTap(tap, { at: performance.now(), x: point.x, y: point.y, lifted: event.type === 'pointerup' })) {
        this.crouchLatched = !this.crouchLatched;
        this.buttons.crouch.classList.toggle('on', this.crouchLatched);
      }
    }
    if(action==='technique'&&this.techniqueGesture?.id===event.pointerId){
      const gesture=this.techniqueGesture;this.techniqueGesture=null;
      if(gesture.timer)clearTimeout(gesture.timer);
      const point=gamePoint(event,this.layer);
      if(!gesture.engaged&&!gesture.cancelled&&
        isDeliberateTap(gesture,{at:performance.now(),x:point.x,y:point.y,
          lifted:event.type==='pointerup'})){
        // Keep the tap alive across at least two input sends, just like
        // Jump; a press/release within one send would be invisible to server.
        const id=event.pointerId,source=`touch:${id}`;
        this.techniqueTapReleases.add(id);
        this.input.technique(true,source);
        setTimeout(()=>{
          if(!this.techniqueTapReleases.delete(id))return;
          this.input.technique(false,source);
        },110);
      }
    }
    if (action) {
      const denied=this.deniedButtons.has(event.pointerId);
      this.held.delete(event.pointerId);
      this.aim?.delete(event.pointerId);
      this.#release(action, event.pointerId, event.type !== 'pointerup');
      // the menu opens on release, so the lifting finger cannot land on the arena and re-enter it
      if (action === 'pause' && event.type === 'pointerup' && !denied) {
        // MENU previously just dropped touch focus without opening the dialog.
        this.input.onAction?.('pause',true);
        this.input.releaseFocus();
      }
      if (action === 'practiceTools' && event.type === 'pointerup' && !denied && !this.buttons.practiceTools.hidden) {
        // Cancel captures before changing focus or revealing UI. A late release
        // must never turn a held Eject into a completed eject gesture.
        this.reset();
        this.input.onAction?.('practiceTools', true);
        this.input.releaseFocus();
      }
    }
  };

  #gateHeld(action, requested, source, notify = true) {
    if (this.input.gateHeldAction) return this.input.gateHeldAction(action, requested, source, notify);
    return requested && this.input.allowAction?.(action, notify) !== false;
  }

  #press(action, event) {
    this.held.set(event.pointerId, action);
    if (aimDragAction(action,this.flightMounted,true,this.ramMounted)) {
      this.aim ??= new Map();
      this.aim.set(event.pointerId, {clientX:event.clientX,clientY:event.clientY});
      // An ordinary Ultimate does not acquire Look; only a held Full
      // Lightning press can turn this tracked thumb into a look surface.
      if(action!=='ultimate')
        this.#gateHeld('look', true, `touch-look:${event.pointerId}`, false);
    }
    const gatedAction=this.ramMounted&&(action==='jump'||action==='crouch')?'move':action;
    if (!(this.deadNavigationEnabled && (action==='pause'||action==='practiceTools')) &&
      !this.#gateHeld(gatedAction, true, `touch-button:${event.pointerId}`)) {
      this.deniedButtons.add(event.pointerId);
      return;
    }
    const element = this.buttons[action];
    const sock = this.socket ?? this.input?.socket;
    if((action==='deploy'||(this.dragMounted&&(action==='spell'||action==='ultimate')))&&element?.getAttribute('aria-disabled')==='true'){
      this.deniedButtons.add(event.pointerId);
      return;
    }
    element?.classList.add('pressed');
    if (action === 'attack') {
      if (this.dragPaxMounted) return;
      this.input.setAttack(true, `touch:${event.pointerId}`);
    }
    if (action === 'guard' && !this.dragMounted) this.input.setGuard(true, `touch:${event.pointerId}`);
    if(action==='technique'){
      // A quick swipe across WHIRL must never activate it. A deliberate
      // release is a tap; a stationary hold arms after 130 ms, whereupon
      // the same thumb can drag to aim throughout the continuing spins.
      const point=gamePoint(event,this.layer);
      const gesture={id:event.pointerId,x:point.x,y:point.y,at:performance.now(),
        engaged:false,cancelled:false,timer:null};
      gesture.timer=setTimeout(()=>{
        gesture.timer=null;
        if(this.techniqueGesture!==gesture||gesture.cancelled||
          !this.held.has(gesture.id))return;
        gesture.engaged=true;
        this.input.technique(true,`touch:${gesture.id}`);
      },130);
      this.techniqueGesture=gesture;
    }
    if (action === 'flightRise') {
      this.flightRiseSources.add(event.pointerId);
      this.flightRiseHeld = true;
    }
    if (action === 'flightLower') {
      this.flightLowerSources.add(event.pointerId);
      this.flightLowerHeld = true;
    }
    if (action === 'spell') {
      if (this.mounted && !this.dragPaxMounted) {
        if (!this.mountedSteelEligible) return;
        if (this.prepared?.visible) {
          if (this.prepared.spells?.some((s) => s.id === 'steel')) {
            if (!this.preparedTouch) {
              const point = gamePoint(event, this.layer);
              this.preparedTouch = {
                id: event.pointerId,
                ...point,
                mountedSteel: true,
                selector: new PreparedSpellSelector(this.prepared.spells.map((spell) => spell.id), 'steel', { touch: true }),
              };
              this.#showPreparedTouch();
            }
          }
        } else {
          this.input.cast();
        }
        return;
      }
      if (this.dragPaxMounted && !this.dragPaxSpellEligible) return;
      if (this.projectedBlade && !this.mounted) { this.input.castCurrentSpell(); return; }
      if (this.galeAvailable && !this.prepared?.visible) {
        this.galeGesture = { id: event.pointerId, ...gamePoint(event, this.layer), mode: 'balanced' };
        this.input.cast();
        this.galeHoldTimer = setTimeout(() => {
          if (this.galeGesture) this.#showGaleIndicator(this.galeGesture.mode, 0, 0);
        }, 80);
      } else if (this.prepared?.visible) {
        if (!this.preparedTouch) {
          const point = gamePoint(event, this.layer);
          this.preparedTouch = { id: event.pointerId, ...point, selector: new PreparedSpellSelector(this.prepared.spells.map((spell) => spell.id), this.prepared.current, { touch: true }) };
          this.#showPreparedTouch();
        }
      } else this.input.cast();
    }
    if (action === 'gauntlet') this.input.gauntlet();
    if (action === 'ramFlick') this.input.ramFlick?.();
    if (action === 'ultimate') {
      if (this.input.mountedDragOon || this.input.aboardDragOon || this.dragMounted) {
        if (this.input.dragOonRiteActive && (this.input.mountedDragOon || this.dragOpMounted)) {
          sock?.send?.({ type: 'dragOonRiteDetonate' });
        } else if ((this.input.mountedDragOon || this.dragOpMounted) && this.input.dragOonRiteEligible && this.input.dragOonRiteCommitted) {
          sock?.send?.({ type: 'dragOonRiteActivate' });
        } else {
          sock?.send?.({ type: 'dragOonRiteCommit', committed: !this.input.dragOonRiteCommitted });
        }
        return;
      }
      if (this.input.mountedFlight || this.flightMounted) {
        this.input.flightUltimate?.(true, `touch:${event.pointerId}`);
      } else this.input.ultimate(`touch:${event.pointerId}`);
    }
    if (action === 'dash') {
      if (this.input.mountedFlight || this.flightMounted) this.input.flightDash(true, `touch:${event.pointerId}`);
      else if (this.input.mountedRam || this.ramMounted) this.input.ramShunt?.();
      else this.input.dash();
    }
    if(this.ramMounted&&(action==='jump'||action==='crouch')){
      this.ramTiltGestures.set(event.pointerId,{action,clientX:event.clientX,clientY:event.clientY,lift:false});
      return; // ram controls cannot also emit ordinary Jump/Crouch
    }
    if((this.input.mountedDragOon||this.dragOpMounted)&&action==='jump'){
      if (this.input.dragOonRiteActive) sock?.send?.({ type: 'dragOonRiteDetonate' });
      else {
        this.jumpHeld = true;
        this.dragLeapHeld = true;
        sock?.send?.({ type: 'dragOonLeap', down: true });
      }
      return;
    }
    if((this.input.mountedDragOon||this.dragOpMounted)&&action==='guard'){sock?.send?.({type:'dragOonSteam'});return;}
    if((this.input.mountedDragOon||this.dragOpMounted)&&action==='crouch'){sock?.send?.({type:'dragOonCampFire'});return;}
    if (action === 'jump') {
      if (this.input.mountedFlight || this.flightMounted) {
        this.jumpHeld=true;
        this.flightJumpDownAt=performance.now();
        this.flightJumpDragged=false;
        this.flightJumpOrigin={x:event.clientX,y:event.clientY};
      } else {
        this.jumpHeld = true;
        this.jumpUntil = performance.now() + JUMP_LATCH_MS;
      }
    }
    // (the ram's charge and Medescision's handbrake are held, not latched)
    if (action === 'sprint'&&(this.ramMounted||this.medMounted)){this.chargeHeld=true;return;}
    if (action === 'sprint') {
      this.sprintLatched = !this.sprintLatched;
      if (!this.sprintLatched) this.#gateHeld('sprint', false, 'touch-latch');
      this.buttons.sprint.classList.toggle('on', this.sprintLatched);
    }
    if (action === 'crouch' && (this.inspectionFlight || this.flightMounted)) { this.flightCrouchHeld=true; return; }
    if (action === 'crouch'&&this.ramMounted){this.ramLowerHeld=true;return;}
    if (action === 'crouch') {
      const point = gamePoint(event, this.layer);
      // (in the air it is the Plunge, there and then: a press, never a latch)
      if (this.plungeOffered) { this.crouchLatched = false; this.buttons.crouch.classList.remove('on'); this.plungePulseAt = performance.now() + 45; return; }
      this.crouchTap = { id: event.pointerId, at: performance.now(), x: point.x, y: point.y };
    }
    if (action === 'scores') this.input.scoreboardHeld = !this.input.scoreboardHeld;
    if (action === 'interact') {
      if(this.input.mountedFlight)this.input.flightEject?.(true);
      else this.input.interact?.(element?.dataset.mountTarget || null);
    }
    if (action === 'deploy' && element?.getAttribute('aria-disabled') !== 'true') this.input.deploy?.();
    if (action === 'siegeWeapon') {if(this.input.mountedFlight)this.input.flightFire(true,`touch:${event.pointerId}`);else this.input.siegeWeapon?.();}
    if (action === 'siegeSkill') {
      // a tap uses the Skill; in Practice, a swipe left or right across the button steps to the machine's previous or
      // next Skill (in a match the Skill is chosen in the Armory: a drag across the button only aims, as Guard does)
      const point = gamePoint(event, this.layer);
      this.skillSwipe = { id: event.pointerId, x: point.x, y: point.y, swapped: false };
      if (this.input.skillKeyDown) this.input.skillKeyDown('touch'); else this.input.siegeSkill?.();
    }
    if (action === 'siegeSweep') this.input.siegeSweep?.();
    if (action === 'siegeBoth') {
      // Ordinary UPPER coupled fire and Skill-primed BOTH are different server
      // intents with opposite release order; never conflate the two.
      if(this.buttons.siegeBoth?.dataset.volley==='coupled')this.input.siegeCoupled?.();
      else this.input.siegeBoth?.();
    }
    if(action==='siegeView'&&this.input.enabled)this.viewGesture={id:event.pointerId,...gamePoint(event,this.layer),travel:0,zoomed:false};
  }

  #release(action, pointerId, cancelled=false) {
    if(this.ramTiltGestures.delete(pointerId))this.buttons[action]?.classList.remove('ram-lift');
    if (aimDragAction(action,this.flightMounted,true,this.ramMounted))
      this.#gateHeld('look', false, `touch-look:${pointerId}`, false);
    this.#gateHeld(this.ramMounted&&(action==='jump'||action==='crouch')?'move':action,
      false, `touch-button:${pointerId}`);
    if (this.deniedButtons.delete(pointerId)) return;
    this.buttons[action]?.classList.remove('pressed');
    if (action === 'interact' && this.input.flightEjectHeld)this.input.flightEject?.(false,cancelled);
    if (action === 'attack') this.input.setAttack(false, `touch:${pointerId}`);
    if (action === 'guard') this.input.setGuard(false, `touch:${pointerId}`);
    if (action === 'technique'&&!this.techniqueTapReleases.has(pointerId))
      this.input.technique(false, `touch:${pointerId}`);
    if (action === 'flightRise') {
      this.flightRiseSources.delete(pointerId);
      this.flightRiseHeld = this.flightRiseSources.size > 0;
    }
    if (action === 'flightLower') {
      this.flightLowerSources.delete(pointerId);
      this.flightLowerHeld = this.flightLowerSources.size > 0;
    }
    if (action === 'siegeWeapon' && this.input.mountedFlight) this.input.flightFire(false, `touch:${pointerId}`);
    if (action === 'siegeSkill') {
      if (this.skillSwipe?.id === pointerId) this.skillSwipe = null;
      if (this.input.skillKeyUp) this.input.skillKeyUp(cancelled);
      else if (this.input.mountedDragOon || this.dragMounted) this.input.siegeSkillRelease?.();
    }
    if (action === 'dash') {
      if (cancelled) this.input.dashCharging = false;
      else this.input.releaseDash?.();
    }
    if (action === 'dash' && (this.input.mountedFlight || this.flightMounted)) this.input.flightDash(false, `touch:${pointerId}`);
    if (action === 'ultimate') {
      if (this.input.mountedDragOon || this.input.aboardDragOon || this.dragMounted) return;
      if (this.input.mountedFlight || this.flightMounted) {
        this.input.flightUltimate?.(false, `touch:${pointerId}`);
      } else this.input.ultimateRelease?.(`touch:${pointerId}`,cancelled);
    }
    if((this.input.mountedDragOon||this.dragOpMounted||this.dragLeapHeld)&&action==='jump'){
      this.jumpHeld = false;
      this.dragLeapHeld = false;
      (this.socket ?? this.input?.socket)?.send?.({ type: 'dragOonLeap', down: false });
      return;
    }
    if((this.input.mountedDragOon||this.dragOpMounted)&&(action==='guard'||action==='crouch'))return;
    if (action === 'jump') {
      // A long hold is Rise only. A fast tap is Hop only. Dragging the
      // same held finger looks around and suppresses accidental Hop on lift.
      if(this.flightMounted&&!cancelled&&this.flightJumpDownAt!=null&&
        performance.now()-this.flightJumpDownAt<FLIGHT_TAP_MS&&
        !this.flightJumpDragged)this.input.flightHop?.();
      this.jumpHeld = false;
      this.flightJumpDownAt = null;
      this.flightJumpDragged = false;
      this.flightJumpOrigin = null;
    }
    if(action==='crouch'&&this.ramMounted)
      this.ramLowerHeld=[...this.held].some(([id,held])=>id!==pointerId&&held==='crouch'&&!this.deniedButtons.has(id));
    if(action==='crouch'&&(this.inspectionFlight || this.flightMounted))this.flightCrouchHeld=[...this.held].some(([id,held])=>id!==pointerId&&held==='crouch'&&!this.deniedButtons.has(id));
    if(action==='sprint')this.chargeHeld=[...this.held].some(([id,held])=>id!==pointerId&&held==='sprint'&&!this.deniedButtons.has(id));
  }

  #showGaleIndicator(mode = 'balanced', dx = 0, dy = 0) {
    if (!this.galeIndicator || this.prepared?.visible) return;
    this.galeIndicator.classList.add('active');
    if (this.galeModeLabel) {
      this.galeModeLabel.textContent = `GALE · ${mode.toUpperCase()}`;
    }
    const burstProgress = Math.min(1, Math.max(0, -dy / 28));
    const sustainedProgress = Math.min(1, Math.max(0, dy / 28));
    const burstSelected = mode === 'burst';
    const sustainedSelected = mode === 'sustained';
    if (this.galeBurstCapsule) {
      this.galeBurstCapsule.classList.toggle('selected', burstSelected);
      this.galeBurstCapsule.style.opacity = burstSelected ? '' : String(0.45 + 0.5 * burstProgress);
    }
    if (this.galeSustainedCapsule) {
      this.galeSustainedCapsule.classList.toggle('selected', sustainedSelected);
      this.galeSustainedCapsule.style.opacity = sustainedSelected ? '' : String(0.45 + 0.5 * sustainedProgress);
    }
  }

  #hideGaleIndicator() {
    if (this.galeHoldTimer) {
      clearTimeout(this.galeHoldTimer);
      this.galeHoldTimer = null;
    }
    if (this.galeIndicator) {
      this.galeIndicator.classList.remove('active');
      this.galeBurstCapsule?.classList.remove('selected');
      this.galeSustainedCapsule?.classList.remove('selected');
      if (this.galeBurstCapsule) this.galeBurstCapsule.style.opacity = '';
      if (this.galeSustainedCapsule) this.galeSustainedCapsule.style.opacity = '';
    }
  }

  #cancelPreparedTouch() {
    this.preparedTouch = null;
    if (this.preparedFan) this.preparedFan.hidden = true;
    this.buttons?.spell?.classList.remove('prepared-highlighted');
  }

  #showPreparedTouch() {
    const gesture = this.preparedTouch;
    if (!gesture) return;
    this.preparedFan.hidden = false;
    this.preparedFan.style.left = `${gesture.x}px`;
    this.preparedFan.style.top = `${gesture.y}px`;
    this.preparedFan.innerHTML = gesture.selector.slots.slice(1).map((slot) => {
      const entry = this.prepared.spells.find((spell) => spell.id === slot.id);
      const state = entry.available ? (entry.kept ? '' : 'READY') : this.prepared.phase === 'startup' ? 'PRESELECT' : entry.remaining > 0.01 ? `${entry.remaining.toFixed(1)}s` : 'GATHER';
      return `<div data-spell="${slot.id}" class="touch-prepared-slot ${slot.id === gesture.selector.highlight ? 'highlighted' : ''} ${entry.available ? '' : 'cooling'}" style="left:${slot.x}px;top:${slot.y}px">${iconSvg(slot.id)}<span>${entry.called}</span><b>${state}</b></div>`;
    }).join('');
    this.buttons.spell.classList.toggle('prepared-highlighted', gesture.selector.highlight === this.prepared.current);
  }

  #moveFlightRail(event) {
    if (this.flightRailPointer !== event.pointerId || !this.flightMounted) return;
    // The control's own frame works on portrait-locked rotated screens too.
    const height = this.flightRail.offsetHeight || 132;
    const point = touchLayerPoint(event.clientX, event.clientY,
      this.flightRail.getBoundingClientRect?.(), {width:this.flightRail.offsetWidth || 44, height},
      screenTurn?.angle ?? 0);
    if (!point) return;
    const value = Math.max(-1, Math.min(1, (height * .5 - point.y) / (height * .5 - 14)));
    const intent = Math.abs(value) < .24 ? 'neutral' : value > 0 ? 'rise' : 'lower';
    this.flightRiseHeld = intent === 'rise';
    this.flightLowerHeld = intent === 'lower';
    this.flightRail.dataset.intent = intent;
    this.flightRail.setAttribute('aria-valuenow', String(intent === 'rise' ? 1 : intent === 'lower' ? -1 : 0));
    this.flightRailThumb.style.transform = `translateY(calc(-50% + ${(-value * (height * .5 - 21)).toFixed(1)}px))`;
  }

  #resetFlightRail() {
    this.flightRailPointer = null;
    this.flightRiseSources.clear();
    this.flightLowerSources.clear();
    this.flightRiseHeld = false;
    this.flightLowerHeld = false;
    if (this.flightRail) {
      this.flightRail.dataset.intent = 'neutral';
      this.flightRail.setAttribute('aria-valuenow', '0');
    }
    if (this.flightRailThumb) this.flightRailThumb.style.transform = '';
    this.input?.onInputsReleased?.();
  }

  #startStick(event, point) {
    // The joystick's outer ring stays anchored in the lower left. Never write its CSS
    // left/top from touch-layer dimensions: on mobile fullscreen/resize transitions
    // they can be stale and clamp both axes to the upper-left minimum (66, 66).
    // Capture the starting screen point; only *relative* thumb movement steers.
    this.stick = {
      id: event.pointerId,
      x: point.x, y: point.y,
      clientX: event.clientX, clientY: event.clientY,
    };
    this.#gateHeld('move', true, 'touch-stick');
    this.stickBase.classList.add('held');
    this.#moveStick(event);
  }

  #moveStick(event) {
    this.touchDebugEvent = 'pointermove';
    this.touchDebugMoves += 1;
    // Use client-space deltas rather than gamePoint()/getBoundingClientRect() for
    // steering. The latter is useful for picking a touch zone, but a fullscreen
    // resize or transformed mobile shell can change its dimensions mid-gesture.
    this.stick.lastClientX=event.clientX;
    this.stick.lastClientY=event.clientY;
    const dx = event.clientX - this.stick.clientX;
    const dy = event.clientY - this.stick.clientY;
    const delta = screenTurn?.vector(dx, dy) ?? { x: dx, y: dy };
    const radius=(this.stickBase.getBoundingClientRect?.()?.width||112)/2;
    const vector = !this.mounted && !this.inspectionFlight
      ? footStick(delta.x,delta.y,radius,50,this.stickSprintRequested,this.realmReady||this.inRealm,this.stickState.realm)
      : stickVector(delta.x, delta.y, {radius:Math.max(40,radius),
      deadZone:this.mounted?.06:TOUCH.deadZone,sprintActive:this.stickSprintRequested,
      reverseSprint:Boolean(this.ramMounted&&this.ramReverseAvailable)});
    this.stickSprintRequested = !this.flightMounted && !this.medMounted && vector.sprint;
    // No yellow slider; the existing label reflects server-owned charge.
    this.motionGuide.classList.toggle('approaching', !this.flightMounted && !this.medMounted && vector.magnitude >= .78 && (vector.forward >= .55 ||
      (this.ramMounted&&this.ramReverseAvailable&&vector.forward<=-.55)));
    this.#gateHeld('move', true, 'touch-stick', false);
    const sprint = this.#gateHeld('sprint', this.stickSprintRequested, 'touch-stick');
    this.stickState = { forward: vector.forward, right: vector.right, sprint, realm:vector.realm };
    this.stickKnob.style.transform = `translate(${vector.knob.x}px, ${vector.knob.y}px)`;
    this.stickBase.classList.toggle('sprint', sprint);
  }

  #endStick() {
    this.stick = null;
    this.#gateHeld('move', false, 'touch-stick', false);
    this.stickSprintRequested = false;
    this.#gateHeld('sprint', false, 'touch-stick');
    this.#gateHeld('sprint', false, 'touch-latch');
    this.stickState = { forward: 0, right: 0, sprint: false };
    this.stickBase.classList.remove('held', 'sprint');
    this.motionGuide.classList.remove('approaching', 'forward');
    this.stickKnob.style.transform = '';
    // the sprint toggle lasts until the thumb lets go of the stick
    if (this.sprintLatched) {
      this.sprintLatched = false;
      this.buttons.sprint.classList.remove('on');
    }
  }
}
