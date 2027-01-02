import { endLook, wearHeraldry } from './menu/modeHeraldry.mjs';
import { edgePlace, ordinal } from '../shared/src/edgePlaces.mjs';
import { stableLobbyMarkup, lobbyControls, siegeRulesText, arenaOptions, syncRuleForm, ruleFormSettings } from './menu/lobbyControls.mjs';
import { isQuietRefusal } from './ui/quietRefusals.mjs';
import { ONE_HIT_PRESETS } from '../shared/src/oneHitInfusions.mjs';
import {SIEGE_SKILL_OPTIONS,SIEGE_SKILL_NAMES,SIEGE_SLOT_BY_MACHINE,canonicalSiegeSkillId} from '../shared/src/siegeLoadout.mjs';
import {privateRoomPreview,PRIVATE_MODE_DEFAULTS,privateMode} from './menu/privateRoomRules.mjs';
import {normalizeRoomFilter,applyDraftToRuleForm} from './menu/roomDraft.mjs';
import { createRepeatActivation } from './menu/repeatActivation.mjs';
import { TutorialSession } from './tutorial/TutorialSession.mjs';
import { TutorialView, TUTORIAL_SPEAKER_LABELS } from './tutorial/TutorialView.mjs';
import { TutorialProgress } from './tutorial/TutorialProgress.mjs';
import { TutorialOpening } from './tutorial/TutorialOpening.mjs';
import { TutorialVoice } from './tutorial/tutorialVoice.mjs';
import { TutorialLookGuide } from './tutorial/TutorialLookGuide.mjs';
import { TutorialEquipment } from './tutorial/TutorialEquipment.mjs';
import { TutorialAside } from './tutorial/TutorialAside.mjs';
import { NewcomerScreen } from './tutorial/newcomerScreen.mjs';
import { GAVE_UP } from './tutorial/armoredSkip.mjs';
import { IgnoranceDuel, IGNORANCE, NUDGES } from './tutorial/IgnoranceDuel.mjs';
import { tutorialTranscript } from './tutorial/tutorialTranscript.mjs';
import { tutorialVoiceOptions } from './tutorial/tutorialRecordings.mjs';
import { TUTORIAL_BEATS } from './tutorial/tutorialScript.mjs';
import { ChallengesController } from './menu/ChallengesController.mjs';
import { normalizePreparedSpells, replacePreparedSpell } from '../shared/src/preparedSpells.mjs';
import { balletElement } from '../shared/src/ballet.mjs';
import { SPELLS } from '../shared/src/spells.mjs';
import { ULTIMATES } from '../shared/src/ultimates.mjs';
import { RenownController } from './menu/RenownController.mjs';
import { GameLink, LINK_RESTORED, linkStatusView } from './network/GameLink.mjs';
import { HUD } from './ui/HUD.mjs';
import { verdictWords } from './ui/renownTrialsView.mjs';
import {preloadSiegePortraits} from './ui/SiegeMachinePicker.mjs';
import {appUrl, inviteUrl} from './appUrl.mjs';
import { gameServerUrl } from './network/GameSocket.mjs';
import { AFFLICTIONS } from './ui/afflictionView.mjs';
import {highGroundsFoundryView,HIGH_GROUNDS_MACHINE_KEYS} from './ui/highGroundsHudView.mjs';
import { GameRuntime } from './game/GameRuntime.mjs';
import { preloadSpellbladeAssets, watchSpellbladeLoading } from './game/SpellbladeAssets.mjs';
import { SoundEngine } from './game/sound/SoundEngine.mjs';
import { Ambience } from './game/sound/Ambience.mjs';
import { MusicPlayer } from './game/sound/music/MusicPlayer.mjs';
import { fightPieceFor, PIECES } from './game/sound/music/score.mjs';
import { VoiceBank } from './game/sound/VoiceBank.mjs';
import { linesFor, voiceLine } from './game/sound/voiceLines.mjs';
import { recordMatchResult } from './game/sound/matchStreak.mjs';
import { rivalRecordText } from './progression/soloRecord.mjs';
import { captionPlan } from './ui/voiceLibrary.mjs';
import { MenuCaption } from './menu/menuCaption.mjs';
import { menuLine } from './menu/menuLines.mjs';
import { gateRecipe, uiClankRecipe, warDrumRecipe } from './game/sound/atmosphereRecipes.mjs';
import { unsheatheRecipe } from './game/sound/soundRecipes.mjs';
import { arenaGateCopy, challengeCopy, countdownSeconds, romanCount } from './menu/challengeCard.mjs';
import { lobbyView, modeLabel, roomRows, worldLabel } from './menu/lobbyView.mjs';
import { ARMORY_SUMMARIES, BALLET_DANCES, armoryView, preparedArmoryView, preparedChoices, preparedSwap, SWORD_TECHNIQUES } from './menu/armoryView.mjs';
import {iconSvg} from './ui/icons.mjs';
import {siegeArmoryView,isExperimentalSiegeMachine,medescisionInfusionView,toggleMedescisionInfusion} from './menu/siegeArmoryView.mjs';
import {practiceSiegeCopy,practiceSiegeParagraphs} from './menu/practiceSiegeStory.mjs';
import { createArmorySelection } from './menu/armorySelection.mjs';
import { loadArmoryCues, playArmorySound } from './menu/armorySound.mjs';
import { observeCommandArt, startPracticeRange, takeSceneTurns } from './menu/commandArt.mjs';
import { ChroniclesPage } from './menu/ChroniclesPage.mjs';
import { loadArmoryLocation, saveArmoryLocation } from './menu/armoryLocation.mjs';
import { CLOTH } from '../shared/src/cosmetics.mjs';
import { arenasForMode, EDGE_OF_VICTORY_ARENAS } from '../shared/src/modes.mjs';
import { edgeKnights, edgeRivals } from './menu/edgeKnights.mjs';
import { getWorld } from '../shared/worlds/registry.mjs';
import { GAME } from '../shared/src/combat.mjs';
import { seekView } from './menu/seekView.mjs';
import { battleOrders, marchAfter, marchNote, marchPast, nextBattle, readMarch, saveMarch } from './menu/march.mjs';
import { MenuController, shouldRouteSocketError } from './menu/MenuController.mjs';
import { MenuScene } from './menu/MenuScene.mjs';
import { loadDragOonAsset, loadDragOonDebrisKit, warmDragOon } from './worlds/DragOonRenderer.mjs';
import { MenuPresentation, PRESENTATION } from './menu/menuPresentation.mjs';
import { HeraldPanel } from './ui/HeraldPanel.mjs';
import { SCREEN_IDS, ScreenRouter } from './ui/ScreenRouter.mjs';
import { isTouchPrimary } from './game/touchControlsModel.mjs';
import { registry, keyLabel } from './settings/settingsRegistry.mjs';
import { SettingsStore } from './settings/SettingsStore.mjs';
import { CreditsPanel } from './ui/CreditsPanel.mjs';
import { SettingsPanel } from './settings/SettingsPanel.mjs';
import { inputOptions, soundLevels, turnOptions, viewOptions } from './settings/applySettings.mjs';
import { screenTurn } from './ui/screenTurn.mjs';
import { guardPullToRefresh } from './ui/pullGuard.mjs';

const $ = (selector) => document.querySelector(selector);
const menuWorld = $('#menu-world');
const menuSpellblade = $('#menu-spellblade');
const menu = $('#menu');
const soloMenu = $('#solo-menu');
const siegeBladesMenu = $('#siege-blades-menu');
const breakthroughMenu = $('#breakthrough-menu');
const armoryMenu = $('#armory-menu');
const privateMenu = $('#private-menu');
const roomsMenu = $('#rooms-menu');
const roomList = $('#room-list');
const lobbyVotes = $('#lobby-votes');
const seekBanner = $('#seek-banner');
const seekAnotherButton = $('#seek-another');
const lobby = $('#lobby');
const howPanel = $('#how-panel');
let chronicles = null; // its chapters (ChroniclesPage.mjs), once the menu is wired
const endScreen = $('#end-screen');
// what he says of a lost match, written out on the defeat screen itself (the arena's HUD, and its subtitle, are put away
// as the screen comes up): beat by beat as he says it, never a word before it is said (Settings: Subtitles)
const endCaption = new MenuCaption($('#end-screen .end-standard'), { place: 'end-caption' });

// --- the front door's two forms (menuPresentation.mjs): the banner up, or drawn aside so the yard has the screen ---
// (only ever a way of showing the same front door: the Spellblade's round goes on exactly as it was either way)
const nowSec = () => performance.now() / 1000;
const yardWatch = $('[data-yard-watch]');
const yardFollow = $('[data-yard-follow]');
const yardObserve = $('[data-yard-observe]');
const yardShow = $('[data-yard-show]');
const yardInscription = $('[data-yard-inscription]');
const yardLine = $('[data-yard-line]');
const menuBanner = $('#menu .banner-panel');
const heraldTab = $('#menu .herald-tab');
const lessMotion = () => Boolean(globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches);
// a device with only a finger to point with: the banner never yields on its own there (no reliable way to tell a
// player watching from a phone set down), only when asked
const fingerOnly = () => Boolean(globalThis.matchMedia?.('(hover: none) and (pointer: coarse)')?.matches);
let heraldPanel = null;
let inscribedAt = -Infinity;
let stillTimer = null;
const presentation = new MenuPresentation({ now: nowSec(), onChange: (state, previous, cause) => presentYard(state, previous, cause) });

function presentYard(state, previous, cause) {
  const observing = state !== PRESENTATION.COMMAND;
  menu.classList.toggle('withdrawn', observing);
  menuWorld.classList.toggle('observing', observing);
  document.body.classList.toggle('observing', observing);
  // (the banner drawn aside can be neither reached nor read by anything: not a click, not Tab, not a screen reader)
  menuBanner.inert = observing;
  heraldTab.inert = observing;
  $('#armory-button').inert = observing;
  if (observing) heraldPanel?.close({ restore: false });
  yardWatch.hidden = observing;
  yardFollow.hidden = observing;
  yardObserve.hidden = !observing;
  menuScene?.setPresentation(observing, { immediate: cause === 'reset' });
  // the pointer: out of the picture at once when the yard was yielded to; when asked for, once it has been still
  clearTimeout(stillTimer);
  document.body.classList.toggle('yard-still', state === PRESENTATION.OBSERVE_IDLE);
  if (state === PRESENTATION.OBSERVE_MANUAL) settleCursor();
  // a breath of an inscription over the opened yard (not every time it is opened in quick succession)
  yardInscription.classList.remove('show');
  if (observing && nowSec() - inscribedAt > 60 && !lessMotion()) {
    inscribedAt = nowSec();
    yardLine.textContent = menuLine('yard');
    void yardInscription.offsetWidth;
    yardInscription.classList.add('show');
  }
  // the hand that pressed one control finds the one that took its place
  if (cause === 'manual') (observing ? yardShow : yardWatch).focus({ preventScroll: true });
}

// WATCH THE YARD says truthfully what there is to watch: his round, or (when it does not run) him at his place, and why
function noteYard() {
  const note = $('#watch-yard-note');
  if (!note) return;
  note.textContent = tourAllowed() ? 'Draw the banner aside' : lessMotion() ? 'His round rests for reduced motion' : 'His round runs on Balanced or Sharp';
}

function settleCursor() {
  clearTimeout(stillTimer);
  document.body.classList.remove('yard-still');
  if (presentation.state === PRESENTATION.OBSERVE_MANUAL) stillTimer = setTimeout(() => document.body.classList.add('yard-still'), 2500);
}

// what the player does, as the presentation counts it: a real movement, a press, a key, the wheel; the page seen again.
// Woken from the yard by a press or a key, that press or key does nothing else (never the button under the pointer)
let pointerAt = null;
let swallowClick = false;
function yardActivity(event, kind) {
  let moved = 0;
  if (kind === 'pointer') {
    const point = { x: event.clientX, y: event.clientY };
    moved = pointerAt ? Math.hypot(point.x - pointerAt.x, point.y - pointerAt.y) : 0;
    pointerAt = point;
  }
  const { swallow } = presentation.activity(nowSec(), { kind, moved });
  if (swallow) {
    event.preventDefault();
    event.stopPropagation();
    if (kind !== 'key') {
      swallowClick = true;
      setTimeout(() => { swallowClick = false; }, 700);
    }
  }
  if (kind === 'pointer' && presentation.state === PRESENTATION.OBSERVE_MANUAL) settleCursor();
}
addEventListener('pointermove', (event) => { if (event.pointerType !== 'touch') yardActivity(event, 'pointer'); }, { capture: true, passive: true });
addEventListener('pointerdown', (event) => yardActivity(event, event.pointerType === 'touch' ? 'touch' : 'press'), { capture: true });
addEventListener('keydown', (event) => yardActivity(event, 'key'), { capture: true });
addEventListener('wheel', (event) => yardActivity(event, 'wheel'), { capture: true, passive: true });
addEventListener('click', (event) => {
  if (!swallowClick) return;
  swallowClick = false;
  event.preventDefault();
  event.stopPropagation();
}, { capture: true });
document.addEventListener('visibilitychange', () => { if (!document.hidden) presentation.activity(nowSec(), { kind: 'visible' }); });
yardWatch.addEventListener('click', () => presentation.observe());
yardShow.addEventListener('click', () => presentation.showMenu(nowSec()));

// whether the banner may yield to the yard on its own just now: the front door up and its round running, nothing open
// or being typed into or navigated by keyboard, nothing waiting on the player, the page seen, a pointer to wake it with
function yardMayIdle() {
  if (!veilLifted || router.current !== SCREEN_IDS.MAIN_MENU || document.hidden) return false;
  if (!menuScene?.touring || touchUi || fingerOnly() || lessMotion()) return false;
  if (settingsPanel.isOpen || creditsPanel.isOpen || heraldPanel?.isOpen) return false;
  if (seekStatus?.active || !challengeCard.classList.contains('hidden') || !arenaGate.classList.contains('hidden')) return false;
  if (menuErrors.some((element) => element.textContent.trim())) return false;
  const focused = document.activeElement;
  if (focused && focused !== document.body) {
    if (focused.matches('input, textarea, select, [contenteditable="true"]')) return false;
    if (focused.matches(':focus-visible')) return false;
  }
  return true;
}
setInterval(() => presentation.tick(nowSec(), yardMayIdle()), 1000);
const practiceOverlay = $('#practice-overlay');
const nameInput = $('#player-name');
const roomInput = $('#room-code');
const menuErrors = [...document.querySelectorAll('[data-menu-error]')];
const nameFields = [nameInput, ...document.querySelectorAll('[data-name-copy]')];
const pauseMenu = $('#pause-menu');
const pauseMainSection = $('#pause-main-section');
const pausePracticeSection = $('#pause-practice-section');
const pausePracticeMount = $('#pause-practice-mount');
const pausePracticeButton = $('#pause-practice');
const practiceHome = practiceOverlay.parentNode;
const practiceHomeNext = practiceOverlay.nextSibling;
const startMatchButton = $('#start-match');
let paused = false;
let practiceVisibleWanted = false;
let pauseSection = 'main';
let practiceDirect = false;
let practiceDrawerOpen = false;
pauseMenu.inert = true;
function showMenuError(text) { for (const element of menuErrors) element.textContent = text; }
const lobbyCode = $('#lobby-code');
const lobbyState = $('#lobby-state');
const lobbyPlayers = $('#lobby-players');
const lobbyWorld = $('#lobby-world');
const lobbyMode = $('#lobby-mode');
const lobbyCopy = $('#lobby-copy');
const copyLinkButton = $('#copy-link');
const finalBoard = $('#final-scoreboard');
const winnerTitle = $('#winner-title');
const rematchButton = $('#rematch');
const rematchCopy = $('#rematch-copy');

// Every scrollable command banner gets the same unobtrusive, actionable cue.
// Reserve a footer only when overflow exists; never cover a command or create
// a feedback loop where the footer itself manufactures overflow.
const bannerScrolls=[];
function updateMenuScrollCue() {
  for(const {panel,scroller,cue} of bannerScrolls){
    // (a banner put away has nothing to measure, and asking makes the page lay itself out: all through a match)
    if(panel.parentElement?.classList.contains('hidden')||!scroller.clientHeight){cue.hidden=true;panel.classList.remove('has-scroll-cue');continue;}
    const mainBanner=panel.parentElement?.id==='menu';
    // Measure against the unreserved viewport so the footer cannot create its own overflow.
    const reserved=mainBanner&&panel.classList.contains('has-scroll-cue')
      ? cue.offsetHeight+parseFloat(getComputedStyle(cue).marginBottom||'0') : 0;
    const overflow=scroller.scrollHeight-scroller.clientHeight-reserved> (mainBanner?1:14);
    panel.classList.toggle('has-scroll-cue',overflow);
    const remaining=scroller.scrollHeight-scroller.clientHeight-scroller.scrollTop;
    cue.hidden=!overflow||remaining<(mainBanner?2:14);
  }
}
const menuScrollObserver = new ResizeObserver(updateMenuScrollCue);
for(const [i,scroller] of [...document.querySelectorAll('#menu > .banner-panel > .banner-scroll, #solo-menu > .banner-panel > .banner-scroll, #siege-blades-menu > .banner-panel > .banner-scroll, #breakthrough-menu > .banner-panel > .banner-scroll, #rooms-menu > .banner-panel > .banner-scroll, #private-menu > .banner-panel > .banner-scroll')].entries()){
  const panel=scroller.parentElement;
  let cue=panel.querySelector('.menu-scroll-cue');
  if(!cue){
    cue=document.createElement('button');cue.type='button';cue.className='menu-scroll-cue';cue.hidden=true;
    scroller.id ||= 'banner-scroll-'+i;
    cue.setAttribute('aria-controls',scroller.id);cue.setAttribute('aria-label','Show more options');
    cue.innerHTML='<span>MORE OPTIONS</span><svg class="scroll-cue-chevron" aria-hidden="true" viewBox="0 0 20 12" width="18" height="12"><path d="m2 2 8 8 8-8" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
    panel.append(cue);
  }
  bannerScrolls.push({panel,scroller,cue});
  scroller.addEventListener('scroll',updateMenuScrollCue,{passive:true});
  cue.addEventListener('click',()=>scroller.scrollBy({top:scroller.clientHeight*.65,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'}));
  menuScrollObserver.observe(scroller);
  for(const child of scroller.children)menuScrollObserver.observe(child);
}
const bannerChangeObserver=new MutationObserver(()=>requestAnimationFrame(updateMenuScrollCue));
for(const el of document.querySelectorAll('#menu,#solo-menu,#siege-blades-menu,#breakthrough-menu,#rooms-menu,#private-menu')){
  bannerChangeObserver.observe(el,{attributes:true,attributeFilter:['class','data-panel','data-purpose']});
}
requestAnimationFrame(updateMenuScrollCue);

const hud = new HUD();
// one sound engine for the whole page; it unlocks on the first click or key press. Around it: the wind and bell of
// the courtyard, the music, and the Spellblade's voice.
const sound = new SoundEngine();
const armoryFeedback = createArmorySelection({
  // (an ultimate performed on the model brings its own sounds, in time with it, in place of the card's cue)
  play: (id) => (menuScene?.soundsItself(id) ? null : playArmorySound(sound, id)),
  preview: (id) => menuScene?.previewArmory(id),
  restore: () => menuScene?.showSpell(settings.get('loadout.spell')),
});
// the player's settings, saved in this browser (see settings/settingsRegistry.mjs for what exists and how to add more)
// (a phone or tablet starts on its own defaults: Balanced quality)
const settings = new SettingsStore({ registry, device: isTouchPrimary() ? 'touch' : 'desktop' });
const setCommandArtQuality = observeCommandArt(menu, $('#menu-options'), settings.get('display.quality'));
startPracticeRange($('#solo-button .practice-range'));
takeSceneTurns(menu);
sound.setLevels(soundLevels(settings));
// a phone app that holds its screen upright: the game can lie sideways on it (Settings › Display › Screen)
screenTurn?.configure(turnOptions(settings));
const ambience = new Ambience(sound);
const music = new MusicPlayer(sound);
const voice = new VoiceBank(sound);
if (new URLSearchParams(location.search).has('debug')) {
  globalThis.__ssSound = { sound, ambience, music, voice };
  globalThis.__ssSettings = { settings, registry, screenTurn };
  import('./game/sound/soundDemo.mjs').then((demo) => { globalThis.__ssSoundDemo = demo; });
}
// the game server when it answers, the browser itself when it does not (see GameLink)
const socket = new GameLink();
// (local inspection only: /?debug exposes the link, so a match can be hosted here in the browser and looked into)
if (new URLSearchParams(location.search).has('debug')) globalThis.__ssLink = socket;
const menuController = new MenuController(socket, localStorage);
const router = new ScreenRouter({
  [SCREEN_IDS.MAIN_MENU]: menu,
  [SCREEN_IDS.SIEGE_BLADES_MENU]: siegeBladesMenu,
  [SCREEN_IDS.SOLO_MENU]: soloMenu,
  [SCREEN_IDS.BREAKTHROUGH_MENU]: breakthroughMenu,
  [SCREEN_IDS.PRIVATE_MENU]: privateMenu,
  [SCREEN_IDS.ROOMS_MENU]: roomsMenu,
  [SCREEN_IDS.LOBBY]: lobby,
  [SCREEN_IDS.END_SCREEN]: endScreen,
  [SCREEN_IDS.HOW_TO_PLAY]: howPanel,
  [SCREEN_IDS.ARMORY]: armoryMenu,
});

// --- loading: the veil shows real download progress and lifts once the Spellblade stands in the forecourt ---
const loadingVeil = $('#loading-veil');
const loadingFill = $('#loading-fill');
const loadingCopy = $('#loading-copy');
let veilLifted = false;
const tutorialProgress = new TutorialProgress();
// (the veil's words: menuLines.mjs; not the same ones as last visit)
loadingCopy.textContent = menuLine('loading');
let raisingLine = null;
const stopWatchingLoad = watchSpellbladeLoading((fraction) => {
  loadingFill.style.transform = `scaleX(${Math.max(0.04, fraction).toFixed(3)})`;
  if (fraction >= 1) loadingCopy.textContent = raisingLine ??= menuLine('loading');
});
function liftVeil() {
  if (veilLifted) return;
  veilLifted = true;
  stopWatchingLoad();
  loadingFill.style.transform = 'scaleX(1)';
  loadingVeil.classList.add('done');
  // the establishing shot settles on the Spellblade as the veil lifts (do not clobber active Armory sub-stage shots)
  if (router.current !== SCREEN_IDS.ARMORY) {
    menuScene?.setShot(router.current ?? SCREEN_IDS.MAIN_MENU, 2.8);
  }
  offerTutorial();
}
// never keep the menu hostage: allow click-to-dismiss and lift promptly on slower connections
loadingVeil?.addEventListener('click', liftVeil, { once: true });
setTimeout(liftVeil, 3200);

// start both character downloads at once; the menu, the first-person arms and opponents then share them
preloadSpellbladeAssets().catch(() => {});

let menuScene = null;
let renown = null;
try {
  menuScene = new MenuScene(menuSpellblade, { onReady: () => setTimeout(liftVeil, 250), sound, voice, banner: $('#menu .banner-panel'), armoryScreen: $('#armory-menu') });
  menuScene.equippedSpell = () => settings.get('loadout.spell');
  menuScene.equippedDance = () => danceNow().element;
  menuScene.armoryChosen = () => Boolean(armoryLocation.inspectorOpen);
  menuScene.setTourAllowed(tourAllowed());
  menuScene.siegeWorkshop.onPreviewChange=skill=>updateSiegePreviewUI(skill);
  menuScene.siegeWorkshop.onStateChange=status=>updateSiegeWorkshopStageUI(status);
} catch (error) {
  console.warn('Spellblade menu preview unavailable:', error);
  menuSpellblade.classList.add('menu-scene-unavailable');
  liftVeil();
}
if (new URLSearchParams(location.search).has('debug')) {
  globalThis.__ssMenu = menuScene;
  globalThis.__ssYard = presentation;
}
menuScene?.setPixelRatioCap(viewOptions(settings).pixelRatioCap);
menuScene?.setParticleDensity(viewOptions(settings).particles);
menuScene?.setSubtitles(viewOptions(settings).subtitles);
endCaption.setEnabled(viewOptions(settings).subtitles);

let runtime = null;
// HELLping's small proximity button is another way of pressing the SAME
// authoritative U/T actions. It never sends a target ID, auto-captures,
// or bypasses Guard, allied consent, machine state or cooldown.
hud.onSiegeContextAction=action=>{
 if(!runtime?.input?.enabled)return;
 if(action==='siegeSkill')runtime.input.siegeSkill();
 else if(action==='interact')runtime.input.interact();
};
let tutorialSession = null;
// (what the Spellblade has out: both arms come in with the lesson's lines; out everywhere else)
const tutorialEquipment = new TutorialEquipment({ session: () => tutorialSession });
const tutorialLookGuide = new TutorialLookGuide({ session: () => tutorialSession,
  rival: () => tutorialSession?.host.room.players.get(tutorialSession.rivalId), player: () => tutorialSession?.host.player });
// Tutorial 1's recorded voices: the list of takes and the first line's take are fetched and decoded as soon as the
// sound is up (at the menu, long before the tutorial's world is being built: the opening never waits on them); the
// rest decode when the tutorial starts, and stay decoded
let tutorialVoice = null;
let touchUi = false;
const FIRST_TUTORIAL_TAKE = TUTORIAL_BEATS.find(beat => beat.recordingKey)?.recordingKey;
sound.onReady(() => {
  tutorialVoice ??= new TutorialVoice({ engine: sound, context: () => ({ touch: touchUi }) });
  tutorialVoice.warm(FIRST_TUTORIAL_TAKE).catch(() => {});
});
let latestLobby = null;
let latestSnapshot = null;
let pendingFailureScreen = SCREEN_IDS.MAIN_MENU;

const params = new URLSearchParams(location.search);
const invitedRoom = params.get('room');
const autoSolo = params.get('solo');
const identityBars = [...document.querySelectorAll('[data-identity-bar]')];
function setIdentityEditing(bar, editing, { focus = false } = {}) {
  if (!bar) return;
  const editor = bar.querySelector('.identity-pill-editor');
  const btn = bar.querySelector('[data-identity-edit]');
  const input = editor?.querySelector('input');
  if (!editor || !btn) return;
  bar.classList.toggle('editing', editing);
  editor.hidden = !editing;
  btn.setAttribute('aria-expanded', String(editing));
  btn.textContent = editing ? 'Done' : 'Edit';
  if (editing && focus && input) {
    input.focus();
    input.select?.();
  }
}
function syncIdentityBars({ collapseIfValid = false } = {}) {
  const trimmed = nameInput.value.trim();
  const display = trimmed || 'Stabborn';
  for (const bar of identityBars) {
    const labelEl = bar.querySelector('[data-identity-name]');
    if (labelEl) labelEl.textContent = display;
    bar.classList.toggle('missing-name', !trimmed);
    if (collapseIfValid) {
      setIdentityEditing(bar, false);
    }
  }
}
nameInput.value = menuController.savedName() || 'Stabborn';
for (const field of nameFields) {
  field.value = nameInput.value;
  field.addEventListener('input', () => {
    for (const other of nameFields) if (other !== field) other.value = field.value;
    syncIdentityBars();
  });
}
for (const bar of identityBars) {
  const btn = bar.querySelector('[data-identity-edit]');
  const input = bar.querySelector('.identity-pill-editor input');
  btn?.addEventListener('click', () => {
    const next = !bar.classList.contains('editing');
    if (next) setIdentityEditing(bar, true, { focus: true });
    else if (nameInput.value.trim()) setIdentityEditing(bar, false);
  });
  input?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === 'Escape') {
      e.preventDefault();
      if (nameInput.value.trim()) setIdentityEditing(bar, false);
    }
  });
  input?.addEventListener('blur', () => {
    setTimeout(() => {
      if (!bar.contains(document.activeElement) && nameInput.value.trim()) setIdentityEditing(bar, false);
    }, 120);
  });
}
syncIdentityBars({ collapseIfValid: true });
if (invitedRoom) roomInput.value = invitedRoom.toUpperCase().replace(/[^A-Z2-9]/g, '').slice(0, 5);
if (invitedRoom && localStorage.getItem('ss-room-code') !== roomInput.value) {
  socket.forgetSession();
}

function isMenuBackedScreen(screenId) {
  return [SCREEN_IDS.MAIN_MENU, SCREEN_IDS.SIEGE_BLADES_MENU, SCREEN_IDS.SOLO_MENU, SCREEN_IDS.BREAKTHROUGH_MENU, SCREEN_IDS.PRIVATE_MENU, SCREEN_IDS.ROOMS_MENU, SCREEN_IDS.HOW_TO_PLAY, SCREEN_IDS.LOBBY, SCREEN_IDS.ARMORY].includes(screenId);
}

// the Spellblade's round behind the front door: for capable settings, and not for anyone who asked for less motion
function tourAllowed() {
  return viewOptions(settings).pixelRatioCap > 1.1 && !globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
}

function resetCompanionCrown(root){
  const scroller=root?.querySelector?.('.companion-banner .banner-scroll');
  if(scroller)scroller.scrollTop=0;
}
function route(screenId) {
  armoryFeedback.cancel();
  renown?.route(screenId);
  const previous = router.current;
  if (previous === SCREEN_IDS.LOBBY && screenId !== previous) menuScene?.setLobbyPlayers([]);
  // every screen change finds the front door with its banner up (back from a match too), the Herald folded away
  presentation.reset(nowSec());
  heraldPanel?.close({ restore: false });
  if (screenId === SCREEN_IDS.PLAYING) router.hideAll();
  else router.show(screenId);
  const menuBacked = isMenuBackedScreen(screenId);
  menuWorld.classList.toggle('hidden', !menuBacked);
  menuScene?.setVisible(menuBacked);
  if (screenId !== SCREEN_IDS.HOW_TO_PLAY) chronicles?.leave();
  // on the front door he is out on his round; every other screen finds him at his place
  menuScene?.setTouring(screenId === SCREEN_IDS.MAIN_MENU);
  const crossingArmory=previous===SCREEN_IDS.ARMORY||screenId===SCREEN_IDS.ARMORY;
  menuScene?.setBreakthroughPresentation(
    screenId === SCREEN_IDS.BREAKTHROUGH_MENU || screenId === SCREEN_IDS.SIEGE_BLADES_MENU,
    {immediate:previous!==screenId&&!crossingArmory});
  if (screenId === SCREEN_IDS.ARMORY) {
    navigateToArmorySection(armoryLocation.region || 'kit', {
      preserveInspector: Boolean(armoryLocation.inspectorOpen),
      immediate: previous !== screenId && !crossingArmory,
    });
  } else {
    menuScene?.setArmoryPresentation(false, { immediate: previous !== screenId && !crossingArmory });
    menuScene?.setSiegeWorkshop(false);
    menuScene?.setHeraldryChamber(false);
  }
  if (menuBacked && previous !== screenId) {
    // A stage reset must not teleport him during the Armory sidestep or
    // erase his return walk. It still resets spell/ultimate presentations.
    menuScene?.resetCanonicalHeroState({immediate:!crossingArmory});
  }
  // the camera glides to each screen's shot (the veil's establishing shot is started when it lifts)
  if (menuBacked && veilLifted && previous !== screenId && screenId !== SCREEN_IDS.ARMORY) menuScene?.setShot(screenId);
  // Old companion scroll offsets used to bury OPEN ROOMS / CHOSEN PURSUIT
  // beneath the rod when a banner was reopened.
  if(previous!==screenId){
    const bannerId={
      [SCREEN_IDS.SOLO_MENU]:'solo-menu',
      [SCREEN_IDS.SIEGE_BLADES_MENU]:'siege-blades-menu',
      [SCREEN_IDS.ROOMS_MENU]:'rooms-menu',
      [SCREEN_IDS.BREAKTHROUGH_MENU]:'breakthrough-menu',
      [SCREEN_IDS.PRIVATE_MENU]:'private-menu',
    }[screenId];
    if(bannerId)resetCompanionCrown(document.getElementById(bannerId));
  }
  // leaving any menu screen for a match in progress opens the gate (a duel's countdown opens it at the start)
  if (screenId === SCREEN_IDS.PLAYING && previous !== null && currentRoomState === 'PLAYING') openArenaGate(latestSnapshot ?? latestLobby ?? {});
  renderSeek();
  syncSoundscape();
  syncIdentityBars({ collapseIfValid: true });
  requestAnimationFrame(updateMenuScrollCue);
  requestAnimationFrame(stageBetweenBanners);
  // on menu screens backed by the Spellblade, keep his equipped spell/shield shown in his palm or on his arm
  menuScene?.showSpell(menuBacked ? settings.get('loadout.spell') : null);
  if (screenId === SCREEN_IDS.ARMORY) loadArmoryCues(sound);
  $('.turn-hint')?.classList.toggle('hidden', screenId === SCREEN_IDS.MAIN_MENU && tourAllowed());
  noteYard();
  requestAnimationFrame(updateMenuScrollCue);
}

// what you hear follows where you are: the courtyard and the hall theme in the menus, the battle theme in a match
// (hotter as the fighting gets closer), silence for the stingers of a challenge and a match's end
function syncSoundscape() {
  const screen = router.current;
  const inArena = screen === null;
  const soundtrack = settings.get('audio.soundtrack');
  // The Valkyrie score is reserved for the irreversible sacrifice, even
  // when an older settings profile persisted it as an explicit soundtrack.
  const overridePiece = (soundtrack && soundtrack !== 'adaptive' &&
    soundtrack !== 'valkyrie' && PIECES[soundtrack]) ? soundtrack : null;

  // (a song picked by hand plays as it was written; one that comes with the match saves its climax for the end of it)
  // (and the tutorial has all of Sheer Stabbornness, its climax too, and then all of it again, for as long as it goes on)
  const lesson = inArena && Boolean(latestSnapshot?.tutorial);
  music.setMoment(overridePiece ? { whole: true } : lesson ? { whole: true, again: true } : inArena && runtime ? runtime.musicMoment() : null);
  if (inArena) music.prepare('battle');

  if (!challengeCard.classList.contains('hidden')) {
    music.play(null);
    ambience.setScene(inArena ? 'arena' : 'menu');
  } else if (inArena) {
    ambience.setScene('arena');
    const fighting = latestSnapshot?.roomState === 'PLAYING';
    const fleet = latestSnapshot?.machines ?? [];
    const flight = (latestSnapshot?.fightFlight?.operatorId === runtime?.playerId || latestSnapshot?.fightFlight?.terminalDive?.operatorId === runtime?.playerId)
      ? latestSnapshot.fightFlight
      : (fleet.find(m => m.kind === 'flight' && (m.operatorId === runtime?.playerId || m.terminalDive?.operatorId === runtime?.playerId)) || latestSnapshot?.fightFlight);
    const yours=Boolean(flight&&runtime?.playerId&&
      (flight.operatorId===runtime.playerId||flight.terminalDive?.operatorId===runtime.playerId));
    // Flight to the Valkyrie cue plays when initiating the hidden skill (terminal chord preparation)
    // as well as during the committed sacrificial dive.
    const valkyrie=Boolean(fighting&&yours&&(flight?.terminalPrep || (flight?.terminalDive&&!flight.terminalDive.resolved)));
    // The ride is a temporary, player-specific cue. It overrides an otherwise
    // fixed soundtrack only during this deliberately equipped machine action.
    const piece=valkyrie?'valkyrie':fighting?(overridePiece??fightPieceFor(latestSnapshot)):(overridePiece??null);
    music.play(piece);
    if (overridePiece) music.setIntensity(2);
    else if (fighting && runtime) {
      music.setIntensity(runtime.musicHeat({ cap: latestSnapshot?.mode === 'PRACTICE' ? 1 : 2 }));
    }
  } else if (screen === SCREEN_IDS.END_SCREEN) {
    ambience.setScene('arena');
    music.play(null);
  } else if (isMenuBackedScreen(screen)) {
    ambience.setScene('menu');
    music.play(overridePiece ?? 'hall');
    if (overridePiece) music.setIntensity(2);
  }
}
setInterval(syncSoundscape, 500);

