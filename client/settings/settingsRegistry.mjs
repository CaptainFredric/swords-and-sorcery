import { isSpell } from '../../shared/src/spells.mjs';
import { EMOTES, emoteAction } from '../../shared/sim/emotes.mjs';
import { normalizePreparedSpells, DEFAULT_PREPARED_SPELLS } from '../../shared/src/preparedSpells.mjs';
import { SIEGE_LOADOUT_DEFAULT, SIEGE_SKILL_OPTIONS, SIEGE_SKILL_NAMES, MEDESCISION_INFUSION_DEFAULT, normalizeMedescisionInfusions } from '../../shared/src/siegeLoadout.mjs';
const siegeChoices=machine=>SIEGE_SKILL_OPTIONS[machine].map(value=>({value,label:SIEGE_SKILL_NAMES[value]}));
// Everything a player can set, declared in one place. The Settings screen, saving, loading and validation all follow
// from these declarations, so a new feature only has to declare what it needs:
//
//   registry.defineSection({ id: 'loadout', label: 'LOADOUT', order: 40 })
//   registry.defineSetting({ id: 'loadout.relic', section: 'loadout', label: 'Relic', type: 'choice',
//                            options: [{ value: 'none', label: 'None' }], default: 'none' })
//   registry.defineAction({ id: 'ability.frostNova', label: 'Frost Nova', group: 'Abilities', keys: ['KeyF'] })
//
// and the new tab, row or key binding appears on the Settings screen, with its value saved and validated. Setting
// types: 'range' { min, max, step, unit }, 'toggle', 'choice' { options: [{ value, label }] }. `devices: 'touch'` or
// 'desktop' shows a row only on that kind of device; `touchDefault` is the default on a phone or tablet instead (the
// store is told which it is on); `group` puts rows under a heading within their section. A section
// with `screen: 'armory'` (or any other screen of its own) keeps its values here but is shown elsewhere, not as a tab.
// Actions are key (or mouse button) bindings, shown on the Controls tab; InputController fires them by id.

const SETTING_TYPES = new Set(['range', 'toggle', 'choice', 'array']);

export class SettingsRegistry {
  constructor() {
    this.sections = new Map();
    this.settings = new Map();
    this.actions = new Map();
  }

  defineSection({ id, label, order = 100, screen = null }) {
    if (!id || !label) throw new Error('A section needs an id and a label');
    this.sections.set(id, { id, label, order, screen });
    return this;
  }

  defineSetting(definition) {
    const { id, section, label, type } = definition;
    if (!id || !label || !SETTING_TYPES.has(type)) throw new Error(`Setting ${id}: needs an id, a label and a type`);
    if (!this.sections.has(section)) throw new Error(`Setting ${id}: unknown section ${section}`);
    if (this.settings.has(id)) throw new Error(`Setting ${id} is already defined`);
    if (type === 'range' && !(definition.max > definition.min)) throw new Error(`Setting ${id}: range needs min < max`);
    if (type === 'choice' && !definition.options?.some((option) => option.value === definition.default)) {
      throw new Error(`Setting ${id}: its default must be one of its options`);
    }
    if (type === 'choice' && 'touchDefault' in definition && !definition.options.some((option) => option.value === definition.touchDefault)) {
      throw new Error(`Setting ${id}: its touch default must be one of its options`);
    }
    if (type === 'array' && (typeof definition.validate !== 'function' || !Array.isArray(definition.default))) {
      throw new Error(`Setting ${id}: array needs a default and validator`);
    }
    this.settings.set(id, { order: this.settings.size, ...definition });
    return this;
  }

  defineAction({ id, label, group = 'Actions', keys = [], order = null }) {
    if (!id || !label) throw new Error('An action needs an id and a label');
    if (this.actions.has(id)) throw new Error(`Action ${id} is already defined`);
    this.actions.set(id, { id, label, group, keys: keys.slice(0, 2), order: order ?? this.actions.size });
    return this;
  }

