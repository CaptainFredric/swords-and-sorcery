import {SIEGE_LOADOUT_DEFAULT,SIEGE_SKILL_NAMES,SIEGE_SKILL_OPTIONS,normalizeSiegeLoadout,MEDESCISION_INFUSION_IDS,normalizeMedescisionInfusions} from '../../shared/src/siegeLoadout.mjs';
import {MEDESCISION_INFUSION_NAMES,MEDESCISION_INFUSION_TEXT} from '../../shared/sim/medescisionInfusions.mjs';

// Static 2D heraldic marks: presentation only, never a 3D model or asset fetch.
const MACHINES=Object.freeze([
 {id:'biBye',name:'BI-BYE-LLISTA',mark:'II',icon:'heavyBolt',subtitle:'THE FIRST SHOT LOWERS THEIR DEFENSE...',
  overview:'A marvel of combative engineering: compact, brutal, and devoted to destruction, much like the denizens who created it.',
  preview:'A marvel of combative engineering: compact, brutal, and devoted to destruction, much like the denizens who created it.',
  // Restored from the original siege copy preserved in the October browser evidence.
  line:`A marvel of combative engineering: compact, brutal, and devoted to destruction, much like the denizens who created it.

The first shot lowers the target's defense.`,
  facts:'650 hull · 4.0 m/s forward / 3.0 reverse (3.2 / 2.4 base) · Bolt I: 18 frost · Bolt II: 85 physical',
  attacks:[
   {
    id:'boltI',
    name:'BOLT I · FROST CONDITIONING',
    icon:'frostBolt',
    summary:'Chill enemies and weaken their Guard with bursting frost bolts.',
    facts:'18 direct / 12 splash frost · 2 m blast · 2.5s recock',
    line:'Fire a conditioning bolt in Mobile or Deployed stance (2.5s recock). Bursts across a 2.0 m cloud for 18 direct or 12 edge frost damage, 40% Chill slow for 5.0s, and up to 22 Guard stamina drain to weaken targets before Bolt II.'
   },
   {
    id:'boltII',
    name:'BOLT II · SIEGE CONCLUSION',
    icon:'boltII',
    summary:'Skewer enemies with a heavy bolt and send others reeling with its impact.',
    facts:'85 direct (+35 shockwave) · pierces 2 · 4.5s reload',
    line:'Requires Deployed Outriggers (X) and Main focus (B). Launches Bolt I first (0.45s), followed 0.20s later by Bolt II for 85 physical damage, piercing up to 2 targets (70% falloff on the second), a 3.5 m radial shockwave (35 center / 10 edge damage), and heavy knockback (4.5s reload). Shares a 4.0s heavy recovery gate with A Sharp Turn.'
   },
   {
    id:'aSharpTurn',
    name:'A SHARP TURN',
    icon:'siegeSweep',
    summary:'Lower your bow and sweep nearby enemies aside with a full rotation.',
    facts:'45 physical · 62 stagger · shares 4s Bolt II gate',
    line:'Lowers the main bow and sweeps it through a full 360° turn (E on desktop, SWEEP on mobile) in Mobile or Deployed stance. Deals 45 physical damage with heavy stagger and knockback along the sweeping bow limbs. Steep slopes or low obstacles can block the swing, and a facing Guard reduces damage and shove. Shares the 4.0s heavy recovery gate with Bolt II.'
   },
   {
    id:'outriggerAnchor',
    name:'OUTRIGGER ANCHOR',
    icon:'deploy',
    summary:'Anchor the carriage to aim and fire your heavy launcher.',
    facts:'1.2s deploy / retract · ±45° Main traverse',
    line:'Anchors or packs the carriage outriggers in 1.2s. Anchoring unlocks coupled Main aiming (±45° yaw, -8.6° to +20° pitch) for Bolt II; packing lets the six-wheeled carriage roll at 4.0 m/s forward and 3.0 m/s reverse in Siege Blades (3.2 / 2.4 m/s base).'
   }
  ],
  controls:{
   desktop:'[W/A/S/D] Steer carriage · [X] Deploy / Pack outriggers · [Left Click / F] Fire Bolt I or coupled Main volley · [E] A Sharp Turn · [B] Upper / Main focus · [Right Click] Primed Bolt II · [U / Middle Click] Skill · [Z] Sights · [T] Dismount',
   touch:'Left Stick: Drive carriage · DEPLOY: Anchor/Pack · FIRE I / HEAVY: Shoot · SWEEP: A Sharp Turn · FOCUS: Upper/Main · SKILL: Skill · VIEW: Sights · LEAVE: Dismount'
  }
 },
 {id:'soFist',name:'SO-FIST-ICATION',mark:'FIST',icon:'ram',subtitle:'SUBTLETY COMES KNOCKING DOWN, KNOCKING DOWN, KNOCKING DOWN',
  overview:'This hulking, unsubtle contraption has the strength of a stubborn Spellblade and the durability of many more.',
  preview:'This hulking, unsubtle contraption has the strength of a stubborn Spellblade and the durability of many more.',
  // The October 24 siege refinement plan explicitly preserves this exact text.
  line:`This hulking, unsubtle contraption has the strength of a stubborn Spellblade and the durability of many more. The sword is mightier than the pen, but siege engineers have devised a more sophisticated form of persuasion: an armored fist, delivered at a speed that cannot be ignored.

Will not leave a scratch.`,
  facts:'1400 hull · 500 fist · 6.3 m/s (5.3 base; 12 charge) · 4s cycle',
  attacks:[
   {
    id:'reciprocatingPiston',
    name:'RECIPROCATING PISTON',
    icon:'ram',
    summary:'Drive your steel fist into enemies and send them reeling.',
    facts:'90–120 physical (75–90 exposed) · 4.0s cycle · heavy knockback',
    line:'Drive the hydraulic ram forward to deal 90–120 physical damage with an intact fist (scaling with forward speed and stroke velocity), or 75–90 with the exposed piston over a 4.0s cycle. Shatters fortifications and launches opposing combatants.'
   },
   {
    id:'ramFingerFlick',
    name:'FINGER FLICK',
    icon:'siegeWeapon',
    summary:'Flick nearby foes away with tremendous force.',
    facts:'80 damage · 44 against Guard · 45 stamina drain · 4.0s cycle',
    line:'Snap the gauntlet’s index finger forward for 80 physical damage and heavy knockback. A facing Guard reduces damage to 44 and loses 45 stamina. Requires an attached intact fist and shares the 4.0s cycle with Reciprocating Piston.',
    previewSkill:'ramFingerFlick'
   },
   {
    id:'ramShunt',
    name:'SHUNT',
    icon:'dash',
    summary:'Spend Drive Pressure to lurch forwards or backwards.',
    facts:'7.4 m/s added burst · 0.40s · 18 Pressure · 5.5s cooldown',
    sections:[
     {title:'Pressure Burst',text:'Adds a 7.4 m/s burst lasting 0.40s onto your existing movement for 18 Drive Pressure (5.5s cooldown). Burst strength scales down with wheel or Drive damage (down to 50% when heavily damaged), helps overcome uphill stalls where slope traversal remains permitted, and empowers Reciprocating Piston impacts.'},
     {title:'Direction & Controls',text:'Tap Space quickly or press Guard (G) to Shunt forward; hold Reverse (S) to Shunt backward. On touch controls, tap SHUNT while holding the Left Stick forward or back.'}
    ],
    line:'Spends 18 Drive Pressure to add a 7.4 m/s burst lasting 0.40s onto your existing movement (5.5s cooldown). Scaled by wheel and Drive condition (down to 50% when heavily damaged), Shunt helps overcome uphill stalls where traversal remains physically permitted and boosts Piston impact. Quick-tap Space, press G, or tap SHUNT on mobile; hold Reverse to Shunt backward.'
   },
   {
    id:'carriageElevation',
    name:'CARRIAGE ELEVATION',
    icon:'rise',
    summary:'Raise and tilt your fist to strike enemies at different heights.',
    facts:'Up to 1.37 m lift · 50° elevated pitch',
    line:'Use Pitch (E / C) to tilt the upper ram upward (up to 20° at ground height, or 50° when raised) or hold Space + E / C to hydraulically lift and lower the saddle (up to 1.37 m). The carriage holds your angle until adjusted or blocked by obstacles.'
   },
   {
    id:'rammingCharge',
    name:'RAMMING CHARGE',
    icon:'sprint',
    summary:'Build momentum to deliver more powerful punches and collisions.',
    facts:'Up to 12 m/s peak · needs 25+ Pressure to start',
    line:'Hold Sprint while driving forward to build speed up to 12 m/s (vs. 6.3 m/s Siege Blades cruise or 5.3 m/s base), amplifying Piston damage, shove distance, and structure breaches. Ordinary reverse travels at 3.7 m/s in Siege Blades (3.1 m/s base) unless Beat to the Punch is primed.'
   }
  ],
  controls:{
   desktop:'[W/A/S/D] Steer · [Shift+W] Charge · [Tap Space / G] Shunt (+ S reverse) · [Left Click / F] Piston · [X / Right Click] Finger Flick · [E/C] Pitch ([Space+E/C] Lift) · [U / Middle Click] Skill · [T] Dismount',
   touch:'Left Stick: Drive · ATTACK: Piston · FLICK: Finger Flick · SHUNT: Pressure Burst · ELEVATE: Pitch/Lift · SKILL: Skill · LEAVE: Dismount'
  }
 },
 {id:'fightFlight',name:'FIGHT-AND-FLIGHT',mark:'FLIGHT',icon:'flightDash',subtitle:'YOU ARE FREE TO FLEE',
  overview:'Personal twin-blade aerial apparatus. Eliminates the awkward choice between tactical retreat and glorious combat by enabling both simultaneously.',
  preview:'Why choose to Fight or Flee? When you could be Free?',
  line:`*Why choose to Fight or Flee? When you could be Free?*

...To do both at the same time. And get away with it.

This perilous contraption, made possible only through the ambitious aspirations of Castleward's infamous engineers, was conceived to eliminate the meddlesome matter of having to choose between retreating and enjoying the thrill of battle just one last time.

Now, you can enjoy the thrill of battle while ensuring that *they* cannot retreat from it.

Fire your repeating crossbow at those who are far. Dash into foes who are too close with your aptly placed Rotor-Blades. Prove that the only safe existence for your enemies is non-existence.

Or yourself.

It is not a dove. Nor does it mean mutual mortality.

It is simply doom.

And it is nigh-unreachable.`,
  facts:'250 hull · 100 rotor · 10.1 m/s air (9.0 base) · 18-bolt repeater',
  attacks:[
   {
    id:'repeatingCrossbow',
    name:'REPEATING CROSSBOW',
    icon:'repeater',
    summary:'Rain bolts upon enemies while maneuvering through the air.',
    facts:'18-bolt hopper · 7 bolts/s · 2 bolts/s reload · 4–2 dmg',
    line:'Fires rapid bolts at 7 bolts/s (4 close to 2 far damage, 8 Guard stamina drain) while recharging 2 bolts/s. Tracks along your reticle within ±50° horizontal traverse and ±65° vertical pitch.'
   },
   {
    id:'rotorBladeDash',
    name:'ROTOR-BLADE DASH',
    icon:'flightDash',
    summary:'Turn your spinning blades upon foes with a high-speed aerial strike.',
    facts:'18 m/s strike · 8–30 physical · 42 Prowess/s · intact rotor',
    line:'Commits an 18 m/s slashing flight run (taking off if grounded), pitching the counter-rotating sword blades toward your aim for 8–30 physical damage and 16 Guard stamina drain while spending Prowess (unless fueled by Do Not Stop My Ascension!).'
   },
   {
    id:'verticalAscension',
    name:'VERTICAL ASCENSION',
    icon:'rise',
    summary:'Spend flight charge to climb and hover. Recover charge as you descend.',
    facts:'100 flight charge · 15/s climb · 8/s hover · +5/s descent recharge',
    line:'Spins the rotor to climb (15/s drain) or sustain level hover (8/s drain) from a 100-point battery; descending recovers flight charge (+5/s). Standard air speed is 10.1 m/s in Siege Blades (9.0 m/s base).'
   }
  ],
  controls:{
   desktop:'[W/A/S/D] Pitch & yaw · [Space] Rise · [Shift / C] Descend · [Left Click / X] Repeater · [Right Click] Sword · [E] Rotor Dash · [Q / G] Guard (landed) · [U / B / Middle Click] Skill · [F] Ultimate · [Hold E + F] Valkyrie Dive · [T] Eject',
   touch:'Left Stick: Steer · RISE / DESCEND: Altitude · FIRE: Repeater · DASH: Rotor Strike · SKILL: Skill · LEAVE: Eject'
  }
 }
]);
const DRAG_OON_MACHINE = Object.freeze({
  id: 'dragOon',
  name: 'DRAG-OON',
  mark: 'FLAME',
  icon: 'desolationSpray',
  experimental: false,
  subtitle: 'LEFT THE STOVE ON, ON PURPOSE.',
  overview: 'A heavy, eight-wheeled armored fortress with two flame cannons and four sheltered casting stations for allied crew.',
  preview: 'A heavy, eight-wheeled armored fortress with two flame cannons and four sheltered casting stations for allied crew.',
  line: `A Spellblade tends to get tired of seeing leftovers remain after a hearty battle. He has fought so hard to ensure otherwise, and yet his foes remain standing there! Like they own the place.

It certainly doesn't help getting killed before you get there.

So what should a Spellblade and his friends do to ensure they are able to bring their un-fair share of the potluck?

Well, for starters, one will likely need plates. Heavily armored, enclosed plating that surrounds and protects you from constructive criticism about your intentions.

Then, well, you will likely need to bring the open flames yourself. They are hardly going to roast themselves now, are they?

Oh wait, what about potholes? Or barricades, bridges, moats, traps...

Well. You know they mean no ill will. You will get over it. Literally! Have a blast right over those obstacles, and land with a crushing reminder that you will not be late!

By now, our Spellblade may be under a lot of pressure. He's been dispensing burning praise, has had too much on his plate, and has been trying not to leap to conclusions.

Perhaps... perhaps it is time to let some steam out as well.

Don't just steam the dinner, steam the team as well. It can relax your systems... and possibly convince others to relax as well, depending on how much you needed to vent out.

You were under a lot of pressure!

Not anymore.

Perhaps during this, you could afford to hunker down and move all of your cooking utensils inside for now. Start a campfire and finally get to those repairs without having to step outside!

Though the oven can become quite hot, and teaches anyone who stays too close to you without waiting their turn a stern lesson!

And if you happen to be way above that sort of matter, well. Dump the flames downward! Leave some for the rest of them!

They'll likely be overwhelmed by your gratitude.

Rise higher and higher! When you're out of fuel, crash back down to simmer down to your heart's content.

But for now...

The Spellblade and his companions have finally arrived, and they are here to spread their warm feelings to everyone and everything involved!

And... depending on the ingredients you and your comrades bring... you can create the bestest feast ever!

No one in a wide area will ever need to eat again.

To commemorate the ascension, no one can step foot in that area for a long time after.

Next time you start a cookout, bring a few extra armored plates and a healthy appetite for things that are well-done.

There won't be any leftovers.`,
  facts: '2200 hull · 8-wheel pivot · 100 fuel · 4 crew apertures',
  attacks: [
    {
      id: 'desolationSpray',
      name: 'DESOLATION SPRAY',
      icon: 'desolationSpray',
      summary: 'Hold Attack to spray continuous flame from both cannons.',
      facts: '4 nozzles · ~11.5 fuel/s · crew elemental infusions',
      line: 'Hold Attack to spew wide sustained flames from twin low-mounted articulated cannons. Seated casters infuse the stream with longer reach, chilled drag, lingering gale plumes, rapid lightning ignition, or molten steel.',
    },
    {
      id: 'firesTheLimit',
      name: "FUEL'S THE LIMIT",
      icon: 'fuelsTheLimit',
      summary: 'Ignite fuel under the hull to leap, then crash down on enemies.',
      facts: '12–35 fuel (hold 0–1.2s) · 12s cooldown · velocity crush + shockwave',
      line: 'Hold Jump to charge underside ignition (or tap for a quick hop), blast enemies underneath without harming hull or crew, and crash down with impact-speed crushing force.',
    },
    {
      id: 'campFire',
      name: 'CAMP FIRE',
      icon: 'campFire',
      summary: 'Settle the hull and seal its hatches, with flames burning around it.',
      facts: 'Innate grounded fortify · ~4 fuel/s · 20 DPS perimeter · uninterrupted Steel repair',
      line: 'Lower suspension to seal hatches against enemy boarding and external casts while scorching the surrounding hull perimeter. Active Steel wards keep their repair pool if uninterrupted; if extinguished or fuel runs empty, hatches remain sealed without flame burn or passive regen until reopened.',
    },
    {
      id: 'steamTheTeam',
      name: 'STEAM THE TEAM',
      icon: 'steamTheTeam',
      summary: 'Vent a ring of steam that blasts enemies back and puts out fires.',
      facts: '12.5 m ring · 25s cooldown · heat-scaled blast + douse',
      line: 'Release pressurized steam in an expanding 360° ring whose knockback and damage rise with furnace heat while cooling the boiler and snuffing exposed fires.',
    },
    {
      id: 'burningBrotherhood',
      name: 'BURNING BROTHERHOOD',
      icon: 'burningBrotherhood',
      summary: 'Allies seated at the casting stations add their elements to your fire and steam.',
      facts: '4 aperture stations · rear bay entry · live elemental buffs',
      line: 'Up to four allies can board unoccupied stations via the rear bay to cast safely from enclosed ports while infusing every attack.',
    },
    {
      id: 'allAbort',
      name: 'ALL ABORT!',
      icon: 'allAbort',
      summary: 'When the hull is destroyed, the furnace bursts and throws the surviving crew clear.',
      facts: 'Heat & fuel scaled blast · evacuate before core collapse',
      line: 'When hull integrity reaches zero, internal pressure ruptures outward and blasts surviving crew clear of the wreck. Evacuate early to avoid internal burn trauma.',
    },
    {
      id: 'sheathedInSteel',
      name: 'SHEATHED IN STEEL',
      icon: 'shield',
      summary: 'Heavy plating softens direct hits and is unharmed by lingering burns.',
      facts: 'Enclosed fortress · DoT hull immunity · allied steel wards',
      line: 'Riveted furnace steel shrugs off lingering flames while hardening the cabin against siege strikes. Allied Sheathe in Steel wards reinforce the frame further.',
    },
  ],
  controls: {
    desktop: '[W/A/S/D] Pivot & Drive · [Left Click / Hold F] Desolation Spray · [Hold Space] Fuel’s the Limit · [Right Click / G] Steam the Team · [C / Ctrl] Camp Fire · [U / Middle Click] Skill · [R] Rite of Ascension · [Z] Camera · [T] Board / Evacuate · [Q] Passenger Cast',
    touch: 'Left Stick: Pivot & Drive · SPRAY: Desolation Spray · LEAP: Hold Fuel’s the Limit · STEAM: Steam the Team · CAMP: Camp Fire · SKILL: Skill · ULT: Rite · MOUNT / LEAVE: Board or Evacuate · CAST (Pax): Aperture Spell',
  },
});

