'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const H=require('./hex'),D=require('./defenders'),S=require('./special'),L=require('./loadout'),E=require('./equipment');
const close=(n,w)=>assert.ok(Math.abs(n-w)<1e-7,n+' vs '+w);
function scene(en,{star=1,extras={},targets=1}={}){
  const model=D.skills[en]?D:S;
  const u=L.row({en,star,team:0,c:1,r:2,items:[]});
  Object.assign(u,{i:0,max:u.hp,stun:0,stepUntil:0,healed:0,items:[]});
  E.init(u);Object.assign(u,extras);model.init(u);
  const foes=Array.from({length:targets},(_,i)=>({i:i+1,team:1,c:i+2,r:2,hp:1000,max:1000,star:1,stun:0,tie:i,gear:{}}));
  const [v]=foes;u.target=v;
  const hits=[],rewards=[],attacks=[],marks=[],positions=[];
  const ctx={t:1,alive:[u,...foes],D:H.distance,queue:[],maxMana:p=>p.maxMana,
    hp:(p,n)=>p.hp=Math.min(p.max,p.hp+n),cast(){},evt(){},unstoppable:p=>!!p.immune,
    captivate:(p,seconds)=>marks.push([p.i,seconds,ctx.t]),
    attack:(p,id,eff,q)=>{attacks.push([id,eff,q]);return 0},
    reward:(p,k,n)=>rewards.push([k,n]),
    move:(p,to)=>{
      assert.ok(to.c>=0&&to.c<=6&&to.r>=0&&to.r<=7);
      assert.ok(ctx.alive.every(x=>!x.hp||x===p||H.distance(x,to)));
      positions.push([ctx.t,H.distance(p,to)]);p.c=to.c;p.r=to.r;
    },
    hit:(a,b,n,type,kind,p,m,group,launch,meta)=>hits.push({a,b,n,type,kind,group,launch,meta,t:ctx.t})};
  function tick(until){
    for(;ctx.t<=until;ctx.t++){
      model.tick(ctx,u);
      for(const event of ctx.queue[ctx.t]||[])event.release(ctx);
    }
  }
  function cast(){u.mana=u.maxMana;u.combat.ready=ctx.t;model.act(ctx,u,v)}
  function auto(){u.combat.next=0;u.combat.activeTime=1;model.act(ctx,u,v)}
  return {u,v,foes,hits,marks,rewards,attacks,positions,ctx,tick,cast,auto};
}
test('Illaoi earns capped Fame before Platinum and only gold afterwards',()=>{
  const {u,cast,tick,rewards}=scene('Illaoi',{extras:{fame:168,gold:80}});
  cast();close(u.fame,175);assert.equal(u.platinum,true);
  tick(40);cast();assert.deepEqual(rewards,[['fame',7],['gold',1]]);
  const first=scene('Illaoi',{extras:{gold:25}});first.cast();close(first.u.fame,5);
});
test('Sett and Renekton close a gap opened mid-cast without clipping an occupied hex',()=>{
  for(const en of ['Sett','Renekton']){
    const {cast,tick,hits,v,u,positions,ctx}=scene(en);
    cast();tick(10);v.c=5;
    ctx.alive.push({team:0,c:4,r:2,hp:1000});
    tick(80);assert.equal(positions.length,1);assert.equal(H.distance(u,v),1);
    assert.equal(hits.length,en==='Sett'?2:1);assert.ok(hits.every(h=>h.b===v));
  }
});
test('Zoe only passes the matching paddle kill excess and excludes simultaneous allied damage',()=>{
  const {cast,tick,hits,v,u,foes,ctx}=scene('Zoe',{targets:3});
  cast();tick(45);assert.equal(hits.length,1);const group=hits[0].group;
  S.onKill(ctx,u,v,80,{group,kind:'attack',n:400,total:800});
  S.onKill(ctx,u,v,80,{group:group+1,kind:'spell',n:400,total:800});
  S.onKill(ctx,u,v,80,{group,kind:'spell',n:400,total:800});
  tick(50);assert.equal(hits.length,2);assert.equal(hits[1].b,foes[1]);close(hits[1].n,40);
});
test('Graves five bullets carry the original shot number and 40% on-hit each',()=>{
  const {cast,tick,auto,hits,attacks,u,v,ctx}=scene('Graves');
  cast();tick(2);auto();tick(9);
  assert.equal(attacks.length,1);assert.equal(attacks[0][2],v);assert.equal(hits.length,5);
  assert.ok(hits.every(h=>h.kind==='attack'&&h.n===47&&h.meta.onHit===.4&&h.meta.shot===1));
  close(u.combat.extra,1);S.onKill(ctx,u,v);close(u.combat.extra,2);
});
test('Vayne uses the exported durability divisor, valid tumble, cooldown, physical and true damage',()=>{
  const {u,v,cast,tick,auto,hits,positions,ctx}=scene('Vayne',{extras:{ap:2}});
  u.c=3;v.c=4;
  cast();close(u.combat.durability,.8/1.4);assert.equal(positions.length,1);
  assert.equal(positions[0][1],3);
  S.taken(ctx,u);tick(30);assert.equal(positions.length,1);
  auto();tick(50);assert.deepEqual(hits.map(h=>[h.kind,h.type,h.n]),[['attack','physical',175],['spell','true',15]]);
  assert.equal(hits[0].b,v);close(u.combat.extra,2);
});
test('Taliyah launches three independent rocks and three Encore rocks at the recorded 2100 speed',()=>{
  for(const encore of [0,.25,.5]){
    const {cast,tick,hits}=scene('Taliyah',{extras:{encore}});
    cast();tick(50);assert.equal(hits.length,encore?6:3);
    const normal=hits.filter(h=>h.n===200),echo=hits.filter(h=>h.n!==200);
    assert.deepEqual(normal.map(h=>h.launch),[8,21,34]);
    if(encore)assert.deepEqual(echo.map(h=>h.launch),[14,28,41]);
    for(const h of echo)close(h.n,200*encore);
  }
});
test('Vayne trickshot resolves a single enhanced bolt per bounce against that target’s max HP',()=>{
  const {cast,tick,auto,hits,foes}=scene('Vayne',{targets:2,extras:{trickshot:.22,synergies:{Trickshot:2}}});
  foes[1].max=2000;
  cast();tick(25);auto();tick(60);
  assert.deepEqual(hits.map(h=>h.type),['physical','true','physical','true']);
  close(hits[2].n,175*.22);close(hits[3].n,2000*.015*.22);
  assert.equal(hits[2].group,hits[3].group);assert.equal(hits[2].t-hits[0].t,4);
});
test('Taliyah third cast travels down the line and applies one knock-up and one Encore damage per target',()=>{
  const {cast,tick,hits,u,positions,foes}=scene('Taliyah',{targets:3,extras:{encore:.25}});
  u.combat.casts=2;foes[1].immune=true;cast();tick(80);
  assert.equal(positions.length,1);assert.equal(hits.length,6);
  assert.ok(foes[0].stun>0);assert.equal(foes[1].stun,0);
  for(const q of foes)assert.deepEqual(hits.filter(h=>h.b===q).map(h=>h.n),[190,47.5]);
});
test('Renata hits after flight, picks the two unpoisoned targets and applies star-dependent marks',()=>{
  const {foes,cast,marks,hits,tick}=scene('RenataGlasc',{star:2,targets:4});
  foes[1].poison=100;foes[2].star=2;
  cast();tick(10);assert.equal(marks.length,0);tick(500);
  assert.deepEqual(marks.map(([i,n])=>[i,n]),[[1,6],[3,3],[4,6]]);
  close(hits.reduce((s,h)=>s+h.n,0),4*260);
});
test('Draven delayed record leaves six damage ticks split between adjacent targets',()=>{
  const {foes,cast,hits,tick}=scene('Draven',{targets:2});cast();tick(20);assert.equal(hits.length,0);
  tick(25);assert.equal(hits[0].n,155);foes[0].c=5;foes[1].c=6;tick(125);
  assert.equal(hits.length,13);close(hits.slice(1).reduce((s,h)=>s+h.n,0),420);
});
test('Gnar third replacement attack grants speed and targets the selected foe',()=>{
  const {auto,tick,u,hits,attacks,foes,ctx}=scene('Gnar',{targets:2});
  ctx.pickAttack=()=>foes[1];auto();tick(20);auto();tick(40);auto();tick(60);
  assert.ok(attacks.every(x=>x[2]===foes[1]));assert.deepEqual(hits.map(h=>h.n),[40,40,120]);close(u.speedFactor,1.09);
});
test('Briar lands next to the farthest target within three, not the one four hexes away',()=>{
  const {cast,tick,u,hits,foes}=scene('Briar',{targets:4});cast();tick(32);
  assert.equal(H.distance(u,foes[2]),1);assert.equal(u.combat.extra,3);
  assert.deepEqual(hits.map(h=>h.b.i).sort(),[2,3,4]);
});
test('Camille hooks a new target after a kill without replacing units in occupied hexes',()=>{
  const {v,u,foes,auto,tick,positions,hits}=scene('Camille',{targets:3});
  auto();v.hp=0;tick(40);assert.equal(positions.length,1);
  assert.equal(u.target,foes[1]);assert.equal(hits.at(-1).n,90);
});
test('Malzahar beam and four one-hex bursts apply four seconds of Shred',()=>{
  const {cast,tick,hits,foes}=scene('Malzahar',{targets:3});cast();tick(61);
  assert.equal(hits.length,16);close(hits.reduce((s,h)=>s+h.n,0),275+8*36);
  assert.equal(foes[0].gear.shredUntil,181);assert.equal(foes[2].gear.shredUntil,undefined);
});