  /** The sections that have something to show on this device, in order. */
  sectionList(device = 'desktop') {
    return [...this.sections.values()]
      .filter((section) => !section.screen)
      .filter((section) => this.settingsIn(section.id, device).length || (section.id === 'controls' && device === 'desktop' && this.actions.size))
      .sort((a, b) => a.order - b.order);
  }

  settingsIn(sectionId, device = 'desktop') {
    return [...this.settings.values()]
      .filter((setting) => setting.section === sectionId && (!setting.devices || setting.devices === device))
      .sort((a, b) => a.order - b.order);
  }

  actionList() {
    return [...this.actions.values()].sort((a, b) => a.order - b.order);
  }

  /** A setting's default: on a phone or tablet (`device` 'touch'), its touch default if it has one. */
  defaultValue(id, device = 'desktop') {
    const setting = this.settings.get(id);
    const value = device === 'touch' && setting && 'touchDefault' in setting ? setting.touchDefault : setting?.default;
    return Array.isArray(value) ? [...value] : value;
  }

  defaultBindings() {
    return Object.fromEntries(this.actionList().map((action) => [action.id, [...action.keys]]));
  }

  /** A stored value made safe to use: clamped, stepped and checked against the options, or the default. */
  validate(id, value, device = 'desktop') {
    const setting = this.settings.get(id);
    if (!setting) return value;
    if (setting.type === 'array') return setting.validate(value);
    if (setting.type === 'toggle') return typeof value === 'boolean' ? value : setting.default;
    if (setting.type === 'choice') return setting.options.some((option) => option.value === value) ? value : this.defaultValue(id, device);
    const number = Number(value);
    if (!Number.isFinite(number)) return setting.default;
    const step = setting.step ?? 1;
    const stepped = Math.round((number - setting.min) / step) * step + setting.min;
    return Number(Math.min(setting.max, Math.max(setting.min, stepped)).toFixed(4));
  }
}

// --- key names ----------------------------------------------------------------------------------------------------

const KEY_LABELS = {
  Space: 'SPACE', Tab: 'TAB', Enter: 'ENTER', Backspace: 'BKSP', CapsLock: 'CAPS',
  ShiftLeft: 'L-SHIFT', ShiftRight: 'R-SHIFT', ControlLeft: 'L-CTRL', ControlRight: 'R-CTRL', AltLeft: 'L-ALT', AltRight: 'R-ALT',
  ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→',
  Backquote: '`', Minus: '-', Equal: '=', BracketLeft: '[', BracketRight: ']', Backslash: '\\', Semicolon: ';', Quote: "'",
  Comma: ',', Period: '.', Slash: '/',
  Mouse0: 'LMB', Mouse1: 'MMB', Mouse2: 'RMB', Mouse3: 'MB4', Mouse4: 'MB5',
};

/** How a key code reads on a key chip: KeyQ -> Q, Digit1 -> 1, Mouse0 -> LMB. */
export function keyLabel(code) {
  if (!code) return '-';
  if (KEY_LABELS[code]) return KEY_LABELS[code];
  if (/^Key[A-Z]$/.test(code)) return code.slice(3);
  if (/^Digit\d$/.test(code)) return code.slice(5);
  if (/^Numpad\d$/.test(code)) return `NUM ${code.slice(6)}`;
  if (/^F\d{1,2}$/.test(code)) return code;
  return code.replace(/(Left|Right)$/, '').toUpperCase().slice(0, 8);
}

// keys the game keeps for itself: Escape opens the menu, F3 the debug overlay
export const RESERVED_KEYS = Object.freeze(['Escape', 'F3']);