// --- the countdown card: a worthy challenger, and the arena gate that opens onto the match ---
const challengeCard = $('#challenge-card');
// Reuse the battle-start nameplate for every combatant's self-important
// perspective. This never appears in the persistent gameplay HUD.
const challengeName = document.createElement('span');
const challengeSquires = document.createElement('small');
challengeSquires.id = 'challenge-squires';
challengeSquires.hidden = true;
$('#challenge-you').replaceChildren(challengeName, challengeSquires);
// the foe is a title (VS. MACHINE, VS. HONOUR); the real players behind it, if any, small underneath
const challengeFoeTitle = document.createElement('span');
const challengeRivals = document.createElement('small');
challengeRivals.id = 'challenge-rivals';
challengeRivals.hidden = true;
$('#challenge-foe').replaceChildren(challengeFoeTitle, challengeRivals);
const arenaGate = $('#arena-gate');
let countdownTimer = null;
let lastCountdownValue = null;
let gateTimer = null;
let gateOpenedAt = -Infinity;
let currentRoomState = null;

function showChallenge(message) {
  const appearing = challengeCard.classList.contains('hidden');
  const copy = challengeCopy({ mode: message.mode, players: message.players ?? [], localId: socket.playerId, worldId: message.worldId, scoreToWin: message.scoreToWin, teamSize: message.teamSize ?? 3, rivalName: message.rivalName });
  wearHeraldry(challengeCard, message.mode, $('#challenge-emblem'));
  challengeCard.dataset.side = (message.players ?? []).find((p) => p.id === socket.playerId)?.team ?? '';
  $('#challenge-kicker').textContent = copy.kicker;
  challengeName.textContent = copy.you;
  challengeSquires.textContent = copy.squires ?? '';
  challengeSquires.hidden = !copy.squires;
  challengeFoeTitle.textContent = copy.foe;
  challengeRivals.textContent = copy.foeName ?? '';
  challengeRivals.hidden = !copy.foeName;
  $('#challenge-copy').textContent = copy.copy;
  challengeCard.classList.remove('hidden');
  // a worthy challenger: the drum, the low choir and the horn (the menu music gives way to it)
  if (appearing) {
    syncSoundscape();
    music.stinger('challenge');
  }
  clearInterval(countdownTimer);
  const count = $('#challenge-count');
  const tick = () => {
    const seconds = countdownSeconds(message.countdownEndsAt, socket.serverNow());
    if (seconds === null || seconds === lastCountdownValue) return;
    // each numeral lands on the war drum, heavier as the gate nears (the first is the stinger's own drum)
    if (lastCountdownValue !== null && seconds > 0) sound.play(warDrumRecipe(Math.random, { weight: 0.5 + (3 - Math.min(3, seconds)) * 0.25 }), { gain: 0.8 });
    lastCountdownValue = seconds;
    count.textContent = romanCount(seconds);
    count.classList.remove('tick');
    void count.offsetWidth;
    count.classList.add('tick');
  };
  tick();
  countdownTimer = setInterval(tick, 100);
}

function hideChallenge() {
  clearInterval(countdownTimer);
  countdownTimer = null;
  lastCountdownValue = null;
  challengeCard.classList.add('hidden');
}

function syncChallenge(message) {
  const counting = (message.roomState === 'COUNTDOWN' || message.roomState === 'REMATCH_COUNTDOWN') && message.mode !== 'PRACTICE';
  if (counting && Number.isFinite(message.countdownEndsAt)) showChallenge(message);
  else hideChallenge();
}

// black opens onto the arena with its name
function openArenaGate(info, force = false) {
  // once per opening (a countdown ending and the route change can both ask for it)
  if (!force && performance.now() - gateOpenedAt < 1500) return;
  // (what is being said over the loading is heard out first: the gate opens after it)
  if (farewell) { farewell.done.then(() => { if (tutorialSession) openArenaGate(info, true); }); return; }
  gateOpenedAt = performance.now();
  if (tutorialSession) tutorialOpening.begin();
  const myTeam = (info.players ?? latestSnapshot?.players ?? latestLobby?.players ?? []).find((p) => p.id === socket.playerId)?.team ?? null;
  const copy = tutorialSession ? { title: 'GREENER PASTURES', sub: 'TUTORIAL 1' }
    : arenaGateCopy({ mode: info.mode, worldId: info.worldId, scoreToWin: info.scoreToWin, team: myTeam, teamSize: info.teamSize ?? 3, rivalName: info.rivalName });
  wearHeraldry(arenaGate, tutorialSession ? 'DUEL' : info.mode, $('#arena-gate-emblem'));
  $('#arena-gate-title').textContent = copy.title;
  $('#arena-gate-sub').textContent = copy.sub;
  // (against bots there was no lobby to read the rules in: what the battle is for, in a line, as the gate opens)
  const orders = !tutorialSession && socket.playingLocally ? battleOrders(info.mode, myTeam) : '';
  $('#arena-gate-orders').textContent = orders;
  arenaGate.classList.toggle('with-orders', Boolean(orders));
  arenaGate.classList.remove('hidden');
  sound.play(warDrumRecipe(Math.random, { weight: 1.3 }), { gain: 0.9 });
  sound.play(gateRecipe(), { gain: 0.85 });
  arenaGate.style.animation = 'none';
  void arenaGate.offsetWidth;
  arenaGate.style.animation = '';
  clearTimeout(gateTimer);
  gateTimer = setTimeout(() => arenaGate.classList.add('hidden'), orders ? 3600 : 1300);
}

// phones and tablets get on-screen controls and touch wording; a touchscreen laptop switches on its first tap
function useTouchUi() {
  if (touchUi) return;
  touchUi = true;
  document.body.classList.add('touch-ui');
  guardPullToRefresh();
  const turnHint = $('.turn-hint');
  if (turnHint) turnHint.textContent = 'DRAG TO TURN · DOUBLE-TAP TO RESET';
  runtime?.enableTouch();
  runtime?.touch?.setPracticeToolsAvailable(practiceVisibleWanted);
  tutorialTouchControls();
}
// (the touch controls may be made after the tutorial's first word: whatever it has not taught yet is absent from the start)
function tutorialTouchControls() {
  if (tutorialSession?.director.state === 'running') revealTutorialControls(tutorialSession.taught);
}
if (isTouchPrimary()) useTouchUi();
addEventListener('pointerdown', (event) => { if (event.pointerType === 'touch') useTouchUi(); }, { capture: true, passive: true });
$('#rotate-dismiss').addEventListener('click', () => document.body.classList.add('portrait-ok'));

function ensureRuntime() {
  if (!runtime) {
    runtime = new GameRuntime($('#game-canvas'), socket, hud, { sound, voice: tutorialSession ? null : voice, music });
    if (new URLSearchParams(location.search).has('debug')) globalThis.__ssRuntime = runtime;
    runtime.configure({ view: viewOptions(settings), input: inputOptions(settings) });
    runtime.getTutorialSession = () => tutorialSession;
    // a Skill swapped from a machine's seat is the loadout's choice from then on (the Armory shows it, the next match has it)
    runtime.onSiegeSkillChosen = ({ slot, skill }) => keepSiegeSkill(slot, skill);
    if (tutorialSession) {
      runtime.input.allowAction = (action, notify = true) => {
        if (tutorialSession?.director.state === 'running' && runtime?.weapon) {
          if (action === 'attack' && runtime.weapon.equipment.sword === 'away') return false;
          if (action === 'spell' && runtime.weapon.equipment.hand === 'away') return false;
        }
        return tutorialSession?.allows(action, notify) ?? true;
      };
      runtime.weapon.setEquipment({ sword: false, hand: false });
    }
    // (a tutorial line may turn the Spellblade's head toward something: "Oh dear..." toward Rival running off)
    runtime.viewGuide = (dt, input) => tutorialLookGuide.step(dt, input);
    runtime.weapon.guide = (dt, weapon) => {
      const prevSword = weapon.equipment.sword, prevHand = weapon.equipment.hand;
      tutorialEquipment.step(dt, weapon);
      if (tutorialSession?.director.state === 'running' &&
          (prevSword !== weapon.equipment.sword || prevHand !== weapon.equipment.hand)) {
        revealTutorialControls(tutorialSession.taught);
      }
    };
    const baseOnEquip = runtime.weapon.onEquip;
    runtime.weapon.onEquip = (what, options) => {
      baseOnEquip?.(what, options);
      if (tutorialSession?.director.state === 'running') {
        revealTutorialControls(tutorialSession.taught);
      }
    };
    if (touchUi) { runtime.enableTouch(); tutorialTouchControls(); }
    runtime.onPause = () => openPause();
    runtime.onPracticeTools = () => togglePracticeDrawer();
    runtime.onLayoutEditing = () => syncSoloPause();
    runtime.onPointer = (locked) => {
      const mode = latestLobby?.mode ?? latestSnapshot?.mode;
      if (mode === 'BOT_DUEL') socket.arenaReady(locked);
      if (locked && paused) closePause({ resumeArena: false });
      if (locked && practiceDrawerOpen) closePracticeDrawer({ resumeArena: false });
    };
  }
  runtime.setPlayerId(socket.inspectionActorId??socket.playerId);
}

function runMenuAction(result, failureScreen) {
  pendingFailureScreen = failureScreen;
  if (result.ok) {
    if(result.name){nameFields.forEach(field=>{field.value=result.name;});syncIdentityBars({collapseIfValid:true});}
    showMenuError('');
    return true;
  }
  showMenuError(result.error);
  route(failureScreen);
  if (/name/i.test(result.error)) {
    const visibleBar = identityBars.find((bar) => bar.offsetParent !== null);
    if (visibleBar) {
      setIdentityEditing(visibleBar, true, { focus: true });
    } else {
      nameFields.find(field => field.offsetParent !== null)?.focus();
    }
  }
  return false;
}

// --- lobby: rendered from the pure lobby view (ready check, auto-start, votes) ---
let myVotes = {};
function renderLobby() {
  wearHeraldry($('#lobby'), latestLobby?.mode);
  const message = latestLobby;
  if (!message) return;
  const view = lobbyView(message, { localId: socket.playerId, serverNow: socket.serverNow(), myVotes, solo: socket.playingLocally });
  // (a match in this browser has no room: no code to read out, and nobody to send it to)
  $('#lobby-room-title').classList.toggle('hidden', Boolean(view.title));
  $('#lobby-solo-title').classList.toggle('hidden', !view.title);
  $('#lobby-solo-title').textContent = view.title ?? '';
  $('#lobby-eyebrow').textContent = view.title ? 'SOLO' : message.isPrivate ? 'PRIVATE ROOM' : 'PUBLIC ROOM';
  lobbyCode.textContent = message.roomCode ?? '----';
  lobbyWorld.textContent = view.world;
  lobbyMode.textContent = view.mode;
  lobbyState.textContent = view.state;
  const orders = socket.playingLocally ? battleOrders(message.mode, (message.players ?? []).find((p) => p.id === socket.playerId)?.team) : '';
  $('#lobby-orders').textContent = orders;
  $('#lobby-orders').classList.toggle('hidden', !orders);
  stableLobbyMarkup(lobbyPlayers, view.players.map((player) => `<div class="lobby-player${player.you ? ' you' : ''}${player.ready ? ' ready' : ''}"><span class="player-rune">${player.rune}</span><b>${escapeHtml(player.name)}</b><em>${player.status}</em></div>`).join(''));
  startMatchButton.classList.toggle('hidden', !view.ready.visible);
  startMatchButton.classList.toggle('pressed', view.ready.pressed);
  startMatchButton.textContent = view.ready.label;
  const reconnecting = !socket.playingLocally && socket.status === 'offline';
  if (reconnecting) lobbyState.textContent = 'RECONNECTING…';
  startMatchButton.disabled = view.ready.disabled || reconnecting;
  startMatchButton.setAttribute('aria-pressed', String(view.ready.pressed));
  const switchTeamBtn = $('#switch-team');
  if (switchTeamBtn) {
    const meInLobby = (message.players ?? []).find((p) => p.id === socket.playerId);
    const canSwitch = meInLobby?.team && !socket.playingLocally && message.roomState === 'WAITING'
      && message.players.some(p => p.actorKind === 'bot' && p.team !== meInLobby.team);
    switchTeamBtn.classList.toggle('hidden', !canSwitch);
    switchTeamBtn.disabled = reconnecting;
    switchTeamBtn.textContent = ['HIGH_GROUNDS','SIEGE_BLADES'].includes(message.mode)
      ? (meInLobby?.team === 'DEFENDERS' ? 'SWITCH TO AZURE' : 'SWITCH TO CRIMSON')
      : (meInLobby?.team === 'DEFENDERS' ? 'SWITCH TO ATTACKERS' : 'SWITCH TO DEFENDERS');
  }
  copyLinkButton.classList.toggle('hidden', !view.action.visible);
  copyLinkButton.classList.toggle('primary-command', view.action.primary);
  copyLinkButton.disabled = view.action.disabled;
  if (!copyLinkButton.dataset.flash) copyLinkButton.textContent = view.action.label;
  stableLobbyMarkup(lobbyVotes, ''); // Creator-hosted rules replace majority voting.
  const controls = socket.playingLocally ? '' : lobbyControls(message, socket.playerId);
  $('#lobby-rules').hidden = !controls;
  stableLobbyMarkup($('#lobby-settings'), controls);
  lobbyCopy.textContent = view.footer;
}

function updateLobby(message) {
  if (message.type === 'snapshot') {
    // snapshots carry the room's state and clock; the lobby message carries readiness and votes
    latestLobby = {
      ...(latestLobby ?? {}),
      roomState: message.roomState,
      countdownEndsAt: message.countdownEndsAt,
      mode: message.mode,
      worldId: message.worldId,
      roomCode: message.roomCode,
      scoreToWin: message.scoreToWin,
      players: latestLobby?.roomCode === message.roomCode ? latestLobby.players : message.players,
    };
  } else {
    if (latestLobby?.roomCode !== message.roomCode) myVotes = {};
    latestLobby = message;
  }
  if (!socket.playingLocally && (message.teamSize || ['FFA','EDGE_OF_VICTORY'].includes(message.mode))
      && ['WAITING', 'COUNTDOWN'].includes(message.roomState)) {
    menuScene?.setLobbyPlayers(latestLobby.players ?? [], socket.playerId);
  }
  renderLobby();
}
// the auto-start clock ticks without new messages
setInterval(() => { if (router.current === SCREEN_IDS.LOBBY) renderLobby(); }, 500);

$('#lobby-settings').addEventListener('change', event => {
  const form=event.target.form;
  if (!form?.elements.mode) return;
  if (event.target.name === 'mode') form.elements.worldId.innerHTML=arenaOptions(event.target.value,null);
  if (event.target.name === 'mode' || event.target.name === 'format' || event.target.name === 'teamSize')
    syncRuleForm(form,form.elements.mode.value,{resetTime:event.target.name==='mode'});
});
$('#lobby-settings').addEventListener('submit', event => {
  event.preventDefault();
  const form=event.target;
  $('#lobby-error').textContent='';
  if(form.classList.contains('lobby-swap')) {
    socket.send({type:'swapPlayers',firstId:form.elements.firstId.value,secondId:form.elements.secondId.value});
    return;
  }
  const mode=form.elements.mode?.value??latestLobby.mode;
  const request=ruleFormSettings(form,mode);
  if(request.error){$('#lobby-error').textContent=request.error;return;}
  socket.send({type:'configureRoom',settings:request.settings});
});

// --- seeking a duel: the banner in the practice yard ---
let seekStatus = null;
function renderSeek() {
  const view = seekView(seekStatus, socket.serverNow(), latestSnapshot?.mode ?? latestLobby?.mode);
  seekBanner.classList.toggle('hidden', !view.visible || router.current !== null);
  if (!view.visible) return;
  $('#seek-title').textContent = view.title;
  $('#seek-detail').textContent = view.detail;
  const botBtn = $('#seek-bot');
  const botNote = $('#seek-bot-note');
  if (botBtn) {
    botBtn.textContent = view.botLabel ?? 'FIGHT A BOT INSTEAD';
    botBtn.classList.toggle('hidden', !view.offerBot);
  }
  if (botNote) {
    botNote.textContent = view.botNote ?? 'Ends human matchmaking search';
    botNote.classList.toggle('hidden', !view.offerBot);
  }
}
setInterval(renderSeek, 500);
socket.on('seeking', (status) => { seekStatus = status; renderSeek(); });
socket.on('duelFound', () => {
  seekStatus = null;
  renderSeek();
  hud.flashText('A CHALLENGER ANSWERS', 'ready', 1400);
});
socket.on('siegeFound', () => {
  seekStatus = null;
  renderSeek();
  hud.flashText('OPPONENT FOUND · SIEGE BLADES', 'ready', 1600);
});
$('#seek-cancel').addEventListener('click', () => socket.cancelSeek());
$('#seek-bot').addEventListener('click', () => {
  if (seekStatus?.queue === 'siege') socket.seekBotSiege();
  else socket.seekBotDuel();
});

// --- Open Rooms: one browser across all server-supported public battle modes ---
let roomsTimer = null;
let publicRooms = [];
let roomFilter = 'ALL';
let selectedPublicCode = null;
let roomsReturnScreen = SCREEN_IDS.MAIN_MENU;
let privateReturnScreen = SCREEN_IDS.MAIN_MENU;
let pendingRoomDraft = null;
let armoryReturnScreen = SCREEN_IDS.MAIN_MENU;
const roomCreateForm = $('#room-create-form');
const roomSelectedInfo = $('#room-selected-info');
const roomJoinButton = $('#room-join');
const roomFilters = $('#room-filters');

function backLabelForScreen(screenId) {
  if (screenId === SCREEN_IDS.SIEGE_BLADES_MENU) return '← SIEGE BLADES';
  if (screenId === SCREEN_IDS.BREAKTHROUGH_MENU) return '← MODES OF METTLE';
  return '← BACK';
}

function openRooms(mode = 'ALL', { draft = null, returnTo = SCREEN_IDS.MAIN_MENU } = {}) {
  showMenuError('');
  roomFilter = normalizeRoomFilter(mode);
  roomsReturnScreen = returnTo ?? SCREEN_IDS.MAIN_MENU;
  pendingRoomDraft = draft ? { mode: roomFilter === 'ALL' ? draft.mode : roomFilter, ...draft } : null;
  const roomsBackBtn = $('#rooms-back');
  if (roomsBackBtn) roomsBackBtn.textContent = backLabelForScreen(roomsReturnScreen);
  roomsMenu.dataset.panel = 'list';
  roomCreateForm.hidden = true;
  renderPublicRooms();
  route(SCREEN_IDS.ROOMS_MENU);
  socket.listRooms();
  clearInterval(roomsTimer);
  roomsTimer = setInterval(() => {
    if (router.current === SCREEN_IDS.ROOMS_MENU) socket.listRooms();
    else clearInterval(roomsTimer);
  }, 3000);
}

function renderPublicRooms() {
  for (const filter of roomFilters.querySelectorAll('[data-mode]')) {
    const active = filter.dataset.mode === roomFilter;
    filter.classList.toggle('selected', active);
    filter.setAttribute('aria-pressed', String(active));
  }
  const visible = publicRooms.filter(room => roomFilter === 'ALL' || room.modeId === roomFilter);
  const selected = visible.find(room => room.code === selectedPublicCode) ?? visible[0] ?? null;
  selectedPublicCode = selected?.code ?? null;
  const previousScroll = roomList.scrollTop;
  const rule = row => row.modeId === 'EDGE_OF_VICTORY' ? 'LAST STANDING'
    : row.modeId === 'SIEGE_BLADES' ? siegeRulesText(row.siegeRules)
    : row.modeId === 'FFA' ? 'FIRST TO ' + row.scoreToWin : row.teamSize + 'V' + row.teamSize;
  stableLobbyMarkup(roomList, visible.length
    ? visible.map(row => `<button type="button" class="room-row${row.code===selectedPublicCode?' selected':''}" data-code="${escapeHtml(row.code)}"
        aria-pressed="${row.code===selectedPublicCode?'true':'false'}">
        <b>${escapeHtml(row.mode)}</b><span>${escapeHtml(row.players)}</span>
        <em>${escapeHtml(row.world)} · ${escapeHtml(row.status)}</em>
        <i>${escapeHtml(rule(row))}</i>
      </button>`).join('')
    : '<p class="room-empty">No joinable rooms match this filter. Create one in the chosen mode.</p>');
  roomList.scrollTop = previousScroll;
  const creating = !roomCreateForm.hidden;
  $('#room-right-title').textContent = creating ? 'CREATE PUBLIC ROOM' : selected ? 'SELECTED ROOM' : 'NO ROOM SELECTED';
  roomSelectedInfo.hidden = creating;
  roomJoinButton.hidden = creating || !selected;
  roomsMenu.querySelector('.private-divider').hidden = creating || !selected;
  $('#quick-join').hidden = creating;
  $('#raise-room').hidden = creating;
  roomSelectedInfo.innerHTML = selected
    ? `<dl>
      <div><dt>ROOM</dt><dd>${escapeHtml(selected.code)}</dd></div>
      <div><dt>MODE</dt><dd>${escapeHtml(selected.mode)}</dd></div>
      <div><dt>ARENA</dt><dd>${escapeHtml(selected.world)}</dd></div>
      <div><dt>SPELLBLADES</dt><dd>${escapeHtml(selected.players)}</dd></div>
      <div><dt>STATUS</dt><dd>${escapeHtml(selected.status)}</dd></div>
      ${selected.modeId==='SIEGE_BLADES'?`<div><dt>FORMAT</dt><dd>${escapeHtml(rule(selected))}</dd></div>`
        :selected.modeId==='EDGE_OF_VICTORY'?'<div><dt>VICTORY</dt><dd>LAST KNIGHT STANDING</dd></div>'
        :`<div><dt>TIME LIMIT</dt><dd>${selected.matchSeconds/60} MIN</dd></div>`}
      ${selected.modeId==='EDGE_OF_VICTORY'?`<div><dt>BOT SKILL</dt><dd>${escapeHtml(selected.botSkill?.toUpperCase()??'KNIGHT')}</dd></div>`:selected.modeId==='FFA'?`<div><dt>FIRST TO</dt><dd>${selected.scoreToWin} KILLS</dd></div>`:
        `<div><dt>TEAMS</dt><dd>${selected.teamSize}V${selected.teamSize}</dd></div><div><dt>BOT SKILL</dt><dd>${escapeHtml((selected.botSkill??'knight').toUpperCase())}</dd></div>`}
      </dl>`
    : 'Select a room from the list, or raise a new public room.';
  roomJoinButton.disabled = !selected;
  const quick = $('#quick-join small');
  if (quick) quick.textContent = roomFilter === 'ALL' ? 'Find an active match, or create Free-for-All'
    : `Join an active ${roomFilter.replaceAll('_',' ')} match, or create one`;
}
socket.on('roomList', ({ rooms }) => {
  publicRooms = roomRows(rooms ?? []);
  renderPublicRooms();
});
roomFilters.addEventListener('click', event => {
  const btn = event.target.closest?.('[data-mode]');
  if (!btn) return;
  roomFilter = btn.dataset.mode;
  selectedPublicCode = null;
  roomCreateForm.hidden = true;
  renderPublicRooms();
});
roomList.addEventListener('click', event => {
  const row = event.target.closest?.('.room-row');
  if (!row) return;
  selectedPublicCode = row.dataset.code;
  roomCreateForm.hidden = true;
  roomsMenu.dataset.panel = 'details';
  resetCompanionCrown(roomsMenu);
  renderPublicRooms();
});
$('#rooms-options').addEventListener('click', () => {
  roomsMenu.dataset.panel = 'details';
  resetCompanionCrown(roomsMenu);
});
$('#rooms-list-return').addEventListener('click', () => { roomsMenu.dataset.panel = 'list'; roomCreateForm.hidden = true; renderPublicRooms(); });
roomJoinButton.addEventListener('click', () => {
  if (selectedPublicCode) runMenuAction(menuController.joinPrivate(selectedPublicCode, nameInput.value), SCREEN_IDS.ROOMS_MENU);
});

function syncPublicRoomForm(draft = null) {
  const mode=roomCreateForm.elements.mode.value;
  applyDraftToRuleForm(roomCreateForm, mode, draft && draft.mode === mode ? draft : null);
}
roomCreateForm.elements.mode.addEventListener('change',()=>syncPublicRoomForm(pendingRoomDraft));
roomCreateForm.elements.format.addEventListener('change',()=>syncRuleForm(roomCreateForm,roomCreateForm.elements.mode.value));
roomCreateForm.elements.teamSize.addEventListener('change',()=>syncRuleForm(roomCreateForm,roomCreateForm.elements.mode.value));
$('#raise-room').addEventListener('click', () => {
  roomCreateForm.hidden = false;
  resetCompanionCrown(roomsMenu);
  const targetMode = roomFilter === 'ALL' ? (pendingRoomDraft?.mode ?? 'FFA') : roomFilter;
  roomCreateForm.elements.mode.value = targetMode;
  syncPublicRoomForm(pendingRoomDraft);
  roomsMenu.dataset.panel='details';
  renderPublicRooms();
});
$('#room-create-cancel').addEventListener('click', () => {
  roomCreateForm.hidden = true;
  renderPublicRooms();
});
roomCreateForm.addEventListener('submit', event => {
  event.preventDefault();
  const request=ruleFormSettings(roomCreateForm,roomCreateForm.elements.mode.value);
  if (request.error) { showMenuError(request.error); return; }
  runMenuAction(menuController.createPublic(nameInput.value,request.settings),SCREEN_IDS.ROOMS_MENU);
});
// the end of a match: a stinger for the winner or the fallen (once per match), and the victor's shout
let endHeardFor = null;
// The March (menu/march.mjs): PLAY, and NEXT BATTLE after it. marching: this match is one of its battles (one set up by
// hand is fought for itself, and moves no rival up or down); ahead: the battle NEXT BATTLE leads to, settled once.
let marching = false;
let marchStands = '';
let ahead = null;
function marchOn(battle = nextBattle(readMarch(localStorage))) {
  const { mode, worldId, botSkill } = battle;
  const name = nameInput.value;
  const started = mode === 'BOT_DUEL' ? menuController.botDuel(name, { worldId, botSkill })
    : mode === 'EDGE_OF_VICTORY' ? menuController.edgeOfVictory(name, botSkill, worldId)
    : mode === 'SIEGE_BLADES' ? menuController.siegeBlades(name, { format: 'MATCH', matchRounds: 3, teamSize: 2, worldId, botSkill, team: 'AUTO', machine: 'random' })
    : menuController.breakthrough(name, { team: 'AUTO', teamSize: 3, worldId, botSkill });
  if (!runMenuAction(started, SCREEN_IDS.MAIN_MENU)) return;
  marching = true;
  marchStands = '';
  ahead = null;
  ensureRuntime();
  runtime.requestPointerLock();
}
function showMarch(snapshot) {
  const offered = socket.playingLocally && Boolean(battleOrders(snapshot.mode, 'ATTACKERS'));
  $('#end-next').classList.toggle('hidden', !offered);
  $('#march-note').textContent = offered ? marchStands : '';
  $('#march-note').classList.toggle('hidden', !offered || !marchStands);
  // (one gold button on the banner: the next battle where there is one, else this one again)
  // (and a battle he set up himself is one he meant to fight: that one again comes first, and the march waits under it)
  const his = offered && !marching;
  $('#end-next').classList.toggle('primary-command', !his);
  rematchButton.classList.toggle('primary-command', !offered || his);
  rematchButton.parentElement.classList.toggle('his-own', his);
  if (!offered) return;
  ahead ??= nextBattle(marching ? readMarch(localStorage) : marchPast(readMarch(localStorage), snapshot.mode));
  const mode = modeLabel(ahead.mode), world = worldLabel(ahead.worldId);
  $('#end-next-copy').textContent = world.endsWith(mode) ? mode : `${mode} · ${world}`;
}
$('#play-button').addEventListener('click', () => marchOn());
$('#end-next').addEventListener('click', () => {
  const battle = ahead ?? undefined;
  returnToMenu({ then: () => marchOn(battle) });
});
function soundTheEnd(snapshot) {
  const key = `${snapshot.roomCode}:${snapshot.matchStartedAt}`;
  if (endHeardFor === key) return;
  endHeardFor = key;
  const me = snapshot.players?.find((p) => p.id === socket.playerId);
  const won = snapshot.winnerTeam
    ? Boolean(me?.team && snapshot.winnerTeam === me.team)
    : snapshot.winnerId === socket.playerId;
  if (marching && socket.playingLocally) {
    const before = readMarch(localStorage);
    const after = marchAfter(before, { mode: snapshot.mode, worldId: snapshot.worldId, won, drawn: !snapshot.winnerTeam && !snapshot.winnerId });
    saveMarch(localStorage, after);
    marchStands = marchNote(before, after);
  }
  recordMatchResult({
    winnerId: won ? socket.playerId : snapshot.winnerId,
    players: snapshot.players,
    isScored: !['PRACTICE', 'RENOWN_TRIALS', 'EDGE_OF_VICTORY'].includes(snapshot.mode) && !snapshot.tutorial,
  });
  // An institutional execution completes its own ceremony; generic defeat
  // music/voice cannot drown out the absurdly modest last coin.
  if (snapshot.mode === 'RENOWN_TRIALS' && !won) return;
  music.stinger(won ? 'victory' : 'defeat');
  // Do not speak an ordinary defeat quip over the Renowner's solemn verdict or Restless Day's finale.
  if (won || snapshot.mode === 'RENOWN_TRIALS' || snapshot.mode === 'RESTLESS_DAY') return;
  // (the results he had promised were somebody else's: there must be some sort of error)
  const promised = runtime?.encounters?.glory?.has(socket.playerId) ? ['gloryAnnounced'] : [];
  for (const say of linesFor(socket.playerId, ['matchLost'], { facts: promised })) {
    const said = voice.say(say.line, { speaker: say.speaker, gain: 0.85, delay: say.delay, chanceScale: say.chanceScale, close: true });
    if (!said) continue;
    const plan = captionPlan(say.line, { beats: said.beats });
    if (plan) endCaption.show({ text: plan.text, delay: said.delay + plan.after, seconds: Math.max(0.5, said.seconds - plan.after), cues: plan.cues });
    break;
  }
}

// A match against bots ends with the next one a click away: the same again, a different rival, or back to where it was
// set up (the arena, the side, the orders).
const SOLO_SETUP = Object.freeze({
  BOT_DUEL: ['CHANGE ARENA', () => openSoloPurpose('duel')],
  SIEGE_BLADES: ['CHANGE ORDERS', () => openSiegeBladesMenu()],
  BREAKTHROUGH: ['CHANGE ORDERS', () => openMettleMenu()],
  HIGH_GROUNDS: ['CHANGE ORDERS', () => openMettleMenu()],
  RESTLESS_DAY: ['CHANGE ORDERS', () => openMettleMenu()],
  EDGE_OF_VICTORY: ['CHANGE ORDERS', () => openMettleMenu()],
  RENOWN_TRIALS: ['CHANGE ORDERS', () => openMettleMenu()],
});
function showSoloEnd(snapshot) {
  const setup = socket.playingLocally ? SOLO_SETUP[snapshot.mode] : null;
  $('#end-setup').classList.toggle('hidden', !setup);
  if (setup) $('#end-setup').textContent = setup[0];
  $('#end-rival').classList.toggle('hidden', !(socket.playingLocally && snapshot.mode === 'BOT_DUEL'));
  showSoloRival();
}

/** The end screen in the colours of the mode just fought, whole for a win and torn for a loss, with my own figures. */
function dressTheEnd(snapshot) {
  const look = endLook(snapshot, socket.playerId), world = worldLabel(snapshot.worldId);
  wearHeraldry(endScreen, snapshot.mode, $('#end-emblem'));
  endScreen.dataset.result = look.result;
  endScreen.dataset.finish = look.finish;
  $('#end-mode').textContent = world.includes(look.name) ? world : world ? `${look.name}\n${world}` : look.name;
  $('#end-figures').innerHTML = look.figures.map(([value, word]) => `<div><dd>${Number(value)}</dd><dt>${word}</dt></div>`).join('');
}

