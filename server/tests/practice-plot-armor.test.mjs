import test from 'node:test';
import assert from 'node:assert/strict';
import {Room} from '../../shared/sim/Room.mjs';
import {applyRoomCommand,serializeSnapshot} from '../../shared/sim/wire.mjs';
import {applyDamage} from '../../shared/sim/combat.mjs';

// PLOT ARMOR: the Practice Yard's own invincibility for the knight practising. Blows still land; his health does not
// move. A match never has it.
function yard(mode='PRACTICE'){
 const room=new Room('P',{mode});room.state='PLAYING';room.events=[];
 const me=room.addPlayer({id:'me',token:'m',name:'Me'},0);me.actorKind='human';me.spawnProtectionUntil=0;
 const foe=room.addPlayer({id:'foe',token:'f',name:'Foe'},0);foe.spawnProtectionUntil=0;
 return {room,me,foe};
}

test('PLOT ARMOR: on, a blow lands and takes nothing; off again, it takes what it should',()=>{
 const {room,me}=yard();
 assert.deepEqual(applyRoomCommand(room,me,{type:'practicePlotArmor',on:true},1),{});
 assert.equal(me.plotArmor,true);
 const before=me.health;
 applyDamage(room,'foe','me',40,'sword',2,{x:2,y:0,z:0});
 assert.equal(me.health,before,'not a point lost');
 assert.ok(room.events.some(e=>e.type==='damage'&&e.victimId==='me'&&e.amount===0),'the blow still landed');
 assert.equal(serializeSnapshot(room,2).players.find(p=>p.id==='me').plotArmor,true,'the button reads it from the room');
 applyRoomCommand(room,me,{type:'practicePlotArmor',on:false},3);
 applyDamage(room,'foe','me',40,'sword',4);
 assert.equal(me.health,before-40);
});

test('PLOT ARMOR is the yard\'s only: refused in a match, and ignored there even if set',()=>{
 const {room,me}=yard('DUEL');
 assert.ok(applyRoomCommand(room,me,{type:'practicePlotArmor',on:true},1).rejected);
 me.plotArmor=true;const before=me.health;
 applyDamage(room,'foe','me',30,'sword',2);
 assert.equal(me.health,before-30);
});
