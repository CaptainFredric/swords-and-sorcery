// Offline renders of the soundscape, for listening outside the game and checking the mix. Loaded only with ?debug
// (as globalThis.__ssSoundDemo): render(name) gives an AudioBuffer, wav(buffer) a 16-bit WAV file.

import { Ambience } from './Ambience.mjs';
import { bellTollRecipe, gateRecipe, uiClankRecipe, warDrumRecipe } from './atmosphereRecipes.mjs';
import { MusicPlayer } from './music/MusicPlayer.mjs';
import { SoundEngine } from './SoundEngine.mjs';
import {chivalryHitRecipe,chivalryStrikeRecipe,galeReleaseRecipe,riposteHitRecipe,swordHitRecipe} from './soundRecipes.mjs';
import {
  DISASTER_AUDIO_ELEMENTS,coreMagmaArmRecipe,coreMagmaFuseRecipe,
  coreMagmaDetonationRecipe,conductChargeRecipe,conductDischargeRecipe,
  conductWireTailRecipe,galeStreamRecipe,disasterEarthImpactRecipe,
  disasterInfusionChargeRecipe,disasterInfusionImpactRecipe,
  disasterInfusionFieldRecipe,disasterFieldPulseRecipe,disasterWaveRushRecipe,
} from './disasterSoundRecipes.mjs';
import { VOICE_HEARING } from './voiceRules.mjs';
import { appUrl } from '../../appUrl.mjs';
import {
  medescisionRecipe, medescisionRollSamples, medescisionWinchSamples, medescisionTreatSamples, medescisionBrakeSamples, medescisionStrainSamples,
  medescisionZipSamples, medescisionInfusionSamples,
} from './MedescisionSound.mjs';