function updateEnd(snapshot) {
  soundTheEnd(snapshot);
  dressTheEnd(snapshot);
  showSoloEnd(snapshot);
  showMarch(snapshot);
  if (snapshot.mode === 'RENOWN_TRIALS') {
    const trial = snapshot.renownTrial;
    const finished = trial?.termination === 'completed';
    winnerTitle.textContent = finished ? 'TRIAL COMPLETED' : 'JUDGMENT DELIVERED';
    const entries = trial?.ledger ?? [];
    const settled = entries.reduce((sum, item) => sum + (item.status === 'SETTLED' ? item.reward ?? 0 : 0), 0);
    const pending = entries.reduce((sum, item) => sum + (['PENDING','UNSETTLED'].includes(item.status) ? item.reward ?? 0 : 0), 0);
    const unavailable = entries.reduce((sum, item) => sum + (item.status === 'UNAVAILABLE' ? item.reward ?? 0 : 0), 0);
    finalBoard.innerHTML = `<div class="bt-end-summary"><strong>RAMPAGE TO RENOWN · ${trial?.waveIndex ?? 0} ${trial?.waveIndex === 1 ? 'WAVE' : 'WAVES'}</strong><small>${finished ? 'Every wave endured.' : 'The Rightful Renowner has spoken.'}</small></div>`
      + (trial?.rehearsal ? [] : entries).map(entry => `<div class="final-row trial-ledger-row"><b>WAVE ${Number(entry.wave)}</b><strong>${Number(entry.reward)} RENOWN</strong><em>${verdictWords(entry.verdict)}${entry.reward > 0 ? ` · ${escapeHtml((entry.status ?? 'UNSETTLED').replaceAll('_', ' '))}` : ''}</em></div>`).join('')
      + (trial?.rehearsal ? '<p class="panel-copy">Offline rehearsal. No account Renown awarded.</p>'
        : `<p class="panel-copy">SETTLED TO PROFILE: ${settled} · PENDING: ${pending} · UNAVAILABLE: ${unavailable}</p>`);
    seekAnotherButton.classList.add('hidden');
    rematchButton.classList.remove('hidden');
    rematchButton.textContent = 'TRY THE TRIAL AGAIN';
    rematchCopy.textContent = 'A new run begins at the first wave.';
    return;
  }
  if (snapshot.mode === 'SIEGE_BLADES') {
    const me = snapshot.players.find(p => p.id === socket.playerId);
    const sb = snapshot.siegeBlades;
    const scores = sb?.scores ?? { ATTACKERS: 0, DEFENDERS: 0 };
    const won = Boolean(snapshot.winnerTeam && snapshot.winnerTeam === me?.team);
    winnerTitle.textContent = snapshot.winnerTeam ? (won ? 'VICTORY' : 'DEFEAT') : 'DRAW';
    finalBoard.innerHTML = `<div class="bt-end-summary"><strong>SIEGE BLADES · AZURE ${scores.ATTACKERS ?? 0} : CRIMSON ${scores.DEFENDERS ?? 0}</strong><small>${escapeHtml((snapshot.finishReason ?? 'Siege match concluded').replaceAll('-', ' '))}</small></div>`
      + [...snapshot.players].sort((a,b) => (a.team === me?.team ? -1 : 1) - (b.team === me?.team ? -1 : 1) || b.kills - a.kills)
        .map(p => `<div class="final-row ${p.id === socket.playerId ? 'you' : ''}"><span class="bt-side-tag ${p.team === 'DEFENDERS' ? 'def' : 'att'}">${p.team === 'DEFENDERS' ? 'CRIM' : 'AZUR'}</span><b>${escapeHtml(p.name)}</b><strong>${p.kills} K</strong><em>${p.deaths} D</em></div>`).join('');
    seekAnotherButton.classList.remove('hidden');
    rematchButton.classList.remove('hidden');
    rematchButton.textContent = 'PLAY AGAIN';
    rematchCopy.textContent = 'Begin another round of Siege Blades.';
    return;
  }
  if (snapshot.mode === 'RESTLESS_DAY') {
    const me = snapshot.players.find((p) => p.id === socket.playerId);
    const won = Boolean(me?.team && snapshot.winnerTeam === me.team);
    const isSundown = snapshot.finishReason === 'sundown' || snapshot.modeState?.finish === 'sleep' || snapshot.modeState?.sundown;
    winnerTitle.textContent = isSundown
      ? (won ? 'REST ASSURED' : 'PERHAPS ANOTHER DAY...')
      : (won ? 'VICTORY' : "IT'S NOT RIGHT WITHOUT THE RIGHTFUL RENOWNER...");
    const outcomeSummary = isSundown
      ? 'RESTLESS DAY · SUNDOWN — THE ATTACKERS FELL ASLEEP'
      : 'RESTLESS DAY · THE RIGHTFUL RENOWNER FALLS — SURRENDER';
    const roleSummary = isSundown
      ? (won ? 'Good night. The institution sleeps soundly.' : 'You simply could not stay awake.')
      : (won ? 'The monument shatters and the defenders yield.' : 'Defenders bow their heads and lay down their blades.');
    const sorted = [...snapshot.players].sort((a, b) => (a.team === me?.team ? -1 : 1) - (b.team === me?.team ? -1 : 1) || b.kills - a.kills || a.deaths - b.deaths);
    finalBoard.innerHTML = `<div class="bt-end-summary"><strong>${escapeHtml(outcomeSummary)}</strong><small>${escapeHtml(roleSummary)}</small></div>`
      + sorted.map((player) => {
        const sideTag = player.team === 'DEFENDERS' ? 'DEF' : 'ATT';
        return `<div class="final-row ${player.id === socket.playerId ? 'you' : ''}"><span class="bt-side-tag ${player.team === 'DEFENDERS' ? 'def' : 'att'}">${sideTag}</span><b>${escapeHtml(player.name)}</b><strong>${player.kills} K</strong><em>${player.deaths} D</em><small>${player.parries} parries</small></div>`;
      }).join('');
    seekAnotherButton.classList.add('hidden');
    rematchButton.classList.remove('hidden');
    rematchButton.textContent = 'PLAY AGAIN';
    rematchCopy.textContent = isSundown
      ? 'Try again before the sun sets on the garrison.'
      : 'Defend the Rightful Renowner—or bring it down once more.';
    return;
  }
  if (snapshot.mode === 'HIGH_GROUNDS') {
    const me = snapshot.players.find(p => p.id === socket.playerId);
    const scores = snapshot.highGrounds?.scores ?? { ATTACKERS: 0, DEFENDERS: 0 };
    const won = Boolean(snapshot.winnerTeam && snapshot.winnerTeam === me?.team);
    winnerTitle.textContent = snapshot.winnerTeam ? (won ? 'VICTORY' : 'DEFEAT') : 'STALEMATE';
    finalBoard.innerHTML = `<div class="bt-end-summary"><strong>THE HIGH GROUNDS · AZURE ${Math.floor(scores.ATTACKERS)} : CRIMSON ${Math.floor(scores.DEFENDERS)}</strong><small>${escapeHtml(snapshot.finishReason ?? 'territory')}</small></div>`
      + [...snapshot.players].sort((a, b) => (a.team === me?.team ? -1 : 1) - (b.team === me?.team ? -1 : 1) || b.kills - a.kills || a.deaths - b.deaths)
        .map((p) => `<div class="final-row ${p.id === socket.playerId ? 'you' : ''}"><span class="bt-side-tag ${p.team === 'DEFENDERS' ? 'def' : 'att'}">${p.team === 'DEFENDERS' ? 'CRIM' : 'AZUR'}</span><b>${escapeHtml(p.name)}</b><strong>${p.kills} K</strong><em>${p.deaths} D</em><small>${p.parries} parries</small></div>`).join('');
    seekAnotherButton.classList.add('hidden');
    rematchButton.classList.remove('hidden');
    rematchButton.textContent = 'PLAY AGAIN';
    rematchCopy.textContent = 'Return to the High Grounds for another contest.';
    return;
  }
  if (snapshot.mode === 'BREAKTHROUGH') {
    const me = snapshot.players.find((player) => player.id === socket.playerId);
    const won = Boolean(me?.team && snapshot.winnerTeam === me.team);
    winnerTitle.textContent = won ? 'VICTORY' : 'DEFEAT';
    const heldObj = snapshot.objective?.name ?? 'the stronghold';
    const outcomeSummary = snapshot.winnerTeam === 'ATTACKERS'
      ? `ATTACKERS TRIUMPH · ${heldObj.toUpperCase()} HAS FALLEN`
      : `DEFENDERS STAND FAST · HELD ${heldObj.toUpperCase()}`;
    const roleSummary = me?.team === 'DEFENDERS' ? 'You fought for the Defenders' : 'You fought for the Attackers';
    const sorted = [...snapshot.players].sort((a, b) => (a.team === me?.team ? -1 : 1) - (b.team === me?.team ? -1 : 1) || b.kills - a.kills || a.deaths - b.deaths);
    finalBoard.innerHTML = `<div class="bt-end-summary"><strong>${escapeHtml(outcomeSummary)}</strong><small>${escapeHtml(roleSummary)}</small></div>`
      + sorted.map((player) => {
        const sideTag = player.team === 'DEFENDERS' ? 'DEF' : 'ATT';
        return `<div class="final-row ${player.id === socket.playerId ? 'you' : ''}"><span class="bt-side-tag ${player.team === 'DEFENDERS' ? 'def' : 'att'}">${sideTag}</span><b>${escapeHtml(player.name)}</b><strong>${player.kills} K</strong><em>${player.deaths} D</em><small>${player.parries} parries</small></div>`;
      }).join('');
    seekAnotherButton.classList.add('hidden');
    rematchButton.classList.remove('hidden');
    rematchButton.textContent = 'PLAY AGAIN';
    const humanCount = snapshot.players.filter((p) => p.actorKind === 'human').length;
    const battlefieldName = snapshot.worldId === 'outerworks' ? 'The Outerworks'
      : snapshot.worldId === 'blackbell-foundry' ? 'Blackbell Foundry' : 'Bastion Breach';
    rematchCopy.textContent = humanCount <= 1
      ? `Fight another round of Breakthrough at ${battlefieldName}.`
      : 'All remaining players vote to rematch in this room.';
    return;
  }
  if (snapshot.mode === 'EDGE_OF_VICTORY') {
    const edge = snapshot.edgeOfVictory, place = edgePlace(edge, socket.playerId), of = snapshot.players.length;
    const last = snapshot.players.find((player) => player.id === snapshot.winnerId);
    winnerTitle.textContent = last?.id === socket.playerId ? 'LAST KNIGHT STANDING' : `YOU FELL ${ordinal(place)} OF ${of}`;
    const board = [...snapshot.players].sort((a, b) => edgePlace(edge, a.id) - edgePlace(edge, b.id) || b.kills - a.kills);
    finalBoard.innerHTML = board.map((player) => {
      const standing = edge?.remaining?.includes(player.id);
      return `<div class="final-row ${player.id === socket.playerId ? 'you' : ''}"><span>${standing && !last ? '·' : edgePlace(edge, player.id)}</span><b>${escapeHtml(player.name)}</b><strong>${player.kills} K</strong><em>${standing ? 'STANDING' : ''}</em><small>${player.parries} parries</small></div>`;
    }).join('');
    seekAnotherButton.classList.add('hidden');
    rematchButton.classList.remove('hidden');
    rematchButton.textContent = 'PLAY AGAIN';
    rematchCopy.textContent = last ? 'Another road, another last ground.' : 'The rest are still at it, and will be for some time.';
    return;
  }
  const winner = snapshot.players.find((player) => player.id === snapshot.winnerId);
  winnerTitle.textContent = winner?.id === socket.playerId ? 'VICTORY' : `${winner?.name ?? 'A SPELLBLADE'} WINS`;
  const sorted = [...snapshot.players].sort((a, b) => b.kills - a.kills || a.deaths - b.deaths);
  finalBoard.innerHTML = sorted.map((player, index) => `<div class="final-row ${player.id === socket.playerId ? 'you' : ''}"><span>${index + 1}</span><b>${escapeHtml(player.name)}</b><strong>${player.kills} K</strong><em>${player.deaths} D</em><small>${player.parries} parries</small></div>`).join('');

  const duel = snapshot.mode === 'DUEL';
  const alone = duel && (snapshot.finishReason === 'forfeit' || snapshot.players.filter((p) => p.actorKind === 'human').length < 2);
  seekAnotherButton.classList.toggle('hidden', !(duel || seekStatus?.active));
  rematchButton.classList.toggle('hidden', alone);
  if (snapshot.mode === 'BOT_DUEL') {
    rematchButton.textContent = 'FIGHT AGAIN';
    rematchCopy.textContent = socket.playingLocally ? 'Same arena. Choose a rival, or keep the one you have.' : 'Start another bot duel.';
  } else if (duel) {
    rematchButton.textContent = 'REMATCH';
    rematchCopy.textContent = alone
      ? 'Your challenger has left the field. Seek another, or return to the menu.'
      : 'Both duellists vote to rematch, or seek another challenger.';
  } else {
    rematchButton.textContent = 'PLAY AGAIN';
    rematchCopy.textContent = 'All remaining players vote to rematch.';
  }
}

// Restless Day ends with a scene (worlds/kit/restlessFinale.mjs): the attackers asleep in the sunset, or the garrison
// comforted round an empty dais. It is played in the clear, and the scores wait for it, or for any key or tap.
const ENDING_SEC = 9;
const ending = { fought: null, key: null, until: 0, timer: null }; // fought: the last match seen being played
const endingSkip = $('#ending-skip');
function endingPlays(snapshot) {
  if (snapshot.mode !== 'RESTLESS_DAY' || !['sundown', 'renowner-destroyed'].includes(snapshot.finishReason)) return false;
  const key = `${snapshot.roomCode}:${snapshot.matchStartedAt}`;
  if (ending.key !== key) {
    // (come in on a match already over: its scene has been played)
    if (ending.fought !== key) return false;
    clearTimeout(ending.timer);
    ending.key = key;
    ending.until = performance.now() + ENDING_SEC * 1000;
    ending.timer = setTimeout(showResults, ENDING_SEC * 1000);
    endingSkip.textContent = touchUi ? 'TAP TO CONTINUE' : 'PRESS ANY KEY TO CONTINUE';
    endingSkip.classList.remove('hidden');
  }
  return performance.now() < ending.until;
}
function showResults() {
  clearTimeout(ending.timer);
  ending.until = 0;
  endingSkip.classList.add('hidden');
  if (latestSnapshot?.roomState !== 'FINISHED') return;
  updateEnd(latestSnapshot);
  route(SCREEN_IDS.END_SCREEN);
}
function forgetEnding() {
  clearTimeout(ending.timer);
  ending.key = null; ending.until = 0;
  endingSkip.classList.add('hidden');
}
// (the first second is not skippable: a blow still being struck as the match ends is not a wish to miss its end)
for (const type of ['keydown', 'pointerdown']) addEventListener(type, (event) => {
  const left = ending.until - performance.now();
  if (left <= 0) return;
  event.preventDefault(); event.stopImmediatePropagation();
  if (!event.repeat && left < (ENDING_SEC - 1) * 1000) showResults();
}, { capture: true });

// Back to the front door, in place. The match is left (on purpose: its slot is freed at once, a duel forfeited now,
// not after the reconnect grace) and put away: the arena and its renderer, its listeners, its sounds and voices, its
// screens and overlays. Everything the page has loaded (the menu, its knight, the models, every sound and voice) stays
// loaded: no loading screen, no reload. then: what comes next, if anything (FIGHT AGAIN: another Bot Duel at once).
// (Whatever the old room still sends on its way out is ignored: leftRoom.)
let leftRoom = null;
function returnToMenu({ then = null } = {}) {
  localStorage.removeItem('ss-session-token');
  localStorage.removeItem('ss-room-code');
  leftRoom = socket.roomCode ?? latestSnapshot?.roomCode ?? latestLobby?.roomCode ?? null;
  socket.leaveRoom();
  socket.disconnect?.();
  forgetEnding();
  putAwayMatch();
  marching = false;
  ahead = null;
  marchStands = '';
  soloActivation.reset(); mettleActivation.reset(); privateActivation.reset();
  route(SCREEN_IDS.MAIN_MENU);
  then?.();
}

function putAwayMatch() {
  const endingTutorial = tutorialSession;
  tutorialSession = null;
  endFarewell();
  tutorialAside.stop();
  tutorialOpening.stop();
  tutorialVoice?.stop();
  endingTutorial?.stop();
  tutorialView.hide();
  revealTutorialControls(null);
  closePause({ resumeArena: false });
  hideChallenge();
  clearTimeout(gateTimer);
  arenaGate.classList.add('hidden');
  hud.hide();
  setPracticeVisible(false);
  // (what anyone was saying stops: its caption with it)
  for (const speaker of [...(voice.playing?.keys?.() ?? [])]) voice.cut(speaker, 0.08);
  if (runtime) {
    runtime.setPlaying(false);
    runtime.dispose();
    runtime = null;
  }
  latestSnapshot = null;
  latestLobby = null;
  currentRoomState = null;
  lastRoomKey = null;
  seekStatus = null;
  drawnFor = null;
  renderSeek();
}

// a message from the room just left, still on its way: nothing of it is shown
function fromLeftRoom(message) {
  return leftRoom !== null && message?.roomCode === leftRoom;
}

function syncPauseSections() {
  pauseMainSection.classList.toggle('hidden', pauseSection !== 'main');
  pausePracticeSection.classList.toggle('hidden', pauseSection !== 'practice');
  pauseMenu.classList.toggle('practice-open', pauseSection === 'practice');
}
function setPracticeVisible(visible) {
  // Snapshot changes cannot expose tools behind the menu or strand their DOM.
  practiceVisibleWanted = Boolean(visible && !tutorialSession);
  pausePracticeButton.hidden = !practiceVisibleWanted;
  runtime?.touch?.setPracticeToolsAvailable(practiceVisibleWanted);
  if (!practiceVisibleWanted && pauseSection === 'practice') {
    pauseSection = 'main';
    syncPauseSections();
  }
  if (!practiceVisibleWanted && practiceDrawerOpen) {
    closePracticeDrawer({ resumeArena: false });
  }
  const show = practiceVisibleWanted && (!paused || pauseSection === 'practice');
  practiceOverlay.classList.toggle('hidden', !show);
  practiceOverlay.inert = !show;
  updateInspectionControls();
}
function showPauseSection(section) {
  if(section==='practice')protectPracticeOpeningClick();
  pauseSection = section === 'practice' && practiceVisibleWanted ? 'practice' : 'main';
  syncPauseSections();
  setPracticeVisible(practiceVisibleWanted);
}

$('#duel-button').addEventListener('click', () => openSoloPurpose('duel'));
$('#seek-duel').addEventListener('click', () => runMenuAction(menuController.seekDuel(nameInput.value), SCREEN_IDS.SOLO_MENU));
$('#duel-start-now').addEventListener('click', () => soloActivation.run());
function currentSiegeDraft() {
  const rawArena = menuController.breakthroughArena();
  const worldId = ['outerworks', 'blackbell-foundry', 'high-grounds'].includes(rawArena) ? rawArena : 'high-grounds';
  return {
    mode: 'SIEGE_BLADES',
    worldId,
    teamSize: menuController.siegeSize(),
    team: 'AUTO',
    botSkill: menuController.breakthroughSkill(),
    format: menuController.siegeFormat(),
    matchRounds: menuController.siegeRounds(),
    endlessRoundCap: menuController.siegeEndlessRounds(),
    clashStarts: menuController.siegeClashStarts(),
  };
}
function openSiegeBladesMenu() {
  showMenuError('');
  preloadSiegePortraits();
  void warmDragOon();
  renderSiegeHub?.();
  siegeBladesMenu.dataset.panel = 'list';
  const scroller = siegeBladesMenu?.querySelector?.('.side-screen-inner .banner-scroll');
  if (scroller) scroller.scrollTop = 0;
  resetCompanionCrown(siegeBladesMenu);
  route(SCREEN_IDS.SIEGE_BLADES_MENU);
}
$('#siege-blades-button')?.addEventListener('click', () => openSiegeBladesMenu());
$('#mettle-to-siege')?.addEventListener('click', () => openSiegeBladesMenu());
$('#siege-back')?.addEventListener('click', () => route(SCREEN_IDS.MAIN_MENU));
function openMettleMenu() {
  mettleActivation.reset(); showMenuError(''); showBreakthroughArena(); breakthroughMenu.dataset.panel='list'; route(SCREEN_IDS.BREAKTHROUGH_MENU);
}
$('#breakthrough-button')?.addEventListener('click', () => openMettleMenu());
$('#breakthrough-back')?.addEventListener('click', () => route(SCREEN_IDS.MAIN_MENU));
$('#quick-play').addEventListener('click', () => openRooms('ALL', { returnTo: SCREEN_IDS.MAIN_MENU }));
$('#rooms-back').addEventListener('click', () => route(roomsReturnScreen ?? SCREEN_IDS.MAIN_MENU));
$('#quick-join').addEventListener('click', () => runMenuAction(
  menuController.quickPlay(nameInput.value,roomFilter),SCREEN_IDS.ROOMS_MENU));
seekAnotherButton.addEventListener('click', () => {
  if (latestSnapshot?.mode === 'SIEGE_BLADES') {
    runMenuAction(menuController.seekSiege(nameInput.value), SCREEN_IDS.SIEGE_BLADES_MENU);
  } else {
    runMenuAction(menuController.seekDuel(nameInput.value), SCREEN_IDS.MAIN_MENU);
  }
});
$('#solo-button').addEventListener('click', () => openSoloPurpose('training'));
function openSoloPurpose(purpose) {
  soloActivation.reset(); showMenuError('');
  const duel=purpose==='duel';
  soloMenu.dataset.purpose=duel?'duel':'training';
  $('#solo-eyebrow').textContent=duel?'THE CHALLENGE':'TRAINING';
  $('#solo-heading').textContent=duel?'CHOOSE YOUR RIVAL':'PRACTICE & TUTORIAL';
  $('#solo-intro').textContent=duel?'One on one. Fight a bot now or seek another player.':'Train at your own pace, alone or with friends.';
  $('#solo-list-return').textContent=duel?'← DUEL OPTIONS':'← ACTIVITIES';
  chooseSoloActivity(duel?'bot-duel':'practice-mode');
  soloMenu.dataset.panel='list';
  soloMenu.querySelector('.side-screen-inner .banner-scroll').scrollTop=0;
  resetCompanionCrown(soloMenu);
  route(SCREEN_IDS.SOLO_MENU);
}
$('#private-button').addEventListener('click', () => {
  privateReturnScreen = SCREEN_IDS.MAIN_MENU;
  const pBack = $('#private-back');
  if (pBack) pBack.textContent = '← BACK';
  privateActivation.reset(); showMenuError(''); privateMenu.dataset.panel='list';
  route(SCREEN_IDS.PRIVATE_MENU);
});
// Build the reference from the same entries as the live affliction HUD.
// No separately maintained descriptions that can drift out of date.
// The reference uses exactly the same names, artwork and descriptions as
// the live HUD. Ten compact buttons share one detail area instead of ten
// permanently expanded paragraphs. Selection never steals keyboard focus.
function updateChroniclesHoverName(name = null) {
  const readout = $('#chronicles-affliction-hover');
  if (!readout) return;
  if (name) {
    readout.textContent = name.toUpperCase();
    readout.classList.add('is-active');
    return;
  }
  const activeId = $('#chronicles-affliction-detail')?.dataset?.affliction;
  const activeName = activeId ? AFFLICTIONS[activeId]?.name : null;
  readout.textContent = activeName ? activeName.toUpperCase() : 'HOVER TO NAME · CLICK TO READ';
  readout.classList.toggle('is-active', Boolean(activeName));
}
function selectChroniclesAffliction(id) {
  const list = $('#chronicles-affliction-list');
  const detail = $('#chronicles-affliction-detail');
  if (!list || !detail) return;
  const effect = AFFLICTIONS[id];
  const active = effect && detail.dataset.affliction !== id ? id : null;
  for (const button of list.querySelectorAll('button[data-affliction]')) {
    const pressed = button.dataset.affliction === active;
    button.setAttribute('aria-pressed', String(pressed));
    button.classList.toggle('selected', pressed);
  }
  detail.replaceChildren();
  if (!active) {
    detail.hidden = true;
    delete detail.dataset.affliction;
    updateChroniclesHoverName();
    menuScene?.showAffliction(null);
    return;
  }
  // and he suffers it for you, in what the page leaves of the screen
  const page = list.closest('.side-screen-inner'), edge = page ? (page.offsetLeft + page.offsetWidth) / (page.offsetParent?.clientWidth || 1) : 0;
  menuScene?.showAffliction(active, edge > 0.62 ? [0.06, 0.94] : [Math.max(0.06, edge + 0.02), 0.97]);
  detail.dataset.affliction = active;
  const head = document.createElement('div');
  head.className = 'chronicles-detail-head';
  const badge = document.createElement('span');
  badge.className = 'chronicles-detail-sigil';
  badge.dataset.effect = active;
  badge.innerHTML = iconSvg(effect.icon);
  const title = document.createElement('h4');
  title.textContent = effect.name;
  head.append(badge, title);
  const description = document.createElement('p');
  description.textContent = effect.description;
  const behavior = document.createElement('small');
  behavior.textContent = effect.lasting ? 'LASTS UNTIL A NEW LIFE' : effect.steady
    ? 'HOLDS UNTIL THE EFFECT ENDS'
    : 'GRADUALLY WEAKENS';
  detail.append(head, description, behavior);
  const links = chronicles?.links(`affliction:${active}`);
  if (links) detail.append(links);
  detail.hidden = false;
  updateChroniclesHoverName();
}

function renderChroniclesAfflictions() {
  const list = $('#chronicles-affliction-list');
  if (!list) return;
  list.replaceChildren();
  const detail = $('#chronicles-affliction-detail');
  if (detail) { detail.hidden = true; detail.replaceChildren(); delete detail.dataset.affliction; }
  menuScene?.showAffliction(null);
  for (const [id, effect] of Object.entries(AFFLICTIONS)) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'chronicles-affliction-icon';
    button.dataset.affliction = id;
    button.dataset.effect = id; // same palette discriminator as the live affliction HUD
    button.dataset.name = effect.name;
    button.title = effect.name;
    button.setAttribute('aria-label', effect.name);
    button.setAttribute('aria-controls', 'chronicles-affliction-detail');
    button.setAttribute('aria-pressed', 'false');
    button.innerHTML = iconSvg(effect.icon);
    list.append(button);
  }
  updateChroniclesHoverName();
}
// the encyclopedia's other chapters: the finds, the sword and the machines, each to be turned round (ChroniclesPage.mjs)
chronicles = new ChroniclesPage(howPanel, {
  show: (entry, clear) => menuScene?.showExhibit(entry, clear) ?? Promise.resolve(false),
  onChapter: (id) => { if (id !== 'afflictions') menuScene?.showAffliction(null); else renderChroniclesAfflictions(); },
  onAffliction: (id) => { selectChroniclesAffliction(id); $('#chronicles-affliction-detail')?.scrollIntoView({ block: 'nearest' }); },
});
const chroniclesList = $('#chronicles-affliction-list');
chroniclesList?.addEventListener('click', event => {
  const button = event.target.closest('button[data-affliction]');
  if (button && event.currentTarget.contains(button))
    selectChroniclesAffliction(button.dataset.affliction);
});
chroniclesList?.addEventListener('pointerover', event => {
  const button = event.target.closest('button[data-affliction]');
  if (button && event.currentTarget.contains(button)) updateChroniclesHoverName(button.dataset.name);
});
chroniclesList?.addEventListener('pointerleave', () => updateChroniclesHoverName());
chroniclesList?.addEventListener('focusin', event => {
  const button = event.target.closest('button[data-affliction]');
  if (button && event.currentTarget.contains(button)) updateChroniclesHoverName(button.dataset.name);
});
chroniclesList?.addEventListener('focusout', () => updateChroniclesHoverName());
$('#how-button').addEventListener('click', () => {
  $('#chronicles-controls')?.removeAttribute('open');
  chronicles.open('afflictions');
  route(SCREEN_IDS.HOW_TO_PLAY);
});
// the Spellblade answers a choice on the front door: a salute before going it alone, his blade raised high when
// calling for others, the blade presented on the way to the Armory
const MENU_REACTIONS = { 'solo-button': 'salute', 'siege-blades-button': 'rally', 'breakthrough-button': 'rally', 'play-button': 'rally', 'duel-button': 'rally', 'seek-duel': 'rally', 'quick-play': 'rally', 'private-button': 'rally', 'armory-button': 'present', 'how-button': 'look' };
for (const [id, reaction] of Object.entries(MENU_REACTIONS)) $(`#${id}`)?.addEventListener('click', () => menuScene?.react(reaction));
$('#solo-back').addEventListener('click', () => route(SCREEN_IDS.MAIN_MENU));
$('#private-back').addEventListener('click', () => route(privateReturnScreen ?? SCREEN_IDS.MAIN_MENU));
$('[data-close-how]').addEventListener('click', () => route(SCREEN_IDS.MAIN_MENU));
// the solo arena: a chip each, the chosen one lit
const soloArena = $('#solo-arena');
let soloActivity = 'practice-mode';
const soloArenaMode = () => soloActivity === 'bot-duel' ? 'BOT_DUEL' : 'PRACTICE';
function showSoloArena() {
  const mode = soloArenaMode();
  const chosen = menuController.soloArena(mode);
  const worlds = arenasForMode(mode);
  if (soloArena.dataset.mode !== mode) {
    soloArena.dataset.mode = mode;
    soloArena.replaceChildren(soloArena.firstElementChild, ...worlds.map(id => {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'vote-chip';
      chip.setAttribute('role', 'radio');
      chip.dataset.arena = id;
      chip.textContent = getWorld(id).name.toUpperCase();
      return chip;
    }));
  }
  for (const chip of soloArena.querySelectorAll('[data-arena]')) {
    const on = chip.dataset.arena === chosen;
    chip.classList.toggle('mine', on);
    chip.setAttribute('aria-checked', String(on));
  }
}
soloArena.addEventListener('click', (event) => {
  const chip = event.target.closest?.('[data-arena]');
  if (!chip) return;
  menuController.chooseSoloArena(chip.dataset.arena, soloArenaMode());
  showSoloArena();
});
showSoloArena();
const renownArenaControls = [$('#renown-arena'), $('#mettle-renown-arena')].filter(Boolean);
function showRenownArena() {
  const chosen = menuController.renownArena();
  for (const chip of document.querySelectorAll('[data-renown-arena]')) {
    const on = chip.dataset.renownArena === chosen;
    chip.classList.toggle('mine', on);
    chip.setAttribute('aria-checked', String(on));
  }
}
for (const renownArenaEl of renownArenaControls) {
  renownArenaEl.addEventListener('click', (event) => {
    const chip = event.target.closest?.('[data-renown-arena]');
    if (!chip) return;
    menuController.chooseRenownArena(chip.dataset.renownArena);
    showRenownArena();
  });
}
showRenownArena();
// the Bot Duel's rival: how well it plays (the same knight, better or worse at the game)
const soloRival = $('#solo-rival');
const RIVAL_NOTES = Object.freeze({
  squire: 'Slow to react, and makes mistakes.',
  knight: 'Keeps his distance, waits for an opening, and punishes a wild swing.',
  champion: 'Times its guard, punishes openings, leads its spells.',
  spellblade: 'The Spellblade as he fights at his best. No extra health, no cheating.',
});
function showSoloRival() {
  const chosen = menuController.botSkill();
  for (const chip of document.querySelectorAll('#solo-rival [data-skill], #end-rival [data-skill]')) {
    const on = chip.dataset.skill === chosen;
    chip.classList.toggle('mine', on);
    chip.setAttribute('aria-checked', String(on));
  }
  const record = rivalRecordText(socket.soloRecord, chosen);
  $('#solo-rival-note').textContent = [RIVAL_NOTES[chosen], record].filter(Boolean).join(' ');
}
for (const row of [soloRival, $('#end-rival')]) row.addEventListener('click', (event) => {
  const chip = event.target.closest?.('[data-skill]');
  if (!chip) return;
  menuController.chooseBotSkill(chip.dataset.skill);
  ignorantDuel = false;
  showSoloRival();
});
socket.on('soloRecord', () => showSoloRival());
showSoloRival();

// --- Breakthrough & Siege setup controls -----------------------------------------------------------------------
let mettleSoloMode = null;
const selectedMettleMode = () => mettleSoloMode ?? (menuController.breakthroughArena() === 'restless-day' ? 'RESTLESS_DAY'
  : menuController.breakthroughArena() === 'high-grounds' ? 'HIGH_GROUNDS' : 'BREAKTHROUGH');
const breakthroughSize = $('#breakthrough-size');
function showBreakthroughSize() {
  if (!breakthroughSize) return;
  const chosen = menuController.breakthroughSize();
  for (const chip of breakthroughSize.querySelectorAll('[data-size]')) {
    const sizeVal = Number(chip.dataset.size);
    chip.hidden = sizeVal === 1;
    const tag = chip.querySelector('[data-size-recommended]'); if (tag) tag.hidden = false;
    const on = sizeVal === chosen;
    chip.classList.toggle('mine', on);
    chip.setAttribute('aria-checked', String(on));
  }
}
breakthroughSize?.addEventListener('click', (event) => {
  const chip = event.target.closest?.('[data-size]');
  if (!chip) return;
  menuController.chooseBreakthroughSize(Number(chip.dataset.size));
  showBreakthroughSize();
  showBreakthroughArena();
});
showBreakthroughSize();

// Dedicated Siege Blades Battle Orders (shared persistence with MenuController)
function markChips(container, attr, predicate) {
  if (!container) return;
  for (const chip of container.querySelectorAll(`[${attr}]`)) {
    const on = Boolean(predicate(chip));
    chip.classList.toggle('mine', on);
    chip.setAttribute('aria-checked', String(on));
  }
}
// with two banners up he stands between them, not behind one
function stageBetweenBanners() {
  const screen = [...document.querySelectorAll('.side-screen')].find((el) => el.offsetWidth > 0);
  const banners = screen ? [...screen.querySelectorAll('.banner-panel')].filter((el) => el.offsetWidth > 0)
    .map((el) => el.getBoundingClientRect()).sort((a, b) => a.left - b.left) : [];
  const width = innerWidth || 1;
  const gap = banners.length === 2 ? { share: (banners[0].right + banners[1].left) / 2 / width, room: (banners[1].left - banners[0].right) / width } : null;
  menuScene?.setStageRoom?.(gap);
}
addEventListener('resize', () => stageBetweenBanners());
function renderSiegeHub() {
  if (!siegeBladesMenu) return;
  const size = menuController.siegeSize();
  const format = menuController.siegeFormat();
  const rounds = menuController.siegeRounds();
  const endlessCap = menuController.siegeEndlessRounds();
  const clash = menuController.siegeClashStarts();
  const skill = menuController.breakthroughSkill();
  let arena = menuController.breakthroughArena();
  if (!['outerworks', 'blackbell-foundry', 'high-grounds'].includes(arena)) {
    arena = 'high-grounds';
  }
  markChips($('#siege-hub-size'), 'data-size', (c) => Number(c.dataset.size) === size);
  markChips($('#siege-hub-arena'), 'data-arena', (c) => c.dataset.arena === arena);
  markChips($('#siege-hub-format'), 'data-siege-format', (c) => c.dataset.siegeFormat === format);
  const roundsEl = $('#siege-hub-rounds');
  if (roundsEl) {
    roundsEl.hidden = format !== 'MATCH';
    markChips(roundsEl, 'data-siege-rounds', (c) => Number(c.dataset.siegeRounds) === rounds);
  }
  const endlessEl = $('#siege-hub-endless-rounds');
  if (endlessEl) {
    endlessEl.hidden = format !== 'ENDLESS';
    markChips(endlessEl, 'data-endless-rounds', (c) => Number(c.dataset.endlessRounds) === endlessCap);
  }
  const clashEl = $('#siege-hub-clash-wrap');
  if (clashEl) {
    clashEl.hidden = !(format === 'ENDLESS' && size === 1);
    markChips(clashEl, 'data-clash', (c) => (c.dataset.clash === 'on') === clash);
  }
  markChips($('#siege-hub-rival'), 'data-skill', (c) => c.dataset.skill === skill);
  const noteEl = $('#siege-hub-rival-note');
  if (noteEl) noteEl.textContent = [RIVAL_NOTES[skill],
    clashEl && !clashEl.hidden && clash ? 'A clash start sets both machines down face to face.' : ''].filter(Boolean).join(' ');
  const summaryEl = $('#siege-orders-summary');
  if (summaryEl) {
    const arenaName = arena === 'outerworks' ? 'THE OUTERWORKS' : arena === 'blackbell-foundry' ? 'BLACKBELL FOUNDRY' : 'THE HIGH GROUNDS';
    const formatText = format === 'MATCH' ? `MATCH (${rounds} ROUNDS)` : (endlessCap ? `ENDLESS (UP TO ${endlessCap} ROUNDS)` : 'ENDLESS');
    const clashText = format === 'ENDLESS' && size === 1 ? ` · ${clash ? 'SOME CLASH STARTS' : 'NO CLASH STARTS'}` : '';
    const skillText = skill === 'spellblade' ? 'THE SPELLBLADE' : skill.toUpperCase();
    summaryEl.textContent = `${size}V${size} · ${arenaName} · ${formatText}${clashText} · ${skillText}`;
  }
}
$('#siege-hub-size')?.addEventListener('click', (e) => {
  const chip = e.target.closest?.('[data-size]');
  if (!chip) return;
  menuController.chooseSiegeSize(Number(chip.dataset.size));
  renderSiegeHub();
});
$('#siege-hub-arena')?.addEventListener('click', (e) => {
  const chip = e.target.closest?.('[data-arena]');
  if (!chip) return;
  menuController.chooseBreakthroughArena(chip.dataset.arena);
  renderSiegeHub();
  showBreakthroughArena();
});
$('#siege-hub-format')?.addEventListener('click', (e) => {
  const chip = e.target.closest?.('[data-siege-format]');
  if (!chip) return;
  menuController.chooseSiegeFormat(chip.dataset.siegeFormat);
  renderSiegeHub();
});
$('#siege-hub-rounds')?.addEventListener('click', (e) => {
  const chip = e.target.closest?.('[data-siege-rounds]');
  if (!chip) return;
  menuController.chooseSiegeRounds(Number(chip.dataset.siegeRounds));
  renderSiegeHub();
});
$('#siege-hub-endless-rounds')?.addEventListener('click', (e) => {
  const chip = e.target.closest?.('[data-endless-rounds]');
  if (!chip) return;
  menuController.chooseSiegeEndlessRounds(Number(chip.dataset.endlessRounds));
  renderSiegeHub();
});
$('#siege-hub-clash-wrap')?.addEventListener('click', (e) => {
  const chip = e.target.closest?.('[data-clash]');
  if (!chip) return;
  menuController.chooseSiegeClashStarts(chip.dataset.clash === 'on');
  renderSiegeHub();
});
$('#siege-hub-rival')?.addEventListener('click', (e) => {
  const chip = e.target.closest?.('[data-skill]');
  if (!chip) return;
  menuController.chooseBreakthroughSkill(chip.dataset.skill);
  renderSiegeHub();
  showBreakthroughRival();
});
$('#siege-options-btn')?.addEventListener('click', () => {
  siegeBladesMenu.dataset.panel = 'details';
  resetCompanionCrown(siegeBladesMenu);
});
$('#siege-list-return')?.addEventListener('click', () => {
  siegeBladesMenu.dataset.panel = 'list';
});
$('#siege-seek')?.addEventListener('click', () => {
  if ($('#siege-seek')?.disabled) return;
  return runMenuAction(menuController.seekSiege(nameInput.value), SCREEN_IDS.SIEGE_BLADES_MENU);
});
$('#siege-play-bots')?.addEventListener('click', () => {
  const draft = currentSiegeDraft();
  return runMenuAction(menuController.siegeBlades(nameInput.value, {
    format: draft.format,
    teamSize: draft.teamSize,
    worldId: draft.worldId,
    botSkill: draft.botSkill,
    team: 'AUTO',
    machine: 'random',
    matchRounds: draft.matchRounds,
    endlessRoundCap: draft.endlessRoundCap,
    clashStarts: draft.clashStarts,
  }), SCREEN_IDS.SIEGE_BLADES_MENU);
});
$('#siege-browse-matches')?.addEventListener('click', () => {
  openRooms('SIEGE_BLADES', { draft: currentSiegeDraft(), returnTo: SCREEN_IDS.SIEGE_BLADES_MENU });
});
$('#siege-create-private')?.addEventListener('click', () => {
  openPrivateWithDraft('SIEGE_BLADES', currentSiegeDraft(), SCREEN_IDS.SIEGE_BLADES_MENU);
});
function openSiegeWorkshopFromMenu(machineId = null) {
  if (machineId && ['soFist', 'biBye', 'fightFlight'].includes(machineId)) {
    armoryLocation.siegeMachine = machineId;
    saveArmoryLocation(armoryLocation);
  }
  armoryReturnScreen = SCREEN_IDS.SIEGE_BLADES_MENU;
  armoryLocation.region = 'siege';
  armoryLocation.previousRegion = 'kit';
  armoryLocation.inspectorOpen = false;
  saveArmoryLocation(armoryLocation);
  renderArmory();
  route(SCREEN_IDS.ARMORY);
}
$('#siege-open-workshop')?.addEventListener('click', () => openSiegeWorkshopFromMenu(null));
renderSiegeHub();