export function isBindableCode(code) {
  return typeof code === 'string' && code.length > 0 && code.length <= 24 && !RESERVED_KEYS.includes(code)
    && /^(Key[A-Z]|Digit\d|Numpad\w+|F\d{1,2}|Mouse[0-4]|Arrow(Up|Down|Left|Right)|Space|Tab|Enter|Backspace|CapsLock|(Shift|Control|Alt|Meta)(Left|Right)|Backquote|Minus|Equal|Bracket(Left|Right)|Backslash|Semicolon|Quote|Comma|Period|Slash|Insert|Delete|Home|End|Page(Up|Down))$/.test(code);
}

// --- the game's own settings --------------------------------------------------------------------------------------

export const registry = new SettingsRegistry();

registry
  .defineSection({ id: 'audio', label: 'SOUND', order: 10 })
  .defineSection({ id: 'controls', label: 'CONTROLS', order: 20 })
  .defineSection({ id: 'display', label: 'DISPLAY', order: 30 })
  // what the Spellblade carries into a fight: chosen in the Armory, its own screen
  .defineSection({ id: 'loadout', label: 'ARMORY', order: 40, screen: 'armory' });

registry
  .defineSetting({ id: 'audio.muted', section: 'audio', label: 'Sound', type: 'toggle', default: false, invert: true, hint: 'M turns it on and off' })
  .defineSetting({ id: 'audio.master', section: 'audio', label: 'Master volume', type: 'range', min: 0, max: 100, step: 5, unit: '%', default: 80 })
  .defineSetting({ id: 'audio.effects', section: 'audio', label: 'Blows and spells', type: 'range', min: 0, max: 100, step: 5, unit: '%', default: 100 })
  .defineSetting({ id: 'audio.voice', section: 'audio', label: 'Spellblade voices', type: 'range', min: 0, max: 100, step: 5, unit: '%', default: 100 })
  .defineSetting({ id: 'audio.ambience', section: 'audio', label: 'Wind and bells', type: 'range', min: 0, max: 100, step: 5, unit: '%', default: 100 })
  .defineSetting({ id: 'audio.subtitles', section: 'audio', label: 'Subtitles', type: 'toggle', default: true, hint: 'What the Spellblades say, written out as they say it' })
  .defineSetting({ id: 'audio.musicMuted', section: 'audio', group: 'Music', label: 'Music', type: 'toggle', default: false, invert: true, hint: 'N turns it on and off' })
  .defineSetting({ id: 'audio.music', section: 'audio', group: 'Music', label: 'Music volume', type: 'range', min: 0, max: 100, step: 5, unit: '%', default: 55 })
  .defineSetting({
    id: 'audio.soundtrack',
    section: 'audio',
    group: 'Music',
    label: 'Soundtrack',
    type: 'choice',
    options: [
      { value: 'adaptive', label: 'Adaptive' },
      { value: 'battle', label: 'Sheer Stabbornness' },
      { value: 'march', label: 'The Keep Holds' },
      { value: 'vigil', label: "Sunderer's Vigil" },
      { value: 'siege', label: 'Iron Against Stone' },
      { value: 'hall', label: 'Decideyard' },
    ],
    default: 'adaptive',
    hint: 'Adaptive follows the fight; the others keep to one theme',
  });

registry
  .defineSetting({ id: 'controls.mouseSensitivity', section: 'controls', label: 'Mouse sensitivity', type: 'range', min: 0.2, max: 3, step: 0.05, unit: '×', default: 1, devices: 'desktop' })
  .defineSetting({ id: 'controls.touchSensitivity', section: 'controls', label: 'Look sensitivity', type: 'range', min: 0.3, max: 2.5, step: 0.05, unit: '×', default: 1, devices: 'touch' })
  .defineSetting({ id: 'controls.ramSensitivity', section: 'controls', label: 'Ram mounted look', description: 'Multiplies your normal look sensitivity while operating So-Fist-ication.', type: 'range', min: 0.35, max: 1.5, step: 0.05, unit: '×', default: 0.65 })
  .defineSetting({ id: 'controls.invertY', section: 'controls', label: 'Invert look up and down', type: 'toggle', default: false })
  .defineSetting({ id: 'controls.touchScale', section: 'controls', label: 'Button size', type: 'range', min: 80, max: 130, step: 5, unit: '%', default: 100, devices: 'touch' })
  .defineSetting({
    id: 'controls.touchGauntlet', section: 'controls', label: 'Gauntlet button', type: 'toggle', default: false, devices: 'touch',
    hint: 'A fist button of its own, spell or no spell',
  });