// Medescision: the fourth regular machine (it began as the second prototype, beside DRAG-OON). The copy names what a
// player sees and feels, not the tuning.
const MEDESCISION_MACHINE = Object.freeze({
  id: 'medescision',
  name: 'MEDESCISION',
  mark: 'CROSS',
  icon: 'medHarpoon',
  subtitle: 'THIS MAY STING.',
  overview: 'A fast, lightly armored medical carriage with a retractable harpoon. Retrieve and treat wounded allies, drag enemies across the battlefield, and grapple onto terrain and other siege machines.',
  preview: 'A fast, lightly armored medical carriage with a harpoon on a winch. It fetches the wounded, and anyone else in reach.',
  line: `Having patience for prospective patients can be difficult. First, you need to reach them in time, which is annoying. Second, sometimes the patients don't even want your help, so you're forced to poke them in the back about it so they can finally get the point and come to their walk-in appointment. Don't let them off the hook.

Or they will be late. For good.

Third, and likely most important of all, you have to go and get off your bed in the first place! And beds are very Comfortable!

So, to perform your tiresome duty, you will likely need some sort of motivation. Some sort of drive. An ability to get all over the place at break-neck speeds and get your soon-to-be-patient hooked on whatever you're dishing out.

Against stabborn patients who keep refusing your care, you can keep trying to inject them with the sorceringe, but they might fall over after the bad news.

Hey, just because your patients are not having fun whenever you mal-practice, doesn't mean you shouldn't.`,
  facts: '600 hull · 22 m harpoon · cradle for one',
  attacks: [
    {
      id: 'harpoon',
      name: 'HARPOON',
      icon: 'medHarpoon',
      summary: 'Fire a harpoon that holds fast in Spellblades, siege machines and terrain. Hold Attack to reel it in.',
      facts: '22 m reach · Guard lets go',
      line: 'Press Attack to fire where the ring on the ground shows. The harpoon holds in the first thing it meets: a Spellblade, a siege machine or terrain. Hold Attack to reel in. The rope only pulls, so whatever is on the end can still swing on it. Of the two ends, the lighter one is pulled more strongly toward the other: a Spellblade comes to you, a heavy machine barely moves and drags you to it instead, and terrain never moves at all. Fired into the ground while airborne, holding Attack catches your momentum like an arresting line, steadies your spin, and hauls you back toward the hook instead of snapping loose. Held under strain for too long otherwise, the rope snaps. Press Guard to let go.',
    },
    {
      id: 'cradle',
      name: 'THE CRADLE',
      icon: 'medCradle',
      summary: 'Treat one allied Spellblade while you drive.',
      facts: '30 health a second · Supply-powered · removes Burn, Chill and Shocking Conduct',
      line: 'Reel an ally all the way in and they are laid in the cradle; an ally beside the carriage can also climb in with Interact (T). The cradle restores 30 health a second from Supply and removes harmful conditions. Damage to the patient briefly interrupts treatment; damage to the carriage does not. The patient is set down once fully healed, or when Supply runs dry.',
    },
    {
      id: 'discharge',
      name: 'DISCHARGE',
      icon: 'medFling',
      summary: 'Launch your patient from the cradle in the direction you are aiming.',
      facts: 'Guard with a patient aboard · Jump to leave',
      line: 'With a patient in the cradle, press Guard to launch them along your aim, with some lift. Patients can also leave by themselves with Jump.',
    },
    {
      id: 'leap',
      name: 'LEAP',
      icon: 'medLeap',
      summary: 'Spring the carriage off the ground, or fling it along a taut rope.',
      facts: 'Jump · Handbrake + direction in the air: flips and rolls · rights it when overturned',
      line: 'Press Jump to hop on the springs. Hooked onto something that holds, a quick tap of Jump flings the carriage along the rope and spins it as it goes; hooked onto terrain, holding Jump engages Over-Wind, draining Charge to surge the winch and vault higher walls. In the air, press and hold the Handbrake and steer: forward or back flips it end over end, left or right rolls it onto its side and over. Release the Handbrake and it levels out. A carriage that lands on its side or roof can Leap to right itself, and rights itself after a few seconds if left alone.',
    },
    {
      id: 'leftUnspeared',
      name: 'LEFT UNSPEARED',
      icon: 'afflictionLeftUnspeared',
      summary: 'A harpoon remains embedded within you. Strenuous movements aggravate the wound, particularly while the tether is taut.',
      facts: 'Swings, Sword Techniques & Sprinting tear the wound · Dash rips it out · Jump declines a rescue',
      line: 'While Left Unspeared, ordinary sword swings, Sword Techniques and active Sprinting aggravate the embedded harpoon, dealing heavier damage when the rope is pulled taut (standing still, walking, guarding and casting do not; allies cannot be killed by exertion). An enemy hit by an ordinary harpoon can Dash away to rip it out at a cost, while Don\u2019t Take It Out! holds against Dash. Enemies can also cut the rope, break the harpoon or disable the launcher; allies can decline a rescue by jumping.',
    },
  ],
  controls: {
    desktop: '[W/A/S/D] Drive & steer · [Mouse] Aim · [Left Click / F] Harpoon (hold to reel in on terrain and machines) · [Right Click / G] Let go / Discharge · [Space] Leap (rights it when overturned) · [Hold Shift] Handbrake (drift; in the air, flip) · [E / U / Middle Click] Skill (Spearer of Bad News: tap or hold) · [T] Leave the seat (Practice) · Allies: [T] Climb into the cradle · [Space] Leave it',
    touch: 'Left Stick: Drive · Drag: Aim · HARPOON: Fire, hold to reel in on terrain and machines · LET GO: Let go, or launch the patient · LEAP: Leap, or right it · Hold BRAKE: Handbrake, drift, flip · SKILL: Skill (Spearer of Bad News: tap or hold) · LEAVE: Dismount (Practice)',
  },
});