const breakthroughArena = $('#breakthrough-arena');
const breakthroughSubtitle = $('#breakthrough-scenario-subtitle');
const breakthroughCopy = $('#breakthrough-panel-copy');
const edgeFor = edgeKnights;
function currentMettleDraft() {
  const mode = selectedMettleMode();
  const worldId = mode === 'FFA' ? menuController.ffaArena()
    : mode === 'EDGE_OF_VICTORY' ? menuController.edgeArena()
    : menuController.breakthroughArena();
  return {
    mode,
    worldId,
    teamSize: mode === 'RESTLESS_DAY' ? 5 : menuController.breakthroughSize(),
    team: menuController.breakthroughTeam(),
    botSkill: menuController.breakthroughSkill(),
  };
}
function showBreakthroughArena() {
  if (!breakthroughArena) return;
  const mode = selectedMettleMode();
  const renown = mode === 'RENOWN_TRIALS';
  const edge = mode === 'EDGE_OF_VICTORY';
  const ffa = mode === 'FFA';
  const teamMode = mode === 'BREAKTHROUGH' || mode === 'HIGH_GROUNDS' || mode === 'RESTLESS_DAY';
  const chosen = ffa ? menuController.ffaArena() : edge ? menuController.edgeArena() : menuController.breakthroughArena();

  breakthroughMenu.dataset.soloMode = renown ? 'true' : 'false';
  // (the whole standard takes the colours of the mode chosen)
  wearHeraldry(breakthroughMenu, mode);
  breakthroughMenu.querySelector('.mettle-companion').hidden = renown;
  $('#mettle-options').hidden = renown;
  $('#mettle-renown-arena').hidden = !renown;
  $('#mettle-renown-rehearse').hidden = !renown;
  $('#breakthrough-create-private').hidden = renown;

  const launch = $('#breakthrough-play-bots');
  launch.hidden = ffa;
  launch.classList.toggle('primary-command', !ffa);
  launch.querySelector('span').textContent = renown ? 'BEGIN REWARDED TRIAL' : edge ? 'ENTER EDGE OF VICTORY' : 'PLAY WITH BOTS';
  launch.querySelector('small').textContent = renown ? 'Solo waves on the server with account Renown' : edge
    ? `Solo · last knight standing against ${edgeRivals(chosen)} rivals` : 'Launch a team battle, with bots filling open slots';

  for (const button of $('#mettle-modes').querySelectorAll('[data-mettle-mode]')) {
    button.classList.toggle('selected', button.dataset.mettleMode === mode);
    button.setAttribute('aria-pressed', String(button.dataset.mettleMode === mode));
  }
  const ffaArenas = ['castleward', 'ruined-keep', 'court-of-merit', 'blackbell-foundry'];
  for (const chip of breakthroughArena.querySelectorAll('[data-arena]')) {
    const a = chip.dataset.arena;
    if (ffa) chip.hidden = !ffaArenas.includes(a);
    else if (edge) chip.hidden = !EDGE_OF_VICTORY_ARENAS.includes(a);
    else chip.hidden = mode === 'RESTLESS_DAY' ? a !== 'restless-day' : mode === 'HIGH_GROUNDS' ? a !== 'high-grounds' : (a === 'high-grounds' || a === 'restless-day' || a === 'castleward' || a === 'ruined-keep' || a === 'court-of-merit' || a === 'standing-ground' || a === 'cold-shoulder');
    const on = a === chosen;
    chip.classList.toggle('mine', on);
    chip.setAttribute('aria-checked', String(on));
  }
  $('#breakthrough-size').hidden = !teamMode || mode === 'RESTLESS_DAY';
  const allegiance = $('#breakthrough-team');
  if (allegiance) allegiance.hidden = !teamMode;
  const rivalEl = $('#breakthrough-rival');
  if (rivalEl) rivalEl.hidden = renown || ffa;
  const rivalNoteEl = $('#breakthrough-rival-note');
  if (rivalNoteEl) rivalNoteEl.hidden = renown || ffa;

  const publicBtn = $('#breakthrough-find-public');
  if (publicBtn) {
    publicBtn.hidden = renown || mode === 'RESTLESS_DAY';
    publicBtn.classList.toggle('primary-command', ffa);
    publicBtn.querySelector('span').textContent = 'BROWSE PUBLIC MATCHES';
    publicBtn.querySelector('small').textContent = ffa
      ? 'Find or raise a public Free-for-All room'
      : edge ? `Find or raise a match of ${edgeFor(chosen).toLowerCase()} knights`
      : 'Find a battle with other Spellblades';
  }
  showBreakthroughSize();
  if (breakthroughSubtitle) {
    breakthroughSubtitle.textContent = renown ? 'RAMPAGE TO RENOWN' : edge ? `EDGE OF VICTORY · ${getWorld(chosen).name.toUpperCase()}`
      : ffa ? `FREE-FOR-ALL · ${getWorld(chosen).name.toUpperCase()}`
      : chosen === 'outerworks' ? 'THE OUTERWORKS'
      : chosen === 'blackbell-foundry' ? 'BLACKBELL FOUNDRY' : chosen === 'high-grounds' ? 'THE HIGH GROUNDS' : chosen === 'restless-day' ? 'RESTLESS DAY' : 'BASTION BREACH';
  }
  if (breakthroughCopy) {
    breakthroughCopy.textContent = renown
      ? 'Survive escalating waves. Overtime puts you at risk of execution. The Renowner judges each wave before settling earned Renown.'
      : edge ? `${edgeFor(chosen)} Spellblades, one life each, and nothing but a sword: spells, Techniques, shields and the odd ultimate are lying about, waiting to be found. Nothing outside the boundary will hurt you: it is how far your knight can bring himself to go from a fight, and it closes.`
      : ffa ? 'Every Spellblade for themselves. First to ten across classic arenas.'
      : chosen === 'restless-day'
      ? 'Five attackers carry two heavy metal ladders across the field, breach both castle walls, and destroy the Rightful Renowner before sundown. Defend the institution—or make it to bed.'
      : chosen === 'outerworks'
      ? 'Advance through the Forward Redoubt and Barbican Gate. Attackers can operate the Bi-Bye-llista along the wide siege approach; infantry can flank through the Western Sally Trench.'
      : chosen === 'high-grounds'
        ? 'Both armies attack. Capture and recapture five footholds across colossal flowering trees, great bridges and an abyss. Hold territory to earn points; treetop lanes and the main siege road offer different ways through.'
      : chosen === 'blackbell-foundry'
        ? 'A brutal clash across a medieval industrial foundry. Contest the Chain Winch yard, breach the blast portal, and assault the monumental Great Bell.'
        : 'Attackers have one So-Fist-ication ram on the approach. Break the reinforced timber barricade to open a direct assault lane, then capture the Outer Gate to enter the stronghold. Defenders can destroy the ram.';
  }
}
const mettleActivation = createRepeatActivation({
  selected: selectedMettleMode,
  select: chosen => {
    mettleSoloMode = ['RENOWN_TRIALS', 'EDGE_OF_VICTORY', 'FFA'].includes(chosen) ? chosen : null;
    if (!mettleSoloMode) menuController.chooseBreakthroughArena(chosen==='RESTLESS_DAY'?'restless-day':chosen==='HIGH_GROUNDS'?'high-grounds':'bastion-breach');
    showBreakthroughArena();
  },
  activate: () => selectedMettleMode() === 'FFA'
    ? openRooms('FFA', { draft: currentMettleDraft(), returnTo: SCREEN_IDS.BREAKTHROUGH_MENU })
    : playMettleBots(),
});
$('#mettle-modes')?.addEventListener('click', event => {
  const chosen=event.target.closest?.('[data-mettle-mode]')?.dataset.mettleMode;
  if (chosen) mettleActivation.choose(chosen);
});
breakthroughArena?.addEventListener('click', (event) => {
  const chip = event.target.closest?.('[data-arena]');
  if (!chip) return;
  if (selectedMettleMode() === 'FFA') menuController.chooseFfaArena(chip.dataset.arena);
  else if (selectedMettleMode() === 'EDGE_OF_VICTORY') menuController.chooseEdgeArena(chip.dataset.arena);
  else menuController.chooseBreakthroughArena(chip.dataset.arena);
  showBreakthroughArena();
  renderSiegeHub();
});
for (const card of document.querySelectorAll('[data-mettle-mode]')) wearHeraldry(card, card.dataset.mettleMode, card.querySelector('.mode-emblem'));
showBreakthroughArena();

const breakthroughTeam = $('#breakthrough-team');

function showBreakthroughTeam() {
  if (!breakthroughTeam) return;
  const chosen = menuController.breakthroughTeam();
  for (const chip of breakthroughTeam.querySelectorAll('[data-team]')) {
    const on = chip.dataset.team === chosen;
    chip.classList.toggle('mine', on);
    chip.setAttribute('aria-checked', String(on));
  }
}
breakthroughTeam?.addEventListener('click', (event) => {
  const chip = event.target.closest?.('[data-team]');
  if (!chip) return;
  menuController.chooseBreakthroughTeam(chip.dataset.team);
  showBreakthroughTeam();
});
showBreakthroughTeam();

const breakthroughRival = $('#breakthrough-rival');
function showBreakthroughRival() {
  if (!breakthroughRival) return;
  const chosen = menuController.breakthroughSkill();
  for (const chip of breakthroughRival.querySelectorAll('[data-skill]')) {
    const on = chip.dataset.skill === chosen;
    chip.classList.toggle('mine', on);
    chip.setAttribute('aria-checked', String(on));
  }
  const noteEl = $('#breakthrough-rival-note');
  if (noteEl) noteEl.textContent = RIVAL_NOTES[chosen] ?? '';
}
breakthroughRival?.addEventListener('click', (event) => {
  const chip = event.target.closest?.('[data-skill]');
  if (!chip) return;
  menuController.chooseBreakthroughSkill(chip.dataset.skill);
  showBreakthroughRival();
});
showBreakthroughRival();
$('#mettle-options')?.addEventListener('click',()=>{
  breakthroughMenu.dataset.panel='details';resetCompanionCrown(breakthroughMenu);
});
$('#mettle-list-return')?.addEventListener('click',()=>{
  breakthroughMenu.dataset.panel='list';
});

// Private rooms use the same server-validated rules as Open Rooms, but
// start from a deliberately simple Free-for-All instead of a huge siege CTA.
let privateModeSelected='FFA';
const privateForm=$('#private-settings-form');
const privateChoices=$('#private-mode');
const privateActivation = createRepeatActivation({
  selected: () => privateModeSelected,
  select: mode => {
    privateModeSelected=privateMode(mode);
    renderPrivateMode();
    // Do not hide the mode tabs before the user can tap the chosen mode again.
    // ROOM RULES explicitly opens the companion banner on phones.
  },
  activate: () => createConfiguredPrivate(),
});
function privateFields(){
  const f=privateForm.elements;
  const endlessOne=f.format.value==='ENDLESS'&&Number(f.teamSize.value)===1;
  return {worldId:f.worldId.value,minutes:f.minutes.value,scoreToWin:f.scoreToWin.value,
    teamSize:f.teamSize.value,team:f.team.value,botSkill:f.botSkill.value,
    format:f.format.value,matchRounds:f.matchRounds.value,endlessRoundCap:f.endlessRoundCap.value,
    clashStarts:endlessOne&&f.clashStarts?f.clashStarts.value==='on':null};
}
function renderPrivateMode({reset=true}={}){
  const mode=privateModeSelected,siege=mode==='SIEGE_BLADES',teamMode=mode==='BREAKTHROUGH'||mode==='HIGH_GROUNDS'||mode==='RESTLESS_DAY'||siege;
  for(const button of privateChoices.querySelectorAll('[data-private-mode]')){
    const on=button.dataset.privateMode===mode;
    button.classList.toggle('selected',on);
    button.setAttribute('aria-pressed',String(on));
  }
  const f=privateForm.elements;
  const defaults=PRIVATE_MODE_DEFAULTS[mode];
  const oldArena=reset?defaults.worldId:f.worldId.value;
  // Rebuilding a live <select> on every numeric keystroke can steal the
  // user's focus, particularly on mobile. Refill only when mode changes.
  if(reset||!f.worldId.options.length)
    f.worldId.innerHTML=arenaOptions(mode,oldArena);
  // (1v1 is a Siege Blades size only)
  for(const option of f.teamSize.querySelectorAll('[data-siege-only]'))option.hidden=option.disabled=!siege;
  if(reset){
    if(defaults.minutes!==undefined)f.minutes.value=defaults.minutes;
    if(siege){
      f.format.value=defaults.format;
      f.matchRounds.value=defaults.matchRounds;
      f.endlessRoundCap.value=defaults.endlessRoundCap;
      if(f.clashStarts)f.clashStarts.value='on';
    }
    if(teamMode||mode==='EDGE_OF_VICTORY'){
      if(teamMode)f.teamSize.value=defaults.teamSize;
      if(teamMode)f.team.value=defaults.team;
      f.botSkill.value=defaults.botSkill;
    }else f.scoreToWin.value=defaults.scoreToWin;
  }
  privateForm.querySelector('[data-private-score]').hidden=mode!=='FFA';
  privateForm.querySelector('[data-private-bot]').hidden=!(teamMode||mode==='EDGE_OF_VICTORY');
  for(const attr of ['size','team'])
    privateForm.querySelector('[data-private-'+attr+']').hidden=!teamMode||(attr==='size'&&mode==='RESTLESS_DAY')||(attr==='team'&&siege);
  // Siege Blades plays rounds: its format and rounds replace the match time
  const endless=siege&&f.format.value==='ENDLESS';
  const clashShown=endless&&Number(f.teamSize.value)===1;
  privateForm.querySelector('[data-private-time]').hidden=siege||mode==='EDGE_OF_VICTORY';
  privateForm.querySelector('[data-private-format]').hidden=!siege;
  privateForm.querySelector('[data-private-rounds]').hidden=!siege||endless;
  privateForm.querySelector('[data-private-cap]').hidden=!endless;
  const clashRow=privateForm.querySelector('[data-private-clash]');
  if(clashRow)clashRow.hidden=!clashShown;
  const note=mode==='EDGE_OF_VICTORY'?'The battlefield shrinks; your knight refuses to abandon the fight. Last survivor wins.':
    mode==='RESTLESS_DAY'?'Scale two castle walls and destroy the Rightful Renowner before sundown.':
    mode==='FFA'?'Every Spellblade for themselves. At least two players required.':
    mode==='BREAKTHROUGH'?'Attack or defend successive fortress objectives.':
    siege?'Team battles in siege machines. Each round, choose one of the five.':
    'Both armies attack and recapture outposts high above the abyss.';
  $('#private-mode-copy').textContent=note;
  const result=privateRoomPreview(mode,privateFields());
  $('#private-rule-summary').textContent=result.ok?result.summary:
    'CHECK THE ROOM RULES · '+result.error;
  privateMenu.dataset.mode=mode;
}
privateChoices.addEventListener('click',event=>{
  const button=event.target.closest?.('[data-private-mode]');
  if(button)privateActivation.choose(privateMode(button.dataset.privateMode));
});
privateForm.addEventListener('input',()=>renderPrivateMode({reset:false}));
privateForm.addEventListener('change',()=>renderPrivateMode({reset:false}));
$('#private-options')?.addEventListener('click',()=>{
  privateMenu.dataset.panel='details';resetCompanionCrown(privateMenu);
});
$('#private-list-return')?.addEventListener('click',()=>{privateMenu.dataset.panel='list';});
renderPrivateMode();
function createConfiguredPrivate(){
  const preview=privateRoomPreview(privateModeSelected,privateFields());
  if(!preview.ok){showMenuError(preview.error);privateMenu.dataset.panel='details';return false;}
  return runMenuAction(menuController.createPrivate(nameInput.value,preview.settings,preview.team),SCREEN_IDS.PRIVATE_MENU);
}
privateForm.addEventListener('submit',event=>{event.preventDefault();privateActivation.run();});
// A newcomer's banner: BEGIN, or SKIP TUTORIAL under its armor (newcomerScreen.mjs); the menu opens once one is done.
const tutorialAside = new TutorialAside({ engine: sound, voice: () => tutorialVoice, caption: showAside });
function showAside(said) {
  const element = $('#tutorial-aside');
  element.hidden = !said;
  if (!said) return;
  element.querySelector('b').textContent = said.speaker === 'spellblade' ? 'SPELLBLADE' : TUTORIAL_SPEAKER_LABELS[said.speaker] ?? '';
  element.querySelector('span').textContent = said.text;
}
const newcomer = new NewcomerScreen({ root: $('#tutorial-onboarding'), menu: $('#menu'), sound, aside: tutorialAside, lessMotion,
  onBegin: ({ gaveUp }) => {
    newcomer.close();
    if (gaveUp) holdLoadingFor(GAVE_UP);
    else tutorialAside.stop();
    startTutorial();
  },
  onSkipped: ({ broken }) => {
    tutorialProgress.recordSkipped();
    $('#duel-button').focus({ preventScroll: true });
    if (!broken) return;
    // (his own words on the matter, over the menu that has just opened)
    const said = voice.say('masterCall', { speaker: 'newcomer', force: true, gain: 0.9, close: true });
    if (!said) return;
    showAside({ speaker: 'spellblade', text: voiceLine('masterCall').text });
    setTimeout(() => { if (!tutorialAside.speaking) showAside(null); }, (said.seconds + 0.3) * 1000);
  } });
function offerTutorial() {
  if (!tutorialProgress.shouldOfferFirstRun({params:new URLSearchParams(location.search)})) return;
  newcomer.show();
}
// Begun after all, the armor dented: the loading takes as long as what is said over it, and a moment more, and the
// tutorial's own opening waits for that. Unheard (muted, or no take), nothing is waited for.
let farewell = null;
function holdLoadingFor({ key, afterSec }) {
  const mine = farewell = { done: null };
  loadingVeil.classList.add('farewell');
  loadingVeil.classList.remove('done');
  loadingCopy.textContent = 'Maturing…';
  loadingFill.style.transform = 'scaleX(0.04)';
  mine.done = tutorialAside.say(key).then(async seconds => {
    if (seconds && farewell === mine) {
      const total = (seconds + afterSec) * 1000;
      loadingFill.animate([{ transform: 'scaleX(0.04)' }, { transform: 'scaleX(0.83)', offset: 0.55, easing: 'linear' }, { transform: 'scaleX(0.86)', offset: 0.92 }, { transform: 'scaleX(1)' }], { duration: total, fill: 'forwards' });
      await new Promise(resolve => { mine.timer = setTimeout(resolve, total); mine.release = resolve; });
    }
    if (farewell === mine) endFarewell();
  });
  tutorialOpening.precede(mine.done);
}
function endFarewell() {
  const mine = farewell;
  if (!mine) return;
  farewell = null;
  clearTimeout(mine.timer);
  mine.release?.();
  loadingVeil.classList.add('done');
  for (const animation of loadingFill.getAnimations()) animation.cancel();
}
// The transcript: the asides heard (an aside is listed once it has been), the take being heard again, and the lesson
// paused while it is open (time stopped, the line being said stopped, and said again from its start on closing)
const tutorialHeardAsides = new Set();
let transcriptTake = null;
function stopTranscriptTake() { transcriptTake?.stop?.(0.05); transcriptTake = null; }
async function playTranscriptTake(line) {
  stopTranscriptTake();
  if (!tutorialVoice || !line.recordingKey || !sound.running || sound.muted) return;
  const buffer = await tutorialVoice.buffer(line.recordingKey);
  if (!buffer || !tutorialView.transcriptShown) return;
  stopTranscriptTake();
  transcriptTake = sound.playBuffer(buffer, tutorialVoiceOptions(line.speaker));
}
function pauseTutorialForTranscript(open) {
  if (!tutorialSession) return;
  if (open) {
    runtime?.input.releaseInputs();
    socket.local.setPaused(true);
    tutorialVoice?.stop();
  } else {
    stopTranscriptTake();
    socket.local.setPaused(false);
    tutorialVoice?.sync(tutorialSession.director);
  }
}
function restartTutorialFrom(chapter = null) {
  runtime?.input.releaseInputs(); tutorialVoice?.stop(); stopTranscriptTake(); tutorialHeardAsides.clear();
  socket.local.setPaused?.(false);
  tutorialEquipment.reset();
  if (!tutorialSession) return;
  if (!chapter || chapter === tutorialSession.route[0].chapter) {
    runtime?.weapon.setEquipment({ sword: false, hand: false });
    tutorialOpening.begin(); tutorialSession.restart();
    openArenaGate(latestSnapshot ?? {}, true);
  } else tutorialSession.beginChapter(chapter);
  if (runtime) {
    runtime.input.yaw = tutorialSession.host.player.yaw; runtime.input.pitch = 0;
    revealTutorialControls(tutorialSession.taught);
  }
}
const tutorialView = new TutorialView($('#tutorial-lesson'), {
  context: () => ({touch:touchUi,bindings:settings.allBindings()}),
  onBack: () => tutorialSession?.director.back(),
  canGoBack: () => (tutorialSession?.director.previousLine() ?? null) !== null,
  transcript: () => tutorialSession ? tutorialTranscript(tutorialSession.director, { touch: touchUi }, tutorialHeardAsides) : [],
  onTranscript: open => pauseTutorialForTranscript(open),
  onPlayLine: line => playTranscriptTake(line),
  onBeginChapter: chapter => restartTutorialFrom(chapter),
  onContinue: () => {
    const director = tutorialSession?.director;
    if (director?.completeDialogue(director.cue, { hurried: true }) && director.current?.kind === 'prompt') runtime?.input.requestPointerLock();
  },
  onOptionalContinue: () => tutorialSession?.director.completeOptionalDialogue(tutorialSession.director.optionalCue),
  onRestart: () => restartTutorialFrom(),
  onSkip: () => { tutorialProgress.recordSkipped(); runtime?.input.releaseInputs(); tutorialSession?.director.skip(); runtime?.input.releaseFocus(); },
  onPractice: () => returnToMenu({then:() => runMenuAction(menuController.practice(nameInput.value),SCREEN_IDS.SOLO_MENU)}),
  onLeave: () => returnToMenu({then:() => openSoloPurpose('training')}),
  onDuel: () => returnToMenu({ then: startIgnoranceDuel }),
  onMenu: () => returnToMenu(),
});
const tutorialOpening = new TutorialOpening({
  hold: () => tutorialView.holdOpening(),
  ready: async () => {
    const first = tutorialSession?.director.beats.find(beat => beat.recordingKey);
    tutorialOpening.cueId = first?.id;
    if (!first || !sound.running || sound.muted || !tutorialVoice || !tutorialSession) return true;
    await tutorialVoice.load();
    return Boolean(await tutorialVoice.buffer(first.recordingKey));
  },
  reveal: () => {
    if (!tutorialSession?.active) return;
    tutorialView.revealOpening();
    if (tutorialOpening.audioReady) tutorialVoice.sync(tutorialSession.director);
    else voiceFirstLineLate(tutorialSession);
  },
});
// (the opening gave up waiting on the first line's take: it still voices that line when it arrives, if the line is
// still the one showing; otherwise the line would stay silent for good)
function voiceFirstLineLate(session) {
  const cue = session.director.cue;
  if (!cue || cue.id !== tutorialOpening.cueId || !tutorialVoice) return;
  tutorialVoice.buffer(tutorialVoice.keyFor(cue)).then(buffer => {
    if (!buffer || tutorialSession !== session || tutorialOpening.waiting || session.director.cue?.id !== cue.id) return;
    tutorialOpening.audioReady = true;
    tutorialVoice.sync(session.director);
  });
}
const TUTORIAL_TOUCH_ACTIONS = new Set(['attack','guard','spell','dash','jump','sprint','crouch','ultimate','gauntlet','prepared']);
// taught: the actions taught so far, or null for everything (the tutorial over or left). In Tutorial 1 an ability not
// taught yet is not on the screen at all, touch buttons and desktop tiles alike: it arrives, in the place it will keep,
// when it is taught.
function revealTutorialControls(taught) {
  const absent = (element, action) => {
    let gone = taught !== null && !taught.includes(action);
    if (!gone && runtime?.weapon && tutorialSession?.director.state === 'running') {
      if (action === 'attack' && runtime.weapon.equipment.sword === 'away') gone = true;
      if (action === 'spell' && runtime.weapon.equipment.hand === 'away') gone = true;
    }
    element.classList.toggle('tutorial-absent', gone);
    if (gone) element.setAttribute('aria-hidden', 'true'); else element.removeAttribute('aria-hidden');
  };
  for (const button of document.querySelectorAll('.touch-btn[data-action]')) {
    if (TUTORIAL_TOUCH_ACTIONS.has(button.dataset.action)) absent(button, button.dataset.action);
  }
  const tutorialMenu = document.querySelector('.touch-btn[data-action="pause"]');
  tutorialMenu?.classList.toggle('tutorial-absent', taught !== null);
  const stick = document.querySelector('.touch-stick');
  stick?.classList.toggle('tutorial-absent', taught !== null && !taught.includes('move'));
  for (const [action, tile] of [['spell', hud.spell], ['dash', hud.dash], ['ultimate', hud.ultimate]]) if (tile) absent(tile, action);
}
function startTutorial() {
  showMenuError('');
  const name = menuController.nameForMatch(nameInput.value);
  nameFields.forEach(field=>{field.value=name;});
  syncIdentityBars({collapseIfValid:true});
  localStorage.setItem('ss-player-name', name);
  tutorialEquipment.reset();
  runtime?.weapon.setEquipment({ sword: false, hand: false });
  socket.startTutorial(name);
  tutorialVoice ??= new TutorialVoice({ engine: sound, context: () => ({ touch: touchUi }) });
  tutorialSession = new TutorialSession(socket.local, {
    onChange: progress => {
      if (progress.optional) tutorialHeardAsides.add(progress.optional.id);
      tutorialView.show(progress);
      if (!tutorialOpening.waiting && (tutorialOpening.audioReady || progress.current?.id !== tutorialOpening.cueId)) tutorialVoice.sync(tutorialSession?.director);
      const permissions=progress.permissions ?? progress.current?.permissions ?? progress.segment?.permissions ?? [];
      const taught=progress.taught ?? permissions;
      // A control not yet taught is not there at all, on any screen: it arrives (in the place it will keep) when taught.
      revealTutorialControls(progress.state==='running' ? taught : null);
      if (progress.state === 'complete') tutorialProgress.recordCompleted();
      if(progress.state !== 'running') runtime?.input.releaseFocus();
    },
    onBlocked: action => tutorialView.denied(action),
    onResumeMovement: () => runtime?.input.resumeHeldMovement(),
    // (an aside is fitted to the room the story has, by its recordings' real lengths)
    lineSeconds: cue => tutorialVoice?.seconds(cue) ?? null,
    onRestore: player => { if(runtime) {runtime.input.releaseInputs(); runtime.input.yaw=player.yaw;runtime.input.pitch=0;} },
  });
  if (new URLSearchParams(location.search).has('debug')) { globalThis.__ssTutorial = tutorialSession; globalThis.__ssTutorialVoice = tutorialVoice; }
  // (no one speaks over the arena gate's title and drum: the first take waits for it to lift; the takes decode
  // behind it, in the route's order)
  tutorialOpening.begin();
  tutorialSession.start();
  tutorialVoice.preload([...tutorialSession.director.beats, ...Object.values(tutorialSession.director.branches).flat()]);
}
// Solo: left banner chooses an activity; right banner owns relevant options and launch.
const soloChoices = Object.freeze({
  'bot-duel': ['BOT DUEL','First to ten against your chosen rival.'],
  'renown-trials-mode': ['RAMPAGE TO RENOWN','Defeat escalating Spellblades before the clock expires. Overtime invites the Renowner’s judgment. Offline rehearsal awards no account Renown.'],
  'edge-of-victory-mode': ['EDGE OF VICTORY','A road each, a sword each, and everything else to be found. Last one standing wins.'],
  'practice-mode': ['PRACTICE YARD','Untimed training with configurable dummies.'],
  'shared-practice-mode': ['SHARED PRACTICE YARD','Private training with friends; invite by room code.'],
  'tutorial-mode': ['TUTORIAL','Greener Pastures: learn movement, stamina and combat.'],
  'inspection-mode': ['INSPECTION YARD','Local inspection tools, free camera and frame stepping.'],
});
function chooseSoloActivity(id) {
  if (!Object.hasOwn(soloChoices,id)) return;
  soloActivity=id;
  showSoloArena();
  for(const choice of Object.keys(soloChoices)) {
    const button=$('#'+choice);
    const active=choice===id;
    button.classList.toggle('selected-activity',active);
    button.setAttribute('aria-pressed',String(active));
  }
  const [title,note]=soloChoices[id];
  $('#solo-selected-title').textContent=title;
  $('#solo-selected-note').textContent=note;
  const isRenown = id === 'renown-trials-mode';
  $('#solo-arena-wrap').hidden = id === 'tutorial-mode' || id === 'edge-of-victory-mode' || isRenown;
  const renownWrap = $('#renown-arena-wrap');
  if (renownWrap) {
    renownWrap.hidden = !isRenown;
    if (isRenown) showRenownArena();
  }
  $('#solo-rival-wrap').hidden = id !== 'bot-duel';
  $('#solo-launch span').textContent = id === 'tutorial-mode' ? 'BEGIN TUTORIAL' : id === 'bot-duel' ? 'START BOT DUEL' : 'ENTER ' + title;
  // Desktop has both banners side by side. On phones, leave the activity
  // choices accessible until the user taps again; REVIEW SETTINGS opens the
  // separate right banner without interfering with second-tap launch.
  if (document.querySelector('#game-shell')?.clientWidth > 640) {
    soloMenu.dataset.panel = 'details';
    resetCompanionCrown(soloMenu);
  }
}
function launchSoloActivity(id) {
  if (id === 'tutorial-mode') { startTutorial(); return true; }
  if (id === 'bot-duel') return startBotDuel();
  if (id === 'renown-trials-mode') return runMenuAction(menuController.renownTrials(nameInput.value, { worldId: menuController.renownArena() }), SCREEN_IDS.SOLO_MENU);
  if(id==='edge-of-victory-mode') return runMenuAction(menuController.edgeOfVictory(nameInput.value),SCREEN_IDS.SOLO_MENU);
  if(id==='practice-mode') return runMenuAction(menuController.practice(nameInput.value),SCREEN_IDS.SOLO_MENU);
  if(id==='shared-practice-mode') return runMenuAction(menuController.sharedPractice(nameInput.value),SCREEN_IDS.SOLO_MENU);
  if(id==='inspection-mode') return runMenuAction(menuController.inspectionPractice(nameInput.value),SCREEN_IDS.SOLO_MENU);
  return false;
}
const soloActivation = createRepeatActivation({
  selected: () => soloActivity,
  select: chooseSoloActivity,
  activate: launchSoloActivity,
});
for(const id of Object.keys(soloChoices)) $('#'+id)?.addEventListener('click',()=>{
  if(id==='bot-duel'&&soloMenu.dataset.purpose==='duel'){
    chooseSoloActivity(id); soloMenu.dataset.panel='details'; resetCompanionCrown(soloMenu);
    return;
  }
  soloActivation.choose(id);
});
$('#solo-list-return').addEventListener('click',()=>{soloMenu.dataset.panel='list';});
$('#solo-details')?.addEventListener('click',()=>{
  soloMenu.dataset.panel='details';resetCompanionCrown(soloMenu);
});
$('#solo-launch').addEventListener('click',()=>soloActivation.run());
function openPrivateWithDraft(mode, draft = {}, returnTo = SCREEN_IDS.MAIN_MENU) {
  privateReturnScreen = returnTo ?? SCREEN_IDS.MAIN_MENU;
  const pBack = $('#private-back');
  if (pBack) pBack.textContent = backLabelForScreen(privateReturnScreen);
  privateActivation.reset();
  privateModeSelected = privateMode(mode);
  renderPrivateMode();
  applyDraftToRuleForm(privateForm, privateModeSelected, draft);
  renderPrivateMode({ reset: false });
  privateMenu.dataset.panel = 'list';
  route(SCREEN_IDS.PRIVATE_MENU);
}
$('#breakthrough-find-public')?.addEventListener('click', () => {
  const draft = currentMettleDraft();
  openRooms(draft.mode === 'RESTLESS_DAY' ? 'ALL' : draft.mode, {
    draft,
    returnTo: SCREEN_IDS.BREAKTHROUGH_MENU,
  });
});
function playMettleBots() {
  if (mettleSoloMode === 'RENOWN_TRIALS') return runMenuAction(menuController.renownTrials(nameInput.value), SCREEN_IDS.BREAKTHROUGH_MENU);
  if (mettleSoloMode === 'EDGE_OF_VICTORY') return runMenuAction(menuController.edgeOfVictory(nameInput.value, menuController.breakthroughSkill()), SCREEN_IDS.BREAKTHROUGH_MENU);
  if (mettleSoloMode === 'FFA') return openRooms('FFA', { draft: currentMettleDraft(), returnTo: SCREEN_IDS.BREAKTHROUGH_MENU });
  return runMenuAction(menuController.breakthrough(nameInput.value, {
    team: menuController.breakthroughTeam(),
    botSkill: menuController.breakthroughSkill(),
    teamSize: menuController.breakthroughSize(),
    worldId: menuController.breakthroughArena(),
  }), SCREEN_IDS.BREAKTHROUGH_MENU);
}
$('#breakthrough-play-bots')?.addEventListener('click', () => mettleActivation.run());
$('#mettle-renown-rehearse').addEventListener('click', () => runMenuAction(
  menuController.renownTrials(nameInput.value, { worldId: menuController.renownArena(), rehearsal: true }), SCREEN_IDS.BREAKTHROUGH_MENU));