registry
  .defineSetting({ id: 'display.fov', section: 'display', label: 'Field of view', type: 'range', min: 65, max: 100, step: 1, unit: '°', default: 78 })
  .defineSetting({
    // (a phone or tablet starts on Balanced: Sharp's extra pixels cost a phone far more than they show)
    id: 'display.quality', section: 'display', label: 'Render quality', type: 'choice', default: 'high', touchDefault: 'medium',
    hint: 'Lower is smoother on older phones and laptops',
    options: [{ value: 'low', label: 'Smooth' }, { value: 'medium', label: 'Balanced' }, { value: 'high', label: 'Sharp' }],
  })
  .defineSetting({ id: 'display.damageNumbers', section: 'display', label: 'Damage numbers', type: 'toggle', default: true })
  .defineSetting({
    id: 'display.damageNumberSize', section: 'display', label: 'Damage number size', type: 'range', min: 70, max: 200, step: 5, unit: '%', default: 100,
    hint: 'Shrink slightly or enlarge greatly (default is boosted)',
  })
  .defineSetting({
    id: 'display.orientation', section: 'display', group: 'Screen', label: 'Orientation', type: 'choice', default: 'auto', devices: 'touch',
    hint: 'Sideways is for apps that keep the screen upright',
    options: [{ value: 'auto', label: 'Follow the app' }, { value: 'sideways', label: 'Lie sideways' }],
  })
  .defineSetting({
    id: 'display.turnSide', section: 'display', group: 'Screen', label: 'Sideways, phone top to the', type: 'choice', default: 'left', devices: 'touch',
    hint: 'Follows the phone by itself when motion access is allowed',
    options: [{ value: 'left', label: '⟲ Left' }, { value: 'right', label: 'Right ⟳' }],
  })
  .defineSetting({ id: 'display.cameraShake', section: 'display', group: 'Comfort', label: 'Camera motion', type: 'range', min: 0, max: 100, step: 10, unit: '%', default: 100, hint: 'Sway, bob and the kick of blows' })
  .defineSetting({ id: 'display.damageFlash', section: 'display', group: 'Comfort', label: 'Red flash when hit', type: 'toggle', default: true });