export const DEMOS = {
  // Spells & Chivalry landing as it does in a match: the stab, then a slash for each spell, then the spin; each over the
  // strike and the ordinary hit it is heard with.
  'chivalry-landings':{
    seconds:13,
    script(engine){
      const land=(at,strike,element,spell)=>{
        engine.play(chivalryStrikeRecipe(Math.random,{strike,element}),{at,gain:.9});
        engine.play(strike==='stab'?riposteHitRecipe():swordHitRecipe(Math.random,{strike:2}),{at:at+.09});
        engine.play(chivalryHitRecipe(Math.random,{strike,element,spell}),{at:at+.09,gain:strike==='slash'?.75:.7});
      };
      land(.4,'stab');
      [['fire','fireball'],['fire','coreflagration'],['frost','frostfire'],['gale','gale'],['steel','steel'],['lightning','line_of_conduct']]
        .forEach(([element,spell],i)=>land(2+i*1.5,'slash',element,spell));
      land(11,'spin');
    },
  },
  // A/B each elemental identity and the all-five mix in real rendered audio.
  // All times here are for AUDITION ONLY; live sounds use real server events.
  'disaster-elements':{
    seconds:43,
    script(engine){
      const rand=()=>.43;
      const impact=(at,tiers)=>{
        const elements=DISASTER_AUDIO_ELEMENTS.filter(e=>(tiers[e]??0)>0);
        const balance=1/Math.sqrt(1+elements.length*.34);
        engine.play(disasterEarthImpactRecipe(rand),{at,gain:.89});
        const offsets={fire:.035,frost:.095,gale:.135,lightning:.185,steel:.23};
        for(const e of elements){
          engine.play(disasterInfusionImpactRecipe(e,rand,{tier:tiers[e]}),
            {at:at+offsets[e],gain:.76*balance});
        }
        for(let t=at+.9;t<at+3.5;t+=1.05){
          const strength=Math.max(.02,1-(t-at)/4.3);
          engine.play(disasterFieldPulseRecipe(rand,{strength}),{at:t,gain:.4*strength*balance});
          elements.forEach((e,i)=>engine.play(disasterInfusionFieldRecipe(e,rand,{
            strength,tier:tiers[e]}),{at:t+.16+i*.23,gain:.26*strength*balance}));
        }
      };
      const none={fire:0,frost:0,gale:0,lightning:0,steel:0};
      impact(1,none);
      DISASTER_AUDIO_ELEMENTS.forEach((e,i)=>impact(6+i*5,{...none,[e]:2}));
      impact(33,{fire:2,frost:2,gale:2,lightning:2,steel:2});
      engine.play(disasterWaveRushRecipe(rand,{tier:2}),{at:35.8,gain:.38});
    },
  },
  // The little magma pockets MUST be heard BEFORE the deep second blast.
  // The line is a separate voltage climb and instantaneous cracking strike.
  'magma-and-lightning':{
    seconds:17,
    script(engine){
      const rand=()=>.42;
      engine.play(coreMagmaArmRecipe(rand),{at:1,gain:.55});
      engine.play(coreMagmaFuseRecipe(rand,{seconds:.6}),{at:1.035,gain:.72});
      engine.play(coreMagmaDetonationRecipe(rand),{at:1.6,gain:.86});
      engine.play(conductChargeRecipe(rand,{seconds:.45}),{at:6,gain:.85});
      engine.play(conductDischargeRecipe(rand),{at:6.45,gain:.93});
      engine.play(conductWireTailRecipe(rand),{at:6.48,gain:.49,pan:.28});
      engine.play(galeReleaseRecipe(rand),{at:11,gain:.8});
      engine.play(galeStreamRecipe(rand,{seconds:.66,weight:1}),{at:11.16,gain:.37});
      engine.play(galeStreamRecipe(rand,{seconds:.5,weight:.65}),{at:11.65,gain:.23});
    },
  },
  // the menu at dusk: wind, banners, the bell; a few button presses; a duel found (drum count, gate)
  atmosphere: {
    seconds: 42,
    script(engine) {
      const ambience = new Ambience(engine);
      ambience.setScene('menu');
      for (let t = 0; t < 42; t += 0.25) ambience.update(t);
      for (const [at, variant] of [[3, 'press'], [4.2, 'press'], [5.1, 'confirm'], [8, 'back'], [9.3, 'confirm']]) {
        engine.play(uiClankRecipe(Math.random, { variant }), { bus: 'ui', at });
      }
      engine.play(bellTollRecipe(Math.random, { strikes: 2 }), { bus: 'ambience', pan: 0.35, gain: 0.2, at: 12 });
      [24, 25, 26].forEach((at, i) => engine.play(warDrumRecipe(Math.random, { weight: 0.6 + i * 0.2 }), { at }));
      engine.play(warDrumRecipe(Math.random, { weight: 1.3 }), { at: 27 });
      engine.play(gateRecipe(), { at: 27 });
    },
  },
  hall: {
    seconds: 150,
    script(engine, { levels } = {}) {
      const music = new MusicPlayer(engine, { levels });
      music.play('hall');
      music.scheduleUntil(146);
    },
  },
  battle: {
    seconds: 72,
    script(engine, { levels } = {}) {
      const music = new MusicPlayer(engine, { levels });
      // calm, blades out, then the fight: the call of the B strain and the horn melody
      music.setIntensity(0);
      music.play('battle');
      music.scheduleUntil(11);
      music.setIntensity(1);
      music.scheduleUntil(22.5);
      music.setIntensity(2);
      music.scheduleUntil(70);
    },
  },
  march: {
    seconds: 72,
    script(engine, { levels } = {}) {
      const music = new MusicPlayer(engine, { levels });
      // the lute alone, then the drums and the flute's tune, then the horn below it and the choir
      music.setIntensity(0);
      music.play('march');
      music.scheduleUntil(8.5);
      music.setIntensity(1);
      music.scheduleUntil(26);
      music.setIntensity(2);
      music.scheduleUntil(70);
    },
  },
  // the Spellblade's recorded lines as my own knight says them (close, from inside the helm), over a little wind
  voice: {
    seconds: 22,
    async script(engine) {
      const ambience = new Ambience(engine);
      ambience.setScene('arena');
      for (let t = 0; t < 22; t += 0.25) ambience.update(t);
      const lines = [['sorcery-1', 0.4], ['magic-defeat-1', 2.6], ['defeat-2', 5.4], ['kill-taunt-1', 8.6], ['break-taunt-1', 12.2], ['victory-1', 15.8], ['kill-taunt-2', 19]];
      for (const [file, at] of lines) {
        const data = await (await fetch(appUrl(`/client/assets/voice/${file}.m4a`))).arrayBuffer();
        const buffer = await engine.ctx.decodeAudioData(data);
        engine.playBuffer(buffer, { bus: 'voice', at, gain: 0.95, reverb: VOICE_HEARING.own });
      }
    },
  },
  stingers: {
    seconds: 26,
    script(engine) {
      const music = new MusicPlayer(engine);
      music.stinger('challenge', { at: 0.3 });
      music.stinger('victory', { at: 7 });
      music.stinger('defeat', { at: 13.5 });
      music.stinger('chivalry', { at: 20.5 });
    },
  },
  // Spells & Chivalry taken up in the thick of a fight, as I hear it: the fight music, my cry, and the strings' swell
  // (the cry ducks the music as any line does; the piece steps back under the swell), then the fight again
  chivalry: {
    seconds: 16,
    async script(engine) {
      const music = new MusicPlayer(engine);
      music.setIntensity(2);
      music.play('battle');
      music.scheduleUntil(15.5);
      const at = 6;
      const data = await (await fetch(appUrl('/client/assets/voice/master-call-1.m4a'))).arrayBuffer();
      const cry = await engine.ctx.decodeAudioData(data);
      engine.playBuffer(cry, { bus: 'voice', at: at + 0.05, gain: 0.95, reverb: VOICE_HEARING.own });
      engine.duck(cry.duration, { delay: at + 0.05 - engine.now });
      music.stinger('chivalry', { at });
    },
  },
  // Medescision, end to end (audition only: in play each is set off by the room's own events and snapshot): the drive
  // and its brake; the harpoon into timber, stone, earth and a Spellblade, the winch hauling, Don't Take It Out!'s
  // prongs and the rope straining, snapped; the launcher restored; Spearer of Bad News's barrage (twelve a second, with
  // what each thrust meets), interceptions and a parry; Infucision's five loads and delivery; the cradle (buckled,
  // pump, interrupted, discharged with its bell, run dry), Discharge; a Leap, a landing, righting
  'medescision': {
    seconds: 47,
    script(engine) {
      let seed = 11; const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
      const one = (kind, at, gain = 0.9) => engine.play(medescisionRecipe(kind, rand), { at, gain });
      // (a loop tiled out to its length and faded: an offline render cannot stop a looping source by its handle later)
      const loop = (samples, at, duration, gain, rate = 1) => {
        const out = new Float32Array(Math.ceil(duration * rate * 22050) + 1);
        for (let i = 0; i < out.length; i++) out[i] = samples[i % samples.length];
        engine.playBuffer(engine.buffer(out, 22050), { at, duration, gain, rate, attack: 0.05, release: 0.15 });
      };
      // the drive: rolling up to speed, a hard brake, a turn's creak
      loop(medescisionRollSamples(22050, 2, rand), 0.2, 4.2, 0.2, 0.8); loop(medescisionRollSamples(22050, 2, rand), 2.4, 2, 0.3, 1.45);
      loop(medescisionBrakeSamples(22050, 1, rand), 3.6, 0.9, 0.22, 1);
      one('creak', 1.6, 0.7); one('creak', 3.7, 0.8);
      // the harpoon: into timber, stone, earth, a Spellblade (each after its twip and a run of rope)
      [['stickWood', 5.2], ['stickStone', 6.8], ['stickGround', 8.4], ['hok', 10]].forEach(([kind, at]) => {
        one('twip', at - 0.4); loop(medescisionZipSamples(22050, 2, rand), at - 0.38, 0.38, 0.3, 1.1); one(kind, at, 1); one('whip', at + 0.02, 0.5);
      });
      // hauled in: the winch under load; Don't Take It Out!'s prongs, the rope straining against them, snapped
      loop(medescisionWinchSamples(22050, 1, rand), 10.6, 2, 0.28, 1.1);
      one('set', 13); loop(medescisionStrainSamples(22050, 2, rand), 13.3, 2.4, 0.3, 1.1); one('snap', 15.8, 1);
      one('harpoonBroken', 16.8); one('launcherDown', 17.6); one('restored', 19.2);
      // Spearer of Bad News: on, two seconds of barrage meeting a Spellblade, Steel, stone and air, an interception
      // of each weight and a parry, off; then braced
      one('spearerOn', 20.4, 0.8);
      const impacts = ['thrustBody', null, 'thrustSteel', 'thrustStone', null, 'thrustBody', 'thrustWood', null, 'thrustMetal', 'thrustEarth'];
      for (let i = 0; i < 26; i++) { const at = 20.9 + i / 12; one('shik', at, 0.55); const layer = impacts[i % impacts.length]; if (layer) one(layer, at + 0.01, 0.6); }
      one('intercept', 21.6); one('interceptHeavy', 22.3); one('parry', 22.8); one('spearerOff', 23.2, 0.8);
      one('braceOn', 23.9, 0.8); one('braceOff', 24.7, 0.7);
      // Infucision: the chamber filling for each element, then the delivery with all five
      [['Fire', 25.4], ['Frost', 27.1], ['Gale', 28.8], ['Steel', 30.5], ['Spark', 32.2]].forEach(([k, at]) => {
        engine.playBuffer(engine.buffer(medescisionInfusionSamples(22050, rand), 22050), { at, gain: 0.8 }); one('load' + k, at + 1.6, 0.7);
      });
      one('twipLoaded', 34); one('hok', 34.4, 1); one('injectBase', 34.45);
      for (const k of ['Fire', 'Frost', 'Gale', 'Steel', 'Spark']) one('inject' + k, 34.45, 0.8);
      // the cradle: in and buckled, the pump, a blow interrupts, treated and discharged with the bell; again, run dry;
      // then Discharge
      one('cradle', 36.2); loop(medescisionTreatSamples(22050, 2.5, rand), 36.8, 3.4, 0.16); one('hiccup', 38, 0.8); one('discharge', 40.3);
      one('cradle', 41.2); loop(medescisionTreatSamples(22050, 2.5, rand), 41.7, 0.9, 0.16); one('dry', 42.6);
      one('fling', 43.6);
      // Leap, down again, rolled over and righted
      one('leap', 44.3); one('land', 44.9); one('right', 45.3);
    },
  },
  // the swell alone, twice (as it is heard over silence)
  'chivalry-swell': {
    seconds: 9,
    script(engine) {
      const music = new MusicPlayer(engine);
      music.stinger('chivalry', { at: 0.3 });
      music.stinger('chivalry', { at: 4.8 });
    },
  },
};