$('#breakthrough-create-private')?.addEventListener('click', () => {
  const draft = currentMettleDraft();
  openPrivateWithDraft(draft.mode, draft, SCREEN_IDS.BREAKTHROUGH_MENU);
});
// The duel the tutorial ends on (IgnoranceDuel.mjs), and FIGHT AGAIN after it: against whoever has come in his place.
let ignorantDuel = false;
function startIgnoranceDuel({ again = false } = {}) {
  const { botSkill, name, again: next } = IGNORANCE;
  if (!runMenuAction(menuController.botDuel(nameInput.value, { botSkill, rivalName: again ? next : name }), SCREEN_IDS.SOLO_MENU)) return false;
  ignorantDuel = true;
  if (!again) {
    new IgnoranceDuel(socket.local, {
      onStaged: (me) => { if (runtime) { runtime.input.yaw = me.yaw; runtime.input.pitch = 0; } },
      onNudge: (key) => tutorialAside.say(key),
      onQuiet: () => tutorialAside.stop(),
    });
    tutorialAside.warm(NUDGES).catch(() => {});
  }
  ensureRuntime();
  runtime.requestPointerLock();
  return true;
}
function startBotDuel() {
  ignorantDuel = false;
  if (!runMenuAction(menuController.botDuel(nameInput.value), SCREEN_IDS.SOLO_MENU)) return false;
  ensureRuntime();
  runtime.requestPointerLock();
  return true;
}
$('#create-room').addEventListener('click',()=>privateActivation.run());
$('#private-create-right').addEventListener('click',()=>privateActivation.run());
$('#join-room').addEventListener('click', () => runMenuAction(menuController.joinPrivate(roomInput.value, nameInput.value), SCREEN_IDS.PRIVATE_MENU));
roomInput.addEventListener('keydown', event => { if (event.key === 'Enter') $('#join-room').click(); });
roomInput.addEventListener('input', () => { roomInput.value = roomInput.value.toUpperCase().replace(/[^A-Z2-9]/g, '').slice(0, 5); });

copyLinkButton.addEventListener('click', async () => {
  if (latestLobby?.mode === 'BOT_DUEL') {
    ensureRuntime();
    runtime.requestPointerLock();
    return;
  }
  await copyText(inviteUrl(socket.roomCode, { server: gameServerUrl() }), 'Copy invite link');
  copyLinkButton.dataset.flash = '1';
  copyLinkButton.textContent = 'INVITE LINK COPIED';
  setTimeout(() => { delete copyLinkButton.dataset.flash; renderLobby(); }, 1200);
});
$('#copy-code').addEventListener('click', () => copyText(socket.roomCode || '', 'Copy room code'));

async function copyText(text, title) {
  try { await navigator.clipboard.writeText(text); }
  catch { window.prompt(title, text); }
}
// UI focus is an explicit Practice-only input barrier, not an ejection or
// a player reset. The host knows this BEFORE pointer lock emits key releases.
// A mobile pointerup may open the Practice drawer before the browser sends
// its synthesized click. Ignore that ONE opening click inside the newly
// inserted panel, or it can hit RESET/REPOSITION beneath the original thumb
// and administratively relocate a still-mounted pilot.
let practiceOpeningClickGuardUntil=0;
practiceOverlay.addEventListener('click',(event)=>{
  if(event.isTrusted&&performance.now()<practiceOpeningClickGuardUntil){
    event.preventDefault();event.stopImmediatePropagation();
  }
},true);
function protectPracticeOpeningClick(){
  practiceOpeningClickGuardUntil=performance.now()+280;
}
function protectPracticeMount(open){
  if(latestSnapshot?.roomState==='PLAYING'&&latestSnapshot?.mode==='PRACTICE')
    socket.send({type:'practiceUiFocus',open:Boolean(open)});
}
function openPracticeDrawer() {
  if (latestSnapshot?.roomState !== 'PLAYING' || !practiceVisibleWanted) return;
  if (paused) closePause({ resumeArena: false });
  practiceDrawerOpen = true;
  protectPracticeOpeningClick();
  protectPracticeMount(true);
  runtime?.releasePointer();
  if (practiceOverlay.parentNode !== practiceHome) {
    practiceHome.insertBefore(practiceOverlay, practiceHomeNext);
  }
  expandPracticeTools();
  practiceOverlay.classList.add('drawer-open');
  setPracticeVisible(practiceVisibleWanted);
  $('#practice-drawer-close')?.focus();
}

function closePracticeDrawer({ resumeArena = true } = {}) {
  practiceDrawerOpen = false;
  protectPracticeMount(false);
  practiceOverlay.classList.remove('drawer-open');
  setPracticeVisible(practiceVisibleWanted);
  if (resumeArena) runtime?.requestPointerLock();
}

function togglePracticeDrawer() {
  if (practiceDrawerOpen) {
    closePracticeDrawer();
  } else {
    openPracticeDrawer();
  }
}

// A match against bots, in this browser alone, really stops while the arena menu is open: its clock, its blows and
// bolts, its cooldowns and its sounds. A room on the server never does (GameLink.canPause). The sound comes back while
// the Settings are open over the menu, so a volume can be set by ear.
function syncSoloPause() {
  const wanted = (paused || Boolean(runtime?.touchLayoutEditor?.active)) && latestSnapshot?.roomState === 'PLAYING';
  socket.setSoloPaused(wanted);
  const stopped = socket.soloPaused;
  sound.hold(stopped && !settingsPanel.isOpen);
  $('#pause-heading').textContent = stopped ? 'PAUSED' : 'ARENA MENU';
  $('#pause-copy').textContent = stopped ? 'The match waits for you.'
    : 'The match continues while this menu is open.';
}
// (put away behind another tab or window, a match against bots waits for you)
document.addEventListener('visibilitychange', () => { if (document.hidden && socket.canPause) openPause(); });

function openPause(section = 'main') {
  if(runtime?.touchLayoutEditor?.active)return; // editing is a modal control state
  if (latestSnapshot?.roomState !== 'PLAYING' || paused) return;
  if (practiceDrawerOpen) closePracticeDrawer({ resumeArena: false });
  paused = true;
  syncSoloPause();
  practiceDirect = false;
  protectPracticeMount(true);
  runtime?.releasePointer();
  if (section === 'practice' && practiceVisibleWanted) {
    protectPracticeOpeningClick();
    pausePracticeMount.append(practiceOverlay);
    expandPracticeTools();
    pauseSection = 'practice';
  } else {
    pauseSection = 'main';
  }
  pauseMenu.setAttribute('aria-label', pauseSection === 'practice' ? 'Practice tools' : 'Arena menu');
  $('#pause-practice-back').textContent = '← BACK TO ARENA MENU';
  syncPauseSections();
  setPracticeVisible(practiceVisibleWanted);
  pauseMenu.inert = false;
  pauseMenu.classList.remove('hidden');
  (pauseSection === 'practice' ? $('#pause-practice-back') : $('#resume-game')).focus();
}
function closePause({ resumeArena = true } = {}) {
  paused = false;
  syncSoloPause();
  protectPracticeMount(false);
  practiceDirect = false;
  pauseSection = 'main';
  pauseMenu.setAttribute('aria-label', 'Arena menu');
  syncPauseSections();
  if (practiceOverlay.parentNode !== practiceHome) {
    practiceHome.insertBefore(practiceOverlay, practiceHomeNext);
  }
  pauseMenu.classList.add('hidden');
  pauseMenu.inert = true;
  setPracticeVisible(practiceVisibleWanted);
  if (resumeArena) runtime?.requestPointerLock();
}
function expandPracticeTools() {
  // A minimized Inspection panel must not make the direct shortcut appear empty.
  const content = $('#practice-panel-content');
  const toggle = $('#practice-panel-toggle');
  content?.classList.remove('hidden');
  if (toggle) {
    toggle.textContent = '− MINIMIZE';
    toggle.setAttribute('aria-expanded', 'true');
  }
}
$('#resume-game').addEventListener('click', () => closePause());
pausePracticeButton.addEventListener('click', () => {
  expandPracticeTools();
  pausePracticeMount.append(practiceOverlay);
  showPauseSection('practice');
  $('#pause-practice-back').focus();
});
$('#pause-practice-back').addEventListener('click', () => {
  if (practiceOverlay.parentNode !== practiceHome) {
    practiceHome.insertBefore(practiceOverlay, practiceHomeNext);
  }
  showPauseSection('main');
  pausePracticeButton.focus();
});
$('#practice-drawer-close')?.addEventListener('click', () => closePracticeDrawer());
$('#pause-edit-controls')?.addEventListener('click', () => {
  closePause({ resumeArena: false });
  runtime?.editTouchLayout(null,{resumeArena:true});
});
$('#pause-leave').addEventListener('click', () => returnToMenu());
$('#lobby-leave').addEventListener('click', () => returnToMenu());
// the ready check: each Spellblade says they are ready (press again to take it back)
startMatchButton.addEventListener('click', () => socket.ready(!startMatchButton.classList.contains('pressed')));
$('#switch-team')?.addEventListener('click', () => socket.switchTeam());
// --- settings: every change reaches what it belongs to, at once ---
function applySettings() {
  setCommandArtQuality(settings.get('display.quality'));
  sound.setLevels(soundLevels(settings));
  if (sound.levels.muted || sound.levels.effects === 0 || sound.levels.master === 0) {
    armoryFeedback.cancel();
    menuScene?.showSpell(settings.get('loadout.spell'));
  }
  const view = viewOptions(settings);
  menuScene?.setPixelRatioCap(view.pixelRatioCap);
  menuScene?.setParticleDensity(view.particles);
  menuScene?.setSubtitles(view.subtitles);
  endCaption.setEnabled(view.subtitles);
  menuScene?.setTourAllowed(tourAllowed());
  if (router.current === SCREEN_IDS.MAIN_MENU) menuScene?.setTouring(true);
  noteYard();
  runtime?.configure({ view, input: inputOptions(settings) });
  screenTurn?.configure(turnOptions(settings));
  renderSoundToggles();
}
// a Skill chosen outside the Armory (the round's machine picker, or swapped from the seat) is the loadout's choice
const SIEGE_SKILL_SETTING = Object.freeze({ biBye: 'loadout.bibyeSkill', soFist: 'loadout.soFistSkill', fightFlight: 'loadout.fightFlightSkill', dragOon: 'loadout.dragOonSkill', medescision: 'loadout.medescisionSkill' });
function keepSiegeSkill(slot, skill) { const key = SIEGE_SKILL_SETTING[slot]; if (key && settings.get(key) !== skill) settings.set(key, skill); }
hud.siegeSkillSelections = () => siegeSelections();
hud.onSiegeSkillPicked = (slot, skill) => keepSiegeSkill(slot, skill);
const siegeSelections=()=>({biBye:settings.get('loadout.bibyeSkill'),soFist:settings.get('loadout.soFistSkill'),fightFlight:settings.get('loadout.fightFlightSkill'),dragOon:settings.get('loadout.dragOonSkill'),medescision:settings.get('loadout.medescisionSkill'),medescisionInfusions:settings.get('loadout.medescisionInfusions')});
const transmitLoadout=()=>socket.loadout(settings.get('loadout.spell'),settings.get('loadout.ultimate'),
  settings.get('loadout.preparedSpells'),siegeSelections(),settings.get('loadout.technique'),settings.get('loadout.ballet'));
// Seed the solo host from the same validated settings the Armory displays, including after reload.
transmitLoadout();
const settingsPanel = new SettingsPanel({
  root: $('#settings'),
  store: settings,
  registry,
  device: () => (touchUi ? 'touch' : 'desktop'),
  onOpen: () => syncSoloPause(),
  onClose: () => syncSoloPause(),
  onOpenTouchEditor: () => {
    // Settings sometimes opens FROM the Arena Menu. Clear its actual pause
    // state, not just the visible sheet, before previewing real controls.
    settingsPanel.close();
    const resumeArena=Boolean(latestSnapshot?.roomState==='PLAYING');
    if(paused)closePause({resumeArena:false});
    ensureRuntime();runtime?.editTouchLayout(null,{resumeArena});
  },
});
settings.onChange((change) => {
  applySettings();
  if (change.id === 'loadout.ultimate') {
    armoryFeedback.cancel();
    if (router.current === SCREEN_IDS.ARMORY && renown?.section === 'kit') menuScene?.showSpell(settings.get('loadout.spell'));
    transmitLoadout();
    renderArmory();
  }
  if (change.id === 'loadout.spell') {
    armoryFeedback.cancel();
    const prepared = normalizePreparedSpells(change.value, settings.get('loadout.preparedSpells'));
    if (JSON.stringify(prepared) !== JSON.stringify(settings.get('loadout.preparedSpells'))) settings.set('loadout.preparedSpells', prepared);
    transmitLoadout();
    renderArmory();
    if (router.current === SCREEN_IDS.ARMORY || menuScene?.visible) menuScene?.showSpell(change.value);
  }
  if(change.id==='loadout.technique'||change.id==='loadout.ballet'){transmitLoadout();renderArmory();}
  if (change.id === 'loadout.preparedSpells') {
    transmitLoadout();
    renderArmory();
  }
  if (change.id === 'loadout.bibyeSkill' || change.id === 'loadout.soFistSkill' || change.id === 'loadout.fightFlightSkill' || change.id === 'loadout.dragOonSkill' || change.id === 'loadout.medescisionSkill' || change.id === 'loadout.medescisionInfusions') { transmitLoadout(); renderArmory(); }
  if (change.id === 'audio.soundtrack') {
    syncSoundscape();
  }
  // choosing to lie sideways (a tap, so motion access can be asked for): say which way to turn the phone
  if (change.id === 'display.orientation' && change.value === 'sideways') {
    screenTurn?.listenToMotion();
    showTurnToast();
  }
});
for (const button of document.querySelectorAll('[data-open-settings]')) {
  button.addEventListener('click', () => settingsPanel.open(button.dataset.openSettings || undefined));
}
// the credits and the voice library, from a quiet button in the settings' footer (over the settings; Done returns)
const creditsPanel = new CreditsPanel({ root: $('#credits'), voice });
// (the menu's music and the Spellblade's lines wait while a film plays on the sheet, and go on when it is folded away)
heraldPanel = new HeraldPanel({ root: $('#herald'), openers: [...document.querySelectorAll('[data-open-herald]')], onFilm: (playing) => sound.hold(playing) });
// (answered at the document: a tap anywhere on the button, whatever the settings panel has redrawn round it)
document.addEventListener('click', (event) => {
  if (event.target.closest?.('[data-open-credits]')) creditsPanel.open();
});

renown = new RenownController({ socket, scene: () => menuScene, spell: () => settings.get('loadout.spell') });
const challenges = new ChallengesController({ link: socket, getProfile: () => renown.profile, root: $('#armory-challenges'), rewardRoot: $('#challenges-reward') });
$('#end-armory').addEventListener('click', () => {
  const showArmory = () => {
    runtime?.setPlaying(false);
    latestSnapshot = null;
    latestLobby = null;
    currentRoomState = null;
    renderArmory();
    route(SCREEN_IDS.ARMORY);
  };
  if (socket.playingLocally || socket.status !== 'online') {
    socket.leaveRoom();
    showArmory();
  } else {
    const unsubscribe = socket.on('left', () => { unsubscribe(); showArmory(); });
    socket.leaveRoom();
  }
});

// --- the Armory: The Spellblade's Kit, Masterstrokes, Siege Workshop and Heraldic Chamber ---
let armoryLocation = loadArmoryLocation();

// One icon to each thing he carries, and its own colour (data-kit-icon: menu.css), the same on the plaque at the left, in
// the list and at the head of its details.
const kitMark = (icon) => `<span class="spell-mark" data-kit-icon="${icon}" aria-hidden="true">${iconSvg(icon)}</span>`;
function setKitIcon(host, icon) {
  if (host.dataset.kitIcon === icon) return;
  host.dataset.kitIcon = icon;
  host.innerHTML = iconSvg(icon);
}

function updatePlaques() {
  const currentSpellId = settings.get('loadout.spell');
  const currentUltId = settings.get('loadout.ultimate');
  const currentClothId = renown?.profile?.equipped ?? settings.get('cosmetics.cloth') ?? 'crimson';
  const cloth = CLOTH[currentClothId] || CLOTH.crimson;
  const view = armoryView(currentSpellId, currentUltId, settings.get('loadout.technique'), settings.get('loadout.ballet'));

  const equippedSpell = view.spells.find((s) => s.id === currentSpellId) || view.spells[0];
  const equippedUlt = view.ultimates.find((u) => u.id === currentUltId) || view.ultimates[0];

  const technique=SWORD_TECHNIQUES.find(t=>t.id===settings.get('loadout.technique'));
  const techGlyph=iconSvg(technique?.icon??'attack');
  const spellGlyph=iconSvg(currentSpellId);
  const shortcutTech=$('#armory-technique-glyph'),shortcutSpell=$('#armory-spell-glyph');
  if(shortcutTech){shortcutTech.innerHTML=techGlyph;shortcutTech.title=technique?.name??'Sword';}
  if(shortcutSpell){shortcutSpell.innerHTML=spellGlyph;shortcutSpell.title=equippedSpell.name;shortcutSpell.dataset.spell=currentSpellId;}
  const techIcon = $('#plaque-icon-technique');
  if (techIcon) setKitIcon(techIcon, technique?.icon ?? 'attack');
  const techName = $('#plaque-name-technique');
  if (techName) techName.textContent = technique?.name??'None equipped';

  const sorceryIcon = $('#plaque-icon-sorcery');
  if (sorceryIcon) setKitIcon(sorceryIcon, equippedSpell.icon);
  const sorceryName = $('#plaque-name-sorcery');
  if (sorceryName) sorceryName.textContent = SPELLS[currentSpellId]?.label || equippedSpell.name;

  const masterstrokeIcon = $('#plaque-icon-masterstroke');
  if (masterstrokeIcon) setKitIcon(masterstrokeIcon, equippedUlt.icon);
  const masterstrokeName = $('#plaque-name-masterstroke');
  if (masterstrokeName) masterstrokeName.textContent = (ULTIMATES[currentUltId]?.label || equippedUlt.name) + (currentUltId === 'vortex' ? ` · ${danceNow().label}` : '');

  const heraldryIcon = $('#plaque-icon-heraldry');
  if (heraldryIcon) { setKitIcon(heraldryIcon, 'heraldry'); heraldryIcon.style.color = `color-mix(in srgb, ${cloth.color} 62%, #f6ecd2)`; }
  const heraldryName = $('#plaque-name-heraldry');
  if (heraldryName) heraldryName.textContent = cloth.name;

  const summary = `Equipped: ${view.blade.name} · ${SPELLS[currentSpellId]?.label || equippedSpell.name} · ${ULTIMATES[currentUltId]?.label || equippedUlt.name} · ${cloth.name}`;
  const summaryEl = $('#armory-status-summary');
  if (summaryEl) summaryEl.textContent = summary;

  // Semantic/backward-compatible elements
  const equippedEl = $('#armory-equipped');
  if (equippedEl) equippedEl.textContent = `${SPELLS[currentSpellId]?.label || equippedSpell.name} · ${ULTIMATES[currentUltId]?.short ?? 'Sunder'}`;
  const bladeNameEl = $('#armory-blade-name');
  if (bladeNameEl) bladeNameEl.textContent = view.blade.name;
  const bladeFactsEl = $('#armory-blade-facts');
  if (bladeFactsEl) bladeFactsEl.textContent = view.blade.facts;
}

let lastEquippedCategory = null;
let lastEquippedItemId = null;
// The selection is placed at the bottom of the *visible banner window*, not the
// end of a possibly much longer equipment list. Preserve the remaining order.
const bannerReorderSlots = new Map();
function bannerOrdered(items, category, key) {
  const order = bannerReorderSlots.get(category);
  if (!order) return items;
  // Preserve the actual displayed order across synchronous settings redraws.
  // Sorting an equipped item to the end on EVERY redraw is what used to send
  // distant choices (e.g. Fireball) down through the entire banner.
  const positions = new Map(order.map((id, index) => [id, index]));
  return items.map((item, originalIndex) => ({item, originalIndex}))
    .sort((a, b) => (positions.get(key(a.item)) ?? (order.length + a.originalIndex))
      - (positions.get(key(b.item)) ?? (order.length + b.originalIndex)))
    .map(entry => entry.item);
}

// the Blister Ballet's element: fire with any spell; frost and gale each need theirs in hand, and choosing one takes it up
const danceNow = () => BALLET_DANCES.find((d) => d.element === balletElement(settings.get('loadout.spell'), settings.get('loadout.ballet')));
function danceRow() {
  const now = danceNow(), spell = SPELLS[settings.get('loadout.spell')]?.label ?? '';
  return `<div class="ballet-dances" role="radiogroup" aria-label="The Ballet's element">${BALLET_DANCES.map((d) => `<button type="button" role="radio" aria-checked="${d === now}" class="ballet-dance${d === now ? ' chosen' : ''}" data-dance="${d.element}" title="${d.word}">${kitMark(d.icon)}<b>${d.label}</b></button>`).join('')}<small>${now.word}. Your spell: ${escapeHtml(spell)}. Fire goes with any spell; Frost takes up Frostfire, and Gale takes up Gale Garner.</small></div>`;
}
function chooseDance(element) {
  const dance = BALLET_DANCES.find((d) => d.element === element);
  if (!dance) return;
  if (danceNow() !== dance) {
    settings.set('loadout.ballet', element === 'fire' ? 'fire' : 'spell');
    if (danceNow() !== dance) settings.set('loadout.spell', dance.spell);
  }
  playArmorySound(sound, dance.spell);
  menuScene?.previewArmory('vortex');
  renderArmory();
  document.querySelector(`.ballet-dance[data-dance="${element}"]`)?.focus({ preventScroll: true });
}

// Spells & Chivalry's three spells, chosen on the spot under its card: every spell there is, the carried ones wearing
// their keys. (The slots themselves, one by one, are in its details.)
let lastCarried = null;
function carriedRow() {
  const choices = preparedChoices(settings.get('loadout.spell'), settings.get('loadout.preparedSpells'));
  return `<div class="carried-spells" role="group" aria-label="Spells carried into Spells and Chivalry"><small>Choose the three spells you carry. ★ is your equipped spell and always comes along.</small>${choices.map((c) => (
    `<button type="button" class="carried-spell${c.key ? ' chosen' : ''}" data-carry="${c.id}" aria-pressed="${Boolean(c.key)}" title="${escapeHtml(c.name)}">${c.key ? `<kbd>${c.starting ? '★ ' : ''}${c.key}</kbd>` : ''}${kitMark(c.id)}<b>${escapeHtml(c.name)}</b></button>`)).join('')}</div>`;
}
function carrySpell(id) {
  const starting = settings.get('loadout.spell'), ids = settings.get('loadout.preparedSpells');
  if (preparedChoices(starting, ids).find((c) => c.id === id)?.key) return;
  const slot = preparedSwap(starting, ids, lastCarried);
  lastCarried = id;
  playArmorySound(sound, id);
  settings.set('loadout.preparedSpells', replacePreparedSpell(starting, ids, slot, id));
  document.querySelector(`[data-carry="${id}"]`)?.focus({ preventScroll: true });
}

// Separate sibling buttons: touching Info never selects or previews the equipment.
function compactEquipmentRow(card, id, category, name) {
  return `<div class="equipment-row">${card}<button class="equipment-info" type="button" data-equipment-info="${id}" data-info-category="${category}" aria-label="Details: ${escapeHtml(name)}" title="Equipment details">i</button></div>`;
}
function renderInspectorLists() {
  const currentSpell = settings.get('loadout.spell');
  const currentUlt = settings.get('loadout.ultimate');

  const techContainer = $('#armory-techniques');
  if (techContainer) {
    const chosen=settings.get('loadout.technique');
    const unequipped = SWORD_TECHNIQUES.filter((t) => t.id !== chosen);
    const equipped = SWORD_TECHNIQUES.filter((t) => t.id === chosen);
    const sortedTechs = [...unequipped, ...equipped];

    techContainer.innerHTML = sortedTechs.map((tech) => {
      const isEquipped = tech.id === chosen;
      const isSelected = tech.id === armoryLocation.highlightedItem && armoryLocation.category === 'technique';
      const unavailable=Boolean(tech.disabled);
      const isJustEquipped = isEquipped && lastEquippedCategory === 'technique' && lastEquippedItemId === tech.id;
      return compactEquipmentRow(`<button type="button" class="spell-card${isSelected ? ' selected' : ''}${isEquipped ? ' equipped' : ''}${isJustEquipped ? ' just-equipped' : ''}${unavailable ? ' disabled' : ''}" role="radio" aria-checked="${isEquipped}" data-technique="${tech.id}" ${unavailable ? 'aria-disabled="true"' : ''}>
        ${kitMark(tech.icon)}<span class="spell-name">${escapeHtml(tech.name)}</span>${isEquipped ? '<i>EQUIPPED</i>' : (unavailable ? '<i>UNAVAILABLE</i>' : '')}
        <small>${escapeHtml(ARMORY_SUMMARIES[tech.id] ?? tech.line)}</small></button>`,tech.id,'technique',tech.name);
    }).join('');
  }

  const spellsContainer = $('#armory-spells');
  if (spellsContainer) {
    const view = armoryView(currentSpell, currentUlt, settings.get('loadout.technique'), settings.get('loadout.ballet'));
    const unequipped = view.spells.filter((s) => !s.equipped);
    const equipped = view.spells.find((s) => s.equipped);
    const sortedSpells = bannerOrdered(equipped ? [...unequipped, equipped] : view.spells, 'sorcery', item => item.id);

    spellsContainer.innerHTML = sortedSpells.map((spell) => {
      const isSelected = spell.id === armoryLocation.highlightedItem && armoryLocation.category === 'sorcery';
      const isJustEquipped = spell.equipped && lastEquippedCategory === 'sorcery' && lastEquippedItemId === spell.id;
      return compactEquipmentRow(`<button type="button" class="spell-card${isSelected ? ' selected' : ''}${spell.equipped ? ' equipped' : ''}${isJustEquipped ? ' just-equipped' : ''}" role="radio" aria-checked="${spell.equipped}" data-spell="${spell.id}">
        ${kitMark(spell.icon)}<span class="spell-name">${escapeHtml(spell.name)}</span>${spell.equipped ? '<i>EQUIPPED</i>' : ''}
        <small>${escapeHtml(ARMORY_SUMMARIES[spell.id] ?? spell.line)}</small></button>`,spell.id,'sorcery',spell.name);
    }).join('');
  }

  const ultimatesContainer = $('#armory-ultimates');
  if (ultimatesContainer) {
    const view = armoryView(currentSpell, currentUlt, settings.get('loadout.technique'), settings.get('loadout.ballet'));
    const unequipped = view.ultimates.filter((u) => !u.equipped);
    const equipped = view.ultimates.find((u) => u.equipped);
    const sortedUlts = bannerOrdered(equipped ? [...unequipped, equipped] : view.ultimates, 'masterstroke', item => item.id);

    ultimatesContainer.innerHTML = sortedUlts.map((u) => {
      const isSelected = u.id === armoryLocation.highlightedItem && armoryLocation.category === 'masterstroke';
      const isJustEquipped = u.equipped && lastEquippedCategory === 'masterstroke' && lastEquippedItemId === u.id;
      return compactEquipmentRow(`<button type="button" class="spell-card ultimate-card${isSelected ? ' selected' : ''}${u.equipped ? ' equipped' : ''}${isJustEquipped ? ' just-equipped' : ''}" role="radio" aria-checked="${u.equipped}" data-ultimate="${u.id}">
        ${kitMark(u.icon)}<span class="spell-name">${escapeHtml(u.name)}</span>${u.equipped ? '<i>EQUIPPED</i>' : ''}
        <small>${escapeHtml(ARMORY_SUMMARIES[u.id] ?? u.line)}</small></button>`,u.id,'masterstroke',u.name) + (u.id === 'vortex' && u.equipped ? danceRow() : u.id === 'chivalry' && u.equipped ? carriedRow() : '');
    }).join('');
  }
}

function updateInspectorDetailCard() {
  const cat = armoryLocation.category;
  const id = armoryLocation.highlightedItem;
  const equipBtn = $('#armory-equip-btn');
  const preparedRoot = $('#armory-prepared');
  const view = armoryView(settings.get('loadout.spell'), settings.get('loadout.ultimate'), settings.get('loadout.technique'), settings.get('loadout.ballet'));

  if (cat === 'technique') {
    const tech = SWORD_TECHNIQUES.find((t) => t.id === id) || SWORD_TECHNIQUES[0];
    const factsText = typeof tech.facts === 'function' ? tech.facts(GAME) : tech.facts;
    setKitIcon($('#inspector-card-mark'), tech.icon);
    $('#inspector-card-name').textContent = tech.name;
    $('#inspector-card-desc').textContent = tech.line;
    $('#inspector-card-facts').textContent = factsText;
    $('#inspector-card-lore').textContent = tech.lore;
    if (tech.disabled) {
      $('#inspector-card-status').textContent = 'UNAVAILABLE';
      if (equipBtn) {
        equipBtn.disabled = true;
        equipBtn.textContent = 'UNAVAILABLE';
      }
    } else {
      const selected=settings.get('loadout.technique')===tech.id;
      $('#inspector-card-status').textContent = selected?'EQUIPPED':'AVAILABLE';
      if (equipBtn) {
        equipBtn.disabled=selected;
        equipBtn.textContent=selected?'EQUIPPED':'EQUIP';
      }
    }
    if (preparedRoot) preparedRoot.classList.add('hidden');
  } else if (cat === 'sorcery') {
    const spell = view.spells.find((s) => s.id === id) || view.spells[0];
    const isEquipped = settings.get('loadout.spell') === spell.id;
    setKitIcon($('#inspector-card-mark'), spell.icon);
    $('#inspector-card-name').textContent = spell.name;
    $('#inspector-card-desc').textContent = spell.line;
    $('#inspector-card-facts').textContent = spell.facts;
    $('#inspector-card-lore').textContent = spell.lore || '';
    $('#inspector-card-status').textContent = isEquipped ? 'EQUIPPED' : 'AVAILABLE';
    if (equipBtn) {
      equipBtn.disabled = isEquipped;
      equipBtn.textContent = isEquipped ? 'EQUIPPED' : 'EQUIP';
    }
    if (preparedRoot) preparedRoot.classList.add('hidden');
  } else if (cat === 'masterstroke') {
    const ult = view.ultimates.find((u) => u.id === id) || view.ultimates[0];
    const isEquipped = settings.get('loadout.ultimate') === ult.id;
    setKitIcon($('#inspector-card-mark'), ult.icon);
    $('#inspector-card-name').textContent = ult.name;
    $('#inspector-card-desc').textContent = ult.line;
    $('#inspector-card-facts').textContent = ult.facts;
    $('#inspector-card-lore').textContent = ult.lore || '';
    $('#inspector-card-status').textContent = isEquipped ? 'EQUIPPED' : 'AVAILABLE';
    if (equipBtn) {
      equipBtn.disabled = isEquipped;
      equipBtn.textContent = isEquipped ? 'EQUIPPED' : 'EQUIP';
    }
    if (ult.id === 'chivalry') {
      renderPreparedArmory();
      if (preparedRoot) preparedRoot.classList.remove('hidden');
    } else {
      if (preparedRoot) preparedRoot.classList.add('hidden');
    }
  }
}

// Capture visual card coordinates before re-render. FLIP animates real DOM position
// changes; never move the scroll container instantaneously in the middle of the move.
function animateCardReorder(category, selectedItemId) {
  const listId = category === 'masterstroke' ? '#armory-ultimates'
    : category === 'technique' ? '#armory-techniques' : '#armory-spells';
  const container = document.querySelector(listId);
  const scrollEl = document.querySelector('#armory-inspector .inspector-scroll');
  if (!container || !scrollEl) return null;
  const keyOf = card => card.dataset.spell || card.dataset.ultimate || card.dataset.technique;
  const before = new Map([...container.querySelectorAll('.spell-card')]
    .map(card => [keyOf(card), card.getBoundingClientRect()]));
  const priorScroll = scrollEl.scrollTop;
  const scrollWindow = scrollEl.getBoundingClientRect();
  const cardsBefore = [...container.querySelectorAll('.spell-card')];
  const visibleCards = cardsBefore.filter(card => {
    const bounds = card.getBoundingClientRect();
    return bounds.top >= scrollWindow.top + 2
      && bounds.bottom <= scrollWindow.bottom - 2;
  });
  // Reserve the bottommost FULLY visible card's slot for the selection.
  // Partially clipped cards must not be the anchor or the destination will
  // itself fall off the banner when selecting a distant item.
  const bottomCard = visibleCards.at(-1) ?? cardsBefore.filter(card => {
    const bounds=card.getBoundingClientRect();
    return bounds.top < scrollWindow.bottom && bounds.bottom > scrollWindow.top;
  }).at(-1);
  if (bottomCard && category !== 'technique') {
    const order = cardsBefore.map(keyOf);
    const from = order.indexOf(selectedItemId);
    const to = order.indexOf(keyOf(bottomCard));
    if (from !== -1 && to !== -1) {
      order.splice(from, 1);
      order.splice(to, 0, selectedItemId);
      bannerReorderSlots.set(category, order);
    }
  }
  // Native CSS scroll anchoring can override an explicit scrollTop assignment
  // when elements above the visible range are rebuilt. Inspection is governed
  // by the user's position, not by browser heuristics about focused nodes.
  scrollEl.style.overflowAnchor = 'none';
  const wasFocused = container.contains(document.activeElement);
  const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
  return () => {
    // DOM replacement can invoke scroll anchoring. The player's position in the
    // list is authoritative, not the browser's choice of a replacement anchor.
    scrollEl.scrollTop = priorScroll;
    const cards = [...container.querySelectorAll('.spell-card')];
    const target = cards.find(card => keyOf(card) === selectedItemId);
    if (!target) return;
    if (!reduced) {
      for (const card of cards) {
        const previous = before.get(keyOf(card));
        if (!previous) continue;
        const current = card.getBoundingClientRect();
        const deltaY = previous.top - current.top;
        if (Math.abs(deltaY) < 0.5) continue;
        const selected = card === target;
        card.getAnimations().forEach(animation => animation.cancel());
        card.animate([
          { transform: `translateY(${deltaY}px)` },
          { transform: 'translateY(0)' },
        ], {
          duration: selected ? 460 : 400,
          easing: 'cubic-bezier(.2,.74,.25,1)',
        });
      }
    }
    // No automatic scroll. The clicked card moves within the visible
    // banner window; the player scrolls separately to see its details.
    if (wasFocused) target.focus({ preventScroll: true });
  };
}

function scrollToEquippedItem(category, { smooth = false } = {}) {
  const inspector = $('#armory-inspector');
  if (!inspector || inspector.classList.contains('closed')) return;
  const scrollEl = inspector.querySelector('.inspector-scroll');
  if (!scrollEl) return;

  let wrapperId = '#inspector-list-sorcery';
  if (category === 'masterstroke') wrapperId = '#inspector-list-masterstroke';
  else if (category === 'technique') wrapperId = '#inspector-list-technique';

  const listEl = inspector.querySelector(wrapperId);
  if (!listEl) return;

  const card = listEl.querySelector('.spell-card.equipped');
  if (!card) return;
  const scrollRect = scrollEl.getBoundingClientRect();
  const cardRect = card.getBoundingClientRect();
  const target = Math.max(0, Math.min(scrollEl.scrollHeight - scrollEl.clientHeight,
    scrollEl.scrollTop + cardRect.bottom - scrollRect.bottom + 18));
  scrollEl.scrollTo({ top: target, behavior: smooth ? 'smooth' : 'instant' });
}

function equipInspectorItem(category, itemId, { animate = true } = {}) {
  if (!itemId) return;
  armoryLocation.category = category;
  armoryLocation.highlightedItem = itemId;
  saveArmoryLocation(armoryLocation);

  // Capture BEFORE settings.set: its synchronous onChange redraws every
  // equipment card, otherwise the animation never sees the original order.
  const playReorder = animate ? animateCardReorder(category, itemId) : null;

  if (category === 'sorcery') {
    const prevSpell = settings.get('loadout.spell');
    settings.set('loadout.spell', itemId);
    armoryFeedback.select(itemId, prevSpell, (id) => settings.set('loadout.spell', id));
  } else if (category === 'masterstroke') {
    const prevUlt = settings.get('loadout.ultimate');
    settings.set('loadout.ultimate', itemId);
    armoryFeedback.select(itemId, prevUlt, (id) => settings.set('loadout.ultimate', id));
  } else if (category === 'technique') {
    const tech = SWORD_TECHNIQUES.find((t) => t.id === itemId);
    if (!tech || tech.disabled) {
      renderInspectorLists();
      updateInspectorDetailCard();
      return;
    }
    const previous=settings.get('loadout.technique');
    settings.set('loadout.technique',itemId);
    armoryFeedback.select(itemId,previous,id=>settings.set('loadout.technique',id));
  }

  lastEquippedCategory = category;
  lastEquippedItemId = itemId;

  renderArmory();

  if (playReorder) {
    playReorder();
  } else {
    scrollToEquippedItem(category, { smooth: false });
  }
}