registry
  .defineSetting({
    id: 'loadout.spell', section: 'loadout', label: 'Spell', type: 'choice', default: 'fireball',
    options: [
      { value: 'fireball', label: 'Fireball' },
      { value: 'coreflagration', label: 'Coreflagration' },
      { value: 'frostfire', label: 'Frostfire' },
      { value: 'gale', label: 'Gale Garner' },
      { value: 'steel', label: 'Sheathe in Steel' },
      { value: 'line_of_conduct', label: 'Line of Conduct' },
      { value: 'more_prowess', label: 'More Prowess to You' },
      { value: 'let_life_loose', label: 'Let Life Loose' },
      { value: 'endhance', label: 'Endhance' },
      { value: 'cannonize', label: 'Cannonize' },
      { value: 'heater', label: 'Heater Shield' },
      { value: 'pavise', label: 'Pavise' },
    ],
  })
  .defineSetting({
    id: 'loadout.ultimate', section: 'loadout', label: 'Ultimate', type: 'choice', default: 'sunder',
    options: [{ value: 'sunder', label: 'Sunder All That Rusts' }, { value: 'vortex', label: 'Blister Ballet' }, { value: 'chivalry', label: 'Spells & Chivalry' }, { value: 'one_hit_of_wonders', label: 'All-Natural Disaster' }],
  })
  .defineSetting({
    // (the Blister Ballet's element: shared/src/ballet.mjs)
    id: 'loadout.ballet', section: 'loadout', label: 'Blister Ballet', type: 'choice', default: 'spell',
    options: [{ value: 'spell', label: 'By the spell in hand' }, { value: 'fire', label: 'Always fire' }],
  })
  .defineSetting({
    id: 'loadout.preparedSpells', section: 'loadout', label: 'Prepared spells', type: 'array', default: DEFAULT_PREPARED_SPELLS,
    validate: (ids) => normalizePreparedSpells(Array.isArray(ids) ? ids.find(isSpell) : 'fireball', ids),
  })
  .defineSetting({
    id: 'loadout.technique', section: 'loadout', label: 'Sword Technique', type: 'choice', default: 'rigid_riposte',
    options: [{value:'rigid_riposte',label:'Rigid Riposte'}, {value:'whirl_wind',label:'Cutting Corners'}, {value:'to_the_point',label:'To the Point'}]
  })
  .defineSetting({
    id: 'loadout.bibyeSkill', section: 'loadout', label: 'Bi-Bye-llista Skill', type: 'choice', default: SIEGE_LOADOUT_DEFAULT.biBye,
    options: siegeChoices('biBye')
  })
  .defineSetting({
    id: 'loadout.soFistSkill', section: 'loadout', label: 'SO-FIST-ICATION Skill', type: 'choice',
    default: SIEGE_LOADOUT_DEFAULT.soFist,
    options: siegeChoices('soFist')
  })
  .defineSetting({
    id: 'loadout.fightFlightSkill', section: 'loadout', label: 'Fight-and-Flight Skill', type: 'choice', default: SIEGE_LOADOUT_DEFAULT.fightFlight,
    options: siegeChoices('fightFlight')
  })
  .defineSetting({
    id: 'loadout.dragOonSkill', section: 'loadout', label: 'Drag-oon Skill', type: 'choice', default: SIEGE_LOADOUT_DEFAULT.dragOon,
    options: siegeChoices('dragOon')
  })
  .defineSetting({
    id: 'loadout.medescisionSkill', section: 'loadout', label: 'Medescision Skill', type: 'choice', default: SIEGE_LOADOUT_DEFAULT.medescision,
    options: siegeChoices('medescision')
  })
  .defineSetting({
    // Infucision's infusions, in the order each press of Skill loads them
    id: 'loadout.medescisionInfusions', section: 'loadout', label: 'Infucision infusions', type: 'array', default: [...MEDESCISION_INFUSION_DEFAULT],
    validate: (ids) => normalizeMedescisionInfusions(ids),
  });

