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
each blow caught on the guard earns 2. It takes two full measures. Its key, with a full one, stores it (violet on the blade,
for everyone to see); filled again, the ultimate's own key sets off a far greater form of it, feet on the ground. Two have a greater form so far; Blister Ballet and Spells & Chivalry are to
come. No bot uses it.

**Sunder All That Rusts** becomes a great Sunder: a scene of about three and a half seconds in which the knight cannot move or
guard, and everything hurts as usual. Until the sword is in the ground a stagger breaks it off, Prowess kept; after that
only death does. The sword going round is a real blade, 22 at the start of its drag and 32 at its quickest; whoever
it meets is thrown clear with integrity lost, and a guard that holds is driven back on its feet, worn. Every slam
after it runs further, is felt by everyone near (the closest lose the swing, spell or fist they had begun, unless off the
ground) and leaves broken ground for 6 seconds: whatever hurts an enemy there costs them integrity too, more near the
middle, more where two overlap.

**All-Natural Disaster** becomes a Disasterpiece (`shared/src/disasterpiece.mjs`): a scene, and then one whole Disaster for each
distinct element carried and one more (0 elements: 1; all five: 6). The knight stands before a bare grey backdrop and tenses
one part of the body for each element, and that part and its place on the backdrop light up: Fire the right arm, Frost the
left, Lightning the left leg, Gale the right leg, Steel the chest, always last. A Half element lights half its corner and
gives its blow; a Full one lights all of it and gives what it gives an ordinary Disaster as well (Lightning: hold the ultimate's key and
it is brought down where the knight looks; Gale: in the air it is a clap, and its wave goes the way they look). Then a spring
back, four steps of a sprint at the glass, and a leap through it. With all five
there is first a turn on the spot, the whole backdrop turning with it, and all five go off together: one flash, a wave of
light over the floor, and the grey is gone, the floor laid in the same quarters as the wall with steel between them. The leap is
then a somersault, boots first. (With fewer, the floor takes the colours they have, more quietly.) It is always brought down where they stand.
As he takes his stance, as each element lights, and when all five go off, whoever is within a couple of steps is thrown off him: a shove, no hurt.

After the first, each slam is a press of the ultimate's key, and burns out a limb, in the order they lit. Until then Attack
fights with the limbs (`shared/src/pieceLimbs.mjs`): on the ground a burning punch, a freezing uppercut, a gale roundhouse that
throws everyone round him and a steel shoulder that goes through a guard, one after another; in the air a lightning kick and
the roundhouse; out of a dash, a flying lightning kick. They hurt less than the sword (13 to 18) and earn no Prowess. What is
round him lasts five seconds from each slam, and a limb that lands brings a little back; run out, the rest is lost. With Steel
gathered he is sheathed in it: Full, all through; Half, for a while after each slam. With all five the name is topped with
ALL-NATURAL. The display over the tiles is `client/ui/piecePanel.mjs`.
Everyone else sees the same tensing and the same lit limbs in the world, not the backdrop. He can be hurt throughout, and a
stagger before the run at the glass ends it, Prowess and elements kept.

Between blows the sword is put away: the knight walks, dashes and guards with their fists, and the limb of each element spent
goes dark. What is round them runs out in 5 seconds and is whole again with every blow; when it is gone so is whatever they
had left. Each blow is a full All-Natural Disaster, field, wave, trail and all, and is meant to kill.

**On the glass** (`client/ui/cinemaBars.mjs`): either scene is watched between two black bars, the HUD away, until the knight
has their hands again. Subtitles go in the bar below. In a Disasterpiece the bars' edges take the colour of each corner,
and its name stands at the foot of the picture in bare stone: DI, SA, ST, ER and PIECE each take on their element as the knight
does (half of it for a Half), crack through the run, and are broken as the knight comes through.

## Cannonize

An ordinary spell too (`shared/src/cannonize.mjs`): all of a knight's Prowess (20 at the least) gathered for 0.55
seconds and fired as one ball. 18 damage at the least, 70 with a full meter; the burst grows from 1.6 to 4.4 metres, the
shove with it, and so does the kick for whoever fires it, which throws them up if they aim it down. The Prowess goes as it is fired,
hit or miss, and it earns none back; a stagger while it gathers loses the shot and keeps the Prowess. With it in hand
nobody can take that Prowess, as with Endhance, but blocks earn nothing. In the Practice Yard it is always a full one. In
Spells & Chivalry it goes as More Prowess does. The endings of the pair: Endhance is all of it kept close, Cannonize all of it let go.
