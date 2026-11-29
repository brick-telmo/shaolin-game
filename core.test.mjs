import test from 'node:test';
import assert from 'node:assert/strict';
import {Match,FORMS,FLOOR} from './core.js';
const tick=(m,n,inputs=[{},{}])=>{for(let i=0;i<n;i++)m.update(1/60,inputs);};
const fighting=(a='tiger',b='dragon',mode='local')=>{const m=new Match(a,b,mode,'normal',()=>.4);m.start();tick(m,150);return m;};
test('five distinct forms, three lives each, and countdown before combat',()=>{assert.equal(FORMS.length,5);const m=new Match();assert.deepEqual(m.fighters.map(p=>p.lives),[3,3]);m.start();tick(m,30,[{strike:true},{}]);assert.equal(m.phase,'countdown');assert.equal(m.fighters[1].hp,100);tick(m,120);assert.equal(m.phase,'fight');});
test('strikes require range and cannot hit repeatedly within one attack',()=>{const m=fighting();const [a,b]=m.fighters;m.beginAttack(a,'strike');tick(m,30);assert.equal(b.hp,100);a.x=400;b.x=465;m.beginAttack(a,'strike');tick(m,30);assert.equal(b.hp,89);});
test('guard reduces damage from the front',()=>{const m=fighting();const [a,b]=m.fighters;a.x=400;b.x=465;m.beginAttack(a,'strike');tick(m,25,[{},{guard:true}]);assert.equal(b.hp,98);});
test('snake and leopard attacks apply the adjusted damage',()=>{
 for(const [form,special] of [['snake',24],['leopard',12]]){
  for(const [type,damage] of [['strike',9],['kick',14],['special',special]]){
   const m=new Match(form,'tiger','local'),[attacker,defender]=m.fighters;
   m.hit(attacker,defender,{type,facing:1});assert.equal(defender.hp,100-damage,`${form} ${type}`);
  }
 }
});
test('specials consume qi, require qi, and have a cooldown',()=>{const m=fighting();const a=m.fighters[0];a.chi=39;assert.equal(m.beginAttack(a,'special'),false);a.chi=60;assert.equal(m.beginAttack(a,'special'),true);assert.equal(a.chi,20);tick(m,40);a.chi=100;assert.equal(m.beginAttack(a,'special'),false);tick(m,60);assert.equal(m.beginAttack(a,'special'),true);});
test('qi starts full, only accepted specials spend it, and hits do not restore it',()=>{
 const m=new Match(),[a,b]=m.fighters;assert.deepEqual([a.chi,b.chi],[100,100]);
 for(const type of ['strike','kick']){
  assert.equal(m.beginAttack(a,type),true);assert.equal(a.chi,100);
  a.chi=31;b.chi=22;m.hit(a,b,{type,facing:1});assert.deepEqual([a.chi,b.chi],[31,22]);
  b.block=true;b.facing=-1;m.hit(a,b,{type,facing:1});assert.deepEqual([a.chi,b.chi],[31,22]);
  a.attack=null;a.cooldown=0;a.chi=100;b.block=false;
 }
 a.chi=39;assert.equal(m.beginAttack(a,'special'),false);assert.equal(a.chi,39);
 a.chi=40;assert.equal(m.beginAttack(a,'special'),true);assert.equal(a.chi,0);
 a.attack=null;a.cooldown=0;a.chi=40;assert.equal(m.beginAttack(a,'special'),false);assert.equal(a.chi,40);
});
test('stamina drives capped combat-only qi recovery and round minimum',()=>{
 const rates={dragon:12.5,crane:12.5,snake:10,tiger:5,leopard:2.5};
 for(const [form,rate] of Object.entries(rates)){
  const m=new Match(form,'tiger','local'),p=m.fighters[0];p.chi=0;
  tick(m,60);assert.equal(p.chi,0);m.phase='countdown';m.timer=2;tick(m,60);assert.equal(p.chi,0);
  m.phase='fight';tick(m,60);assert.ok(Math.abs(p.chi-rate)<1e-8,form);
  m.pause();tick(m,60);assert.ok(Math.abs(p.chi-rate)<1e-8,form);m.pause();
  p.chi=99;tick(m,60);assert.equal(p.chi,100);
  p.chi=2;m.resetRound();assert.equal(p.chi,40);p.chi=75;m.resetRound();assert.equal(p.chi,75);
 }
});
test('sustained special frequency follows stamina ranking',()=>{
 const counts={};
 for(const form of FORMS){
  const m=new Match(form.id,'tiger','local'),p=m.fighters[0];m.phase='fight';let specials=0;
  for(let i=0;i<80*60;i++){
   p.x=100;m.update(1/60,[{special:true},{}]);
   specials+=m.events.filter(e=>e.type==='attack'&&e.attack==='special'&&e.side===0).length;m.events=[];
  }
  counts[form.id]=specials;
 }
 assert.deepEqual(counts,{snake:22,tiger:12,leopard:7,dragon:27,crane:27});
});
test('boss qi recovery follows transformed and mixed active styles',()=>{
 const m=new Match('tiger','snake','local','normal',()=>.5,'volcano',{boss:true}),boss=m.fighters[1];m.phase='fight';
 boss.hp=260;boss.chi=0;tick(m,60);assert.equal(boss.form.id,'tiger');assert.ok(Math.abs(boss.chi-5)<1e-8);
 boss.hp=140;tick(m,1);assert.equal(boss.bossMixed,true);boss.attack=null;boss.cooldown=0;boss.stun=0;
 m.beginAttack(boss,'strike');boss.attack=null;boss.cooldown=0;m.beginAttack(boss,'strike');
 assert.equal(boss.form.id,'tiger');boss.chi=0;tick(m,60);assert.ok(Math.abs(boss.chi-5)<1e-8);
});
test('a knockout removes exactly one life and restores health for the next exchange',()=>{const m=fighting();m.fighters[1].hp=0;tick(m,1);assert.equal(m.phase,'ko');assert.equal(m.fighters[1].lives,2);tick(m,50);assert.equal(m.fighters[1].lives,2);tick(m,200);assert.equal(m.phase,'fight');assert.equal(m.fighters[1].hp,100);assert.equal(m.round,2);assert.deepEqual(m.fighters.map(p=>p.lives),[3,2]);});
test('three knockouts end the match with the correct winner',()=>{const m=fighting();for(let i=0;i<3;i++){m.fighters[1].hp=0;tick(m,260);}assert.equal(m.phase,'over');assert.equal(m.winner,0);assert.equal(m.fighters[1].lives,0);tick(m,300);assert.equal(m.fighters[1].lives,0);});
test('pause preserves health, position and countdown; resume returns to prior phase',()=>{const m=fighting();m.pause();const x=m.fighters[0].x;tick(m,120,[{right:true},{}]);assert.equal(m.fighters[0].x,x);assert.equal(m.phase,'paused');m.pause();tick(m,20,[{right:true},{}]);assert.ok(m.fighters[0].x>x);});
test('jump returns to floor and stage boundaries contain both players',()=>{const m=fighting();tick(m,1,[{jump:true},{}]);assert.ok(m.fighters[0].y<FLOOR);tick(m,120);assert.equal(m.fighters[0].y,FLOOR);tick(m,1000,[{left:true},{right:true}]);assert.equal(m.fighters[0].x,45);assert.equal(m.fighters[1].x,1075);});
test('all five specials can hit an opponent',()=>{for(const form of FORMS){const m=fighting(form.id,'tiger');m.fighters[0].x=400;m.fighters[1].x=480;m.beginAttack(m.fighters[0],'special');tick(m,45);assert.ok(m.fighters[1].hp<100,`${form.id} special did not connect`);}});
test('CPU closes distance, attacks, and completes a match against an idle player',()=>{const m=fighting('tiger','leopard','cpu');tick(m,60*120);assert.equal(m.phase,'over');assert.equal(m.winner,1);assert.equal(m.fighters[0].lives,0);});
test('local player two responds to its independent inputs',()=>{const m=fighting();const x=m.fighters[1].x;tick(m,15,[{},{left:true}]);assert.ok(m.fighters[1].x<x);assert.equal(m.fighters[0].x,310);});
