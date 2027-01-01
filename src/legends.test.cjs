'use strict';
const test=require('node:test'),a=require('node:assert/strict');
const H=require('./hex'),L=require('./legends'),load=require('./loadout'),equipment=require('./equipment');
function unit(en,i,team,c,r,star=1){
  const u=load.row({en,i,team,c,r,star,items:[]});
  Object.assign(u,{i,tie:i,max:u.hp,stun:0,stepUntil:0,canSpellCrit:false});
  equipment.init(u);L.init(u);return u;
}
function setup(en,star=1){
  const u=unit(en,0,0,2,3,star),v=unit('Shyvana',1,1,2,4),b=unit('Lux',2,1,3,4),
    c=unit('Braum',3,1,4,4),ally=unit('Jhin',4,0,1,3);
  const units=[u,v,b,c,ally];
  const ctx={t:1,alive:units,units,D:H.distance,hits:[],events:[],guards:[],queue:[],moves:[],
    cast:(x,y)=>ctx.events.push(['cast',x.en,y.en]),
    evt:(type,x,y,meta)=>ctx.events.push([type,x.en,y.en,meta]),
    attack:()=>0,hit:(...args)=>ctx.hits.push(args),maxMana:x=>x.maxMana,
    guard:(...args)=>ctx.guards.push(args),hp:(x,n)=>{x.hp=Math.min(x.max,x.hp+n)},
    move:(x,to)=>{a.ok(!units.some(y=>y!==x&&y.hp>0&&H.distance(y,to)===0));x.r=to.r;x.c=to.c;ctx.moves.push(to)},
    unstoppable:x=>x.immune,uniform:(seed,i,k)=>(k%56)/56};
  function advance(dt,act=false){
    for(let j=0;j<dt;j++){
      L.tick(ctx,u);
      if(act)L.act(ctx,u,v);
      for(const e of ctx.queue[ctx.t]||[])e.release({...ctx});
      ctx.t++;
    }
  }
  function cast(){
    u.mana=u.maxMana;u.combat.ready=ctx.t;
    L.act(ctx,u,v);
  }
  return {u,v,b,c,ally,ctx,advance,cast};
}
const close=(x,y)=>a.ok(Math.abs(x-y)<1e-6,x+' vs '+y);
test('all ten profiles cast with star-specific values, legal movement and finite damage',()=>{
  const extras=Object.values(load.pool).filter(p=>p.model==='legend');
  a.equal(extras.length,10);
  for(const p of extras)for(const star of [1,2,3]){
    const {u,ctx,cast,advance}=setup(p.en,star);
    a.ok(L.skills[p.en]);
    cast();advance(200,true);
    a.ok(ctx.events.some(e=>e[0]==='cast'),p.en);
    a.ok(ctx.guards.length||ctx.hits.length,p.en);
    a.ok(ctx.hits.every(h=>h[1].team!==u.team&&h[2]>0&&Number.isFinite(h[2])),p.en);
    a.ok(Number.isFinite(u.hp+u.mana+u.ap+u.adFactor+u.speedFactor),p.en);
  }
});
test('Rell gets a speaker shield and only one mount with reduced maximum mana',()=>{
  const {u,ctx,cast,advance}=setup('Rell',2);
  cast();advance(20);close(ctx.guards[0][1],800);
  u.hp-=L.maxLoss(u);close(u.hp,u.max*.5);
  a.ok(L.beforeDeath(ctx,u));close(u.maxMana,55);
  advance(46);close(u.hp,u.max);close(L.maxLoss(u),u.hp);
  u.hp=1;a.equal(L.beforeDeath(ctx,u),false);
  close(u.maxMana,55);
});
test('Zeri six rays cross the focus and steal once per victim',()=>{
  const {u,v,cast,advance,ctx}=setup('Zeri');
  cast();advance(92);a.equal(ctx.hits.filter(h=>h[1]===v).length,6);
  for(let i=0;i<3;i++)L.onDamage(ctx,u,v,200,'physical','spell');
  const flight=Math.max(1,Math.ceil(H.distance(u,v)*215*30/400-.06));
  advance(flight);close(u.adFactor,1);close(v.adFactor,1);
  advance(1);close(u.adFactor,1.08);close(v.adFactor,.92);
});
test('Baron splits both damage types, knocks enemies up and steals on first cast only',()=>{
  const {u,v,b,c,cast,advance,ctx}=setup('BaronNashor');
  cast();advance(18);a.equal(ctx.hits.length,6);
  for(const p of [v,b,c])a.ok(p.stun>ctx.t);
  close(ctx.hits.reduce((n,h)=>n+h[2],0),1200);
  close(u.adFactor,1.15);advance(100);
  a.equal(ctx.hits.length,6+4*9);
  cast();advance(18);close(u.adFactor,1.15);
});
test('Gwen mist is positional and expires; single-target scissors refund mana',()=>{
  const {u,v,b,c,ally,cast,advance,ctx}=setup('Gwen');b.hp=c.hp=0;
  cast();advance(59);close(u.mana,0);
  advance(1);close(u.mana,50);
  close(ctx.hits.find(h=>h[1]===v)[2],960);
  close(L.reduce(ctx,ally,100),90);
  ally.c=0;ally.r=0;close(L.reduce(ctx,ally,100),100);
  advance(360);close(L.reduce(ctx,u,100),100);
});
test('Akali variants use separate shroud/slash and paint mechanics',()=>{
  const x=setup('Akali_TrueDamage');x.cast();x.advance(36);
  close(x.ctx.hits.reduce((sum,h)=>sum+h[2],0),825);
  a.ok(x.u.combat.shadowUntil>x.ctx.t);
  x.advance(20);close(x.ctx.hits.slice(6).reduce((sum,h)=>sum+h[2],0),560);
  const y=setup('AkaliKDA');y.cast();y.advance(32);
  a.ok(y.u.combat.tiles.size>0);a.ok(y.u.combat.painted.size>0);
  y.u.combat.casts=2;y.u.r=3;y.u.c=2;y.cast();y.advance(16);
  a.equal(y.u.combat.tiles.size,0);
  a.ok(y.ctx.hits.some(h=>h[2]===260));
});
test('Yuumi stacks five discs, topples and transfers surviving stacks',()=>{
  const {u,v,b,cast,advance,ctx}=setup('Yuumi');
  for(let k=0;k<5;k++){cast();advance(40)}
  a.ok(v.mr<60);a.ok(ctx.hits.some(h=>h[1]===v&&h[2]===450));
  a.ok(ctx.hits.some(h=>h[1]===b&&h[2]===112.5));
  cast();advance(35);v.hp=0;L.onKill(ctx,u,v);advance(7);
  a.equal(b.discStacks.get(u).length,1);
});
test('Mordekaiser transforms once and replaces attacks; Aphelios starts with bias stacks',()=>{
  const x=setup('Mordekaiser');x.cast();x.advance(48);
  a.equal(x.u.range,2);a.equal(x.u.combat.empowered,true);
  x.advance(80,true);a.ok(x.ctx.hits.some(h=>h[2]===315&&h[3]==='magic'));
  L.onDamage(x.ctx,x.u,x.v,100,'magic','attack');close(x.u.drain,20);
  const y=setup('Aphelios');y.u.heartsteelBias=true;L.init(y.u);
  a.equal(y.u.combat.chakrams,5);
  y.advance(140,true);a.ok(y.u.combat.chakrams>=6);
});
test('Teemo attack infection persists and spreads when its victim dies',()=>{
  const {u,v,b,ctx,advance}=setup('Teemo');
  L.onDamage(ctx,u,v,10,'physical','attack');
  advance(17);close(ctx.hits[0][2],85/30);
  v.hp=0;L.onKill(ctx,u,v);advance(19);
  a.equal(b.viral.source,u);
  a.ok(ctx.hits.some(h=>h[1]===b&&h[2]===70));
});