const EXPLANATIONS={
 dontTakeItOut:'Open the embedded harpoon\u2019s prongs to keep hold of what it struck. Drag enemies along the ground and swing them into obstacles, or haul the carriage on terrain and machines with a rope that will not snap.',
 spearerOfBadNews:'Tap Skill to intercept incoming projectiles. Hold it to thrust continuously at everyone in the area in front of you.',
 infucision:'Load the harpoon with elemental infusions, as many as your Supply allows. They are delivered together when it strikes a Spellblade: treatment and help for allies, harm for enemies.',
 razeThePasture:'Hold Skill to flood fuel into an expanding ground ring, then release to ignite after a brief delay. Tight releases burn for over 14 seconds; wide holds deliver heavy initial blast damage for a shorter burn.',
 flightLikeHell:'Engage while airborne to tilt both twin cannons downward into momentum-assisted thrust, pausing and re-igniting midair until landing. Inflicts reversible max health loss, suppresses overlapping enemy hazards, and climbs under held Jump with Full Gale. With Full Gale active and an opted-in crew carrying full Spells & Chivalry, ignite Rite of Ascension to unite the prowess of your crew to ascend upon an inferno, guide DRAG-OON toward its final destination, and unleash a catastrophic explosion.',
 campFire:'Settle the chassis and seal every hatch to block enemy boarding, shield active Steel ward repairs from attack erosion, and light hull-conforming perimeter flames until exited or extinguished.',
 brimmingWithPotential:'Push furnace pressure past normal limits to amplify flame and steam damage up to +65% while drawing heavier heat and risking internal burn trauma to crew above 110 heat.',
 boltToTheOccasion:'Prime independent heavy aiming while Deployed, then fire Bolt II on a second Skill press (or Right Click). You may keep firing Bolt I in between (after a 0.2s safety catch). Cancelling before Bolt II spends no cooldown; firing starts a 24s cooldown.',
 coldHowTouching:'Give Bolt I projectiles proximity frost detonation on near misses until you fire Bolt II. Adds no homing or bonus damage; enters a 24s cooldown once Bolt II ends the effect.',
 lookAroundAndFindOut:'Sustain A Sharp Turn as a continuous 360° sweep. Fire, and the loaded bolts fly at your crosshair, whichever way it points, as soon as the bow next comes round to it; or press Skill again to cancel. Bolt II coupling stays locked during rotation, and the 24s cooldown begins when the action finishes.',
 beatToThePunch:'Overload the ram engine to unlock backwards charging up to 11.5 m/s and prime an automatic strike. Automatically punches when an enemy enters reach, when the hull takes a total of 35 damage while primed, or when the engine becomes too unstable. Cooldown: 24 seconds, plus 1.5 seconds for every second spent reverse charging.',
 longArmToTheJaw:'Launch the armored fist downrange at 23 m/s (125 close to 55 far physical damage) while the exposed hydraulic piston keeps punching. Drive beside the grounded fist with clear sightlines and press Skill to retrieve it (24s cooldown); if lost into an abyss, return to your deployment site and dismount for locked 24s restoration at its previous HP. If the hull is destroyed while the fist is attached (including if shattered on the fatal blow), it attempts to aim within ±15° yaw and -22° to +21° pitch at a reachable enemy—prioritizing the attacker responsible—or launches along its default trajectory if no clear target exists (full damage if intact; 85 base damage if shattered). Already detached or missing fists cannot fire.',
 hellpingHand:'Unfold your armored fist into an articulated hand for grabbing foes, carrying allies, braced aiming, or hand-assisted hops.',
 fireAwayRightHere:'Spin the rotor up and fire bolts at up to 7/s, spending 1.5 flight charge per bolt instead of magazine ammo. Release Fire to hover cleanly without hover drain (climbing still uses charge). Ends when charge runs out, the rotor slows, or the rotor is destroyed—emptying the normal magazine—with its 24s cooldown starting on activation.',
 narrowToOne:'Scan with Skill to mark the exposed foe nearest your aim, then fire a bolt to lock onto that target while looking elsewhere. The repeating crossbow tracks within ±50° horizontal traverse and ±65° vertical pitch and pauses if cover or facing Guards block a shot. Land and press Skill to pick another target. The 24-second cooldown begins when the lock ends.',
 doNotStopMyAscension:'Until you fire a repeating crossbow bolt, every rotor Dash uses flight charge at the Rise rate instead of spending personal Prowess (24s cooldown starts on activation). While active—with an intact rotor, positive flight charge, and full Spells & Chivalry—hold Dash + Ultimate (E + F) for 1 second to commit the once-per-machine Valkyrie Dive.'
};
const SKILL_SECTIONS={
 dontTakeItOut:[
  {title:'Prongs Out',text:'Press Skill while the harpoon is embedded. An ordinary harpoon reels a Spellblade in by itself; with the prongs open it stops reeling, pays out extra rope and holds them for up to 7 seconds. Hold Attack to reel them in by hand. An entrenched harpoon cannot be ripped out with a Dash.'},
  {title:'Drag and Slam',text:'An enemy dragged along the ground takes damage, more the faster they go. One swung into a wall or obstacle takes damage by how hard they hit it. Let go and they keep some of the swing.'},
  {title:'Machines and Terrain',text:'The rope cannot snap under load or fray on corners, and reeling in pulls half as hard again. In a siege machine the prongs last 7 seconds, then the harpoon holds on as an ordinary one. In terrain they last until you let go.'},
  {title:'Recovery',text:'The Skill is ready again 15 seconds after the prongs close, however that happens. The harpoon itself can be fired as usual in the meantime.'},
  {title:'Counterplay',text:'Enemies can still cut the rope, break the harpoon or disable the launcher.'}
 ],
 spearerOfBadNews:[
  {title:'Barrage (hold Skill)',text:'The harpoon thrusts for as long as you hold Skill. Every enemy in the area around your aim is struck, whether or not a thrust is seen to go through them; only cover protects them. Damage is weakest right at the muzzle and highest from about halfway out, easing slightly at full reach. Let go to return to intercepting. Allied Spellblades are never harmed. Projectiles that meet a thrust are struck down, at 4 Charge each. While the barrage runs, enemy attacks on the carriage from inside its area deal much less damage, and a blade that meets the harpoon\u2019s point is parried. Thrusting straight ahead also pushes the carriage forward.'},
  {title:'Interception (tap Skill)',text:'After a brief moment to prepare, the launcher strikes down projectiles approaching from the front before they reach the carriage. The engine runs at reduced power meanwhile. Tap again to put the Skill away. Each interception costs Charge, heavy siege shots far more than spells, and a heavy shot takes the launcher longer to recover from. DRAG-OON\u2019s flames are not projectiles and cannot be intercepted.'},
  {title:'Charge',text:'The harpoon must be at home and there must be a little Charge to start. Charge drains slowly while intercepting, four times as fast while thrusting, and refills only when the Skill is put away. It ends when Charge runs out or if the harpoon is lost.'}
 ],
 infucision:[
  {title:'In Short',text:'Load, fire, hit. Each press of Skill loads the next infusion onto the harpoon. Fire the harpoon as usual. The first Spellblade it strikes receives everything on it: an ally is healed and helped, an enemy is harmed. In the seat, a card beside the crosshair lists what is on the harpoon and what it does to each, and lights the one you are aiming at.'},
  {title:'Loading',text:'Choose any of the five infusions below; the numbers are the order they load in. Each press of Skill loads the next infusion, with 6 seconds between loads. A load costs 25 Supply; a second load of an element already aboard costs 50, a third 75, and so on. The cradle draws on the same Supply. You cannot load while the harpoon is out.'},
  {title:'Delivery',text:'Every load is delivered together on the next Spellblade the harpoon strikes. An ally receives a treatment of 70 health over 3 seconds (1.5 seconds with Fire aboard) plus each infusion\u2019s help, separate from the cradle\u2019s own; an enemy receives each infusion\u2019s harm.'},
  {title:'Kept Until Delivered',text:'A shot that hits terrain or a siege machine, or misses, brings its loads home. Fire is the exception: it explodes where the harpoon lands if an enemy is close by, or on an enemy siege machine. Loads are lost only if the rope is cut or the harpoon is destroyed.'},
  {title:'From the World',text:'The harpoon also takes up elements by itself, free of Supply, one of each element per shot: a Fireball or Frostfire its head passes through (the spell is caught and gone), a Gale it flies through while it blows, a Natural Disaster field or burning ground it lands in, and an enemy wound all the way in while burning, chilled, Conducting, in Steel or on a Tailwind. They stack with loads you bought.'},
  {title:'Stacking',text:'Loading the same element more than once strengthens it as listed under each infusion, by less each time. Different elements simply all apply.'},
  {title:'With or Without the Rope',text:'With a loaded harpoon at home, press Guard to choose. With the rope, the shot behaves as a normal harpoon. Without it, the shot flies faster and further, treats an ally where they stand instead of reeling them in, and a new harpoon is ready shortly after.'}
 ],
 razeThePasture:[
  {title:'Fuel Ring & Ignition Tradeoff',text:'Hold Skill to flood an expanding zone ahead of the cannon mount; release to trigger delayed ignition. Narrow rings sustain flames past 14 seconds, whereas broad rings detonate immediately for heavier blast damage and shorter burn time.'},
 ],
 flightLikeHell:[
  {title:'Concentrated Inferno & Suppression',text:'Engage while airborne to tilt both twin cannons straight down, hovering softly while scorching everything beneath you with reversible max health loss and stifling overlapping enemy hazards.'},
  {title:'Rite of Ascension',text:'Unite the prowess of your crew to ascend upon an inferno. Guide DRAG-OON toward its final destination and unleash a catastrophic explosion. Requires Flight Like Hell, Full Gale infusion, and every seated crewmate opting in with full Spells & Chivalry Prowess.'}
 ],
 campFire:[
  {title:'Fortified Sanctuary',text:'Lowers suspension onto the hull perimeter (~80 DPS settling crush), locks all hatches against enemy boarding and external casts, protects active Steel ward repair pools, and burns the surrounding ring (~20 DPS, ~4 fuel/s) until exited or extinguished.'},
 ],
 brimmingWithPotential:[
  {title:'Overpressure Curve',text:'Push internal pressure into the 100–220 overpressure band for up to +65% flame and steam power. Above 115 heat, overheated boiler fumes sear seated crew until heat vents back down.'},
 ],
 longArmToTheJaw:[
  {title:'Detached Strike & Exposed Piston',text:'Launches the armored fist downrange at 23 m/s (125 close to 55 far damage across 12–36 m). While detached, the carriage’s exposed piston keeps working for ordinary punches.'},
  {title:'Retrieval & Abyss Recovery',text:'Drive alongside the grounded fist with unobstructed sightlines and press Skill to retrieve it (24s cooldown). If lost into an abyss, return to your deployment site and dismount for a locked 24s restoration at its previous HP.'},
  {title:'Final Discharge on Destruction',text:'If the hull is destroyed while the fist is attached (including if shattered by the fatal blow), it attempts to aim within ±15° yaw and -22° to +21° pitch at a reachable enemy—prioritizing the attacker responsible—or fires along its default trajectory if no suitable target exists (full damage if intact; 85 base damage if shattered). Already detached or missing fists do not fire.'}
 ],
 hellpingHand:[
  {title:'Seize & Crush',text:'Press Skill near an enemy to grab and crush them over 4 seconds. A facing Guard resists an individual grab attempt by spending 50 Guard Stamina, breaking Guard once depleted.'},
  {title:'Allied Transportation',text:'An ally beside the braced open palm can press Interact to board, attack freely while carried, and press Interact again to step out onto clear ground.'},
  {title:'Hand-Assisted Vault',text:'Hold forward or reverse (steering slightly if desired) and press Skill to push off the planted palm for an aimed hop (3.65 m forward / 2.65 m back).'},
  {title:'Stationary Bracing & Aiming',text:'While parked with the open palm braced against the ground, steer sideways (A / D) to pivot the carriage cleanly around the planted hand and re-aim.'},
  {title:'Cooldown & Restrictions',text:'Requires an intact, attached fist and functional Drive. Pressing Skill neutrally when no grab target is in reach closes the hand and starts a 24s cooldown after release.'}
 ],
 beatToThePunch:[
  {title:'Reverse Engine Overload',text:'Unlocks high-speed backwards Pressure charging (up to 11.5 m/s) and arms the fist to strike.'},
  {title:'Triggers & Cooldown',text:'Automatically punches when an enemy enters reach, when the hull takes a total of 35 damage while primed, or when the engine becomes too unstable. Cooldown: 24 seconds, plus 1.5 seconds for every second spent reverse charging.'}
 ],
 narrowToOne:[
  {title:'Soft Mark & Hard Lock',text:'Press Skill to scan and mark the exposed foe nearest your aim; fire a bolt to lock onto that target and keep shooting while looking freely elsewhere.'},
  {title:'Independent Gimbal Arc',text:'The repeating crossbow tracks autonomously within ±50° horizontal traverse and ±65° vertical pitch, pausing whenever cover or facing Guards block a shot.'},
  {title:'Retargeting & Cooldown',text:'Land and settle to press Skill for a new target. The 24-second cooldown begins when the lock ends.'}
 ],
 doNotStopMyAscension:[
  {title:'Charge-Fueled Rotor Dashes',text:'Until you fire a repeating crossbow bolt, every rotor Dash consumes flight charge at the Rise rate instead of spending personal Prowess (24s cooldown begins on activation).'},
  {title:'Valkyrie Dive',text:'While active—with an intact rotor, positive flight charge, and full Spells & Chivalry Ultimate readiness—hold Dash + Ultimate (E + F) for 1 second to commit the once-per-machine Valkyrie Dive.'}
 ]
};
const SKILL_SUMMARIES={
 dontTakeItOut:'Open the embedded harpoon\u2019s prongs to keep hold. Drag enemies, swing them into obstacles, or haul yourself on terrain.',
 spearerOfBadNews:'Tap Skill to intercept incoming projectiles. Hold it to thrust at everyone in front of you.',
 infucision:'Load the harpoon with any of five elemental infusions: help for allies, harm for enemies.',
 longArmToTheJaw:'Launch your fist at distant foes and retrieve it. Deliver one last aimed punch upon destruction.',
 hellpingHand:'Unfold your fist to crush foes, carry allies or vault by pushing off the ground.',
 beatToThePunch:'Overload your engine to charge backwards and punch approaching foes automatically. Damage or instability may trigger the punch prematurely.',
 boltToTheOccasion:'Prime an independent heavy Bolt II shot while continuing to fire Bolt I until release.',
 coldHowTouching:'Give Bolt I a frost detonation on near misses until Bolt II is fired.',
 lookAroundAndFindOut:'Sustain a sweeping rotation. Fire, and your loaded bolts fly at your crosshair as the bow next comes round to it.',
 fireAwayRightHere:'Rain bolts using flight charge instead of ammunition. Cease fire to conserve power while hovering.',
 narrowToOne:'Scan and hard-lock a visible target so the repeating crossbow tracks them while you look elsewhere.',
 doNotStopMyAscension:'Fuel rotor Dashes with flight charge until you fire. With Spells & Chivalry, commit to a Valkyrie Dive.',
 razeThePasture:'Hold to soak a growing area in fuel, then release to ignite it. Small rings burn longer; wide rings hit harder at first.',
 flightLikeHell:'In the air, turn both cannons downward to hover and scorch everything below.',
 campFire:'Seal the hatches and settle in place, ringed by flames. Blocks boarding and protects Steel repairs.',
 brimmingWithPotential:'Push the furnace into overpressure for stronger flame and steam, at the risk of burning your crew.',
};
function formatSkills(machineId, selected) {
  return SIEGE_SKILL_OPTIONS[machineId].map(id => ({
    id, name: SIEGE_SKILL_NAMES[id], summary: SKILL_SUMMARIES[id] ?? EXPLANATIONS[id], line: EXPLANATIONS[id],
    ...(SKILL_SECTIONS[id] ? { sections: SKILL_SECTIONS[id] } : {}),
    ...(id === 'boltToTheOccasion' ? { icon: 'boltToTheOccasion' } : id === 'lookAroundAndFindOut' ? { icon: 'siegeSweep' } : {}),
    ...(machineId === 'fightFlight' ? { icon: id === 'fireAwayRightHere' ? 'fireAway' : id } : {}),
    ...(machineId === 'dragOon' || machineId === 'medescision' ? { icon: id } : {}),
    equipped: (selected[machineId] ?? SIEGE_LOADOUT_DEFAULT[machineId]) === id,
  }));
}
export function dragOonArmoryEntry(choice) {
  const selected = normalizeSiegeLoadout(choice);
  return { ...DRAG_OON_MACHINE, skills: formatSkills('dragOon', selected) };
}
export function medescisionArmoryEntry(choice) {
  const selected = normalizeSiegeLoadout(choice);
  return { ...MEDESCISION_MACHINE, skills: formatSkills('medescision', selected) };
}
// All five siege machines are now graduated regular machines (Medescision Dec 10; DRAG-OON graduated).
export const EXPERIMENTAL_SIEGE_MACHINES = Object.freeze([]);
export const isExperimentalSiegeMachine = (id) => EXPERIMENTAL_SIEGE_MACHINES.includes(id);
export function siegeArmoryView(choice, _options = {}) {
  const selected = normalizeSiegeLoadout(choice);
  return [
    ...MACHINES.map(machine => ({ ...machine, skills: formatSkills(machine.id, selected) })),
    medescisionArmoryEntry(selected),
    dragOonArmoryEntry(selected),
  ];
}

/**
 * Infucision's infusions as the Armory shows them: all five, the chosen ones numbered in the order each press of
 * Skill loads them, with what each does to an enemy and to an ally.
 */
export function medescisionInfusionView(chosen){
 const list=normalizeMedescisionInfusions(chosen);
 return {
  heading:'INFUSIONS',
  note:'Choose any or all. Numbers show the loading order. Changes apply from the next load.',
  options:MEDESCISION_INFUSION_IDS.map(id=>({id,name:MEDESCISION_INFUSION_NAMES[id],order:list.indexOf(id)+1||null,
   enemy:MEDESCISION_INFUSION_TEXT[id].enemy,ally:MEDESCISION_INFUSION_TEXT[id].ally,stack:MEDESCISION_INFUSION_TEXT[id].stack})),
 };
}
/** The choice after a chip is pressed: off if it was on; otherwise on at the end. */
export function toggleMedescisionInfusion(chosen,id){
 const list=normalizeMedescisionInfusions(chosen);
 if(list.includes(id))return list.length>1?list.filter(x=>x!==id):list;
 return [...list,id];
}