registry
  .defineAction({ id: 'forward', label: 'Move forward', group: 'Movement', keys: ['KeyW', 'ArrowUp'] })
  .defineAction({ id: 'back', label: 'Move back', group: 'Movement', keys: ['KeyS', 'ArrowDown'] })
  .defineAction({ id: 'left', label: 'Move left', group: 'Movement', keys: ['KeyA', 'ArrowLeft'] })
  .defineAction({ id: 'right', label: 'Move right', group: 'Movement', keys: ['KeyD', 'ArrowRight'] })
  .defineAction({ id: 'jump', label: 'Jump (Medescision: Leap)', group: 'Movement', keys: ['Space'] })
  .defineAction({ id: 'sprint', label: 'Sprint (hold; Medescision: Handbrake)', group: 'Movement', keys: ['ShiftLeft', 'ShiftRight'] })
  .defineAction({ id: 'crouch', label: 'Crouch (hold)', group: 'Movement', keys: ['KeyC'] })
  .defineAction({ id: 'attack', label: 'Sword: tap for quick cuts, hold for full ones (Fight-and-Flight: its key is Ultimate)', group: 'Combat', keys: ['Mouse0', 'KeyF'] })
  .defineAction({ id: 'guard', label: 'Guard (hold)', group: 'Combat', keys: ['Mouse2', 'KeyG'] })
  .defineAction({ id: 'spell', label: 'Cast spell (Fight-and-Flight: Guard)', group: 'Abilities', keys: ['KeyQ'] })
  .defineAction({ id: 'dash', label: 'Dash (Medescision: Skill)', group: 'Abilities', keys: ['KeyE'] })
  .defineAction({ id: 'ultimate', label: 'Ultimate', group: 'Abilities', keys: ['KeyR'] })
  .defineAction({ id: 'interact', label: 'Operate / Interact', group: 'Combat', keys: ['KeyT'] })
  .defineAction({ id: 'deploy', label: 'Ballista: Deploy / Retract', group: 'Siege', keys: ['KeyX'] })
  .defineAction({ id: 'siegeSkill', label: 'Siege machine Skill (every machine)', group: 'Siege', keys: ['KeyU', 'Mouse1'] })
  .defineAction({ id: 'siegeSweep', label: 'Ballista: A Sharp Turn (mounted)', group: 'Siege', keys: ['KeyE'] })
  .defineAction({ id: 'siegeWeapon', label: 'On foot: Technique / Ram: Finger Flick / Flight: Bolt', group: 'Siege', keys: ['KeyX'] })
  .defineAction({ id: 'ballistaFocus', label: 'Ballista: upper / main focus (deployed)', group: 'Siege', keys: ['KeyB'] })
  .defineAction({ id: 'technique', label: 'Sword Technique (hold Whirl)', group: 'Abilities', keys: ['Mouse4'] })
  .defineAction({ id: 'siegeView', label: 'View: first/third person or siege optics', group: 'Interface', keys: ['KeyZ'] })
  // (the spell's key throws the fist while the spell cools; this throws it spell or no spell, for whoever wants it)
  .defineAction({ id: 'gauntlet', label: 'Gauntlet on its own', group: 'Abilities', keys: [] })
  .defineAction({ id: 'inspectEffects', label: 'Inspect active status effects', group: 'Interface', keys: ['KeyI'] })
  .defineAction({ id: 'scoreboard', label: 'Scoreboard (hold)', group: 'Interface', keys: ['Tab'] })
  .defineAction({ id: 'toggleSound', label: 'Sound on / off', group: 'Interface', keys: ['KeyM'] })
  .defineAction({ id: 'toggleMusic', label: 'Music on / off', group: 'Interface', keys: ['KeyN'] })
  // (emotes: a line of his said on purpose; on a phone, the speech bubble at the top of the screen)
  .defineAction({ id: emoteAction('challenge'), label: 'Emote: Challenge', group: 'Emotes', keys: [EMOTES[0].key] })
  .defineAction({ id: emoteAction('boast'), label: 'Emote: Boast', group: 'Emotes', keys: [EMOTES[1].key] })
  .defineAction({ id: emoteAction('thanks'), label: 'Emote: Thanks', group: 'Emotes', keys: [EMOTES[2].key] })
  .defineAction({ id: emoteAction('laugh'), label: 'Emote: Laugh', group: 'Emotes', keys: [EMOTES[3].key] })
  .defineAction({ id: emoteAction('pardon'), label: 'Emote: Pardon', group: 'Emotes', keys: [EMOTES[4].key] })
  .defineAction({ id: emoteAction('rally'), label: 'Emote: Rally', group: 'Emotes', keys: [EMOTES[5].key] })
  .defineAction({ id: emoteAction('refuse'), label: 'Emote: Refuse', group: 'Emotes', keys: [EMOTES[6].key] })
  .defineAction({ id: 'cycleSoundtrack', label: 'Cycle soundtrack', group: 'Interface', keys: [] });
