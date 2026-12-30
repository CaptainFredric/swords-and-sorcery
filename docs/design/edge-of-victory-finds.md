# Edge of Victory: a sword, and whatever else turns up

**What it is.** An interlude between everything else a Spellblade does: a knight on the way somewhere, `had been on the
road to humility, when…`, runs into a good many others. It touches nothing outside itself: the Armory's loadout waits
where it was.

## The rules

- Everybody arrives with a sword, Jump, Sprint, Dash and Guard. No spell, no Technique, no ultimate. With no spell the
  spell key is the gauntlet.
- **Finds** (`shared/src/edgeFinds.mjs` has all of them, words included):

  | Kind | What it is | Notes |
  | --- | --- | --- |
  | Technique, spell | a book with a title | bound and moving after its own fashion |
  | Shield | the shield | takes the spell's place, as in the Armory |
  | Ultimate | an odd thing | three to a match; ready as it is picked up |
  | Pillow | a pillow | 45 health over 3 s lying on it; moving or being struck ends it |

- One of each kind is carried. Walking over a find takes it if there is nothing in its place. Otherwise Interact swaps,
  and what was carried is left lying there. An ultimate that has been spent and put down is not ready again.
- Whoever falls drops what they carried.
- **The ring and a wall.** The ring lets nobody step outward. A knight it has pinned against a wall it lets go of: the
  way out of a house may start by going away from it. The HUD says `FIND THE DOOR`. After six seconds, and the time the
  run takes, the knight's own feet do it (`EDGE_LEFT`), so nobody sits a match out in a house.
- **Old machines.** Ballistas are always on the map: anybody can see a ballista. The rest is hearsay, a question mark a
  knight half remembers: a few are true (a SO-FIST-ICATION that still goes), the others are not, and each knight has
  heard different ones. An old machine wears out by itself as it is used, and one being driven shows on everyone's map.
  Bots do not drive them.

## The countries

`shared/worlds/countryKit.mjs` lays one out (roads, houses with rooms, terraces, fences); `edgeCountries.mjs` lists
them for the map in the corner and the renderer; a renderer is `EdgeCountryRenderer` and what that country adds.

- **The Standing Ground**: green, twelve roads, a barn, houses and a hut that can be gone into.
- **The Cold Shoulder**: snow, ten roads, a frozen lake (not slippery), an inn, a shrine, an engine park.
- **The Ruined Keep**: the first one, unchanged.

## More Prowess to You

An ordinary spell too (`shared/src/prowessTheft.mjs`). Called on the hands; the next blow to take health off an enemy
takes that much Prowess with it, for the caster. A foe with less than 10 has nothing worth taking, and the spell is kept.
Damage that goes on by itself (a burn) neither spends it nor carries it. The blade is lit gold for everybody while it
waits. In Spells & Chivalry it may be one of the three prepared, and with it in hand the elemental slash casts the next spell prepared.

## Let Life Loose

An ordinary spell too (`shared/src/lifeLoose.mjs`), and mostly a habit: whoever carries it goes on sprinting with the
stamina gone, at 6 health a second, and never below the last 1 (so nobody runs themselves to death, or cheats a foe of
the kill). Its key gives no stamina by itself and costs no health. None of it mends while it is being spent. The first direct blow after the key also takes stamina off
whoever it lands on and gives it to the one who struck: as much as it did damage within 1.5 seconds, dwindling to none by 3. One blow, and it is spent. Everybody
sees it going: red slivers off the armour (`client/game/lifeStream.mjs`). In Spells & Chivalry it goes as More Prowess does.

## Endhance

An ordinary spell too (`shared/src/greatSunder.mjs`): a vow. With it in hand nobody can take the knight's Prowess, and
each blow caught on the guard earns 2.5. Its key needs a full measure (not in the Practice Yard), Sunder as the ultimate
and feet on the ground, and performs a great Sunder: a scene of about three and a half seconds in which the knight cannot move or
guard, and everything hurts as usual. Until the sword is in the ground a stagger breaks it off, Prowess kept; after that
only death does. The sword going round is a real blade, 14 at the start of its drag and 30 at its quickest. Every slam
after it runs further, is felt by everyone near (the closest lose the swing, spell or fist they had begun, unless off the
ground) and leaves broken ground for 6 seconds: whatever hurts an enemy there costs them integrity too, more near the
middle, more where two overlap. Other ultimates do not answer it yet. No bot uses it.

## Cannonize

An ordinary spell too (`shared/src/cannonize.mjs`): all of a knight's Prowess (20 at the least) gathered for 0.55
seconds and fired as one ball. 18 damage at the least, 70 with a full meter; the burst grows from 1.6 to 4.4 metres, the
shove with it, and so does the kick for whoever fires it, which throws them up if they aim it down. The Prowess goes as it is fired,
hit or miss, and it earns none back; a stagger while it gathers loses the shot and keeps the Prowess. With it in hand
nobody can take that Prowess, as with Endhance, but blocks earn nothing. In the Practice Yard it is always a full one. In
Spells & Chivalry it goes as More Prowess does. The endings of the pair: Endhance is all of it kept close, Cannonize all of it let go.