function highlightInspectorItem(category, itemId) {
  armoryLocation.category = category;
  armoryLocation.highlightedItem = itemId;
  saveArmoryLocation(armoryLocation);
  renderInspectorLists();
  updateInspectorDetailCard();
}

let inspectorDetailReturn = null;
function setInspectorDetail(open) {
  const inspector = $('#armory-inspector');
  const scroll = inspector.querySelector('.inspector-scroll');
  inspector.classList.toggle('show-equipment-detail',open);
  if(open)scroll.scrollTop=0;
}
function closeEquipmentDetails() {
  const target=inspectorDetailReturn;
  inspectorDetailReturn=null;
  setInspectorDetail(false);
  if(target){
    $('#armory-inspector .inspector-scroll').scrollTop=target.scroll;
    document.querySelector(`[data-equipment-info="${target.id}"]`)?.focus({preventScroll:true});
  }
}
$('#armory-inspector').addEventListener('click',event=>{
  const info=event.target.closest('[data-equipment-info]');
  if(!info)return;
  inspectorDetailReturn={id:info.dataset.equipmentInfo,scroll:$('#armory-inspector .inspector-scroll').scrollTop};
  highlightInspectorItem(info.dataset.infoCategory,info.dataset.equipmentInfo);
  setInspectorDetail(true);
  $('#equipment-detail-back').focus({preventScroll:true});
});
$('#equipment-detail-back').addEventListener('click',closeEquipmentDetails);
function openInspector(category, itemId = null) {
  inspectorDetailReturn=null;
  setInspectorDetail(false);
  armoryLocation.inspectorOpen = true;
  armoryLocation.category = category;
  if (!itemId) {
    if (category === 'technique') itemId = settings.get('loadout.technique')||SWORD_TECHNIQUES[0].id;
    else if (category === 'sorcery') itemId = settings.get('loadout.spell') || 'fireball';
    else if (category === 'masterstroke') itemId = settings.get('loadout.ultimate') || 'sunder';
  }
  armoryLocation.highlightedItem = itemId;
  saveArmoryLocation(armoryLocation);

  const inspector = $('#armory-inspector');
  inspector.classList.remove('closed');
  inspector.inert = false;
  const wasOpen = $('#armory-kit').classList.contains('inspecting');
  $('#armory-kit').classList.add('inspecting');
  for (const button of document.querySelectorAll('[data-inspector-category]')) {
    button.setAttribute('aria-pressed', String(button.dataset.inspectorCategory === category));
  }

  const titles = {
    technique: { cat: 'TECHNIQUE', title: 'SWORD TECHNIQUES', sub: 'Equip a sword technique for battle. Your Decideyard longsword remains your weapon.' },
    sorcery: { cat: 'SORCERY', title: 'SPELL, WARD OR SHIELD', sub: 'The Spellblade ordinarily carries one of these into battle.' },
    masterstroke: { cat: 'MASTERSTROKE', title: 'CHOOSE MASTERSTROKE', sub: 'Fill your Prowess meter to use your chosen Masterstroke.' },
  };
  const t = titles[category] || titles.sorcery;
  $('#inspector-category').textContent = t.cat;
  $('#inspector-title').textContent = t.title;
  $('#inspector-subtitle').textContent = t.sub;

  $('#inspector-list-technique').classList.toggle('hidden', category !== 'technique');
  $('#inspector-list-sorcery').classList.toggle('hidden', category !== 'sorcery');
  $('#inspector-list-masterstroke').classList.toggle('hidden', category !== 'masterstroke');

  renderInspectorLists();
  updateInspectorDetailCard();
  $('#armory-inspector .inspector-scroll').scrollTop=0;
  // what is equipped is seen as the banner opens, however long the list: in its lowest visible place, where a choice
  // made from the banner is put as well. (Measured as it will stand once open, not while it is still unrolling.)
  const kit=$('#armory-kit'),opening=kit.style.transition;
  kit.style.transition='none';
  const equippedCard=document.querySelector('#inspector-list-'+category+' .spell-card.equipped');
  const equippedId=equippedCard?.dataset.spell??equippedCard?.dataset.ultimate;
  if(equippedId&&equippedCard.getBoundingClientRect().bottom>$('#armory-inspector .inspector-scroll').getBoundingClientRect().bottom){
    animateCardReorder(category,equippedId);
    renderInspectorLists();
  }
  if(!wasOpen){kit.classList.remove('inspecting');kit.getBoundingClientRect();}
  kit.style.transition=opening;
  kit.classList.add('inspecting');

  if (category === 'sorcery') {
    menuScene?.showSpell(itemId);
  }
}

function closeInspector() {
  inspectorDetailReturn=null;
  setInspectorDetail(false);
  armoryLocation.inspectorOpen = false;
  saveArmoryLocation(armoryLocation);
  const inspector = $('#armory-inspector');
  if (inspector.contains(document.activeElement)) $('#armory-slot-' + armoryLocation.category)?.focus({ preventScroll: true });
  $('#armory-kit').classList.remove('inspecting');
  for (const button of document.querySelectorAll('[data-inspector-category]')) button.setAttribute('aria-pressed', 'false');
  inspector.classList.add('closed');
  inspector.inert = true;
  menuScene?.showSpell(settings.get('loadout.spell'));
  const backBtn = $('#armory-back');
  if (backBtn && armoryLocation.region === 'kit') backBtn.textContent = '← MAIN MENU';
}

// the workshop demonstrates every machine's Skills but a prototype's
const siegeHasWorkshopDemo = (machineId) => !isExperimentalSiegeMachine(machineId);
function updateSiegePreviewUI(skillId, unavailableSkill=null) {
  const button=$('#siege-preview-stop');
  const hint=$('#siege-preview-hint');
  if(button)button.hidden=!skillId;
  if(hint) {
    if(unavailableSkill){hint.textContent='NO DEMONSTRATION FOR THIS ONE.';return;}
    const names={
      boltToTheOccasion:'BOLT TO THE OCCASION',
      coldHowTouching:'COLD, HOW TOUCHING',
      lookAroundAndFindOut:'LOOK AROUND AND FIND OUT',
      beatToThePunch:'BEAT TO THE PUNCH',
      hellpingHand:'HELLPING HAND',
      ramFingerFlick:'FINGER FLICK',
      longArmToTheJaw:'LONG ARM TO THE JAW',
      fireAwayRightHere:"FIRE AWAY? I'M RIGHT HERE",
      narrowToOne:'NARROW TO ONE',
      doNotStopMyAscension:'DO NOT STOP MY ASCENSION',
      dontTakeItOut:"DON'T TAKE IT OUT!",
      spearerOfBadNews:'SPEARER OF BAD NEWS',
      infucision:'INFUCISION',
      razeThePasture:'RAZE THE PASTURE',
      flightLikeHell:'FLIGHT LIKE HELL',
      campFire:'CAMP FIRE',
      brimmingWithPotential:'BRIMMING WITH POTENTIAL',
    };
    hint.textContent=skillId ? `DEMONSTRATING ${names[skillId]??'SKILL'} · TAP AGAIN TO REPLAY`
        :'SELECT A SKILL TO WATCH ITS WORKSHOP DEMONSTRATION.';
  }
}

// Where each machine's Skills stand in its list, as last arranged (the same upkeep as the Armory's equipment lists).
const siegeSkillOrder = new Map();
const siegeSkillsInOrder = (machineId, skills) => {
  const order = siegeSkillOrder.get(machineId);
  if (!order) return skills;
  const at = (skill) => { const i = order.indexOf(skill.id); return i < 0 ? order.length : i; };
  return [...skills].sort((a, b) => at(a) - at(b));
};

// The chosen Skill takes the place nearest the middle of what the player can see, and the others make room for it. The
// list itself is never scrolled: what they were looking at stays where it was (as in the Spellblade's Armory).
function prepareSiegeSkillReorder(machineId, skillId) {
  const list=$('#armory-siege-machines');
  const scroll=$('#armory-siege .siege-inspector-scroll');
  if(!list||!scroll)return () => {};
  const rows=[...list.querySelectorAll('.siege-equipment-row')];
  const idOf=row=>row.querySelector('[data-siege-skill]')?.dataset.siegeSkill;
  const before=new Map(rows.map(row=>[idOf(row),row.getBoundingClientRect()]));
  const scrollTop=scroll.scrollTop;
  const box=scroll.getBoundingClientRect();
  const middle=(box.top+box.bottom)/2;
  const seen=rows.filter(row=>{const r=before.get(idOf(row));return r.top>=box.top-2&&r.bottom<=box.bottom+2;});
  const off=row=>{const r=before.get(idOf(row));return Math.abs((r.top+r.bottom)/2-middle);};
  const place=seen.sort((a,b)=>off(a)-off(b))[0];
  const order=rows.map(idOf);
  const from=order.indexOf(skillId),to=place?order.indexOf(idOf(place)):-1;
  if(from>=0&&to>=0){order.splice(from,1);order.splice(to,0,skillId);}
  siegeSkillOrder.set(machineId,order);
  const wasFocused=list.contains(document.activeElement);
  const reduced=window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
  return () => {
    scroll.scrollTop=scrollTop;
    for(const row of list.querySelectorAll('.siege-equipment-row')) {
      const chosen=idOf(row)===skillId;
      if(chosen&&wasFocused)row.querySelector('[data-siege-skill]')?.focus({preventScroll:true});
      const first=before.get(idOf(row));
      const dy=first?first.top-row.getBoundingClientRect().top:0;
      if(reduced||Math.abs(dy)<.5)continue;
      row.animate([{transform:`translateY(${dy}px)`},{transform:'translateY(0)'}],
        {duration:chosen?460:400,easing:'cubic-bezier(.2,.74,.25,1)'});
    }
  };
}

function renderSiegeDetailBody(container, item) {
  if (!container) return;
  if (Array.isArray(item?.sections) && item.sections.length > 0) {
    container.innerHTML = item.sections.map((part) => `<div class="siege-detail-section">
      <h5>${escapeHtml(part.title)}</h5>
      <p>${escapeHtml(part.text)}</p>
    </div>`).join('');
  } else {
    container.innerHTML = `<p class="inspector-card-desc">${escapeHtml(item?.line || item?.summary || '')}</p>`;
  }
}

let siegeSkillDetailId = null;

/** Infucision's infusion choices: shown only inside its information panel. */
function medescisionInfusionPickerHtml() {
  const inf = medescisionInfusionView(settings.get('loadout.medescisionInfusions'));
  return `<section class="medescision-infusions" aria-label="Infucision infusions">
    <h5>${escapeHtml(inf.heading)}</h5><p>${escapeHtml(inf.note)}</p>
    <div class="medescision-infusion-grid">${inf.options.map((o) => `<button type="button" class="medescision-infusion${o.order ? ' chosen' : ''}" data-medescision-infusion="${o.id}" aria-label="${escapeHtml(o.name)}${o.order ? `, loads ${o.order}` : ''}" aria-pressed="${Boolean(o.order)}">
      <span class="infusion-name">${escapeHtml(o.name)}</span>${o.order ? `<b aria-label="loads ${o.order}">${o.order}</b>` : ''}
      <small><em>Enemy</em> ${escapeHtml(o.enemy)}</small><small><em>Ally</em> ${escapeHtml(o.ally)}</small><small class="infusion-stack"><em>Stacked</em> ${escapeHtml(o.stack)}</small></button>`).join('')}</div>
  </section>`;
}
let siegeSkillDetailReturnFocus = null;
let siegeAbilityDetailId = null;
let siegeAbilityDetailReturnFocus = null;

function syncSiegeInspectorFocus() {
  const inspector = $('#armory-siege .siege-inspector');
  const skillsSec = $('#siege-skills-section');
  const abilitiesSec = $('#siege-abilities-section');
  const inspectingSkill = Boolean(siegeSkillDetailId);
  const inspectingAbility = Boolean(siegeAbilityDetailId);
  skillsSec?.classList.toggle('is-inspecting', inspectingSkill);
  abilitiesSec?.classList.toggle('is-inspecting', inspectingAbility);
  inspector?.classList.toggle('showing-detail', inspectingSkill || inspectingAbility);
}

function setSiegeAbilityDetail(abilityId, machineId = armoryLocation.siegeMachine) {
  siegeAbilityDetailId = abilityId;
  const section = $('#siege-abilities-section');
  const listEl = $('#siege-attacks-list');
  const card = $('#siege-ability-detail-card');
  if (!section || !listEl || !card) return;
  if (!abilityId) {
    card.hidden = true;
    listEl.hidden = false;
    section.classList.remove('showing-ability-detail');
    syncSiegeInspectorFocus();
    return;
  }
  if (siegeSkillDetailId) setSiegeSkillDetail(null);
  const machine = siegeArmoryView(siegeSelections(), { experimental: isExperimentalSiegeMachine(machineId) }).find((item) => item.id === machineId);
  const ability = machine?.attacks?.find((atk) => atk.id === abilityId);
  if (!ability) {
    setSiegeAbilityDetail(null);
    return;
  }
  const iconEl = $('#siege-ability-detail-icon');
  if (iconEl) iconEl.innerHTML = iconSvg(ability.icon);
  $('#siege-ability-detail-name').textContent = ability.name;
  $('#siege-ability-detail-facts').textContent = ability.facts || '';
  renderSiegeDetailBody($('#siege-ability-detail-desc'), ability);
  const demoBtn = $('#siege-ability-detail-demo');
  if (demoBtn) {
    demoBtn.hidden = !ability.previewSkill;
    demoBtn.dataset.siegeAttackPreview = ability.previewSkill || '';
  }
  listEl.hidden = true;
  card.hidden = false;
  section.classList.add('showing-ability-detail');
  syncSiegeInspectorFocus();
}

function setSiegeSkillDetail(skillId, machineId = armoryLocation.siegeMachine) {
  siegeSkillDetailId = skillId;
  const section = $('#siege-skills-section');
  const listEl = $('#armory-siege-machines');
  const card = $('#siege-skill-detail-card');
  if (!section || !listEl || !card) return;
  if (!skillId) {
    card.hidden = true;
    listEl.hidden = false;
    section.classList.remove('showing-skill-detail');
    syncSiegeInspectorFocus();
    return;
  }
  if (siegeAbilityDetailId) setSiegeAbilityDetail(null);
  const machine = siegeArmoryView(siegeSelections(), { experimental: isExperimentalSiegeMachine(machineId) }).find((item) => item.id === machineId);
  const skill = machine?.skills?.find((s) => s.id === skillId);
  if (!skill) {
    setSiegeSkillDetail(null);
    return;
  }
  $('#siege-skill-detail-name').textContent = skill.name;
  const statusEl = $('#siege-skill-detail-status');
  if (statusEl) {
    statusEl.textContent = skill.equipped ? 'EQUIPPED' : 'AVAILABLE SKILL';
    statusEl.classList.toggle('available', !skill.equipped);
  }
  renderSiegeDetailBody($('#siege-skill-detail-desc'), skill);
  if (machineId === 'medescision' && skill.id === 'infucision') $('#siege-skill-detail-desc').insertAdjacentHTML('beforeend', medescisionInfusionPickerHtml());
  const equipBtn = $('#siege-skill-detail-equip');
  if (equipBtn) {
    equipBtn.hidden = Boolean(skill.equipped);
    equipBtn.dataset.siegeMachine = machineId;
    equipBtn.dataset.siegeSkill = skill.id;
  }
  const demoBtn = $('#siege-skill-detail-demo');
  if (demoBtn) {
    demoBtn.hidden = !siegeHasWorkshopDemo(machineId);
    demoBtn.dataset.siegeMachine = machineId;
    demoBtn.dataset.siegeSkill = skill.id;
  }
  listEl.hidden = true;
  card.hidden = false;
  section.classList.add('showing-skill-detail');
  syncSiegeInspectorFocus();
}

function updateSiegeWorkshopStageUI(status) {
  const stage = $('#armory-siege');
  const img = $('#siege-static-preview');
  const statusBox = $('#siege-model-status');
  const statusText = $('#siege-model-status-text');
  const retryBtn = $('#siege-model-retry');
  if (!stage || !status?.id) return;
  if (status.id === 'dragOon' || status.id === 'medescision') {
    if (img) img.hidden = true;
    stage.classList.remove('is-static-preview');
    if (statusBox) {
      // (the note goes once the machine's model stands)
      statusBox.hidden = Boolean(status.firstFrameReady);
      if (statusText) {
        const name = status.id === 'medescision' ? 'Medescision' : 'DRAG-OON';
        statusText.textContent = status.loadState === 'error' ? `${name} failed to load` : `Loading ${name}…`;
      }
      if (retryBtn) retryBtn.hidden = status.loadState !== 'error';
    }
    return;
  }
  const previewPath = appUrl(`/client/assets/props/siege-portraits/workshop-${status.id}.webp`);
  if (img) {
    if (img.dataset.machine !== status.id) {
      img.dataset.machine = status.id;
      img.src = previewPath;
    }
    img.hidden = Boolean(status.firstFrameReady);
  }
  stage.classList.toggle('is-static-preview', !status.firstFrameReady);
  if (statusBox) {
    if (status.firstFrameReady) {
      statusBox.hidden = true;
    } else if (status.loadState === 'error') {
      statusBox.hidden = false;
      if (statusText) statusText.textContent = 'Static preview · Interactive 3D failed to load';
      if (retryBtn) retryBtn.hidden = false;
    } else {
      statusBox.hidden = false;
      if (statusText) statusText.textContent = 'Loading interactive 3D…';
      if (retryBtn) retryBtn.hidden = true;
    }
  }
}

function renderSiegeWorkshop(machineId = 'soFist') {
  const switched = armoryLocation.siegeMachine !== machineId;
  armoryLocation.siegeMachine = machineId;
  saveArmoryLocation(armoryLocation);
  if (switched) {
    setSiegeSkillDetail(null);
    setSiegeAbilityDetail(null);
  }

  for (const tab of document.querySelectorAll('[data-siege-tab]')) {
    const isCurrent = tab.dataset.siegeTab === machineId;
    tab.classList.toggle('selected', isCurrent);
    tab.setAttribute('aria-pressed', String(isCurrent));
    // (on a narrow screen the row of machines is swiped across: the chosen one glides to its middle)
    const row = tab.parentElement;
    if (isCurrent && row.scrollWidth > row.clientWidth + 1) row.scrollTo({ left: tab.offsetLeft - row.offsetLeft - (row.clientWidth - tab.offsetWidth) / 2, behavior: switched ? 'smooth' : 'instant' });
  }

  menuScene?.siegeWorkshop?.selectMachine(machineId);
  if (menuScene?.siegeWorkshop) updateSiegeWorkshopStageUI(menuScene.siegeWorkshop.getActiveModelStatus());
  const panel = $('#armory-siege .siege-inspector-scroll');
  if (panel && panel.dataset.machine !== machineId) {
    panel.dataset.machine = machineId;
    panel.scrollTop = 0;
  }

  const selections = siegeSelections();
  const machines = siegeArmoryView(selections, { experimental: isExperimentalSiegeMachine(machineId) });
  const m = machines.find((item) => item.id === machineId) || machines[0];

  $('#siege-title').textContent = m.name;
  // (Medescision's Skill is on the Dash key, E by default; the other machines' on Siege Skill, U)
  const skillKey = keyLabel(settings.allBindings()?.[machineId === 'medescision' ? 'dash' : 'siegeSkill']?.[0] ?? (machineId === 'medescision' ? 'KeyE' : 'KeyU'));
  const skillsHeading = $('#siege-skills-heading');
  if (skillsHeading) skillsHeading.textContent = `SIEGE SKILLS · ${skillKey}`;
  $('#siege-subtitle').textContent = m.subtitle;
  $('#siege-overview-text').textContent = m.overview || m.preview;
  $('#siege-facts-pill').textContent = m.facts;

  const attacksList = $('#siege-attacks-list');
  if (attacksList) {
    attacksList.innerHTML = (m.attacks || []).map((atk) => `<div class="equipment-row siege-equipment-row siege-ability-row">
      <button type="button" class="spell-card siege-ability-card" data-siege-ability-inspect="${escapeHtml(atk.id)}" data-siege-machine="${m.id}">
        <span class="spell-mark" aria-hidden="true">${iconSvg(atk.icon)}</span>
        <span class="spell-name">${escapeHtml(atk.name)}</span>
        ${atk.previewSkill ? '<span class="siege-ability-demo-pill">DEMO</span>' : ''}
        <small>${escapeHtml(atk.summary || atk.line)}</small>
      </button>
      <button type="button" class="equipment-info" data-siege-ability-info="${escapeHtml(atk.id)}" data-siege-machine="${m.id}" aria-label="Details: ${escapeHtml(atk.name)}" title="Full ability mechanics &amp; specs">i</button>
    </div>`).join('');
  }
  if (siegeAbilityDetailId) setSiegeAbilityDetail(siegeAbilityDetailId, m.id);

  const sortedSkills=siegeSkillsInOrder(m.id,m.skills);
  $('#armory-siege-machines').innerHTML = `
    <article class="siege-armory-card">
      <div class="armory-spells" role="radiogroup" aria-label="${m.name} Skills">
        ${sortedSkills.map((skill) => `<div class="equipment-row siege-equipment-row">
          <button type="button" class="spell-card${skill.equipped ? ' equipped' : ''}" role="radio" aria-checked="${skill.equipped}" data-siege-machine="${m.id}" data-siege-skill="${skill.id}" ${m.skills.length === 1 ? 'disabled' : ''}>
            <span class="spell-name">${escapeHtml(skill.name)}</span>${skill.equipped ? '<i>EQUIPPED</i>' : ''}
            <small>${escapeHtml(skill.summary || skill.line)}</small></button>
          <button type="button" class="equipment-info" data-siege-skill-info="${skill.id}" data-siege-machine="${m.id}" aria-label="Details: ${escapeHtml(skill.name)}" title="Full mechanics & controls">i</button>
        </div>`).join('')}
      </div>
    </article>
  `;
  if (siegeSkillDetailId) setSiegeSkillDetail(siegeSkillDetailId, m.id);

  $('#siege-ctrl-desktop').textContent = m.controls?.desktop || 'Standard vehicle movement';
  $('#siege-ctrl-touch').textContent = m.controls?.touch || 'Touch movement stick & aim';

  const details = $('#siege-story-details');
  if (details) {
    details.dataset.siegeStory = m.id;
    details.open = Boolean(armoryLocation.siegeStoryExpanded);
  }
  $('#siege-story-content').innerHTML = `
    <div class="siege-armory-description${m.id === 'fightFlight' ? ' siege-armory-description-long' : ''}">
      ${m.line.split(/\n\s*\n/).map((paragraph, i) => `<p${i === 0 && m.id === 'fightFlight' ? ' class="siege-armory-motto"' : ''}>${escapeHtml(paragraph).replace(/\*([^*]+)\*/g, '<em>$1</em>')}</p>`).join('')}
    </div>
  `;
  updateSiegePreviewUI(menuScene?.siegeWorkshop?.performance?.skill??null);
}

function navigateToArmorySection(region, { preserveInspector = false, immediate = false } = {}) {
  if (!['kit', 'siege', 'heraldry', 'challenges'].includes(region)) region = 'kit';
  if (armoryLocation.region !== 'challenges') {
    armoryLocation.previousRegion = armoryLocation.region;
  }
  armoryLocation.region = region;
  saveArmoryLocation(armoryLocation);

  $('#armory-kit')?.classList.toggle('hidden', region !== 'kit');
  $('#armory-siege')?.classList.toggle('hidden', region !== 'siege');
  $('#armory-heraldry')?.classList.toggle('hidden', region !== 'heraldry');
  $('#armory-challenges-view')?.classList.toggle('hidden', region !== 'challenges');
  $('#armory-challenges')?.classList.toggle('hidden', region !== 'challenges');

  const headings = {
    kit: "THE SPELLBLADE'S KIT — ARMORY",
    siege: 'SIEGE WORKSHOP — ARMORY',
    heraldry: 'HERALDIC CHAMBER',
    challenges: 'CHALLENGE LEDGER — ARMORY',
  };
  $('#armory-heading').textContent = headings[region] || headings.kit;

  const backBtn = $('#armory-back');
  if (backBtn) {
    backBtn.textContent = region === 'siege' && armoryReturnScreen === SCREEN_IDS.SIEGE_BLADES_MENU
      ? '← SIEGE BLADES'
      : region === 'kit' && !armoryLocation.inspectorOpen
      ? '← MAIN MENU'
      : '← BACK';
  }

  $('#armory-kit-tab')?.setAttribute('aria-pressed', String(region === 'kit'));
  $('#armory-siege-tab')?.setAttribute('aria-pressed', String(region === 'siege'));
  $('#armory-heraldry-tab')?.setAttribute('aria-pressed', String(region === 'heraldry'));
  $('#armory-challenges-tab')?.setAttribute('aria-pressed', String(region === 'challenges'));
  $('#armory-challenges-tab')?.classList.toggle('selected', region === 'challenges');

  if (region === 'kit') {
    menuScene?.setSiegeWorkshop(false);
    menuScene?.setHeraldryChamber(false);
    menuScene?.setArmoryPresentation(true, { immediate });
    renown?.selectSection('kit');
    updatePlaques();
    if (preserveInspector && armoryLocation.inspectorOpen) {
      openInspector(armoryLocation.category, armoryLocation.highlightedItem);
    } else {
      closeInspector();
    }
  } else if (region === 'siege') {
    closeInspector();
    menuScene?.setArmoryPresentation(false);
    menuScene?.setHeraldryChamber(false);
    menuScene?.setSiegeWorkshop(true, { machineId: armoryLocation.siegeMachine, immediate });
    renderSiegeWorkshop(armoryLocation.siegeMachine);
  } else if (region === 'heraldry') {
    closeInspector();
    menuScene?.setArmoryPresentation(false);
    menuScene?.setSiegeWorkshop(false);
    menuScene?.setHeraldryChamber(true, { immediate });
    renown?.selectSection('heraldry');
  } else if (region === 'challenges') {
    closeInspector();
    challenges?.render();
  }
}

function renderArmory() {
  updatePlaques();
  renderInspectorLists();
  updateInspectorDetailCard();
  renderPreparedArmory();
  renderSiegeWorkshop(armoryLocation.siegeMachine);
}

function renderPreparedArmory() {
  const root = $('#armory-prepared');
  const chivalry = settings.get('loadout.ultimate') === 'chivalry' && armoryLocation.category==='masterstroke' && armoryLocation.highlightedItem==='chivalry';
  root.classList.toggle('hidden', !chivalry);
  if (!chivalry) return;
  const starting = settings.get('loadout.spell');
  const prepared = normalizePreparedSpells(starting, settings.get('loadout.preparedSpells'));
  const change = (slot, to, way, label) => to ? `<button type="button" class="prepared-turn" data-prepared-slot="${slot.slot}" data-prepared-to="${to}" data-way="${way}" aria-label="Slot ${slot.key}: ${label} ${escapeHtml(SPELLS[to].label)}">${way === 'previous' ? '‹' : '›'}</button>` : '';
  root.innerHTML = '<p class="armory-slot">PREPARED SPELLS</p><p class="panel-copy">During Chivalry, tap Q to cast. Hold Q briefly, then press 1, 2 or 3 to choose and cast (Q can be let go first). During startup, choosing only preselects. The starting spell is marked ★.</p>'
    + '<div class="prepared-slots">' + preparedArmoryView(starting, prepared).map((slot) => `<div class="prepared-slot spell-card${slot.starting ? ' equipped' : ''}" data-spell="${slot.id}">
      <kbd>${slot.key}</kbd>${kitMark(slot.icon)}<span class="spell-name">${escapeHtml(slot.name)}</span>
      ${slot.starting ? '<i>★ STARTING</i>' : `<span class="prepared-turns">${change(slot, slot.previous, 'previous', 'change to')}${change(slot, slot.next, 'next', 'change to')}</span>`}</div>`).join('') + '</div>';
}

$('#armory-nav-siege').addEventListener('click', () => navigateToArmorySection('siege'));
$('#armory-inspector-close').addEventListener('click', () => closeInspector());
$('#armory-inspector-categories').addEventListener('click', event => {
  const category = event.target.closest('[data-inspector-category]')?.dataset.inspectorCategory;
  if (category === 'heraldry') navigateToArmorySection('heraldry');
  else if (category) openInspector(category);
});
$('#armory-equip-btn')?.addEventListener('click', () => {
  const cat = armoryLocation.category;
  const id = armoryLocation.highlightedItem;
  equipInspectorItem(cat, id, { animate: false });
  closeEquipmentDetails();
});

$('#armory-techniques').addEventListener('click', (event) => {
  const button = event.target.closest('[data-technique]');
  if (!button) return;
  equipInspectorItem('technique', button.dataset.technique);
});

$('#armory-spells').addEventListener('click', (event) => {
  const card = event.target.closest('[data-spell]');
  if (!card) return;
  const spellId = card.dataset.spell;
  equipInspectorItem('sorcery', spellId);
});

$('#armory-ultimates').addEventListener('click', (event) => {
  const dance = event.target.closest('[data-dance]');
  if (dance) { chooseDance(dance.dataset.dance); return; }
  const carry = event.target.closest('[data-carry]');
  if (carry) { carrySpell(carry.dataset.carry); return; }
  const card = event.target.closest('[data-ultimate]');
  if (!card) return;
  const ultId = card.dataset.ultimate;
  equipInspectorItem('masterstroke', ultId);
  // (once its card has settled at the foot of the banner, the row under it is brought into the window too)
  if (ultId === 'vortex' || ultId === 'chivalry') setTimeout(() => document.querySelector('.ballet-dances, .carried-spells')?.scrollIntoView({ block: 'nearest', behavior: lessMotion() ? 'auto' : 'smooth' }), 420);
});

$('#armory-prepared').addEventListener('click', (event) => {
  const button = event.target.closest('[data-prepared-to]');
  if (!button) return;
  const slot = Number(button.dataset.preparedSlot);
  const to = button.dataset.preparedTo;
  armoryFeedback.select(to, to, () => {});
  settings.set('loadout.preparedSpells', replacePreparedSpell(settings.get('loadout.spell'), settings.get('loadout.preparedSpells'), slot, to));
  document.querySelector(`[data-prepared-slot="${slot}"][data-way="${button.dataset.way}"]`)?.focus({ preventScroll: true });
});

$('#siege-attacks-list')?.addEventListener('click', (event) => {
  const infoBtn = event.target.closest('[data-siege-ability-info], [data-siege-ability-inspect]');
  if (!infoBtn) return;
  const abilityId = infoBtn.dataset.siegeAbilityInfo || infoBtn.dataset.siegeAbilityInspect;
  siegeAbilityDetailReturnFocus = abilityId;
  setSiegeAbilityDetail(abilityId, infoBtn.dataset.siegeMachine);
  $('#siege-ability-detail-back')?.focus({ preventScroll: true });
});

$('#siege-ability-detail-back')?.addEventListener('click', () => {
  const targetId = siegeAbilityDetailReturnFocus;
  siegeAbilityDetailReturnFocus = null;
  setSiegeAbilityDetail(null);
  if (targetId) document.querySelector(`[data-siege-ability-info="${targetId}"]`)?.focus({ preventScroll: true });
});

$('#siege-ability-detail-demo')?.addEventListener('click', (event) => {
  const skill = event.currentTarget.dataset.siegeAttackPreview;
  if (!skill) return;
  const started = menuScene?.siegeWorkshop?.playPreview(skill) === true;
  updateSiegePreviewUI(started ? skill : null, started ? null : skill);
});

$('#siege-skill-detail-desc')?.addEventListener('click', (event) => {
  const infusion = event.target.closest('[data-medescision-infusion]');
  if (!infusion) return;
  const id = infusion.dataset.medescisionInfusion;
  settings.set('loadout.medescisionInfusions', toggleMedescisionInfusion(settings.get('loadout.medescisionInfusions'), id));
  // the panel stays open; the settings change re-renders it in place, so hand focus back to the same choice
  if (siegeSkillDetailId) setSiegeSkillDetail(siegeSkillDetailId, armoryLocation.siegeMachine);
  $(`#siege-skill-detail-desc [data-medescision-infusion="${id}"]`)?.focus({ preventScroll: true });
});

$('#armory-siege-machines').addEventListener('click', (event) => {
  const infoBtn = event.target.closest('[data-siege-skill-info]');
  if (infoBtn) {
    siegeSkillDetailReturnFocus = infoBtn.dataset.siegeSkillInfo;
    setSiegeSkillDetail(infoBtn.dataset.siegeSkillInfo, infoBtn.dataset.siegeMachine);
    $('#siege-skill-detail-back')?.focus({ preventScroll: true });
    return;
  }
  const button = event.target.closest('[data-siege-skill]');
  if (!button || button.disabled) return;
  const setting = button.dataset.siegeMachine === 'biBye' ? 'loadout.bibyeSkill' :
    button.dataset.siegeMachine === 'soFist' ? 'loadout.soFistSkill' :
    button.dataset.siegeMachine === 'fightFlight' ? 'loadout.fightFlightSkill' :
    button.dataset.siegeMachine === 'dragOon' ? 'loadout.dragOonSkill' :
    button.dataset.siegeMachine === 'medescision' ? 'loadout.medescisionSkill' : null;
  if (setting) {
    const motion=prepareSiegeSkillReorder(button.dataset.siegeMachine,button.dataset.siegeSkill);
    settings.set(setting, button.dataset.siegeSkill);
    renderSiegeWorkshop(armoryLocation.siegeMachine);
    motion();
    const prototype=!siegeHasWorkshopDemo(button.dataset.siegeMachine);
    const started=!prototype&&menuScene?.siegeWorkshop?.playPreview(button.dataset.siegeSkill)===true;
    updateSiegePreviewUI(started?button.dataset.siegeSkill:null,
      started?null:(prototype?null:button.dataset.siegeSkill));
  }
});

$('#siege-skill-detail-back')?.addEventListener('click', () => {
  const targetId = siegeSkillDetailReturnFocus;
  siegeSkillDetailReturnFocus = null;
  setSiegeSkillDetail(null);
  if (targetId) document.querySelector(`[data-siege-skill-info="${targetId}"]`)?.focus({ preventScroll: true });
});

$('#siege-skill-detail-demo')?.addEventListener('click', (event) => {
  const btn = event.currentTarget;
  const skillId = btn.dataset.siegeSkill;
  if (!skillId || !siegeHasWorkshopDemo(armoryLocation.siegeMachine)) return;
  const started = menuScene?.siegeWorkshop?.playPreview(skillId) === true;
  updateSiegePreviewUI(started ? skillId : null, started ? null : skillId);
});

$('#siege-skill-detail-equip')?.addEventListener('click', (event) => {
  const btn = event.currentTarget;
  const machineId = btn.dataset.siegeMachine;
  const skillId = btn.dataset.siegeSkill;
  const setting = machineId === 'biBye' ? 'loadout.bibyeSkill' :
    machineId === 'soFist' ? 'loadout.soFistSkill' :
    machineId === 'fightFlight' ? 'loadout.fightFlightSkill' :
    machineId === 'dragOon' ? 'loadout.dragOonSkill' :
    machineId === 'medescision' ? 'loadout.medescisionSkill' : null;
  if (setting && skillId) {
    settings.set(setting, skillId);
    renderSiegeWorkshop(armoryLocation.siegeMachine);
    setSiegeSkillDetail(skillId, machineId);
  }
});

$('#siege-model-retry')?.addEventListener('click', () => {
  menuScene?.siegeWorkshop?.retryLoad(armoryLocation.siegeMachine);
});

document.querySelector('.siege-machine-nav')?.addEventListener('click', (event) => {
  const button = event.target.closest('[data-siege-tab]');
  if (!button) return;
  renderSiegeWorkshop(button.dataset.siegeTab);
});

