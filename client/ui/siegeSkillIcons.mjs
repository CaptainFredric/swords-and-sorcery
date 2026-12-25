// The siege Skills' marks, drawn as the machines' own iron: solid steel, leather and flame, each a picture of what the
// Skill does (or of its joke). 24 by 24, like every other icon (icons.mjs gathers them up).
const LIGHT = '#d3d8dc', MID = '#929fa8', DARK = '#5d6a73', INK = '#2b3338', HIDE = '#aa9064', PAPER = '#ecdcb4';
const EMBER = '#ff8a3c', GLOW = '#ffd886', FROST = '#83ddff', GALE = '#a9dc9f', BLOOD = '#c8412f';
const EDGE = 'stroke="currentColor" stroke-width=".9" stroke-linejoin="round"';
const shape = (d, fill, line = EDGE) => `<path d="${d}" fill="${fill}" ${line}/>`;
const cut = (d, color = INK, width = 0.9) => `<path d="${d}" fill="none" stroke="${color}" stroke-width="${width}"/>`;
const flat = (d, fill) => `<path d="${d}" fill="${fill}" stroke="none"/>`;
/** A flame standing on (x, y), `s` units to a unit of its own (it is some 8 tall), its heart paler. */
const flame = (x, y, s = 1, sy = s) => `<g transform="translate(${x} ${y}) scale(${s} ${sy})">${flat('M-.4 0C-3-.8-3.400-3.400-1.800-5.200-1.700-4.300-1.300-3.800-.8-3.600-.9-5.400 0-7.300 1.500-8.300 1.400-6.500 2.200-5.600 2.800-4.300 3.600-2.400 2.500-.4.700 0z', EMBER)}${flat('M-.1-.3C-1.500-.8-1.500-2.200-.6-3.200-.4-2.500 0-2.300.4-2.300.3-3.200.600-4 1.200-4.600 1.200-3.600 1.900-3 1.900-2 1.900-1.100 1.200-.4.500-.3z', GLOW)}</g>`;
/** A jet of flame hanging down from (x, y), `w` wide and `h` long. */
const jet = (x, y, w, h) => flat(`M${x - w / 2} ${y}h${w}q${w * 0.35} ${h * 0.45} ${-w / 2} ${h}q${-w * 0.85} ${-h * 0.55} ${-w / 2} ${-h}z`, EMBER) + flat(`M${x - w / 4} ${y}h${w / 2}q${w * 0.15} ${h * 0.3} ${-w / 4} ${h * 0.62}q${-w * 0.4} ${-h * 0.32} ${-w / 4} ${-h * 0.62}z`, GLOW);
const HULL = shape('M3.600 7.400 7 3h10l3.400 4.400L18 10.600H6z', MID) + flat('M7.500 3.900h9l1.800 2.500H5.700z', LIGHT) + cut('M9.300 8.500h5.400');
const helm = (x, y, s, fill = LIGHT) => `<g transform="translate(${x} ${y}) scale(${s})">${shape('M-3.600-3.400 0-5l3.600 1.600v5.800L0 5l-3.600-2.600z', fill, `stroke="currentColor" stroke-width="${(0.9 / s).toFixed(2)}" stroke-linejoin="round"`)}${cut('M-2.700-.6h5.400M0-.6v4', INK, 1.1)}</g>`;