/** Render a demo; `levels` replaces the instrument levels (render one instrument alone to measure it). */
export async function render(name, { sampleRate = 44100, seconds = null, levels = undefined } = {}) {
  const demo = DEMOS[name];
  const ctx = new OfflineAudioContext(2, Math.ceil((seconds ?? demo.seconds) * sampleRate), sampleRate);
  const engine = new SoundEngine({ listen: false }).useContext(ctx);
  await demo.script(engine, { levels });
  return ctx.startRendering();
}

export function wav(buffer) {
  const channels = buffer.numberOfChannels;
  const frames = buffer.length;
  const bytes = new ArrayBuffer(44 + frames * channels * 2);
  const view = new DataView(bytes);
  const text = (offset, value) => [...value].forEach((c, i) => view.setUint8(offset + i, c.charCodeAt(0)));
  text(0, 'RIFF'); view.setUint32(4, 36 + frames * channels * 2, true); text(8, 'WAVE');
  text(12, 'fmt '); view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, channels, true);
  view.setUint32(24, buffer.sampleRate, true); view.setUint32(28, buffer.sampleRate * channels * 2, true);
  view.setUint16(32, channels * 2, true); view.setUint16(34, 16, true);
  text(36, 'data'); view.setUint32(40, frames * channels * 2, true);
  const data = [...Array(channels)].map((_, c) => buffer.getChannelData(c));
  let offset = 44;
  for (let i = 0; i < frames; i += 1) {
    for (let c = 0; c < channels; c += 1) {
      view.setInt16(offset, Math.max(-1, Math.min(1, data[c][i])) * 0x7fff, true);
      offset += 2;
    }
  }
  return bytes;
}