$('#siege-preview-stop')?.addEventListener('click',()=>{
  menuScene?.siegeWorkshop?.stopPreview();
  updateSiegePreviewUI(null);
});

$('#siege-story-details')?.addEventListener('toggle', (event) => {
  armoryLocation.siegeStoryExpanded = event.target.open;
  saveArmoryLocation(armoryLocation);
});

$('#armory-renown-pill').addEventListener('click', () => {
  navigateToArmorySection('heraldry');
  renown.selectCollection('standards');
  $('#show-standards').focus({ preventScroll: true });
});

$('#emblem-challenge').addEventListener('click', () => {
  const id = $('#emblem-challenge').dataset.challenge;
  if (!id) return;
  navigateToArmorySection('challenges');
  const card = document.getElementById('challenge-' + id);
  card?.focus({ preventScroll: true });
  card?.scrollIntoView({ block: 'center' });
});

$('#armory-challenges-tab')?.addEventListener('click', () => {
  if (armoryLocation.region === 'challenges') {
    navigateToArmorySection(armoryLocation.previousRegion || 'kit');
  } else {
    navigateToArmorySection('challenges');
  }
});

$('#challenges-close-btn')?.addEventListener('click', () => {
  navigateToArmorySection(armoryLocation.previousRegion || 'kit');
});

$('#armory-reset-hero')?.addEventListener('click', () => menuScene?.resetHeroOrientation());
$('#heraldry-reset-hero')?.addEventListener('click', () => menuScene?.resetHeroOrientation());
$('#siege-reset-view')?.addEventListener('click', () => menuScene?.resetSiegeMachineOrientation());

$('#armory-kit')?.addEventListener('dblclick', (e) => {
  if (!e.target.closest('.armory-slot-plaque, #armory-inspector, button')) {
    menuScene?.resetHeroOrientation();
  }
});

$('#armory-siege')?.addEventListener('dblclick', (e) => {
  if (!e.target.closest('.siege-inspector, button, nav')) {
    menuScene?.resetSiegeMachineOrientation();
  }
});

$('#armory-button').addEventListener('click', () => {
  armoryReturnScreen = SCREEN_IDS.MAIN_MENU;
  renderArmory();
  route(SCREEN_IDS.ARMORY);
});

for (const id of ['armory-kit-tab', 'armory-siege-tab', 'armory-heraldry-tab']) {
  $('#' + id)?.addEventListener('click', () => {
    armoryFeedback.cancel();
    const section = id.replace('armory-', '').replace('-tab', '');
    navigateToArmorySection(section);
  });
}

function exitArmoryToOrigin() {
  const dest = armoryReturnScreen || SCREEN_IDS.MAIN_MENU;
  armoryReturnScreen = SCREEN_IDS.MAIN_MENU;
  route(dest);
}

$('#armory-back').addEventListener('click', () => {
  if (armoryLocation.region === 'challenges') {
    navigateToArmorySection(armoryLocation.previousRegion || 'kit');
  } else if (armoryLocation.inspectorOpen) {
    closeInspector();
  } else if (armoryLocation.region === 'siege' && armoryReturnScreen !== SCREEN_IDS.MAIN_MENU) {
    exitArmoryToOrigin();
  } else if (armoryLocation.region !== 'kit') {
    const source = armoryLocation.region;
    navigateToArmorySection('kit');
    $(source === 'heraldry' ? '#armory-slot-heraldry' : '#armory-nav-siege')?.focus({ preventScroll: true });
  } else {
    exitArmoryToOrigin();
  }
});

renderArmory();

// the sound and music switches (M and N unless rebound; the same switches sit in the arena menu for touch screens)
function renderSoundToggles() {
  const muted = settings.get('audio.muted');
  const musicOff = settings.get('audio.musicMuted');
  for (const button of document.querySelectorAll('[data-toggle-sound]')) {
    button.textContent = muted ? 'SOUND · OFF' : 'SOUND · ON';
    button.setAttribute('aria-pressed', String(!muted));
  }
  for (const button of document.querySelectorAll('[data-toggle-music]')) {
    button.textContent = musicOff ? 'MUSIC · OFF' : 'MUSIC · ON';
    button.setAttribute('aria-pressed', String(!musicOff));
    button.disabled = muted;
  }
  const subtitles = settings.get('audio.subtitles');
  for (const button of document.querySelectorAll('[data-toggle-subtitles]')) {
    button.textContent = subtitles ? 'SUBTITLES · ON' : 'SUBTITLES · OFF';
    button.setAttribute('aria-pressed', String(Boolean(subtitles)));
  }
}
renderSoundToggles();
const SOUNDTRACK_CHOICES = [
  { value: 'adaptive', label: 'Adaptive' },
  { value: 'battle', label: 'Sheer Stabbornness' },
  { value: 'march', label: 'The Keep Holds' },
  { value: 'vigil', label: "Sunderer's Vigil" },
  { value: 'siege', label: 'Iron Against Stone' },
  { value: 'hall', label: 'Decideyard' },
];

function cycleSoundtrackSetting() {
  const current = settings.get('audio.soundtrack') || 'adaptive';
  const idx = Math.max(0, SOUNDTRACK_CHOICES.findIndex((c) => c.value === current));
  const next = SOUNDTRACK_CHOICES[(idx + 1) % SOUNDTRACK_CHOICES.length];
  settings.set('audio.soundtrack', next.value);
  hud.flashText(`TRACK: ${next.label.toUpperCase()}`, 'ready', 1000);
  syncSoundscape();
}

document.addEventListener('keydown', (event) => {
  if (event.repeat || event.target?.tagName === 'INPUT') return;
  const action = settings.actionFor(event.code);
  if (action === 'toggleSound') hud.flashText(settings.toggle('audio.muted') ? 'SOUND OFF' : 'SOUND ON', 'ready', 900);
  if (action === 'toggleMusic') hud.flashText(settings.toggle('audio.musicMuted') ? 'MUSIC OFF' : 'MUSIC ON', 'ready', 900);
  if (action === 'cycleSoundtrack') cycleSoundtrackSetting();
});
for (const button of document.querySelectorAll('[data-toggle-sound]')) button.addEventListener('click', () => settings.toggle('audio.muted'));
for (const button of document.querySelectorAll('[data-toggle-music]')) button.addEventListener('click', () => settings.toggle('audio.musicMuted'));
for (const button of document.querySelectorAll('[data-toggle-subtitles]')) button.addEventListener('click', () => settings.toggle('audio.subtitles'));

// --- lying sideways on a phone app that will not turn ---
const turnToast = $('#turn-toast');
let turnToastTimer = null;
function showTurnToast() {
  if (!screenTurn?.turned) return;
  turnToast.classList.remove('hidden');
  clearTimeout(turnToastTimer);
  turnToastTimer = setTimeout(() => turnToast.classList.add('hidden'), 8000);
}
// the side the phone was turned to (by its motion sensors, or the flip) is remembered like any setting
screenTurn?.onChange(({ side }) => {
  if (settings.get('display.turnSide') !== side) settings.set('display.turnSide', side);
});
$('#rotate-sideways').addEventListener('click', () => {
  // the game lies down at once; if the app turns for real after all, it stands back up
  settings.set('display.orientation', 'sideways');
  screenTurn?.goSideways().then((how) => { if (how === 'locked') settings.set('display.orientation', 'auto'); });
});
$('#turn-flip').addEventListener('click', () => {
  screenTurn?.flip();
  screenTurn?.listenToMotion();
  showTurnToast();
});
for (const button of document.querySelectorAll('[data-turn-flip]')) {
  button.addEventListener('click', () => {
    screenTurn?.flip();
    screenTurn?.listenToMotion();
  });
}
// Armory item cards own their identity cue; opening the Armory stays silent.
document.addEventListener('click', (event) => {
  const button = event.target.closest?.('button');
  if (!button || button.disabled || button.closest('.touch-controls')
    || button.matches('[data-spell], [data-ultimate], #armory-button')) return;
  const back = button.classList.contains('back-button') || /leave|cancel|back/.test(button.id);
  const variant = back ? 'back' : button.classList.contains('primary-command') ? 'confirm' : 'press';
  sound.play(uiClankRecipe(Math.random, { variant }), { bus: 'ui', gain: button.id === 'siege-blades-button' ? 0.68 : 1 });
}, { capture: true });
document.addEventListener('keydown', event => {
  if (event.key !== 'Escape' || event.repeat) return;
  if(runtime?.touchLayoutEditor?.active){
    event.preventDefault();event.stopPropagation();
    runtime.touchLayoutEditor.close();
    return;
  }
  if (creditsPanel.isOpen) {
    creditsPanel.close();
    return;
  }
  if (settingsPanel.isOpen) {
    settingsPanel.close();
    return;
  }
  if (heraldPanel?.isOpen) {
    heraldPanel.close();
    return;
  }
  // watching the yard: Escape brings the banner back (and goes no further)
  if (router.current === SCREEN_IDS.MAIN_MENU && presentation.observing) {
    presentation.showMenu(nowSec());
    return;
  }
  if (router.current === SCREEN_IDS.ARMORY) {
    if (armoryLocation.region === 'challenges') {
      navigateToArmorySection(armoryLocation.previousRegion || 'kit');
      return;
    }
    if (armoryLocation.inspectorOpen) {
      closeInspector();
      return;
    }
    if (armoryLocation.region === 'siege' && armoryReturnScreen !== SCREEN_IDS.MAIN_MENU) {
      exitArmoryToOrigin();
      return;
    }
    if (armoryLocation.region !== 'kit') {
      navigateToArmorySection('kit');
      return;
    }
    exitArmoryToOrigin();
    return;
  }
  if (router.current === SCREEN_IDS.PRIVATE_MENU) {
    route(privateReturnScreen ?? SCREEN_IDS.MAIN_MENU);
  } else if (router.current === SCREEN_IDS.ROOMS_MENU) {
    route(roomsReturnScreen ?? SCREEN_IDS.MAIN_MENU);
  } else if ([SCREEN_IDS.SOLO_MENU, SCREEN_IDS.SIEGE_BLADES_MENU, SCREEN_IDS.BREAKTHROUGH_MENU, SCREEN_IDS.HOW_TO_PLAY].includes(router.current)) {
    route(SCREEN_IDS.MAIN_MENU);
  } else if (router.current === SCREEN_IDS.LOBBY || router.current === SCREEN_IDS.END_SCREEN) {
    returnToMenu();
  } else if (latestSnapshot?.roomState === 'PLAYING') {
    // Escape is the arena menu action, not merely a pointer-lock release.
    // In particular, High Grounds must not require a second Escape press.
    if (practiceDrawerOpen) closePracticeDrawer();
    else if (paused) closePause();
    else openPause();
  }
});

rematchButton.addEventListener('click', () => {
  if (latestSnapshot?.mode === 'BOT_DUEL') {
    // another Bot Duel straight away (the same rival), without a reload
    // (the one the tutorial ends on: his successor, unless another rival has been chosen here)
    returnToMenu({ then: ignorantDuel ? () => startIgnoranceDuel({ again: true }) : startBotDuel });
    return;
  }
  socket.rematch();
  rematchCopy.textContent = 'Rematch vote cast. Waiting for the others…';
});
$('#leave').addEventListener('click', () => returnToMenu());
$('#end-setup').addEventListener('click', () => {
  const setup = SOLO_SETUP[latestSnapshot?.mode];
  returnToMenu({ then: setup?.[1] ?? null });
});

let preparingSiege=false;
// Rebuild only when MACHINE changes, never on every 30Hz room snapshot.
// This keeps a player's Show more / scroll position stable while browsing.
function renderPracticeSiegeStory(machine){
 const copy=practiceSiegeCopy(machine);
 if(!copy)return;
 const content=$('#practice-siege-story-copy');
 if(content.dataset.machine===machine)return;
 content.dataset.machine=machine;
 const paragraphs=practiceSiegeParagraphs(copy.line).map(tokens=>{
  const p=document.createElement('p');
  for(const part of tokens){
   if(!part.em){p.append(document.createTextNode(part.text));continue;}
   const em=document.createElement('em');em.textContent=part.text;p.append(em);
  }
  return p;
 });
 content.replaceChildren(...paragraphs);
 content.scrollTop=0;
 content.tabIndex=-1;
 const story=$('#practice-siege-story'),toggle=$('#practice-siege-more');
 story.classList.remove('expanded');
 toggle.textContent='SHOW MORE';
 toggle.setAttribute('aria-expanded','false');
 $('[data-siege-title]').textContent=copy.name;
 $('[data-siege-classification]').textContent=copy.classification;
 $('[data-siege-subtitle]').textContent=copy.subtitle;
 $('[data-siege-final]').textContent=copy.facts;
}
// The page receives 30Hz snapshots. Do not overwrite an unacknowledged user's
// selection with the PREVIOUS snapshot, making the control appear inoperative.
const pendingOneHitTiers=new Map();
let pendingOneHitRetention=null;
function pendingOneHitTier(element,tier){
  // Dropdowns are native controls. A 30Hz snapshot must not undo the user's
  // selected option while its change command is still crossing the socket.
  pendingOneHitTiers.set(element,{tier:String(tier),until:performance.now()+6500});
}
function practiceOneHitCommand(command){
  const status=$('#practice-one-hit-status');
  if(status){status.textContent='APPLYING PRACTICE INFUSIONS…';status.dataset.pending='true';}
  socket.practiceOneHit(command);
}
const HOSTILE_SKILL_SLOTS=Object.freeze({
  'bi-bye-llista':'biBye','so-fist-ication':'soFist','fight-and-flight':'fightFlight','valkyrie':'fightFlight','medescision':'medescision','drag-oon':'dragOon',
});
function updateHostileSkillChoices(machine,active=null){
  const select=$('#practice-hostile-skill'),slot=HOSTILE_SKILL_SLOTS[machine];
  if(!select||!slot||select.dataset.machine===machine)return;
  const choices=machine==='valkyrie'?[['doNotStopMyAscension','DO NOT STOP MY ASCENSION!']]:[['auto',machine==='drag-oon'?'TACTICAL · FLIGHT LIKE HELL':'TACTICAL · AUTOMATIC'],
    ...SIEGE_SKILL_OPTIONS[slot].map(id=>[id,SIEGE_SKILL_NAMES[id].toUpperCase()])];
  select.replaceChildren(...choices.map(([value,label])=>new Option(label,value)));
  select.value=active?.skill&&choices.some(([id])=>id===active.skill)?active.skill:choices[0][0];
  select.disabled=machine==='valkyrie';
  select.dataset.machine=machine;
}
const PRACTICE_SKILL_ICON=Object.freeze({
  boltToTheOccasion:'boltToTheOccasion',
  coldHowTouching:'coldHowTouching',
  lookAroundAndFindOut:'lookAroundAndFindOut',
  beatToThePunch:'beatToThePunch',
  longArmToTheJaw:'longArmToTheJaw',
  hellpingHand:'hellpingHand',
  fireAwayRightHere:'fireAway',
  narrowToOne:'narrowToOne',
  doNotStopMyAscension:'doNotStopMyAscension',
  dontTakeItOut:'dontTakeItOut',
  spearerOfBadNews:'spearerOfBadNews',
  infucision:'infucision',
  razeThePasture:'razeThePasture',
  flightLikeHell:'flightLikeHell',
  brimmingWithPotential:'brimmingWithPotential',
});
const isPlayerPracticeMachine = (m) =>
  Boolean(m && !m.retired && m.mode !== 'DESTROYED' && (m.health ?? 0) > 0 && !m.hostilePractice && !String(m.id ?? '').startsWith('hostile-'));

function syncPracticeSiegeSkillChooser(machineType){
  const list=$('#practice-siege-skill-choices');
  const note=$('#practice-siege-skill-note');
  if(!list)return;
  const slot=SIEGE_SLOT_BY_MACHINE[machineType];
  const options=slot?SIEGE_SKILL_OPTIONS[slot]??[]:[];
  const raw=machineType==='medescision'?latestSnapshot?.medescision:
    machineType==='drag-oon'?latestSnapshot?.dragOon:
    machineType==='fight-and-flight'?latestSnapshot?.fightFlight:
    machineType==='so-fist-ication'?latestSnapshot?.soFistication:
    latestSnapshot?.bibyeBallista;
  const live=isPlayerPracticeMachine(raw)?raw:null;
  const liveRaw=live?(machineType==='medescision'?live.skillId:live.skill?.id):null;
  const active=canonicalSiegeSkillId(slot,liveRaw??siegeSelections()[slot]??options[0]);
  const armoryEntry=siegeArmoryView(siegeSelections(),{experimental:true}).find(m=>m.id===slot);
  if(list.dataset.machine!==machineType){
    list.dataset.machine=machineType;
    list.replaceChildren(...options.map(id=>{
      const skillMeta=armoryEntry?.skills?.find(s=>s.id===id);
      const btn=document.createElement('button');
      btn.type='button';
      btn.className='practice-skill-choice';
      btn.setAttribute('role','radio');
      btn.dataset.practiceSkill=id;
      btn.title=skillMeta?.summary??SIEGE_SKILL_NAMES[id]??id;
      btn.innerHTML=`<span class="practice-skill-icon">${iconSvg(PRACTICE_SKILL_ICON[id]??skillMeta?.icon??'siegeSkill')}</span><span class="practice-skill-name"></span>`;
      btn.querySelector('.practice-skill-name').textContent=SIEGE_SKILL_NAMES[id]??id;
      return btn;
    }));
  }
  for(const btn of list.querySelectorAll('[data-practice-skill]')){
    const chosen=btn.dataset.practiceSkill===active;
    btn.classList.toggle('chosen',chosen);
    btn.setAttribute('aria-checked',String(chosen));
  }
  if(note){
    const chosenMeta=armoryEntry?.skills?.find(s=>s.id===active);
    note.textContent=chosenMeta?.summary??SIEGE_SKILL_NAMES[active]??'';
  }
}
const pendingDragOonControls=new Map();
function markPendingDragOon(key,val){pendingDragOonControls.set(key,{val:String(val),until:performance.now()+3500});}
function syncPracticeDragOonPanel(drag){
  const panel=$('#practice-dragoon-config');
  if(!panel)return;
  // (it has a condition to set only once there is one)
  const liveDrag=drag&&!drag.retired?drag:null;
  panel.hidden=!liveDrag||$('#practice-siege-type')?.value!=='drag-oon';
  if(panel.hidden)return;
  const now=performance.now();
  if(liveDrag){
    for(const sel of panel.querySelectorAll('[data-dragoon-infusion]')){
      const elName=sel.dataset.dragoonInfusion;
      const tier=liveDrag.infusions?.tiers?.[elName]??0;
      const key='inf:'+elName;
      const p=pendingDragOonControls.get(key);
      if(p&&now<p.until)continue;
      pendingDragOonControls.delete(key);
      if(sel.value!==String(tier))sel.value=String(tier);
    }
    const status=$('#practice-dragoon-status');
    if(status){
      const tiers=Object.entries(liveDrag.infusions?.tiers??{}).filter(([,t])=>t>0).map(([k,t])=>`${k.toUpperCase()} ${t===2?'II':'I'}`);
      status.textContent=`HULL ${Math.ceil(liveDrag.health)}/${liveDrag.maxHealth} · FUEL ${Math.round(liveDrag.fuel??0)}/${Math.round(liveDrag.effectiveFuelMax??100)} · HEAT ${Math.round(liveDrag.heat??0)} · ${(SIEGE_SKILL_NAMES[liveDrag.skill?.id]??liveDrag.skill?.id??'NONE').toUpperCase()}${tiers.length?' · '+tiers.join(' + '):''}`;
    }
  }
}
function updateInspectionControls() {
  const destinationWorld = latestSnapshot?.mode === 'PRACTICE' && !latestSnapshot.tutorial ? latestSnapshot.worldId : null;
  const reposition = $('#practice-reposition');
  if (reposition.dataset.world !== (destinationWorld ?? '')) {
    const destinations = destinationWorld ? getWorld(destinationWorld).practiceDestinations ?? [] : [];
    $('#practice-destination').replaceChildren(...destinations.map(point => new Option(point.name, point.id)));
    reposition.hidden = !destinations.length;
    reposition.dataset.world = destinationWorld ?? '';
  }
  const machineChoice=$('#practice-hostile-machine')?.value;
  const hostile=latestSnapshot?.players?.find(p=>p.practiceSiegeOperator?.machine===machineChoice);
  updateHostileSkillChoices(machineChoice,hostile?.practiceSiegeOperator);
  const hostileStatus=$('#practice-hostile-status');
  if(hostileStatus){
    const role=hostile?.name??'No hostile operator';
    const alive=hostile?.health>0;
    hostileStatus.textContent=hostile?.practiceSiegeOperator?.machine==='valkyrie'
      ? `${role} · REPEATING VALKYRIE DIVES · ${alive?'ACTIVE / REARMING':'RESPAWNING'}`
      : hostile
      ? `${role} · ${hostile.practiceSiegeOperator.difficulty.toUpperCase()} · ${alive?'ACTIVE':'DEFEATED'} · ${SIEGE_SKILL_NAMES[hostile.practiceSiegeOperator.skill]??'TACTICAL'}`
      : 'No hostile operator summoned.';
  }
  const machineType=$('#practice-siege-type').value;
  const ram=machineType==='so-fist-ication';
  const flight=machineType==='fight-and-flight';
  const dragOon=machineType==='drag-oon';
  const medescision=machineType==='medescision';
  const liveDrag=isPlayerPracticeMachine(latestSnapshot?.dragOon)?latestSnapshot.dragOon:null;
  const machine=isPlayerPracticeMachine(medescision?latestSnapshot?.medescision:dragOon?liveDrag:flight?latestSnapshot?.fightFlight:ram?latestSnapshot?.soFistication:latestSnapshot?.bibyeBallista);
  syncPracticeDragOonPanel(liveDrag);
  syncPracticeSiegeSkillChooser(machineType);
  const name=practiceSiegeCopy(machineType)?.name??'BI-BYE-LLISTA';
  renderPracticeSiegeStory(machineType);
  for(const action of ['build','rebuild','dismantle'])$('#practice-'+action+'-bibye').textContent=preparingSiege&&action!=='dismantle'?'PREPARING CARRIAGE…':action.toUpperCase()+(action==='build'?' A ':' ')+name;
  $('#practice-build-bibye').hidden=machine;
  $('#practice-rebuild-bibye').hidden=!machine;
  $('#practice-dismantle-bibye').hidden=!machine;
  const available = socket.inspectionAvailable && latestSnapshot?.mode === 'PRACTICE';
  // Redundant inspection controls in the practice panel are hidden to prevent confusion with Inspection Yard
  for (const node of document.querySelectorAll('.inspection-control')) node.classList.add('hidden');
  $('#practice-freeze').textContent = socket.inspectionFrozen ? 'RESUME · P' : 'FREEZE · P';
  $('#practice-step').disabled = !socket.inspectionFrozen || socket.inspectionFramesPlaying;
  $('#practice-play-frames').disabled = false;
  $('#practice-play-frames').textContent = socket.inspectionFramesPlaying ? 'STOP FRAMES' : 'PLAY FRAMES';
  $('#inspection-status').textContent = socket.inspectionFramesPlaying ? 'Playing frames · 5 ticks/s · ⅙ speed' : socket.inspectionFrozen ? 'Frozen · one step advances 1/30 second' : 'Live · P freezes the scene';
  
  const title = $('#practice-tools-title');
  if (title) title.textContent = available ? 'COMBATANTS & SPAWNING' : latestSnapshot?.sharedPractice ? 'SHARED PRACTICE YARD' : 'PRACTICE YARD';
  const shared=Boolean(latestSnapshot?.sharedPractice);
  const sharedInvite=$('#shared-practice-invite');
  if(sharedInvite)sharedInvite.classList.toggle('hidden',!shared);
  const codeLabel=$('#shared-practice-code');
  if(codeLabel&&shared)codeLabel.textContent=latestSnapshot.roomCode??socket.roomCode??'';
  const oneHitPanel=$('#practice-one-hit');
  if(oneHitPanel){
    const self=latestSnapshot?.players?.find(p=>p.id===socket.playerId);
    oneHitPanel.hidden=self?.ultimate!=='one_hit_of_wonders';
    const levels=self?.practiceOneHit?.stages??self?.oneHitInfusions;
    for(const select of oneHitPanel.querySelectorAll('[data-one-hit-element]')){
      const element=select.dataset.oneHitElement;
      const level=String(levels?.[element]??0);
      const pending=pendingOneHitTiers.get(element);
      if(pending && (level===pending.tier||performance.now()>=pending.until))
        pendingOneHitTiers.delete(element);
      const shown=pendingOneHitTiers.get(element)?.tier??level;
      if(select.value!==shown)select.value=shown;
    }
    const unlimited=$('#practice-one-hit-unlimited');
    const serverRetention=Boolean(self?.practiceOneHit?.enabled);
    if(pendingOneHitRetention &&
      (pendingOneHitRetention.value===serverRetention||performance.now()>pendingOneHitRetention.until))
      pendingOneHitRetention=null;
    if(unlimited)unlimited.checked=pendingOneHitRetention?.value??serverRetention;
    const status=$('#practice-one-hit-status');
    if(status){
      const pending=pendingOneHitTiers.size>0||Boolean(pendingOneHitRetention);
      status.dataset.pending=String(pending);
      status.textContent=pending?'APPLYING PRACTICE INFUSIONS…':
        self?.practiceOneHit?self.practiceOneHit.enabled?
          'Every cast has these.':
          'The next cast has these.':
          'Hit with a spell to infuse its element.';
    }
  }
  const knight=latestSnapshot?.players?.find(p=>p.actorKind==='dummy'&&
    p.practiceMode==='ULTIMATE_KNIGHT');
  const knightPanel=$('#practice-ultimate-knight-config');
  if(knightPanel){
    knightPanel.hidden=!knight;
    if(knight){
      const config=knight.ultimateKnight??{};
      const selection=knightPanel.querySelector('#practice-knight-ultimate');
      const behavior=knightPanel.querySelector('#practice-knight-behavior');
      const enhanced=knightPanel.querySelector('#practice-knight-enhanced');
      if(selection&&!selection.matches(':focus'))selection.value=config.selection??'cycle';
      const dance=knightPanel.querySelector('#practice-knight-dance');
      if(dance&&!dance.matches(':focus'))dance.value=config.dance??'each';
      if(behavior&&!behavior.matches(':focus'))behavior.value=config.behavior??'follow';
      if(enhanced&&!enhanced.matches(':focus'))enhanced.value=config.enhanced?'true':'false';
      syncKnightConfigVisibility(config.selection??'cycle');
      for(const select of knightPanel.querySelectorAll('[data-knight-element]')){
        if(!select.matches(':focus'))select.value=String(config.stages?.[select.dataset.knightElement]??0);
      }
      const editable=!shared||latestSnapshot?.sharedPracticeHostId===socket.playerId;
      for(const control of knightPanel.querySelectorAll('button,select'))control.disabled=!editable;
    }
  }
  const humansInRoom = latestSnapshot?.players?.filter(p => p.actorKind === 'human') ?? [];
  const alone = shared && humansInRoom.length === 1 && latestSnapshot?.sharedPracticeHostId === socket.playerId;
  const aloneNotice = $('#shared-practice-alone');
  if (aloneNotice) aloneNotice.classList.toggle('hidden', !alone);
  const roleHint = $('#practice-role-hint');
  if (roleHint) roleHint.classList.toggle('hidden', !available);
  const panelToggle = $('#practice-panel-toggle');
  if (panelToggle) panelToggle.classList.toggle('hidden', !available);

  practiceOverlay.classList.toggle('inspection-frozen', socket.inspectionFrozen);
  for (const button of practiceOverlay.querySelectorAll('button')) {
    if (button.matches('#practice-freeze, #practice-step, #practice-play-frames, #practice-leave, #practice-siege-more, [data-open-settings], #practice-panel-toggle, #shared-practice-copy, #shared-practice-to-solo')) continue;
    // In Inspection Mode, staging dummies and siege machines is permitted while frozen
    if (available) {
      button.disabled = Boolean(preparingSiege && button.id.endsWith('-bibye'));
    } else {
      button.disabled = socket.inspectionFrozen || (preparingSiege&&button.id.endsWith('-bibye'));
    }
  }
  // Restore per-operator state *after* the generic Practice button policy.
  const frozen=socket.inspectionFrozen&&!socket.inspectionAvailable;
  $('#practice-hostile-spawn').disabled=Boolean(hostile||frozen);
  $('#practice-hostile-reset').disabled=Boolean(!hostile||frozen);
  $('#practice-hostile-remove').disabled=Boolean(!hostile||frozen);
  if(shared&&latestSnapshot?.sharedPracticeHostId!==socket.playerId){
    const hostTools=['practice-passive','practice-guarding','practice-fight','practice-sorcery','practice-melee','practice-runner',
      'practice-spellblade','practice-ultimate-knight','practice-st-perry','practice-canonization','practice-remove',
      'practice-build-bibye','practice-rebuild-bibye','practice-dismantle-bibye',
      'practice-hostile-spawn','practice-hostile-reset','practice-hostile-remove'];
    for(const id of hostTools){const button=$('#'+id);if(button)button.disabled=true;}
  }
  // the ally's buttons: only CALL until he is here; his behaviour shown pressed
  {
    const squire=latestSnapshot?.players?.find(p=>p.practiceAlly);
    const host=!shared||latestSnapshot?.sharedPracticeHostId===socket.playerId;
    $('#practice-ally-call').textContent=squire?'RECALL SQUIRE LOWE LEE':'ALLY · SQUIRE LOWE LEE';
    $('#practice-ally-note').hidden=!squire;
    // (nobody to send away, no button for it)
    $('#practice-remove').hidden=!latestSnapshot?.players?.some(p=>p.actorKind==='dummy'&&!p.practiceAlly&&!p.practiceSiegeOperator);
    $('#practice-ally-call').disabled=!host||frozen;
    // (his menu shows once he is here)
    for(const id of ['follow','stay','wound','remove']){const b=$('#practice-ally-'+id);if(b){b.hidden=!squire;b.disabled=!squire||!host||frozen;}}
    for(const id of ['follow','stay']){const b=$('#practice-ally-'+id);b?.setAttribute('aria-pressed',String(squire?.practiceAlly?.behavior===id));b?.classList.toggle('practice-primary-btn',squire?.practiceAlly?.behavior===id);}
  }
  // PLOT ARMOR: the knight's own, so a Shared Practice guest may wear it too (the room's word on it shown)
  {
    const me=latestSnapshot?.players?.find(p=>p.id===socket.playerId);
    const on=Boolean(me?.plotArmor),armor=$('#practice-plot-armor');
    if(armor){
      armor.textContent=on?'PLOT ARMOR · ON':'PLOT ARMOR · OFF';
      armor.setAttribute('aria-pressed',String(on));
      armor.classList.toggle('practice-primary-btn',on);
      armor.disabled=frozen;
    }
  }
  // The generic Practice button policy above may re-enable buttons inside
  // expandable sections. Restore Shared Practice host authority LAST, for
  // both the selects and the preset buttons within Ultimate Knight drills.
  if(knightPanel)for(const control of knightPanel.querySelectorAll('button,select'))
    control.disabled=Boolean(shared&&latestSnapshot?.sharedPracticeHostId!==socket.playerId||frozen);
  practiceOverlay.querySelector('.practice-tools-unlocked-hint').textContent = socket.inspectionFrozen ? 'P OR RESUME TO CONTINUE' : 'CLICK ARENA TO RESUME';
  practiceOverlay.querySelector('.practice-tools-locked-hint').textContent = touchUi
    ? 'TAP THE TARGET ICON FOR TOOLS'
    : (available ? 'P TO FREEZE · ESC FOR TOOLS' : 'ESC FOR TOOLS');
  const pointerHint = $('#pointer-hint');
  if (pointerHint) {
    if (available) pointerHint.classList.add('hidden');
    pointerHint.textContent = socket.inspectionFrozen ? 'SCENE FROZEN · P TO RESUME' : 'CLICK TO ENTER THE ARENA';
  }
}

$('#practice-panel-toggle')?.addEventListener('click', () => {
  const content = $('#practice-panel-content');
  const toggleBtn = $('#practice-panel-toggle');
  if (!content || !toggleBtn) return;
  const isHidden = content.classList.toggle('hidden');
  toggleBtn.textContent = isHidden ? '+ EXPAND' : '− MINIMIZE';
  toggleBtn.setAttribute('aria-expanded', String(!isHidden));
});

function toggleInspectionFreeze() {
  if (!socket.inspectionAvailable || latestSnapshot?.roomState !== 'PLAYING') return;
  const frozen = !socket.inspectionFrozen;
  // Freeze before releasing focus so a frozen Guard or sword pose remains intact.
  if (!socket.setInspectionFrozen(frozen)) return;
  runtime.syncInspection();
  runtime.input.releaseInputs();
  updateInspectionControls();
}
$('#practice-freeze').addEventListener('click', toggleInspectionFreeze);
$('#practice-step').addEventListener('click', () => socket.stepInspection());
$('#practice-play-frames').addEventListener('click', () => socket.playInspectionFrames(!socket.inspectionFramesPlaying));
document.addEventListener('keydown', event => {
  if (event.code !== 'KeyP' || event.repeat || event.ctrlKey || event.metaKey || event.altKey ||
      /INPUT|TEXTAREA|SELECT/.test(event.target?.tagName)) return;
  if (!socket.inspectionAvailable || !runtime?.playing || router.current !== null) return;
  event.preventDefault();
  event.stopImmediatePropagation();
  toggleInspectionFreeze();
}, { capture: true });
socket.on('inspectionState', updateInspectionControls);