export const siegeSkillIcons = ({ gauntlet, bolt }) => ({
  // the fist opened: an iron palm with a coal in it
  hellpingHand: shape('M7.400 18h9.800l1.500 4.600H5.900z', HIDE) + cut('M7 20.400h10.600', '#4a4134')
    + shape('M7.800 16.200 3.700 13 1.800 8.700l2.100-1.200 2.300 3.100 2.400 1.300z', MID) + cut('M3.300 11.300 5.500 9.900')
    + [[6.900, 4.200], [9.800, 1.900], [12.700, 1.700], [15.600, 3.600]].map(([x, y]) => `${shape(`M${x} 11V${y + 0.9}q0-.9.9-.9h.8q.9 0 .9.900V11z`, LIGHT)}${cut(`M${x + 0.3} ${((y + 11) / 2).toFixed(2)}h2`)}`).join('')
    + shape('M6.900 10.200h11.300l-.6 5.800-1.500 2.200H8.600L6.900 15.400z', DARK)
    + `<circle cx="12.500" cy="14" r="2.500" fill="${EMBER}" stroke="none"/><circle cx="12.500" cy="14" r="1.200" fill="${GLOW}" stroke="none"/>`,
  // the fist sent out ahead on all the piston there is
  longArmToTheJaw: shape('M.6 7.900h2v8.200h-2z', HIDE) + shape('M2.600 9.300h3.800v5.400H2.600z', DARK) + shape('M6.400 10.200h3.600v3.600H6.400z', MID) + shape('M10 11h4v2h-4z', LIGHT) + cut('M3.900 9.500v5M5.200 9.500v5M7.600 10.400v3.200M8.800 10.400v3.200')
    + `<g transform="translate(24.400 5) rotate(90) scale(.56)">${gauntlet}</g>` + cut('M5.600 6.800h6M8.200 4h5M5.600 17.200h6M8.200 20h5', 'currentColor', 1.200),
  // everything else let go of: one helm, and the brackets closing on it
  narrowToOne: helm(12, 12, 1.12, BLOOD) + cut('M1.500 6.800V1.500h5.300M17.200 1.500h5.300v5.300M22.500 17.200v5.300h-5.300M6.800 22.500H1.500v-5.300', 'currentColor', 1.900)
    + flat('M12 5.300 10.200 2h3.600zM12 18.700 10.200 22h3.600zM5.900 12 2.600 10.200v3.600zM18.100 12l3.300-1.800v3.600z', 'currentColor'),
  // the sword, winged and haloed, on its way up
  doNotStopMyAscension: shape('M10.600 15.200C6.200 15.600 2.200 12.900.9 6.200c1.700 1.500 3 1.900 4.300 1.800C4.700 6.900 4.600 6 4.800 4.900c1.700 2.900 3.600 4 5.800 4.600z', PAPER) + shape('M13.400 15.200c4.400.4 8.400-2.300 9.700-9-1.700 1.500-3 1.900-4.300 1.800.5-1.100.6-2 .4-3.100-1.700 2.900-3.600 4-5.800 4.600z', PAPER)
    + cut('M3 10.300c2.200 1.400 4.700 1.700 7.400 1.500M21 10.300c-2.200 1.400-4.700 1.700-7.400 1.500', '#9b8458', 0.8)
    + shape('M12 4.600 13.700 7v9.200h-3.400V7z', LIGHT) + cut('M12 7.600v8') + shape('M7.800 16h8.400v1.800H7.800z', HIDE) + shape('M11.100 17.800h1.800v3.200h-1.800z', DARK) + `<circle cx="12" cy="21.900" r="1.200" fill="${HIDE}" stroke="currentColor" stroke-width=".7"/><ellipse cx="12" cy="2.200" rx="4.400" ry="1.300" fill="none" stroke="${GLOW}" stroke-width="1.300"/>`,
  // a ring of it, all the way round
  razeThePasture: `<ellipse cx="12" cy="17" rx="10" ry="4.600" fill="#3b2415" stroke="${EMBER}" stroke-width="1.500"/>` + flame(7.900, 14, 0.7) + flame(16, 14, 0.7) + cut('M10.600 17.600 10 15.800M12 17.600v-2.300M13.400 17.600l.6-1.800', '#8aa05a', 1)
    + flame(3, 18.700, 0.95) + flame(20.800, 18.700, 0.95) + flame(8.200, 22.300, 1.050) + flame(15.600, 22.300, 1.050),
  // both cannons turned at the ground
  flightLikeHell: jet(7.200, 13.600, 4.600, 9.800) + jet(16.800, 13.600, 4.600, 9.800) + HULL + shape('M5.200 10.600h4l.7 3.200H4.500z', DARK) + shape('M14.800 10.600h4l.7 3.200h-5.400z', DARK) + cut('M9.800 18.400 12 16.200l2.200 2.200M9.800 22 12 19.800l2.200 2.200', 'currentColor', 1.5),
  // shut up tight, with the fire outside
  campFire: flame(3.300, 19, 1.050) + flame(20.300, 19, 1.050) + shape('M4.400 18.600V9.300L8.300 4h7.400l3.900 5.300v9.300z', MID) + flat('M8.700 4.900h6.600l2.900 4H5.800z', LIGHT) + cut('M4.800 9.500h14.400M12 9.700v8.700') + shape('M8.300 12.100h7.400v2.600H8.300z', HIDE) + flat('M6.200 11.300h1v1h-1zM16.800 11.300h1v1h-1zM6.200 16.200h1v1h-1zM16.800 16.200h1v1h-1z', INK)
    + flame(6.500, 23, 0.72) + flame(11.800, 23, 0.72) + flame(17.300, 23, 0.72),
  // past the end of the dial
  brimmingWithPotential: flame(5.800, 8.800, 0.95) + flame(11.700, 6.800, 0.850) + flame(17.900, 8.800, 0.95) + `<circle cx="12" cy="14.300" r="8.300" fill="${PAPER}" stroke="currentColor" stroke-width="1.300"/>` + flat('M12 14.300 18.900 17.700A7.700 7.700 0 0 0 18.300 9.900z', BLOOD)
    + cut('M5.700 17.500l1.400-.7M5 13.400l1.500.2M7.400 9.100l1 1.100M12 7v1.500', INK, 1.100) + cut('M12 14.300 18.300 14.500', INK, 1.900) + `<circle cx="12" cy="14.300" r="1.600" fill="${INK}" stroke="none"/>` + cut('M9 19.200h6', INK, 1.200),
  // in, and its barbs opened behind it
  dontTakeItOut: shape('M10.900 1h2.200v16h-2.200z', HIDE) + cut('M10.900 3h2.200M10.900 5h2.200', INK, 0.9)
    + shape('M12 23.200 8.600 17.200 3.900 15 2.900 10.600l2.400.4.900 2.400 5.800 2.600 5.800-2.600.9-2.400 2.400-.4L20.100 15l-4.700 2.200z', LIGHT) + cut('M12 16.400v5')
    + shape('M.8 6.800h7.600l1.500 1.400-1.200 1.100.8 1.300H.8zM23.200 6.800h-7.600l-1.500 1.400 1.200 1.100-.8 1.300h8.700z', BLOOD) + cut('M8.400 5.400 7.200 3.600M15.600 5.400l1.200-1.800M5.600 5.600 4.800 4.700M18.400 5.600l.8-.9', 'currentColor', 1.100),
  // the news, and the spear it came on
  spearerOfBadNews: '<g transform="rotate(-32 12 12)">' + shape('M-1 11.100h8v1.800h-8z', HIDE) + shape('M6.400 4.400h10v13.400q0 1.700-1.700 1.700h-10q1.700 0 1.700-1.700z', PAPER) + flat('M8 6.300h6.800v1.900H8z', INK) + cut('M8 9.900h2.600M8 14.600h6.800M8 16.500h4.200', '#6d5f42', 1) + shape('M11.600 11.100h7v1.800h-7z', HIDE) + shape('M18 8.800 26 12l-8 3.200 1.300-3.200z', LIGHT) + cut('M11.600 10.300 10.600 12l1 1.700', INK, 0.8) + '</g>',
  // a harpoon with a dose in it, whatever was loaded
  infucision: '<g transform="rotate(45 12 12)">' + shape('M12-2.200 15.200 4.600l-2.100-.6v2.400h-2.200V4l-2.100.6z', LIGHT) + shape('M8.600 6.400h6.800v12.200H8.600z', DARK) + flat('M9.300 7.100h5.400v3.700H9.300z', EMBER) + flat('M9.300 10.800h5.400v3.700H9.300z', FROST) + flat('M9.300 14.500h5.400V18H9.300z', GALE) + flat('M10 7.100h1.200V18H10z', '#ffffff66') + shape('M7.200 18.600h9.600v1.500H7.200z', HIDE) + shape('M11.200 20.100h1.600v3.500h-1.600z', LIGHT) + shape('M8.800 23.600h6.400v1.600H8.800z', HIDE) + '</g>',
  // one blast off the ground, straight under it
  fuelsTheLimit: flat('M8.400 13.600h7.200c.2 3 2 5 7 6.600-2.400.2-3.600.9-4.800 2-1.500-.9-2.500-.9-3.500.6-1.300-1-3.300-1-4.600 0-1-1.500-2-1.500-3.500-.6-1.200-1.100-2.400-1.800-4.800-2 5-1.600 6.800-3.600 7-6.600z', EMBER) + flat('M10 13.600h4c0 3 1 4.700 3.200 6.200-2.600-.5-3.700.1-5.200 1.200-1.500-1.100-2.600-1.700-5.200-1.200C9 18.300 10 16.600 10 13.600z', GLOW) + HULL + shape('M8.400 10.600h7.200l1 3.200H7.400z', DARK),
  // the valve open, and steam every way at once
  steamTheTeam: [0, 60, 120, 180, 240, 300].map((a) => `<g transform="rotate(${a} 12 12)">${shape('M10.300 6.200C8.400 5.900 7.900 3.600 9.500 2.700 9.700.9 12.400.4 13.200 1.900c1.800-.2 2.800 1.900 1.600 3.100-.3 1-1.300 1.400-2.300 1.200z', '#e6ebee', 'stroke="currentColor" stroke-width=".7"')}</g>`).join('')
    + `<circle cx="12" cy="12" r="4.200" fill="${BLOOD}" stroke="currentColor" stroke-width=".9"/><circle cx="12" cy="12" r="2.500" fill="${INK}" stroke="none"/>` + cut('M12 8.200v7.600M8.700 10.100l6.600 3.800M15.300 10.100l-6.600 3.800', BLOOD, 1.200) + `<circle cx="12" cy="12" r="1.100" fill="${LIGHT}" stroke="none"/>`,
  // four of them about one fire
  burningBrotherhood: flame(11.800, 17.400, 1.350) + helm(4.700, 5.900, 0.86) + helm(19.300, 5.900, 0.86) + helm(4.700, 18, 0.86) + helm(19.300, 18, 0.86),
  // the whole machine going up, haloed
  riteOfAscension: jet(12, 14.600, 8, 9) + `<g transform="translate(0 3.800)">${HULL}${shape('M8.400 10.600h7.200l.8 2.200H7.600z', DARK)}</g><ellipse cx="12" cy="3.300" rx="5.400" ry="1.500" fill="none" stroke="${GLOW}" stroke-width="1.400"/>` + cut('M3.800 4.900 1.600 3.400M20.200 4.900l2.200-1.500M2.600 14.800v5M21.400 14.800v5M5.400 17.600v4M18.600 17.600v4', 'currentColor', 1.300),
  // both cannons wide open
  desolationSpray: flat('M8.800 9.800C13 8.900 17.400 6.300 20.300 2.400c.2 2.400.9 3.700 2.700 5.200-1.300 1.500-1.300 2.600-.1 4.400-1.200 1.800-1.200 2.900.1 4.400-1.800 1.500-2.500 2.800-2.700 5.200C17.400 17.700 13 15.100 8.800 14.200z', EMBER) + flat('M9 10.800c3.800-.5 6.800-1.900 9.300-4.300.3 1.600.9 2.500 1.900 3.400-.8 1.500-.8 2.700 0 4.200-1 .9-1.600 1.800-1.900 3.400-2.500-2.400-5.500-3.800-9.300-4.300z', GLOW)
    + shape('M1 7.800h5.200v8.400H1z', DARK) + shape('M6.200 9.200h3.600v5.600H6.200z', LIGHT) + cut('M2.700 8v8M4.500 8v8'),
  // every bolt it has
  fireAway: [[2.500, 5], [7, 12], [2.500, 19]].map(([x, y]) => `<g transform="translate(${x} ${y})">${shape('M2-.8h9v1.600H2z', HIDE)}${shape('M10-2.600 15.500 0 10 2.600 11.300 0z', LIGHT)}${shape('M0-2.200h2.400L4 0 2.400 2.200H0L1.200 0z', BLOOD)}</g>`).join('') + cut('M1 12h4M17.900 5h3M17.900 19h3', 'currentColor', 1.200),
  // the bow going all the way round
  siegeSweep: cut('M3.200 8.600A9.600 9.600 0 0 1 19.500 6M20.800 15.400A9.600 9.600 0 0 1 4.500 18', 'currentColor', 2) + flat('M21.900 8.900 16.400 7.700 20.900 3zM2.100 15.100l5.500 1.200L3.100 21z', 'currentColor') + '<g transform="rotate(28 12 12)">' + cut('M7 10.300 12 16.800l5-6.500', PAPER, 0.8) + shape('M6.300 11.200Q12 5.400 17.700 11.200l-1 .9Q12 8.200 7.300 12.100z', HIDE) + shape('M11.300 6.500h1.400v10.700h-1.400z', DARK) + shape('M12 3.400 14 7.500h-4z', LIGHT) + '</g>',
  // a cold one, that need only come close
  frostBolt: [[4.200, 5.500, 1], [19.800, 5.500, 1], [4.200, 16.500, 1], [19.800, 16.500, 1]].map(([x, y, k]) => cut(`M${x} ${y - 3 * k}v${6 * k}M${x - 2.6 * k} ${y - 1.5 * k}l${5.2 * k} ${3 * k}M${x + 2.6 * k} ${y - 1.5 * k}l${-5.2 * k} ${3 * k}`, FROST, 1.250)).join('') + bolt,
  // the hull at nothing, and everyone out of it
  allAbort: flat('M12 .6l2 4.600 4.600-2.400-1 5 5.400.300-3.900 3.900 3.900 3.900-5.400.300 1 5-4.600-2.400-2 4.600-2-4.600-4.600 2.400 1-5-5.400-.300L4.900 12 1 8.100l5.400-.300-1-5L10 5.200z', EMBER) + flat('M12 5.200l1.700 3 3.100-1-.9 3.100 2.700 1.700-2.700 1.700.9 3.100-3.100-1-1.700 3-1.700-3-3.100 1 .9-3.100L5.400 12l2.700-1.700-.9-3.100 3.100 1z', GLOW) + shape('M10.900 7.600 7.500 9l-.7 5 3.300 2.200 1.400-2.600-1.500-1.500z', MID) + shape('M13.200 7.600 16.500 9l.8 5-3.200 2.300-1.300-2.200 1.200-2.200-1.400-1.600z', MID),
});
