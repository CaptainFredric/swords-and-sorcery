// The Castleward Herald's notices: what has changed in the game, newest first. Plain data, kept here (not in the page),
// so a notice is one entry. Every dated entry is a change that has shipped, dated as it shipped (the day it reached the
// main line); nothing announced ahead of its time, no version numbers that do not exist, no counts of anyone. The
// encounters on the Spellblade's round are not named or described: finding them is the point.
//
//   film: a video from the game's own YouTube channel, first on the sheet ({ id: its YouTube id, title, image: a still of
//     it kept with the game, alt, width, height, text }). Public or unlisted there: a private one plays for nobody
//   latest: the notice that welcomes the reader ({ title, text: [paragraphs] })
//   engineers: [{ title, image, alt, width, height, pin: [x%, y%] where the pin goes through it, text }]: the machines out of the workshops, each a photograph (a
//     render of the machine's own game model, cut out: scripts/render-menu-cutouts.mjs) pinned to a slip of parchment
//   changes: [{ date: 'YYYY-MM-DD', text }], newest first: the recent, verified changes
//   note: an optional short word from the game's maker (only ever in their own words: absent until they write one)

export const HERALD_NOTICES = Object.freeze({
  film: Object.freeze({
    id: '2LXaQkky_lc',
    title: 'The ride',
    image: '/client/assets/herald/the-ride.webp',
    alt: 'The DRAG-OON blasting off over the castle on a column of fire, the Medescision dangling below it on its harpoon rope',
    width: 480, height: 672,
    text: '“NOOoo! I am going to be late!”',
  }),
  latest: Object.freeze({
    title: 'THE GATES OF DECIDEYARD ARE OPEN',
    text: Object.freeze([
      'Welcome to Stabborn, a free fantasy arena game of swordplay and sorcery.',
      'The game is still in its early stages. Thank you for playing, sharing feedback, and following its development. Stabborn will keep growing through that work.',
      'The Spellblade is ready. His understanding of honor remains flexible.',
    ]),
  }),
  engineers: Object.freeze([
    Object.freeze({
      title: 'THE MEDESCISION',
      image: '/client/assets/herald/medescision-cutout.webp',
      alt: 'The Medescision: a green rescue carriage on wooden wheels, its emblem on its sides (a harpoon and its rope, a scythe and its blade), a harpoon on its roof',
      width: 576, height: 351, pin: [47, 34],
      text: 'New from Decideyard’s engineers: a rescue carriage. It harpoons fallen allies into its cradle and carries them clear. Enemies are harpooned too, into the nearest wall. Dr.\u00a0Mal\u00a0Practice attends every call.',
    }),
    Object.freeze({
      title: 'THE DRAG-OON',
      image: '/client/assets/herald/drag-oon-cutout.webp',
      alt: 'The DRAG-OON: an armoured furnace on eight wheels, plated in dark iron and red, a dragon on its side',
      width: 576, height: 330, pin: [42, 13],
      text: 'A furnace on wheels. It spews wide flame, launches itself skyward and vents steam. It seats four besides the driver. The engineers recommend standing behind it.',
    }),
  ]),
  changes: Object.freeze([
    Object.freeze({ date: '2026-10-08', text: 'Added sixteen Spellblade lines, including two with replies across several encounters. Defeat dialogue now has subtitles.' }),
    Object.freeze({ date: '2026-10-07', text: 'Added two encounters to the Spellblade’s menu tour.' }),
    Object.freeze({ date: '2026-10-07', text: 'Added twenty-five voice lines and improved subtitle timing for dialogue with pauses.' }),
    Object.freeze({ date: '2026-10-06', text: 'Dashing while Sheathed in Steel now rams enemies you hit.' }),
    Object.freeze({ date: '2026-10-05', text: 'Added search to the Credits voice archive.' }),
    Object.freeze({ date: '2026-10-05', text: 'Added character previews for all three ultimates in the Armory.' }),
    Object.freeze({ date: '2026-10-05', text: 'Returning to the menu now keeps the game loaded.' }),
    Object.freeze({ date: '2026-10-05', text: 'Bot Duel now offers four difficulties and a three second opening countdown.' }),
    Object.freeze({ date: '2026-10-05', text: 'Phones and tablets start on Balanced quality.' }),
  ]),
  note: null,
});

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** A notice's date as the Herald writes it: '2026-10-08' → '8 October' (the year only when it is not this one). */
export function heraldDate(iso, { year = null } = {}) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso));
  if (!match) return '';
  const [, y, m, d] = match;
  return `${Number(d)} ${MONTHS[Number(m) - 1]}${year !== null && Number(y) !== year ? ` ${y}` : ''}`;
}