$('#practice-siege-more').addEventListener('click',()=>{
  const story=$('#practice-siege-story');
  const expanded=story.classList.toggle('expanded');
  const toggle=$('#practice-siege-more');
  toggle.setAttribute('aria-expanded',String(expanded));
  $('#practice-siege-story-copy').tabIndex=expanded?0:-1;
  toggle.textContent=expanded?'SHOW LESS':'SHOW MORE';
  if(!expanded)$('#practice-siege-story-copy').scrollTop=0;
});
$('#practice-siege-type').addEventListener('change',updateInspectionControls);
$('#practice-hostile-machine')?.addEventListener('change',updateInspectionControls);
for(const action of ['spawn','reset','remove'])$('#practice-hostile-'+action)?.addEventListener('click',()=>{
  if(latestSnapshot?.mode!=='PRACTICE')return;
  const machine=$('#practice-hostile-machine').value,difficulty=$('#practice-hostile-difficulty').value;
  const skill=$('#practice-hostile-skill')?.value??'auto';
  socket.send({type:'practiceSiegeOpponent',action,machine,difficulty,skill});
});
$('#practice-siege-skill-choices')?.addEventListener('click',event=>{
  const btn=event.target.closest?.('[data-practice-skill]');
  if(!btn||latestSnapshot?.mode!=='PRACTICE')return;
  const machine=$('#practice-siege-type')?.value,slot=SIEGE_SLOT_BY_MACHINE[machine],skill=btn.dataset.practiceSkill;
  if(!slot||!skill)return;
  keepSiegeSkill(slot,skill);
  socket.send({type:'practiceSelectSiegeSkill',machine,skill});
  syncPracticeSiegeSkillChooser(machine);
});
for(const action of ['build','rebuild','dismantle'])$('#practice-'+action+'-bibye').addEventListener('click',async()=>{
  if(preparingSiege)return;const machine=$('#practice-siege-type').value,room=latestSnapshot?.roomCode;
  if((machine==='so-fist-ication'||machine==='fight-and-flight'||machine==='drag-oon')&&action!=='dismantle'){
    preparingSiege=true;updateInspectionControls();$('#practice-siege-type').disabled=true;$('#practice-siege-status').hidden=false;$('#practice-siege-status').textContent='Preparing carriage…';
    const loaded=machine==='drag-oon'
      ?await Promise.all([loadDragOonAsset('master'),loadDragOonDebrisKit(),loadDragOonAsset('wreck')]).then(([m])=>Boolean(m))
      :machine==='fight-and-flight'?await runtime.flightRenderer?.load():await runtime.world?.soFistication?.load(true);
    preparingSiege=false;$('#practice-siege-type').disabled=false;updateInspectionControls();
    if(latestSnapshot?.roomCode!==room||latestSnapshot?.mode!=='PRACTICE')return;
    $('#practice-siege-status').hidden=Boolean(loaded);
    if(!loaded){$('#practice-siege-status').textContent='The carriage could not load. Try Build again.';return;}
  }
  socket.send({type:'practiceSiege',action,machine});
});
const practiceDragOonPanel=$('#practice-dragoon-config');
practiceDragOonPanel?.addEventListener('click',event=>{
  const btn=event.target.closest?.('[data-dragoon-action]');
  if(!btn||latestSnapshot?.mode!=='PRACTICE')return;
  const action=btn.dataset.dragoonAction;
  const val=Number(btn.dataset.dragoonVal);
  if(action==='setFuel')socket.send({type:'practiceDragOon',action,fuel:val});
  else if(action==='setHeat')socket.send({type:'practiceDragOon',action,heat:val});
  else if(action==='setHullHealth')socket.send({type:'practiceDragOon',action,health:val});
  else if(action==='setFlightStage')socket.send({type:'practiceDragOon',action,stage:btn.dataset.dragoonStage});
  else if(action==='presetScenario')socket.send({type:'practiceDragOon',action,preset:btn.dataset.dragoonPreset});
  else socket.send({type:'practiceDragOon',action});
});
practiceDragOonPanel?.addEventListener('change',event=>{
  if(latestSnapshot?.mode!=='PRACTICE')return;
  const el=event.target;
  if(el?.dataset?.dragoonInfusion){
    markPendingDragOon('inf:'+el.dataset.dragoonInfusion,el.value);
    socket.send({type:'practiceDragOon',action:'setInfusionTier',element:el.dataset.dragoonInfusion,tier:Number(el.value)});
  }else if(el?.id==='practice-dragoon-hitboxes'){
    runtime?.setDragOonDebugHitVolumes?.(Boolean(el.checked));
  }
});
$('#shared-practice-copy')?.addEventListener('click',async()=>{
  const code=latestSnapshot?.sharedPractice?latestSnapshot?.roomCode:null;
  if(!code)return;
  try{await navigator.clipboard.writeText(code);$('#shared-practice-copy').textContent='COPIED · '+code;}
  catch{$('#shared-practice-copy').textContent='ROOM CODE · '+code;}
});
$('#shared-practice-to-solo')?.addEventListener('click', () => {
  runMenuAction(menuController.practice(nameInput.value, latestSnapshot?.worldId), SCREEN_IDS.SOLO_MENU);
});
$('#practice-reset').addEventListener('click', () => socket.practiceResetPlayer());
$('#practice-plot-armor')?.addEventListener('click', (event) => {
  socket.send({ type: 'practicePlotArmor', on: event.currentTarget.getAttribute('aria-pressed') !== 'true' });
});
// The yard's folding panels keep how they were left, so a knight need not fold the same ones away every visit
{
  const key = 'ss-practice-panels';
  let kept = {};
  try { kept = JSON.parse(localStorage.getItem(key) ?? '{}') ?? {}; } catch { kept = {}; }
  for (const panel of practiceOverlay?.querySelectorAll('details[id]') ?? []) {
    if (typeof kept[panel.id] === 'boolean') panel.open = kept[panel.id];
    panel.addEventListener('toggle', () => {
      kept[panel.id] = panel.open;
      try { localStorage.setItem(key, JSON.stringify(kept)); } catch { /* private mode: they simply reset */ }
    });
  }
}
$('#practice-move').addEventListener('click', () => {
  const destination = $('#practice-destination').value;
  if (destination) socket.send({ type: 'practiceResetPlayer', destination });
});
$('#practice-passive').addEventListener('click', () => socket.practiceSpawnDummy('PASSIVE'));
$('#practice-guarding').addEventListener('click', () => socket.practiceSpawnDummy('GUARDING'));
$('#practice-fight').addEventListener('click', () => socket.practiceSpawnDummy('FIGHTS_BACK'));
$('#practice-sorcery').addEventListener('click', () => socket.practiceSpawnDummy('SORCERY'));
$('#practice-melee').addEventListener('click', () => socket.practiceSpawnDummy('MELEE'));
$('#practice-runner').addEventListener('click', () => socket.practiceSpawnDummy('RUNNER'));
$('#practice-spellblade').addEventListener('click', () => socket.practiceSpawnDummy('SPELLBLADE'));
// A drill belongs to the local player's chosen Practice setup, not the
// transient server dummy. Persist the entire valid choice and replay it after
// each newly summoned Knight, including after returning from a different game.
const KNIGHT_DRILL_KEY='ss-practice-ultimate-knight-drill-v1';
const knightElements=['fire','frost','gale','lightning','steel'];
const knightConfigPanel=$('#practice-ultimate-knight-config');
const knightDrillDefaults=()=>({selection:'cycle',dance:'each',behavior:'stay',behaviorExplicit:false,enhanced:false,
  stages:Object.fromEntries(knightElements.map(id=>[id,0]))});
function readSavedKnightDrill(){
  let raw=null;
  try{raw=JSON.parse(localStorage.getItem(KNIGHT_DRILL_KEY)||'null');}catch{}
  const result=knightDrillDefaults();
  if(['cycle','sunder','vortex','chivalry','one_hit_of_wonders'].includes(raw?.selection))
    result.selection=raw.selection;
  if(['fire','frost','gale'].includes(raw?.dance))result.dance=raw.dance;
  result.enhanced=raw?.enhanced===true;
  // Old v1 saves carried Follow as an implicit default even when the
  // user never selected it. Migrate that implicit state to the new Stay
  // default, but preserve any explicit Follow choice made after the update.
  result.behaviorExplicit=raw?.behaviorExplicit===true;
  if(raw?.behavior==='stay'||(raw?.behavior==='follow'&&result.behaviorExplicit))
    result.behavior=raw.behavior;
  for(const element of knightElements)
    if([0,1,2].includes(raw?.stages?.[element]))
      result.stages[element]=raw.stages[element];
  return result;
}
let savedKnightDrill=readSavedKnightDrill();
function saveKnightDrill(next){
  savedKnightDrill=next;
  try{localStorage.setItem(KNIGHT_DRILL_KEY,JSON.stringify(next));}catch{}
}
function syncKnightConfigVisibility(selection='cycle'){
  if(!knightConfigPanel)return;
  const showDance=selection==='vortex'||selection==='cycle';
  const showEnhanced=selection!=='vortex';
  const showInfusions=selection==='one_hit_of_wonders'||selection==='cycle';
  for(const el of knightConfigPanel.querySelectorAll('[data-knight-section="dance"]'))el.hidden=!showDance;
  for(const el of knightConfigPanel.querySelectorAll('[data-knight-section="enhanced"]'))el.hidden=!showEnhanced;
  for(const el of knightConfigPanel.querySelectorAll('[data-knight-section="infusions"]'))el.hidden=!showInfusions;
}
function showKnightDrill(next){
  if(!knightConfigPanel)return;
  knightConfigPanel.querySelector('#practice-knight-ultimate').value=next.selection;
  knightConfigPanel.querySelector('#practice-knight-behavior').value=next.behavior;
  const enh=knightConfigPanel.querySelector('#practice-knight-enhanced');
  if(enh)enh.value=next.enhanced?'true':'false';
  knightConfigPanel.querySelector('#practice-knight-dance').value=next.dance;
  for(const select of knightConfigPanel.querySelectorAll('[data-knight-element]'))
    select.value=String(next.stages[select.dataset.knightElement]??0);
  syncKnightConfigVisibility(next.selection);
}
function transmitKnightDrill(next){
  socket.send({type:'practiceUltimateKnightConfig',selection:next.selection});
  socket.send({type:'practiceUltimateKnightConfig',behavior:next.behavior});
  socket.send({type:'practiceUltimateKnightConfig',enhanced:Boolean(next.enhanced)});
  socket.send({type:'practiceUltimateKnightConfig',dance:next.dance});
  for(const element of knightElements)
    socket.send({type:'practiceUltimateKnightConfig',element,tier:next.stages[element]});
}
showKnightDrill(savedKnightDrill);
$('#practice-ultimate-knight').addEventListener('click',()=>{
  socket.practiceSpawnDummy('ULTIMATE_KNIGHT');
  // Commands travel in order on the same Practice transport: the dummy is
  // created before any setting is applied, with no client-only simulation.
  transmitKnightDrill(savedKnightDrill);
});
knightConfigPanel?.addEventListener('change',event=>{
  const field=event.target;
  if(field?.id==='practice-knight-ultimate'){
    saveKnightDrill({...savedKnightDrill,selection:field.value});
    syncKnightConfigVisibility(field.value);
    socket.send({type:'practiceUltimateKnightConfig',selection:field.value});
  }else if(field?.id==='practice-knight-dance'){
    saveKnightDrill({...savedKnightDrill,dance:field.value});
    socket.send({type:'practiceUltimateKnightConfig',dance:field.value});
  }else if(field?.id==='practice-knight-behavior'){
    saveKnightDrill({...savedKnightDrill,behavior:field.value,behaviorExplicit:true});
    socket.send({type:'practiceUltimateKnightConfig',behavior:field.value});
  }else if(field?.id==='practice-knight-enhanced'){
    const enhanced=field.value==='true';
    saveKnightDrill({...savedKnightDrill,enhanced});
    socket.send({type:'practiceUltimateKnightConfig',enhanced});
  }else if(field?.dataset?.knightElement){
    const element=field.dataset.knightElement,tier=Number(field.value);
    saveKnightDrill({...savedKnightDrill,stages:{...savedKnightDrill.stages,[element]:tier}});
    socket.send({type:'practiceUltimateKnightConfig',element,tier});
  }
});
knightConfigPanel?.addEventListener('click',event=>{
  const preset=event.target.closest?.('[data-knight-preset]')?.dataset?.knightPreset;
  if(!preset)return;
  const value=preset==='reset'?0:preset==='partial'?1:preset==='full'?2:null;
  if(value===null)return;
  const next={...savedKnightDrill,stages:Object.fromEntries(knightElements.map(el=>[el,value]))};
  saveKnightDrill(next);showKnightDrill(next);
  socket.send({type:'practiceUltimateKnightConfig',preset});
});
$('#practice-st-perry')?.addEventListener('click', () => socket.practiceSpawnDummy('ST_PERRY'));
$('#practice-canonization')?.addEventListener('click', () => socket.practiceSpawnDummy('CANONIZATION'));
$('#practice-remove').addEventListener('click', () => socket.practiceRemoveDummy());
// Squire Lowe Lee, Practice's ally (shared/sim/practiceAlly.mjs): beside the drill dummy, not instead of it
for (const [id, action] of [['call', 'spawn'], ['follow', 'follow'], ['stay', 'stay'], ['wound', 'wound'], ['remove', 'remove']])
  $('#practice-ally-' + id)?.addEventListener('click', () => socket.send({ type: 'practiceAlly', action }));
// Practice Ultimate is always charged by authoritative room state.
// No Ready Ultimate button or extra activation is needed.
const practiceOneHit=$('#practice-one-hit');
practiceOneHit?.addEventListener('change',event=>{
  const target=event.target;
  if(target?.dataset?.oneHitElement){
    pendingOneHitTier(target.dataset.oneHitElement,target.value);
    practiceOneHitCommand({
      action:'level',element:target.dataset.oneHitElement,tier:Number(target.value),
    });
  }
  else if(target?.id==='practice-one-hit-unlimited'){
    pendingOneHitRetention={value:target.checked,until:performance.now()+6500};
    practiceOneHitCommand({action:'enabled',enabled:target.checked});
  }
});
practiceOneHit?.addEventListener('click',event=>{
  const button=event.target.closest?.('button');
  if(!button)return;
  if(button.dataset.oneHitPreset){
    const values=({...ONE_HIT_PRESETS,reset:ONE_HIT_PRESETS.simple})[button.dataset.oneHitPreset];
    if(values)for(const [element,tier]of Object.entries(values))pendingOneHitTier(element,tier);
    practiceOneHitCommand({action:'preset',preset:button.dataset.oneHitPreset});
  }else if(button.dataset.oneHitAction){
    if(button.dataset.oneHitAction==='natural')pendingOneHitTiers.clear();
    if(button.dataset.oneHitAction==='aerial')pendingOneHitTier('gale',2);
    practiceOneHitCommand({action:button.dataset.oneHitAction});
  }
});

$('#practice-leave').addEventListener('click', () => returnToMenu());

const perryDialogue = $('#perry-dialogue');
const perryDialogueText = $('#perry-dialogue-text');
const perryDialogueClose = $('#perry-dialogue-close');
const perryDialogueForm = $('#perry-dialogue-form');
const perryDialogueInput = $('#perry-dialogue-input');
const perryCanonizeBtn = $('#perry-canonize-btn');
const perryCanonizePrompt = $('#perry-canonization-prompt');
const practiceCanonizationBtn = $('#practice-canonization');
const perryDialogueOptions = $('#perry-dialogue-options');
const perryDialogueCard = document.querySelector('.perry-dialogue-card');
const perryDialogueHud = $('#hud');

// While Perry's card is open on touch, its HUD layer must sit above the
// full-screen movement/aim surface; restore the normal order when it closes.
function setPerryDialogueVisible(visible) {
  perryDialogue?.classList.toggle('hidden', !visible);
  perryDialogueHud?.classList.toggle('perry-dialogue-active', visible);
}

if (perryDialogueCard) {
  for (const ev of ['mousedown', 'mouseup', 'click', 'pointerdown', 'pointerup', 'touchstart', 'touchmove', 'touchend']) {
    perryDialogueCard.addEventListener(ev, (e) => e.stopPropagation());
  }
}

perryDialogueClose?.addEventListener('click', (e) => {
  e.stopPropagation();
  setPerryDialogueVisible(false);
  socket.practicePerryDismiss();
});

perryDialogueForm?.addEventListener('submit', (e) => {
  e.preventDefault();
  e.stopPropagation();
  const val = perryDialogueInput?.value?.trim();
  if (val) {
    socket.practicePerryAnswer(val);
    if (perryDialogueInput) perryDialogueInput.value = '';
  }
});

perryCanonizeBtn?.addEventListener('click', (e) => {
  e.stopPropagation();
  socket.practiceSpawnDummy('CANONIZATION');
});

function updateStPerryUI(snapshot) {
  if (snapshot?.mode !== 'PRACTICE') {
    setPerryDialogueVisible(false);
    practiceCanonizationBtn?.classList.add('hidden');
    return;
  }
  const dummy = snapshot.players?.find((p) => p.actorKind === 'dummy' && !p.practiceAlly);
  const isPerry = dummy?.practiceMode === 'ST_PERRY';
  const isCanonized = dummy?.practiceMode === 'CANONIZATION';
  const perryData = dummy?.stPerry;
  const myId = window.__ssRuntime?.localAuth?.id || socket?.playerId;

  const localPlayer = snapshot.players?.find((p) => p.id === myId) || window.__ssRuntime?.localAuth;
  const isOperatingSiege = Boolean(localPlayer?.operatingRamId || localPlayer?.operatingBallistaId || localPlayer?.operatingFightFlightId);
  const isInCombat = Boolean(
    localPlayer?.attackActive ||
    dummy?.attackActive ||
    (perryData?.playerHits ?? 0) > 0 ||
    (dummy?.health ?? 100) < 100
  );
  let isNearPerry = true;
  if (localPlayer?.position && dummy?.position) {
    const distSq = (localPlayer.position.x - dummy.position.x) ** 2 + (localPlayer.position.z - dummy.position.z) ** 2;
    if (distSq > 144) isNearPerry = false; // > 12m
  }

  const shouldShowDialogue = isPerry &&
    perryData?.dialogue &&
    !perryData.dialogue.dismissed &&
    !isOperatingSiege &&
    !isInCombat &&
    isNearPerry;

  setPerryDialogueVisible(Boolean(shouldShowDialogue));

  if (shouldShowDialogue) {
    if (perryDialogueText && perryData.dialogue.lastLine) {
      perryDialogueText.textContent = `"${perryData.dialogue.lastLine}"`;
    }

    const choices = perryData.dialogue.choices;
    if (perryDialogueOptions && Array.isArray(choices) && choices.length > 0) {
      const serialized = choices.join('|||');
      if (perryDialogueOptions.dataset.rendered !== serialized) {
        perryDialogueOptions.dataset.rendered = serialized;
        perryDialogueOptions.innerHTML = '';
        for (const choice of choices) {
          const btn = document.createElement('button');
          btn.className = 'perry-option-btn';
          btn.type = 'button';
          btn.textContent = `"${choice}"`;
          btn.dataset.answer = choice;
          btn.addEventListener('click', (e) => {
            e.stopPropagation();
            if (btn.disabled) return;
            for (const b of perryDialogueOptions.querySelectorAll('.perry-option-btn')) {
              b.disabled = true;
            }
            setTimeout(() => {
              for (const b of perryDialogueOptions.querySelectorAll('.perry-option-btn')) {
                b.disabled = false;
              }
            }, 350);
            socket.practicePerryAnswer(choice);
          });
          perryDialogueOptions.appendChild(btn);
        }
      }
    }

    const isSolved = Boolean(perryData.dialogue.solved);
    if (perryDialogueOptions) {
      perryDialogueOptions.hidden = isSolved;
      perryDialogueOptions.classList.toggle('hidden', isSolved);
    }
    if (perryDialogueForm) {
      perryDialogueForm.hidden = isSolved;
      perryDialogueForm.classList.toggle('hidden', isSolved);
    }
  }

  const unlocked = Boolean(
    perryData?.unlockedPlayers
      ? (myId && perryData.unlockedPlayers.includes(myId))
      : perryData?.unlocked
  );
  if (practiceCanonizationBtn) {
    practiceCanonizationBtn.classList.toggle('hidden', !unlocked);
  }
  if (perryCanonizePrompt) {
    perryCanonizePrompt.classList.toggle('hidden', !unlocked);
  }
}

// into a fight: the blade comes out of its scabbard (once per room: not again on a reconnect to the same one)
let drawnFor = null;
socket.on('joined', (message) => {
  // A fresh joined acknowledgement can legitimately be for the room we just left.
  if (message.roomCode !== socket.roomCode) return;
  leftRoom = null;
  $('#lobby-error').textContent = '';
  $('#lobby-rules').open = false;
  $('#lobby .banner-scroll').scrollTop = 0;
  showMenuError('');
  if (message.roomState !== 'WAITING' || !message.minHumans || message.mode === 'BOT_DUEL' || message.mode === 'DUEL') ensureRuntime();
  if (drawnFor !== message.roomCode) {
    drawnFor = message.roomCode;
    if (!tutorialSession && message.mode !== 'TUTORIAL') sound.play(unsheatheRecipe(), { gain: 0.95 });
  }
  if (latestLobby?.roomCode !== message.roomCode) latestSnapshot = null;
  latestLobby = message;
  currentRoomState = message.roomState;
  // a seeker moved into a bot duel while already in the arena is ready at once (no second click)
  if (message.mode === 'BOT_DUEL' && runtime?.input?.enabled) socket.arenaReady(true);
  if (message.roomState === 'PLAYING' || message.mode === 'DUEL') {
    // a matchmade duel skips the lobby: the challenger card plays over the arena
    route(SCREEN_IDS.PLAYING);
    hud.hide();
  } else {
    updateLobby(message);
    route(SCREEN_IDS.LOBBY);
    hud.hide();
  }
});

socket.on('lobby', (message) => {
  if (fromLeftRoom(message)) return;
  $('#lobby-error').textContent = '';
  updateLobby(message);
  syncChallenge(message);
  if (router.current !== SCREEN_IDS.LOBBY && message.roomState !== 'PLAYING' && message.roomState !== 'FINISHED' && message.mode !== 'DUEL') route(SCREEN_IDS.LOBBY);
});

// the gate opens when a countdown gives way to the match (also for duels, which never leave the arena view)
let lastRoomKey = null;
function noteRoomState(snapshot) {
  const key = `${snapshot.roomCode}:${snapshot.roomState}`;
  const [room, state] = (lastRoomKey ?? ':').split(':');
  if (snapshot.roomState === 'PLAYING' && room === snapshot.roomCode && (state === 'COUNTDOWN' || state === 'REMATCH_COUNTDOWN')) openArenaGate(snapshot);
  lastRoomKey = key;
}

// Team territory telemetry and machine selection use the *same* authoritative
// snapshot for both LocalHost and multiplayer, never estimated cooldowns.
const hgStatus = $('#high-grounds-status');
const hgFoundryPicker=$('#high-grounds-foundry-picker');
const hgFoundryHint=$('#high-grounds-foundry-hint');
const hgFoundry = $('#high-grounds-foundry');
const hgFoundryState = $('#high-grounds-foundry-state');
let preparingHighGroundsMachine = false;
async function chooseHighGroundsMachine(machine) {
  if (preparingHighGroundsMachine || paused || latestSnapshot?.mode !== 'HIGH_GROUNDS' ||
      latestSnapshot?.roomState !== 'PLAYING') return;
  const button=hgFoundry?.querySelector('[data-high-grounds-machine="'+machine+'"]');
  const me=latestSnapshot.players?.find(p=>p.id===socket.playerId);
  const choice=highGroundsFoundryView(latestSnapshot,me,latestSnapshot.serverTime);
  if (!choice.visible || choice.disabled?.[machine] || !button || button.disabled) return;
  const room=latestSnapshot.roomCode;
  // As in Practice, preload the authored 3D machine before committing a build.
  // Remote clients also auto-load from the authoritative snapshot.
  if (machine === 'fight-and-flight' || machine === 'so-fist-ication') {
    preparingHighGroundsMachine=true;
    if (hgFoundryHint) hgFoundryHint.textContent='PREPARING SIEGE MACHINE…';
    for(const item of hgFoundry.querySelectorAll('[data-high-grounds-machine]')) item.disabled=true;
    let loaded=false;
    try {
      loaded=machine==='fight-and-flight'
        ? Boolean(await runtime?.flightRenderer?.load())
        : Boolean(await runtime?.ramRenderer?.load(true));
    } catch { loaded=false; }
    preparingHighGroundsMachine=false;
    if (latestSnapshot?.roomCode!==room || latestSnapshot?.roomState!=='PLAYING' || paused) return;
    if (!loaded) {
      hud.flashText('SIEGE MODEL COULD NOT LOAD · TRY AGAIN', 'danger', 2600);
      updateHighGroundsHud(latestSnapshot);
      return;
    }
  }
  if (latestSnapshot?.roomCode!==room) return;
  socket.highGroundsBuild(machine);
  if(hgFoundryHint)hgFoundryHint.textContent='BUILD ORDER SENT · AWAITING FOUNDRY';
  if(hgFoundryPicker)hgFoundryPicker.open=false;
}
// (a build that fails here says so: it used to throw inside this promise and vanish without a word)
function orderHighGroundsMachine(machine) {
  chooseHighGroundsMachine(machine).catch((error) => {
    preparingHighGroundsMachine = false;
    console.error('High Grounds build order failed', error);
    hud.flashText('THE FOUNDRY COULD NOT TAKE THAT ORDER · TRY AGAIN', 'danger', 2600);
    if (latestSnapshot) updateHighGroundsHud(latestSnapshot);
  });
}
hgFoundry?.addEventListener('click', (event) => {
  const button = event.target.closest?.('[data-high-grounds-machine]');
  if (button && !button.disabled) orderHighGroundsMachine(button.dataset.highGroundsMachine);
});
// High Grounds uses Breakthrough's objective HUD; the foundry is contextual.
function updateHighGroundsHud(snapshot) {
  hgStatus?.classList.add('hidden'); // retire duplicate five-site text banner
  const me=snapshot.players?.find(p=>p.id===socket.playerId);
  const view=highGroundsFoundryView(snapshot,me,snapshot.serverTime);
  hgFoundry?.classList.toggle('hidden',!view.visible);
  if(!view.visible){if(hgFoundryPicker)hgFoundryPicker.open=false;return;}
  hgFoundryState.textContent=view.status;
  if(hgFoundryHint)hgFoundryHint.textContent=preparingHighGroundsMachine
    ? 'PREPARING SIEGE MACHINE…'
    : view.hint;
  for(const button of hgFoundry.querySelectorAll('[data-high-grounds-machine]'))
    button.disabled=preparingHighGroundsMachine||Boolean(view.disabled?.[button.dataset.highGroundsMachine]);
}
// Desktop has pointer lock: 7/8/9 operate the same authoritative foundry as touch.
document.addEventListener('keydown',event=>{
  const machine=HIGH_GROUNDS_MACHINE_KEYS[event.code];
  if(!machine||event.repeat||event.altKey||event.ctrlKey||event.metaKey||paused||
    router.current!==null||hgFoundry?.classList.contains('hidden')||
    event.target?.closest?.('input,textarea,select,[role="dialog"]'))return;
  const button=hgFoundry.querySelector('[data-high-grounds-machine="'+machine+'"]');
  if(!button||button.disabled)return;
  event.preventDefault();
  orderHighGroundsMachine(machine);
});

socket.on('snapshot', (snapshot) => {
  if(snapshot.roomCode===latestSnapshot?.roomCode&&((snapshot.bibyeRevision??0)<(latestSnapshot?.bibyeRevision??0)||(snapshot.soFistRevision??0)<(latestSnapshot?.soFistRevision??0)))return;
  if (fromLeftRoom(snapshot) || (leftRoom !== null && !socket.roomCode)) return;
  latestSnapshot = snapshot;
  // A waiting room uses the menu scene. Don't build a second WebGL world
  // or reroute the form for every network tick while choosing rules.
  if (snapshot.roomState === 'WAITING' && router.current === SCREEN_IDS.LOBBY
      && snapshot.mode !== 'BOT_DUEL' && latestLobby?.roomState === 'WAITING') return;
  updateHighGroundsHud(snapshot);
  if (new URLSearchParams(location.search).has('debug')) globalThis.__ssSnapshot = snapshot;
  ensureRuntime();
  noteRoomState(snapshot);
  currentRoomState = snapshot.roomState;
  if (snapshot.roomState === 'WAITING' || snapshot.roomState === 'COUNTDOWN' || snapshot.roomState === 'REMATCH_COUNTDOWN') {
    const duel = snapshot.mode === 'DUEL';
    // keep the arena focused through a bot duel's or a matchmade duel's countdown
    const preservePointerLock = (snapshot.mode === 'BOT_DUEL' || duel)
      && (snapshot.roomState === 'WAITING' || snapshot.roomState === 'COUNTDOWN');
    closePause({ resumeArena: false });
    runtime.setPlaying(false, { preservePointerLock });
    hud.hide();
    setPracticeVisible(false);
    updateLobby(snapshot);
    syncChallenge(snapshot);
    if (duel || router.current !== SCREEN_IDS.LOBBY) route(duel ? SCREEN_IDS.PLAYING : SCREEN_IDS.LOBBY);
  } else if (snapshot.roomState === 'PLAYING') {
    ending.fought = `${snapshot.roomCode}:${snapshot.matchStartedAt}`;
    runtime.setPlaying(true);
    hideChallenge();
    route(SCREEN_IDS.PLAYING);
    hud.show();
    setPracticeVisible(snapshot.mode === 'PRACTICE');
    updateStPerryUI(snapshot);
  } else if (snapshot.roomState === 'FINISHED') {
    hideChallenge();
    arenaGate.classList.add('hidden');
    closePause({ resumeArena: false });
    runtime.setPlaying(false);
    hud.hide();
    setPracticeVisible(false);
    if (endingPlays(snapshot)) { soundTheEnd(snapshot); route(SCREEN_IDS.PLAYING); return; }
    updateEnd(snapshot);
    route(SCREEN_IDS.END_SCREEN);
  }
});

socket.on('events', ({ events }) => {
  if (!events || !Array.isArray(events)) return;
  const myId = window.__ssRuntime?.localAuth?.id || socket?.playerId;
  for (const ev of events) {
    if (ev.type === 'stPerryDialogue') {
      if (!ev.playerId || ev.playerId === myId) {
        hud.subtitle({ text: ev.text, name: ev.speaker ?? 'St. Perry the Prodigious', seconds: 3.5 });
      }
    } else if (ev.type === 'stPerryUnlocked') {
      if (!ev.playerId || ev.playerId === myId) {
        hud.addFeed(ev.message ?? 'CANONIZATION UNLOCKED!', 'sword');
      }
    } else if (ev.type === 'stPerryPlainUnlocked') {
      if (!ev.playerId || ev.playerId === myId) {
        hud.addFeed(ev.message ?? 'PRESTIGE HERALD EARNED: ST. PERRY THE PLAIN!', 'shield');
      }
    } else if (ev.type === 'spellbladeLine') {
      if (!ev.playerId || ev.playerId === myId) {
        hud.subtitle({ text: ev.text, name: ev.speaker ?? 'Spellblade', seconds: 4.5 });
      }
    }
  }
});

socket.on('resumeFailed', () => {
  latestLobby = null;
  latestSnapshot = null;
  runtime?.setPlaying(false);
  runtime?.setPlayerId(null);
  hud.hide();
  setPracticeVisible(false);
  showMenuError('Previous arena session expired. Choose a new match.');
  route(invitedRoom ? SCREEN_IDS.PRIVATE_MENU : SCREEN_IDS.MAIN_MENU);
});

socket.on('error', (message) => {
  // The host rejected the request: allow correction and an intentional retry.
  soloActivation.release(); mettleActivation.release(); privateActivation.release();
  const errorText = message.message || 'Could not enter that match.';
  if (router.current === SCREEN_IDS.LOBBY && socket.roomCode) { $('#lobby-error').textContent=errorText; return; }
  if (!shouldRouteSocketError(socket.roomCode, latestSnapshot)) {
    // (a refusal a tile or the gauge already shows is not shouted again: quietRefusals.mjs)
    if (isQuietRefusal(errorText)) return;
    hud.flashText(errorText.toUpperCase(), 'danger');
    return;
  }
  showMenuError(errorText);
  hud.hide();
  setPracticeVisible(false);
  route(pendingFailureScreen);
});

// --- the multiplayer server's state, on the front door: online play waits for it, solo play never does ---
const linkStatus = $('#link-status');
const linkMark = $('[data-link-mark]');
const LINK_MARK = Object.freeze({ online: 'Multiplayer online', waking: 'Multiplayer waking', offline: 'Multiplayer offline', connecting: 'Reaching multiplayer' });
const ONLINE_COMMANDS = ['#quick-play', '#private-button'];
const seekDuelCopy = $('#seek-duel small');
const SEEK_COPY = seekDuelCopy?.textContent ?? '';
const siegeSeekBtn = $('#siege-seek');
const siegeSeekCopy = $('#siege-seek-copy');
const SIEGE_SEEK_COPY = siegeSeekCopy?.textContent ?? 'Online · 1v1 · 3 rounds · Rotating battlefield';
const siegePlayBotsBtn = $('#siege-play-bots');
function renderLinkStatus(status) {
  const view = linkStatusView(status);
  linkStatus.classList.toggle('hidden', !view.title);
  linkStatus.classList.toggle('offline', view.tone === 'offline');
  linkStatus.querySelector('.link-title').textContent = view.title;
  linkStatus.querySelector('.link-note').textContent = view.note;
  linkStatus.title = view.detail;
  for (const selector of ONLINE_COMMANDS) $(selector)?.classList.toggle('needs-server', view.tone === 'offline');
  // (and the server's state in a word at the banner's foot: what the link really is, nothing more)
  const markLabel = view.tone === 'dormant' ? 'Multiplayer on demand' : (LINK_MARK[view.tone] ?? LINK_MARK.connecting);
  linkMark.dataset.tone = view.tone;
  linkMark.querySelector('[data-link-mark-label]').textContent = markLabel;
  linkMark.title = markLabel;
  if (seekDuelCopy) seekDuelCopy.textContent = (view.online || view.tone === 'dormant') ? SEEK_COPY : 'If multiplayer is unavailable, a bot steps in';
  const siegeOnline = view.tone !== 'offline';
  if (siegeSeekBtn) {
    siegeSeekBtn.disabled = !siegeOnline;
    siegeSeekBtn.setAttribute('aria-disabled', String(!siegeOnline));
    siegeSeekBtn.classList.toggle('needs-server', !siegeOnline);
    siegeSeekBtn.classList.toggle('primary-command', siegeOnline);
  }
  if (siegeSeekCopy) siegeSeekCopy.textContent = siegeOnline ? SIEGE_SEEK_COPY : 'Multiplayer offline — Play with Bots remains ready';
  siegePlayBotsBtn?.classList.toggle('primary-command', !siegeOnline);
  requestAnimationFrame(updateMenuScrollCue);
}
// the herald's banner, when the server answers after keeping everyone waiting
const heraldToast = $('#herald-toast');
let heraldTimer = null;
function announceChallengers() {
  heraldToast.querySelector('b').textContent = LINK_RESTORED.title;
  heraldToast.querySelector('small').textContent = LINK_RESTORED.note;
  heraldToast.classList.remove('hidden', 'leaving');
  // the challenger's call: drum, choir and the horn's D-A-D
  music.stinger('challenge', { gain: 0.75 });
  clearTimeout(heraldTimer);
  heraldTimer = setTimeout(() => {
    heraldToast.classList.add('leaving');
    heraldTimer = setTimeout(() => heraldToast.classList.add('hidden'), 500);
  }, 5200);
}
socket.on('status', ({ status, was }) => {
  renderLinkStatus(status);
  if (status !== 'online' || !(was === 'offline' || was === 'waking')) return;
  // back mid-match: nobody is pulled out, the word comes over the fight; the next choice simply goes online
  if (runtime && router.current === null) hud.flashText(LINK_RESTORED.title, 'ready', 2400);
  else announceChallengers();
});
socket.on('notice', ({ text }) => {
  if (router.current === SCREEN_IDS.PRIVATE_MENU || router.current === SCREEN_IDS.ROOMS_MENU) {
    privateActivation.release();
    showMenuError(text);
  } else hud.flashText(text.toUpperCase(), 'danger', 2600);
});
renderLinkStatus(socket.status);
$('#link-retry').addEventListener('click', () => socket.retryNow());

socket.on('connection', ({ connected }) => {
  // every connection carries the Armory's spell (the server keeps it for the rooms this connection joins)
  if (connected) transmitLoadout();
  if (!connected && runtime) hud.flashText('RECONNECTING…', 'danger');
});

route(invitedRoom ? SCREEN_IDS.PRIVATE_MENU : SCREEN_IDS.MAIN_MENU);

// On startup, solo play, tutorial, and local menus begin immediately with zero network requests.
// A remote connection is established on demand when deliberately requesting multiplayer or resuming an active match.
async function connectInitialSession() {
  if (autoSolo === 'BREAKTHROUGH') {
    runMenuAction(menuController.breakthrough(nameInput.value), SCREEN_IDS.SOLO_MENU);
    return;
  }
  if (autoSolo === 'BOT_DUEL') {
    runMenuAction(menuController.botDuel(nameInput.value), SCREEN_IDS.SOLO_MENU);
    return;
  }
  if (autoSolo === 'PRACTICE') {
    runMenuAction(menuController.practice(nameInput.value), SCREEN_IDS.SOLO_MENU);
    return;
  }
  if (invitedRoom) {
    route(SCREEN_IDS.PRIVATE_MENU);
    return;
  }

  const hadSession = Boolean(socket.token && localStorage.getItem('ss-room-code'));
  if (hadSession) {
    const reached = await Promise.race([
      socket.connect({ timeoutMs: 2500 }),
      new Promise((resolve) => {
        const off = socket.on('connection', ({ connected }) => {
          off();
          resolve(connected);
        });
      }),
    ]);
    if (reached) {
      setTimeout(() => {
        if (!socket.playerId) route(SCREEN_IDS.MAIN_MENU);
      }, 500);
      return;
    }
  }

  route(SCREEN_IDS.MAIN_MENU);
}
void connectInitialSession();

function escapeHtml(value) {
  return String(value).replace(/[&<>'"]/g, (character) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;',
  })[character]);
}
