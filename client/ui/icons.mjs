import { balletElement } from '../../shared/src/ballet.mjs';

// The game's icons: one line-drawn set (24-unit square, stroked in the current colour, round ends) shared by the
// desktop HUD's tiles and the touch buttons, so a spell or an action looks the same wherever it shows. Pure strings,
// so they can be tested and dropped into any markup.

// Shared projectile and carriage motifs, composed rather than redrawn for BOTH
// and the Skill emblem. Each stays distinguishable in a 24-unit SVG.
const BOLT_I='<path d="M12 1 8.6 7.4h2v11h2.8v-11h2z" fill="#83ddff" stroke="#baf3ff" stroke-width=".9"/><path d="m10.6 18.4-2.4 3.4 3.8-1.3 3.8 1.3-2.4-3.4" fill="#64bbec" stroke="#baf3ff" stroke-width=".8"/>';
const BOLT_II='<path d="M12 1 5.4 9.5 10 8.4v10.3h4V8.4l4.6 1.1z" fill="#e1d8c4" stroke="#faf0d7" stroke-width=".8"/><path d="M10 17.5 5 22l7-1.8 7 1.8-5-4.5" fill="#aab3bb" stroke="#f1e6cb" stroke-width=".9"/><path d="M11 9h2v9h-2z" fill="#7b858e" stroke="none"/>';
const CARRIAGE_WHEEL='<circle cx="12" cy="12" r="9" fill="none" stroke="#dfc89c" stroke-width="2.2"/><circle cx="12" cy="12" r="2.6" fill="#7d8890" stroke="#eee2c8" stroke-width="1.1"/><path d="M12 3v6.3M12 14.6V21M3 12h6.3M14.7 12H21M5.6 5.6l4.4 4.4M14 14l4.4 4.4M18.4 5.6 14 10M10 14l-4.4 4.4" fill="none" stroke="#c4ad84" stroke-width="1.2"/>';

// Four raised knuckle plates, a folded thumb and a flared metal cuff keep
// the ram's armored fist legible at touch-button size.
const RAM_GAUNTLET='<g stroke-linejoin="round" stroke-width="1"><path d="M6 15h13l2 7H4z" fill="#aa9064" stroke="currentColor"/><path d="M7 18h11M8 20h9" stroke="#4a4134" fill="none"/><path d="M5 7V4l2-1h2l1 1V3l2-1h2l1 2 1-1h2l1 2h2l1 2v6l-4 5H8l-4-5V9z" fill="#606d76" stroke="currentColor"/><path d="M6 5h3v6H6zM10 4h4v7h-4zM15 5h3v6h-3zM19 7h2v5h-2z" fill="#c5cbd0" stroke="#30393f"/><path d="M9 12h11l-3 4h-6z" fill="#929fa8" stroke="#30393f"/><path d="m4 9 3-1 6 4-2 4-4-1-3-3z" fill="#b5bfc5" stroke="#30393f"/><path d="m7 10 3 2" fill="none" stroke="#5c6870"/></g>';

