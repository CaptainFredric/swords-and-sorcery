// How each fire looks (fireKit.mjs draws them). core: its hottest heart; mid: its body; edge: where it cools; char: the
// ground it leaves; smoke: [dark, light]. No two alike, so a fire is known by its colour and its way of burning.
export const FIRE_LOOKS = Object.freeze({
  // Fight-and-Flight's Valkyrie Dive: gold and rose, tall and clean, with little smoke
  valkyrie: Object.freeze({ core: 0xfff3cc, mid: 0xffb347, edge: 0xc43a55, char: 0x1d1214, smoke: [0x3a3238, 0x8b7f86], cover: 0.62,
    tongues: 64, width: 1.3, height: 2.1, puffs: 12, puff: 1.5, smokiness: 0.34, rise: 1.1 }),
  // DRAG-OON's Raze the Pasture: a grass fire on spilt fuel, low, wide and yellow, under black smoke
  pasture: Object.freeze({ core: 0xffee8a, mid: 0xff9a1f, edge: 0x8f2606, char: 0x14100a, smoke: [0x0e0c0b, 0x3d352e], cover: 0.82,
    tongues: 96, width: 1.45, height: 1.8, puffs: 20, puff: 2.3, smokiness: 0.72, rise: 0.95 }),
  // Medescision's Infucision: a chemist's fire, white at the heart and green at the tips
  physic: Object.freeze({ core: 0xfbffe6, mid: 0xb6f25a, edge: 0x159a68, char: 0x10180f, smoke: [0x24382c, 0x9fc7a4], cover: 0.6,
    tongues: 40, width: 0.8, height: 1.2, puffs: 8, puff: 1.2, smokiness: 0.4, rise: 1.3 }),
  // Fireball: the plain one, clear orange and gone at once
  fireball: Object.freeze({ core: 0xfff0b4, mid: 0xff8424, edge: 0xb8300c, char: 0x17100b, smoke: [0x2e2925, 0x756d67], cover: 0.66,
    tongues: 40, width: 1, height: 1.2, puffs: 8, puff: 1.2, smokiness: 0.38, rise: 1.2 }),
  // Frostfire: fire that burns cold: white at the heart, ice blue, deep blue where it tears; its smoke is mist
  frostfire: Object.freeze({ core: 0xfafeff, mid: 0x7fd2ff, edge: 0x1f63c4, char: 0x1a2a38, smoke: [0x8fb4cc, 0xe6f6ff], cover: 0.62,
    tongues: 40, width: 0.9, height: 1.2, puffs: 8, puff: 1.2, smokiness: 0.34, rise: 0.7 }),
  // Blister Ballet: white gold, thin and fast, hardly any smoke
  vortex: Object.freeze({ core: 0xffffe8, mid: 0xffd45c, edge: 0xe07a1c, char: 0x1a140c, smoke: [0x4a4238, 0xa89a86], cover: 0.45,
    tongues: 40, width: 0.8, height: 1.4, puffs: 6, puff: 1, smokiness: 0.2, rise: 1.6 }),
  // DRAG-OON's Flight Like Hell: a furnace vented straight down, blue-white where it leaves the hull, orange where it tears
  exhaust: Object.freeze({ core: 0xdcebff, mid: 0xffa347, edge: 0xe8591a, char: 0x16100c, smoke: [0x3a332e, 0x7a7067], cover: 0.5,
    tongues: 40, width: 1, height: 1.6, puffs: 10, puff: 1.6, smokiness: 0.42, rise: 1.4 }),
  // All-Natural Disaster's burning ground: red gold: a wall of it round the rim, where the burning ends, and bonfires
  // standing here and there within, so the ice, stone and lightning in it still show
  disaster: Object.freeze({ core: 0xffefb0, mid: 0xff6a14, edge: 0xc01f1a, char: 0x17100b, smoke: [0x2a221e, 0x6b5a50], cover: 0.5,
    tongues: 124, width: 0.95, height: 1.45, puffs: 14, puff: 1.7, smokiness: 0.36, rise: 1.2 }),
  // Cannonize: gilt, short and bright, in a great deal of pale powder smoke
  cannon: Object.freeze({ core: 0xfff8dc, mid: 0xffc24c, edge: 0xb0641c, char: 0x16110c, smoke: [0x6a625a, 0xcfc6b8], cover: 0.6,
    tongues: 40, width: 1, height: 1, puffs: 18, puff: 1.9, smokiness: 0.8, rise: 0.7 }),
  // Coreflagration: molten rock, deep red and heavy
  core: Object.freeze({ core: 0xffd873, mid: 0xf2470f, edge: 0x5e0d08, char: 0x120b08, smoke: [0x181210, 0x4a3b34], cover: 0.9,
    tongues: 40, width: 1, height: 1, puffs: 12, puff: 1.6, smokiness: 0.6, rise: 0.8 }),
});