export const ICONS = Object.freeze({
  // Afflictions: engraved colored silhouettes designed for Castleward dark plates and the HUD docket.
  // Each keeps crisp contrast at 20px (HUD) while carrying subtle metallic shading & gloss highlights in Chronicles.
  // laid up: a bed, its headboard, and the cross over it
  afflictionUnderTreatment: '<path d="M2.6 8.4v11.2M2.6 17h18.8v2.6M21.4 17v-2.4c0-1.7-1.2-2.8-3-2.8H9.6V17" fill="none" stroke-width="1.75"/><path d="M9.6 11.8h8.8c1.8 0 3 1.1 3 2.8V17H9.6z" fill="currentColor" fill-opacity=".28" stroke="none"/><circle cx="6" cy="13.4" r="1.75" fill="currentColor" fill-opacity=".5" stroke-width="1.3"/><path d="M15 2.4v6M12 5.4h6" stroke-width="2.3"/>',
  // the dose, and the instrument
  afflictionMedicine: '<path d="M3 21 12.2 11.8" stroke-width="2"/><path d="M21.4 2.6 19 11l-2.6-3.4L13 5z" fill="currentColor" fill-opacity=".35" stroke-width="1.5"/><path d="m16.4 7.6-4.2 4.2M11 9.4l3.6 3.6" stroke-width="1.6"/><path d="M6.2 3v6.4M3 6.2h6.4" stroke-width="2.2"/><path d="M17.6 15.4c1.5 1.9 2.2 3 2.2 4a2.2 2.2 0 0 1-4.4 0c0-1 .7-2.1 2.2-4z" fill="currentColor" fill-opacity=".45" stroke-width="1.3"/>',
  afflictionLeftUnspeared: '<path d="M5.5 6.5c0-2.1 1.6-3.5 3.6-3.5s3.5 1.4 3.5 3.5v2.3H5.5z" fill="currentColor" fill-opacity=".28" stroke-width="1.5"/><path d="M4.5 9.8h9.2l-.7 5.8-1.4 5.4H6.6l-1.4-5.4z" fill="currentColor" fill-opacity=".22" stroke-width="1.5"/><path d="M6.8 6.4h4.6" stroke="#fff6e6" stroke-opacity=".42" stroke-width=".9"/><path d="m10 13.5 4.8-1.9-1 1.9 1 1.9z" fill="currentColor" fill-opacity=".75" stroke-width="1.2"/><path d="M13.5 13.5h8.2" stroke-width="1.7"/><path d="M14.8 11.4 12.6 13.5l2.2 2.1" fill="none" stroke-width="1.4"/>',
  afflictionInDenial: '<ellipse cx="12" cy="4.2" rx="6.2" ry="2" fill="currentColor" fill-opacity=".22" stroke-width="1.65"/><path d="M12 2.2c2.5 0 4.5.5 5.4 1.2" stroke="#fff6e6" stroke-opacity=".55" stroke-width=".85"/><path d="M6.2 9.2 12 7.2l5.8 2v6.6l-3 5.2H9.2l-3-5.2z" fill="currentColor" fill-opacity=".26" stroke-width="1.5"/><path d="M7.5 12h9M12 10.5v7.5" stroke-width="1.4"/><path d="M8.5 9.2c1.2-.5 2.4-.7 3.5-.7" stroke="#fff6e6" stroke-opacity=".45" stroke-width=".9"/><path d="M3.4 18.8 2.2 15l2-2.7m16.4 6.5 1.2-3.8-2-2.7" fill="none" stroke-width="1.35"/>',
  // A broken crown shedding its points and embers.
  afflictionInDisgrace: '<path d="m3 7.5 4.8 3.6L12 4.2l4.2 6.9L21 7.5 18 17.5H6z" fill="currentColor" fill-opacity=".3" stroke-width="1.5"/><path d="M6.8 17.5h10.4" stroke-width="1.6"/><path d="m13.6 5.2-3.2 6.8 3.6 1.7-2.6 3.8" stroke="#181210" stroke-width="1.6"/><path d="m4.5 9 2.8 2m9.4-1.5 2.8-1.5" stroke="#fff4dc" stroke-opacity=".4" stroke-width=".9"/><path d="M7.2 21l-.9 1.3M12 20.5v2M16.8 21l.9 1.3" stroke-width="1.3"/><path d="m19.8 2.8 1 2 1-2-1 .8zM3.2 2.8l1 2 1-2-1 .8z" fill="currentColor" stroke="none"/>',
  // A whole knight encased within a hard, angular ice crystal.
  afflictionFrozen: '<path d="M12 1.5 20.5 6.2v11.6L12 22.5 3.5 17.8V6.2z" fill="currentColor" fill-opacity=".24" stroke-width="1.55"/><path d="M12 1.5 20.5 6.2 16 9 12 6.8z" fill="#ffffff" fill-opacity=".14" stroke="none"/><path d="M12 1.5v4.3M3.5 6.2 7.5 8.8m13-2.6-4 2.6M3.5 17.8l4-2.6m13 2.6-4-2.6M12 18.2v4.3" fill="none" stroke-width="1.2"/><path d="M10 7.2h4v3.8h-4zm-2 5.7 4-1.9 4 1.9-1 3.1h-2v3.6h-2V16H9z" fill="currentColor" fill-opacity=".86" stroke="#101a20" stroke-width=".6"/>',
  // A knocked-over greathelm, with a pair of sharp impact stars.
  afflictionStaggered: '<path d="M19.8 1.2 20.8 4 23.5 5l-2.7 1-1 2.8-1-2.8-2.7-1 2.7-1zM3.4 1.6 4.1 3.7 6.2 4.4 4.1 5.1 3.4 7.2 2.7 5.1.6 4.4l2.1-.7z" fill="currentColor" stroke="none"/><g transform="rotate(22 11 13.5)"><path d="M5.2 7.4 11 5.3l5.8 2.1v8.6l-3 4.8H8.2l-3-4.8z" fill="currentColor" fill-opacity=".28" stroke-width="1.55"/><path d="M6.4 10.6h9.2M11 9.5v6.8" stroke-width="1.45"/><path d="M7 7.8c1.5-.6 3-.8 4.4-.7" stroke="#fff4e0" stroke-opacity=".45" stroke-width=".9"/></g>',
  // A lightning bolt caught in a returning loop: the knight's own blow rebounds.
  afflictionConduct: '<path d="M17.5 4.4a8.8 8.8 0 1 0 3.2 11.4M17.6 1.5v4.6h-4.6" fill="none" stroke-width="1.8"/><path d="m13.2 4.8-6 8.8h4.8l-2 6 7.8-10.7h-4.8z" fill="currentColor" fill-opacity=".9" stroke="#18150d" stroke-width=".75"/><path d="M12.6 6.8 9.2 12h3" stroke="#fffbe0" stroke-opacity=".55" stroke-width=".85"/>',
  // Preserve the recognizable crosswind silhouette with crisp layered depth.
  afflictionBlustered: '<path d="M2.2 7.2h12.8c3.6 0 3.6-4.4.9-4.4-1.8 0-2.8 1-2.8 2M2.2 12h16.6c3.8 0 3.8 5.6 0 5.6-1.9 0-2.9-.9-2.9-1.9M2.2 17h8c2.8 0 3.6 4.6.9 4.6" fill="none" stroke-width="1.85"/><path d="M3.5 9.4h9.5m-7 5.1h7.5" stroke="#ffffff" stroke-opacity=".34" stroke-width=".95"/>',
  // A running leg interrupted by tremors, rather than another ground-crack icon.
  afflictionShaken: '<path d="m12.8 2.4 4.8 2-2.8 6.6 3.8 3.8-2 3.8-5.7-5.7-3.8 4.8H3.4l5.8-7.6z" fill="currentColor" fill-opacity=".3" stroke-width="1.45"/><path d="M12.6 5.2 10 10.6" stroke="#fff3de" stroke-opacity=".42" stroke-width=".9"/><path d="m1.2 7 2-1.8 2 1.8 2-1.8m11.5 4.2 1.8-1.8 2 1.8M2 21.2l3-2 3 2 3-2 3 2 3-2 3.8 2" fill="none" stroke-width="1.5"/>',
  // A solid flame silhouette with a smaller, open inner tongue.
  afflictionBurning: '<path d="M13 1.5c1 5.6 5.8 6.8 6.8 12.6.9 4.8-2.9 8.6-7.8 8.6-5.7 0-8.6-3.8-7.7-8.6.5-3.6 2.8-5.7 4.8-8.6-.9 4.6 1 5.8 2 5.8 2.7-2.8 1.9-6.6 1.9-9.8z" fill="currentColor" fill-opacity=".86" stroke="#241209" stroke-width=".85"/><path d="M12 12.6c-2.6 2.7-3.4 4.5-1.7 6.3.9.9 2.6.9 3.4 0 1.8-1.8.1-4.5-1.7-6.3z" fill="#fff1c4" fill-opacity=".75" stroke="none"/><path d="M7.6 11.4c-.6 1.6-.7 3-.2 4.3" stroke="#fff7dc" stroke-opacity=".42" stroke-width=".85"/>',
  // Familiar snowflake, its lowest branches reduced to thawing drops.
  afflictionChilled: '<path d="M12 2v14.8M3.4 7l17.2 9.8M20.6 7 3.4 16.8M9.2 3.2 12 6l2.8-2.8M3.4 10.8l3.8-1.9V5.2m13.4 5.6-3.8-1.9V5.2M4.2 13l3 1.8v3.8m12.6-5.6-3 1.8v3.8" fill="none" stroke-width="1.75"/><path d="M12 17.8c-1.7 2.2-2 3-1 4 1 1 2.9.4 2.8-1-.1-1-1.1-2.1-1.8-3z" fill="currentColor" fill-opacity=".85" stroke="#ffffff" stroke-opacity=".35" stroke-width=".65"/>',
  // Armoured boot slowed by upward-growing ice, not fully encased.
  afflictionFrostbound: '<path d="M7 2.4h6.8v8.4l5.8 2.8v3.9H7L4.2 13.8V3.6z" fill="currentColor" fill-opacity=".28" stroke-width="1.5"/><path d="M6.4 7.4h7.2M9.2 4.2v4.8" stroke="#ffffff" stroke-opacity=".42" stroke-width=".9"/><path d="M7 18.2 3.4 21l-1-6.5 4.7 3.7 2.9-5.8 3 6.5 3.7-3.8 3.9 6.6H3.2z" fill="currentColor" fill-opacity=".38" stroke-width="1.45"/>',
  // A damaged shield at the heart of a pressure field: Guard and recovery.
  afflictionLackingIntegrity: '<path d="M12 2.4 19.6 5.2v5.8c0 4.8-3.8 6.8-7.6 9.5-3.8-2.7-7.6-4.700-7.600-9.500V5.200z" fill="currentColor" fill-opacity=".22" stroke-width="1.6"/><path d="M10.800 2.800 13.200 7l-3.200 3.300 3.600 2.900-2.300 6.800M13.200 7l5.900 1.700M10 10.300l-5.300 1.500M13.600 13.200l4 2.600" fill="none" stroke-width="1.5"/><path d="m17.200 17.600 3.500-.8.7 2.700-2.500 1.900zM2.700 15.600l2.300-.5.4 2.300-2 .7z" fill="currentColor" stroke="none"/>',
  afflictionRupture: '<path d="M12 2.4 19.6 5.2v5.8c0 4.8-3.8 6.8-7.6 9.5-3.8-2.7-7.6-4.7-7.6-9.5V5.2z" fill="currentColor" fill-opacity=".28" stroke-width="1.55"/><path d="M6.8 6.2c1.7-.7 3.4-1.2 5.2-1.7" stroke="#fff4e0" stroke-opacity=".45" stroke-width=".9"/><ellipse cx="12" cy="18.6" rx="9.8" ry="3.2" stroke-dasharray="3 2" fill="none" stroke-width="1.45"/><path d="m13.2 3.2-3.8 6.6 4.7 1.9-2.8 7.6" fill="none" stroke="#18120e" stroke-width="1.85"/><path d="m13.2 3.2-3.8 6.6 4.7 1.9-2.8 7.6" fill="none" stroke-width="1.1"/>',
  // Two split flagstones with a chasm between them: no sprinting over fissures.
  afflictionTornGround: '<path d="M2.2 7.2 10 4.4 8 11l3 2.8-3 6.8-5.8-3.8zM14 4.4l7.8 2.8v9.8l-8.8 3.8 3-7.6-3.8-2.9z" fill="currentColor" fill-opacity=".3" stroke-width="1.5"/><path d="m4.4 7.8 3.4-1.3M15.4 6.3l4.2 1.5" stroke="#fff7e2" stroke-opacity=".4" stroke-width=".9"/><path d="m4.4 11 2.8 1.9m12.4-1.9-2.8 1.9M12 1.6v2m0 17.8v1.4" fill="none" stroke-width="1.45"/>',
  // Line of Conduct: one bolt laid straight across, spitting to either side of its line
  line_of_conduct: '<path d="M2.6 20.4 10.3 9.2l2 3.4 9.1-9.1-7.4 11.7-2.2-3.3z" fill="currentColor" stroke-width="1.1"/><path d="m4.6 11.2 2.1 1.1M8.6 5.4l1.2 2M17.4 13l2.3.9M12.6 18.2l1 2.3" stroke-width="1.6" fill="none"/>',
  // All-Natural Disaster: the sword driven down, and the five elements come down with it
  one_hit_of_wonders: '<path d="M10.5 7.4h3v7.8L12 18.2l-1.5-3z" fill="currentColor" stroke-width=".8"/><path d="M8.2 7.2h7.6M12 7V4.6" stroke-width="1.7" fill="none"/><path d="M12 .7 13.5 2.6 12 4.5l-1.5-1.9zM5.4 3.6l1.7 2.1-1.7 2.1-1.7-2.1zM18.6 3.6l1.7 2.1-1.7 2.1-1.7-2.1zM3.6 9.9l1.7 2.1-1.7 2.1L1.9 12zM20.4 9.9l1.7 2.1-1.7 2.1-1.7-2.1z" fill="currentColor" stroke="none"/><path d="M12 20.4v2.4M8.8 18.9l-3.4 3M15.2 18.9l3.4 3M7.4 16.9l-5 1.1M16.6 16.9l5 1.1" stroke-width="1.6" fill="none"/>',
  attack: '<path d="m19 2 2 2-10 12-3-3z" fill="currentColor" stroke="none"/><path d="m6 12 6 6M8 16l-4 5-2-2 5-4"/>',
  guard: '<path d="m12 2 8 3-1 9-7 8-7-8-1-9z"/><path d="M12 5v12M7 7l1 6 4 4"/>',
  // Fireball: a ball of it in flight, its fire streaming behind
  fireball: '<circle cx="8.9" cy="15.1" r="5.6" fill="currentColor" fill-opacity=".34" stroke-width="1.6"/><circle cx="8.2" cy="15.8" r="2.3" fill="currentColor" stroke="none"/><path d="M8.6 9.4c.6-2.6 2.6-5 6-6.6-.8 2-.9 3.4-.4 4.8M12.6 10.8c1.7-3.6 4.6-6.4 8.8-8.2-1.4 2.4-1.9 4.3-1.9 6.2M14.5 15.2c2.9-.5 5.2-1.8 6.9-4-.2 3.6-2.2 6.4-6.1 8" fill="none" stroke-width="1.6"/>',
  // Coreflagration: a stone split by what is burning inside it
  coreflagration: '<path d="M4.6 14 8.2 9.4l6.8-.8 4.8 4.6-1.4 6-6.6 3-6-3.2z" fill="currentColor" fill-opacity=".22" stroke-width="1.5"/><path d="m12.6 8.8-1.7 3.4 2.6 2.2-2.2 2.6.7 4.6-3-5 1.2-2.2-2.6-1.6zM13.6 14.4l5.6-1-4 2.6z" fill="currentColor" stroke-width=".7"/><path d="M12.4 1.4c.3 1.8 1.9 2.4 1.7 4.1a1.9 1.9 0 0 1-3.7-.2c0-1.4 1.5-2 2-3.9zM6.4 3.8c.1 1.2 1.1 1.6 1 2.7a1.3 1.3 0 0 1-2.5-.1c0-1 1.1-1.3 1.5-2.6zM18.6 3.6c.1 1.2 1.1 1.6 1 2.7a1.3 1.3 0 0 1-2.5-.1c0-1 1.1-1.3 1.5-2.6z" fill="currentColor" stroke="none"/>',
  // Frostfire: a flame, and what is burning in it is ice
  frostfire: '<path d="M12.3 1.6c.7 4.6 6.7 6.7 6.7 12.9a7 7 0 0 1-14 0c0-3.2 1.7-5.3 3.5-7 .3 1.6.9 2.5 1.9 3-.3-3.3.8-6 1.9-8.9z" fill="currentColor" fill-opacity=".2" stroke-width="1.6"/><path d="M12 10.8v8M8.5 12.8l7 4M15.5 12.8l-7 4" stroke-width="1.5" fill="none"/>',
  // Gale: three lines of wind, curling at their ends
  gale: '<path d="M2.4 8.6h11.4a3.1 3.1 0 1 0-3-3.9" stroke-width="2" fill="none"/><path d="M4.4 12.4h14a3.2 3.2 0 1 1-3 4.2" stroke-width="2" fill="none"/><path d="M2.4 16.2h7.4a2.5 2.5 0 1 1-2.3 3.4" stroke-width="1.7" fill="none"/>',
  // Sheathe in Steel: the breastplate, ridged and riveted (armour, not the Guard's plain shield)
  steel: '<path d="M7 2.4c.9 2.3 2.7 3.4 5 3.4s4.1-1.1 5-3.4l4.4 2.4-1.2 5-1.8.7.5 4.3-1.5 5.8c-3.4 1.3-7.4 1.3-10.8 0l-1.5-5.8.5-4.3-1.8-.7-1.2-5z" fill="currentColor" fill-opacity=".26" stroke-width="1.6"/><path d="M12 6.2v7.6M5.4 14.4c4.2-1.5 9-1.5 13.2 0M6.2 17.7c3.8-1.2 7.8-1.2 11.6 0" stroke-width="1.5" fill="none"/>',
  // the heater: a knight's shield, broad at the brow and pointed at the foot, its cross and its boss
  heater: '<path d="M4 3.6c5.2 1.2 10.8 1.2 16 0 .6 7.8-1.8 13.8-8 17.8C5.800 17.400 3.400 11.400 4 3.600z" fill="currentColor" fill-opacity=".28" stroke-width="1.7"/><path d="M12 4.600v16M4.200 10.200h15.600" stroke-width="1.5" fill="none"/><circle cx="12" cy="10.200" r="2" fill="currentColor" stroke="none"/>',
  // the pavise: a door of a shield, set on the ground, its rib down the middle
  pavise: '<path d="M5.400 4.400C7.600 2.400 16.400 2.400 18.600 4.400V20H5.400z" fill="currentColor" fill-opacity=".28" stroke-width="1.7"/><path d="M10 3.100v16.900M14 3.100v16.900" stroke-width="1.400" fill="none"/><path d="M2.600 21.600h18.800" stroke-width="1.700"/>',
  // the gauntlet: a closed armoured fist driving forward, a line of speed behind it
  gauntlet: '<path d="M8.5 6.5h8a4 4 0 0 1 4 4v3a4 4 0 0 1-4 4H11a2.5 2.5 0 0 1-2.5-2.5z"/><path d="M12.5 6.5v4M16.5 6.5v4M8.5 13h5"/><path d="M8.5 8.5h-3v7h3"/><path d="M1.5 9.5h2M1 14.5h2.5"/>',
  dash: '<path d="M4 8h6M3 12h8M4 16h6M13 6l6 6-6 6"/>',
  // Sunder All That Rusts: a sword driven point down into the ground, and the ground thrown up either side of it
  sunder: '<path d="M10 7h4v8.4l-2 3.5-2-3.5z" fill="currentColor" stroke-width=".8"/><path d="M7 6.6h10M12 6.4V2.6" stroke-width="2" fill="none"/><path d="M1.6 18.6h4.8l2.4 3.2M22.4 18.6h-4.8l-2.4 3.2" stroke-width="1.8" fill="none"/><path d="m6.4 16.4-3.6-.9 1.7-3.1zM17.6 16.4l3.6-.9-1.7-3.1z" fill="currentColor" stroke="none"/>',
  // Blister Ballet: three tongues of fire going round after each other
  vortex: '<path d="M12.6 10.6C11.4 6.6 13.6 2.4 18.4 1.6c-1.2 1.7-1.4 3.2-.7 4.7 1.2-.1 2.2-.6 3-1.5.2 4.6-3.4 7.3-8.1 5.8z" fill="currentColor" stroke="none"/><path d="M12.6 10.6C11.4 6.6 13.6 2.4 18.4 1.6c-1.2 1.7-1.4 3.2-.7 4.7 1.2-.1 2.2-.6 3-1.5.2 4.6-3.4 7.3-8.1 5.8z" fill="currentColor" stroke="none" transform="rotate(120 12 12.4)"/><path d="M12.6 10.6C11.4 6.6 13.6 2.4 18.4 1.6c-1.2 1.7-1.4 3.2-.7 4.7 1.2-.1 2.2-.6 3-1.5.2 4.6-3.4 7.3-8.1 5.8z" fill="currentColor" stroke="none" transform="rotate(240 12 12.4)"/>',
  // and in the other two elements it can be danced in: three shards of ice going round; the storm it becomes in Gale
  vortex_frost: '<g><path d="M12.4 10.4 10.9 6.400 13.300 1.200 15.900 5.600 14.200 9.400z" fill="currentColor" stroke="none"/><path d="M16.800 9.600 17 6.900 19.300 5.200 19.100 8.300z" fill="currentColor" stroke="none"/></g><g transform="rotate(120 12 12.4)"><path d="M12.4 10.4 10.9 6.400 13.300 1.200 15.900 5.600 14.200 9.400z" fill="currentColor" stroke="none" transform="rotate(120 12 12.4)"/><path d="M16.800 9.600 17 6.900 19.300 5.200 19.100 8.300z" fill="currentColor" stroke="none"/></g><g transform="rotate(240 12 12.4)"><path d="M12.4 10.4 10.9 6.400 13.300 1.200 15.900 5.600 14.200 9.400z" fill="currentColor" stroke="none" transform="rotate(240 12 12.4)"/><path d="M16.800 9.600 17 6.900 19.300 5.200 19.100 8.300z" fill="currentColor" stroke="none"/></g><circle cx="12" cy="12.400" r="1.300" fill="currentColor" stroke="none"/>',
  vortex_gale: '<path d="M4.200 4.200c3.800 2.200 11.800 2.200 15.600 0M5.600 8.300c3.200 1.800 9.600 1.800 12.800 0M7.500 12.300c2.300 1.300 6.700 1.300 9 0M9.300 16.100c1.400.8 4 .8 5.400 0" stroke-width="2" fill="none"/><path d="M11.300 19.200c.9.500 1.900.500 2.700 0-.2 1.500-1.200 2.700-2.900 3.300.4-1.100.5-2.200.2-3.300z" fill="currentColor" stroke="none"/><path d="M2.200 7.400C1.300 5.500 1.900 3.100 4 2.200M21.800 7.400c.9-1.900.3-4.300-1.800-5.200" stroke-width="1.500" fill="none"/>',
  // Rigid Riposte: a sword that is an arrow: its hilt the fletching, its point the head
  rigid_riposte: '<g transform="rotate(-45 12 12)"><path d="M15.2 6.6 25 12l-9.8 5.4 1.8-4.1H6.6v-2.6H17z" fill="currentColor" stroke-width=".9"/><path d="M5.6 7.4v9.2" stroke-width="2.4"/><path d="M5.2 12H1.4" stroke-width="2"/><circle cx="-.4" cy="12" r="1.7" fill="currentColor" stroke="none"/></g>',
  // To the Point: a sword on its way, and an empty hand's worth of air behind it
  to_the_point: '<g transform="rotate(-38 12 12)"><path d="M10.4 10.7h11.4l3.2 1.3-3.2 1.3H10.4z" fill="currentColor" stroke-width=".9"/><path d="M9.6 7.7v8.6" stroke-width="2.3"/><path d="M9.2 12H5.8" stroke-width="2"/><path d="M4.6 7.4H-.6M2.9 12h-4.6M4.6 16.6H-.6" stroke-width="1.5" fill="none" opacity=".75"/></g>',
  // Cutting Corners: the sword out at arm's length, and the whole circle it cuts
  whirl_wind: '<path d="M14.6 21.2A9.5 9.5 0 1 1 21.4 13" stroke-width="1.8" fill="none"/><path d="m18.2 13.4 3.4 4.4 2.2-5.2z" fill="currentColor" stroke="none"/><path d="M11 11.6 16.6 6l2.2-.8-.8 2.2-5.6 5.6z" fill="currentColor" stroke-width=".9"/><path d="m8.6 10.6 4.8 4.8M10.6 13.4l-3 3" stroke-width="1.9" fill="none"/>',
  // Heraldry: his banner, charged
  heraldry: '<path d="M5 3.4h14v12.4l-7 5.4-7-5.4z" fill="currentColor" fill-opacity=".3" stroke-width="1.6"/><path d="M3 3.4h18" stroke-width="2"/><path d="m12 6.6 1.3 3 3.1.3-2.3 2.1.6 3.1-2.7-1.6-2.7 1.6.6-3.1-2.3-2.1 3.1-.3z" fill="currentColor" stroke="none"/>',
  // Spells & Chivalry: a knight's shield, his sword upright on it, and a spell either side of the blade
  chivalry: '<path d="M12 1.8 20 4.6v6.6c0 5.2-3.8 8.6-8 11-4.2-2.4-8-5.8-8-11V4.6z" fill="currentColor" fill-opacity=".18" stroke-width="1.6"/><path d="M11 6.4 12 4.8l1 1.6v7.8h-2z" fill="currentColor" stroke-width=".6"/><path d="M8.9 14.6h6.2M12 14.8v3.4" stroke-width="1.7" fill="none"/><path d="m7.3 6.9.8 1.9 1.7.7-1.7.7-.8 1.9-.8-1.9-1.6-.7 1.6-.7zM16.7 6.9l.8 1.9 1.6.7-1.6.7-.8 1.9-.8-1.9-1.7-.7 1.7-.7z" fill="currentColor" stroke="none"/>',
  jump: '<path d="M12 18V6M6.5 11.5 12 6l5.5 5.5M6 21h12"/>',
  sprint: '<path d="M6 12.5 12 7l6 5.5M6 18.5 12 13l6 5.5"/>',
  // a chevron pressed down to a line
  crouch: '<path d="M6 7.5 12 13l6-5.5M6 18.5h12"/>',
  pause: '<path d="M9 5v14M15 5v14"/>',
  scores: '<path d="M5 7h14M5 12h14M5 17h14"/>',
  // Target signifies the Practice Yard; distinct from Pause and Scores.
  practiceTools: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4"/><path d="M12 2v3M22 12h-3M12 22v-3M2 12h3"/>',
  interact: '<path d="M12 4v12M8 8l4-4 4 4M4 20h16"/>',
  rise: '<path d="M12 19V5M5 12l7-7 7 7"/>',
  lower: '<path d="M12 5v14M19 12l-7 7-7-7"/>',
  fireAway: '<path d="M3 5h10M10 2l4 3-4 3M6 12h14M17 9l4 3-4 3M2 19h11M10 16l4 3-4 3"/>',
  // Three trajectories converge on one exposed target. The right-side arrow
  // is deliberately counter-directed to make the three approaches distinct.
  narrowToOne: '<circle cx="17.5" cy="12.5" r="3.2"/><circle cx="17.5" cy="12.5" r=".7" fill="currentColor" stroke="none"/><path d="M2 21 13.9 14.3m-4.4-.1 4.4.1-2.3 3.5M21 2l-3 7.2m-1.3-4.2 1.3 4.2 3-2.7M23 12.5h-2.1m1.8-2-1.8 2 1.8 2"/>',
  // A saintly halo encircles the crossed sword-propeller, with swept arcs
  // suggesting rotation rather than a static heraldic pair.
  doNotStopMyAscension: '<ellipse cx="12" cy="12" rx="10" ry="9"/><path d="M3.4 7.3A9.6 8.6 0 0 1 18 4.8m2.6 12A9.6 8.6 0 0 1 6 19.2M18 2.9l.1 3-2.8-.8M6 21.1l-.1-3 2.8.8"/><path d="m6.2 6.1 9.7 9.7m-2.1 1.9 3.9-3.9m-2.2 2.2 2.7 2.7-1.4 1.4-2.7-2.7M17.8 6.1 8.1 15.8m2.1 1.9-3.9-3.9m2.2 2.2-2.7 2.7 1.4 1.4 2.7-2.7"/><circle cx="12" cy="12" r="1.3" fill="currentColor" stroke="none"/>',
  repeater: '<path d="M4 12h15M15 8l6 4-6 4M2 8l4 4-4 4"/>',
  flightDash: '<path d="M12 3 6 12l4-1v10h4V11l4 1z" fill="currentColor" stroke="none"/><path d="M3 8v5M21 8v5M6 17v4M18 17v4"/>',
  eject: '<path d="M12 15V2m-4 4 4-4 4 4M5 13v7h14v-7M3 17h4M17 17h4"/>',
  siegeSweep: '<path d="M5 7c3-6 12-6 15 1M20 8l-1-5M20 8l-5-2M19 17c-4 5-12 5-15-1M4 16l1 5M4 16l5 2"/><path d="M4 12h16M12 8v8"/>',
  boltI: BOLT_I,
  boltII: BOLT_II,
  boltBoth: '<g transform="translate(0 3) scale(.5 .82)">' + BOLT_I + '</g><g transform="translate(12 0) scale(.5 1)">' + BOLT_II + '</g>',
  ballistaWheel: CARRIAGE_WHEEL,
  boltToTheOccasion: '<g opacity=".78">' + CARRIAGE_WHEEL + '</g><g>' + BOLT_II + '</g>',
  heavyBolt: BOLT_II,
  frostBolt: '<path d="M12 2v20M9 5l3-3 3 3M5 8l14 8M5 16l14-8M6 6l1 3-3 1M18 6l-1 3 3 1M6 18l1-3-3-1M18 18l-1-3 3-1"/>',
  ram: RAM_GAUNTLET,
  // A pale clock face and dark hands remain visible above the fist; the
  // lower rim breaks around its raised knuckles.
  // Detachable armored fist accelerating away from its exposed steel piston.
  // Articulated open palm with a separate thumb and four raised fingers.
  hellpingHand: '<path d="M7 19 5 14 3 11c-1-2 1-3 2-2l3 3V5a1.2 1.2 0 0 1 2.4 0v5V3a1.2 1.2 0 0 1 2.4 0v7V4a1.2 1.2 0 0 1 2.4 0v7l.2-4a1.2 1.2 0 0 1 2.4 0l-.5 9-3 5H8z" fill="none" stroke="currentColor" stroke-width="1.35"/><path d="m9 19 8-1M10 12v3M13 10v5M16 11v4" fill="none" stroke="currentColor" stroke-width="1.1"/>',
  longArmToTheJaw: '<path d="M2 12h6M3 8h5M4 16h4" stroke="currentColor" fill="none" stroke-width="1.8"/><path d="m7 8 2 4-2 4" fill="none" stroke="currentColor" stroke-width="1.1"/><g transform="translate(8 2) scale(.66)">' + RAM_GAUNTLET + '</g>',
  beatToThePunch: '<g stroke-width="1.15" stroke-linejoin="round"><path d="M7 13a8 8 0 1 1 13 1l-2 .5-1-2-2 3-2-1-2 1z" fill="#e8d7ac" stroke="currentColor"/><path d="M14 2v2M21 9h-2M7 9h2M14 5v4l3-2M18.5 3.5l-1 1M9.5 3.5l1 1" fill="none" stroke="#343b3d" stroke-linecap="square"/><circle cx="14" cy="9" r=".7" fill="#343b3d" stroke="none"/><path d="m20 16 2-1 .5 2-2 1z" fill="#e8d7ac" stroke="none"/></g><g transform="translate(0 8) scale(.68)"><g transform="rotate(25 12 12)">' + RAM_GAUNTLET + '</g></g>',
  siegeBoth: '<g transform="translate(0 3) scale(.5 .82)">' + BOLT_I + '</g><g transform="translate(12 0) scale(.5 1)">' + BOLT_II + '</g>',
  siegeSkill: '<path d="M12 2v20M9 5l3-3 3 3M2 11l4-3h12l4 3-10 5zM9 20h6"/>',
  siegeWeapon: '<path d="M4 8h16l-4-4M20 16H4l4 4"/>',
  siegeView: '<path d="M2 12s4-6 10-6 10 6 10 6-4 6-10 6S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  deploy: '<path d="M4 12h16M12 4v16M7 7l10 10M17 7l-10 10"/>',
  // DRAG-OON machine-specific iconography
  desolationSpray: '<path d="M3 9h5v6H3z" fill="currentColor" fill-opacity=".28"/><path d="M8 10h2v4H8zM10 11l10-5c1.5 2 2 5 2 6s-.5 4-2 6l-10-5z" fill="currentColor" fill-opacity=".22"/><path d="M10 11.5 21 7M10 12h12M10 12.5 21 17" stroke-width="1.5"/>',
  fuelsTheLimit: '<path d="M5 12h14l-2 4H7z" fill="currentColor" fill-opacity=".25"/><path d="m12 3 5 5H7z" fill="currentColor" stroke="none"/><path d="M8 16l-2 5m6-5v6m4-6 2 5" stroke-width="1.7"/>',
  steamTheTeam: '<circle cx="12" cy="12" r="3.2" fill="currentColor" fill-opacity=".3"/><path d="M12 2v4m0 12v4M2 12h4m12 0h4M5 5l3 3m8 8 3 3M19 5l-3 3m-8 8-3 3" stroke-width="1.6"/><circle cx="12" cy="12" r="8.5" stroke-dasharray="3 2" fill="none"/>',
  burningBrotherhood: '<rect x="5" y="4" width="14" height="16" rx="2" fill="currentColor" fill-opacity=".2"/><circle cx="12" cy="8.5" r="2"/><circle cx="7.5" cy="12.5" r="1.5"/><circle cx="16.5" cy="12.5" r="1.5"/><circle cx="7.5" cy="17" r="1.5"/><circle cx="16.5" cy="17" r="1.5"/>',
  allAbort: '<path d="m7 4 5 3 5-3 3 6-2 8-6 3-6-3-2-8z" fill="currentColor" fill-opacity=".2"/><path d="m12 7-2 5 4 2-2 5M3 5l3 2m15-2-3 2M3 19l3-2m15 2-3-2" stroke-width="1.6"/>',
  razeThePasture: '<ellipse cx="12" cy="17.5" rx="9" ry="3.5" fill="currentColor" fill-opacity=".18"/><path d="M8 16c0-3 2.5-4.5 2-7.5 2 1.2 3 3 2.5 5 1.2-1 2-2.5 2-4.5 2.5 2 3.5 4.5 2.5 7" stroke-width="1.5"/><path d="M3 17.5a9 3.5 0 0 0 18 0" stroke-dasharray="3 2"/>',
  flightLikeHell: '<path d="M5 6h14l-1.5 4h-11z" fill="currentColor" fill-opacity=".26"/><path d="M7 10 5 20m4-10-1 11m6-11 1 11m2-11 2 10" stroke-width="1.6"/><path d="M3 21h18" stroke-width="1.5"/>',
  campFire: '<path d="M4 16V9l8-5 8 5v7z" fill="currentColor" fill-opacity=".24"/><path d="M6 16h12M9 12h6M7 20l1-2m4 2v-2m4 2-1-2m-8 2h10" stroke-width="1.5"/>',
  brimmingWithPotential: '<path d="M5 17a7 7 0 1 1 14 0" fill="none" stroke-width="1.8"/><path d="M12 15l4.8-5.2" stroke-width="2"/><circle cx="12" cy="15.5" r="1.6" fill="currentColor" stroke="none"/><path d="M17 4l2 2m1 4h2M12 2v2" stroke-width="1.5"/>',
  // Medescision iconography: the harpoon, its rope, the cradle and the three Skills
  medHarpoon: '<path d="M3 20 15 8" stroke-width="1.8"/><path d="m15 8 1-5 5-1-1 5z" fill="currentColor" fill-opacity=".35"/><path d="m14 6-3 1m6 3-1 3" stroke-width="1.5"/><path d="M3 20c-1 1 1 2 2 1" fill="none"/>',
  medWinch: '<circle cx="7" cy="14" r="4.5" fill="currentColor" fill-opacity=".22"/><circle cx="7" cy="14" r="1.4" fill="currentColor" stroke="none"/><path d="M11.5 12.5 21 6m0 0-3 .3M21 6l-.8 2.9" stroke-width="1.6"/><path d="M3.5 11c1-1 2.5-1.6 3.5-1.6" fill="none"/>',
  medCradle: '<path d="M3 14h18l-2 4H5z" fill="currentColor" fill-opacity=".22"/><path d="M5 18l-1 3m16-3 1 3M3 14V11m18 3v-3" stroke-width="1.5"/><path d="M12 4v7M8.5 7.5h7" stroke-width="2.2"/>',
  // Leap: the carriage on its springs, an arc up and over
  medLeap: '<path d="M3 19h9l-1 2.5H4z" fill="currentColor" fill-opacity=".24"/><path d="M5 19v-2.5l1.5-1 1.5 1-1.5 1 1.5 1" fill="none" stroke-width="1.3"/><path d="M9 15C11 7 16 4 21 6" fill="none" stroke-width="1.8"/><path d="m21 6-3.2-1.2M21 6l-2 2.6" stroke-width="1.6"/>',
  medFling: '<path d="M3 18h9l-1.5 3h-6z" fill="currentColor" fill-opacity=".22"/><path d="M8 17C9 10 14 6 21 5" fill="none" stroke-dasharray="2.5 2"/><circle cx="19" cy="6" r="2" fill="currentColor" fill-opacity=".35"/>',
  // Let go: the harpoon's rope parted, the head carrying on without it
  medLetGo: '<path d="M3 20 8.4 14.6" stroke-width="1.8"/><path d="M11.6 11.4 15 8" stroke-width="1.8"/><path d="m15 8 1-5 5-1-1 5z" fill="currentColor" fill-opacity=".35"/><path d="m7.2 12.4 1.6-1.1M12.6 16.8l1.1-1.6M8.9 9.6l.4-1.9M14.4 15.1l1.9.4" stroke-width="1.3"/>',
  // Handbrake: a locked wheel, its shoe clamped on, skidding
  medBrake: '<circle cx="9" cy="11" r="6" fill="currentColor" fill-opacity=".2"/><circle cx="9" cy="11" r="1.5" fill="currentColor" stroke="none"/><path d="M4.4 6.4a6.6 6.6 0 0 1 9.2 0" fill="none" stroke-width="2.6"/><path d="M2 19.5h12M15 14.5h6.5M16.5 17.5h5" stroke-width="1.4"/>',
  dontTakeItOut: '<path d="M12 2v9" stroke-width="1.8"/><path d="m12 11-5 6m5-6 5 6m-5-6v10" stroke-width="1.7"/><path d="m7 17-1 3m11-3 1 3" stroke-width="1.4"/><circle cx="12" cy="11" r="1.6" fill="currentColor" stroke="none"/>',
  spearerOfBadNews: '<path d="M3 12h6" stroke-width="2"/><path d="M9 12 21 12M9 11.5 20 6M9 12.5 20 18M9 11.8 21 8.8M9 12.2 21 15.2" stroke-width="1.2"/><path d="M3 9.5v5" stroke-width="1.6"/>',
  infucision: '<path d="M3 21 13 11" stroke-width="1.8"/><path d="m13 11 2-6 6-2-2 6z" fill="currentColor" fill-opacity=".3"/><path d="M7 8c0-2 2-4 2-4s2 2 2 4a2 2 0 0 1-4 0z" fill="currentColor" fill-opacity=".45"/>',
  riteOfAscension: '<path d="M8 14 12 3l4 11z" fill="currentColor" fill-opacity=".3"/><path d="M6 14h12l-2 4H8zM9 18l-2 4m5-4v5m3-5 2 4" stroke-width="1.6"/><circle cx="12" cy="9" r="1.4" fill="currentColor" stroke="none"/>',
});

/** The mark of an ultimate for a knight carrying `spell`: a Blister Ballet's is its element's (shared/src/ballet.mjs). */
export function ultimateIcon(id, spell) {
  const element = id === 'vortex' ? balletElement(spell) : 'fire';
  return element === 'fire' ? id : `vortex_${element}`;
}

/** An icon as inline SVG markup (a missing name falls back to `fallback`). */
export function iconSvg(name, fallback = 'fireball') {
  return `<svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[name] ?? ICONS[fallback]}</svg>`;
}
