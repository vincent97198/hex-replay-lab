'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const X=require('./expansion-tanks'),H=require('./hex'),E=require('./equipment'),L=require('./loadout');
const fight=require('./fight');
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-6,a+' vs '+b);
function board(en,overrides={}){
  const u=L.row({en,team:0,c:2,r:2,star:2,items:[]});
  Object.assign(u,{max:u.hp,i:0,stun:0,stepUntil:0,strongest:true,settings:{}});
  E.init(u);Object.assign(u,overrides);X.init(u);
  const points=[[3,2],[4,2],[1,2],[6,7]];
  const targets=points.map(([c,r],i)=>({c,r,i:i+1,team:1,max:10000,hp:10000,mr:60,stun:0}));
  const [v]=targets,shields=[],hits=[],heal=[],burn=[],moves=[];
  const ctx={t:1,alive:[u,...targets],queue:[],D:H.distance,attack:()=>0,maxMana:p=>p.maxMana,
    cast(){},evt(){},unstoppable:p=>!!p.immune,hp(p,n){heal.push(n);p.hp=Math.min(p.max,p.hp+n)},
    guard:(...a)=>shields.push(a),hit:(...a)=>hits.push(a),ignite:(...a)=>burn.push(a),
    move(p,q){assert.ok(!ctx.alive.some(o=>o!==p&&!ctx.D(o,q)));p.c=q.c;p.r=q.r;moves.push(q)}};
  function advance(to){
    for(;ctx.t<=to;ctx.t++){
      X.tick(ctx,u);
      for(const e of ctx.queue[ctx.t]||[])e.release(ctx);
    }
  }
  function cast(){u.mana=u.maxMana;u.combat.ready=ctx.t;X.act(ctx,u,v)}
  return {ctx,u,v,targets,hits,shields,heal,burn,moves,advance,cast};
}
test('Country needs more than 450 extra HP on the strongest Alistar and cannot reduce true damage',()=>{
  for(const [extra,strongest,want] of [[450,true,100],[451,true,85],[550,false,100]]){
    const {ctx,u}=board('Alistar',{max:2520+extra,hp:2520+extra,strongest});
    close(X.reduce(ctx,u,100,'magic'),want);close(X.reduce(ctx,u,100,'true'),100);
  }
  const {u,cast,advance,hits,targets}=board('Alistar');u.hp=u.max/2;targets[1].immune=true;
  cast();advance(30);close(u.hp,u.max/2+320*1.5);
  assert.equal(hits.length,3);assert.ok(hits.every(h=>h[2]===150));
  assert.equal(targets[0].stun,69);assert.equal(targets[1].stun,0);
});
test('Annie shields and applies four seconds of Burn and Wound only to visible cone victims',()=>{
  const {cast,shields,hits,burn,targets,u}=board('Annie',{ap:1.5});
  targets[1].gearHiddenUntil=20;
  cast();assert.deepEqual(shields[0],[u,350*1.5,4]);assert.equal(hits.length,1);
  close(hits[0][2],180);assert.deepEqual(burn,[[u,targets[0],4]]);
});
test('Kobuko grants Hype HP once, only on the strongest, with eight heal ticks',()=>{
  const {u,cast,advance,heal}=board('Kobuko',{settings:{hype:200},ap:1.5});
  close(u.max,1260+150);close(u.hp,u.max);u.hp=1;
  cast();advance(30);assert.equal(heal.length,0);
  advance(300);assert.equal(heal.length,8);close(u.hp,1+8*(45*1.5+.01*1410));
  close(board('Kobuko',{settings:{hype:200},strongest:false}).u.max,1260);
});
test('Leona places seven hits on living nearby enemies and shreds four MR per beam',()=>{
  const {u,shields,targets,hits,cast,advance}=board('Leona');
  cast();advance(31);
  assert.deepEqual(shields[0],[u,775,4]);assert.equal(hits.length,7);
  assert.ok(hits.every(h=>h[2]===75));close(targets.reduce((n,v)=>n+60-v.mr,0),28);
  close(targets[3].mr,60);
});
test('Swain grows only once and subsequent casts heal and raise the per-second aura',()=>{
  const {u,hits,cast,advance}=board('Swain');
  cast();close(u.max,1980+275);advance(31);
  assert.equal(hits.length,4);assert.ok(hits.every(h=>h[2]===15));
  u.hp=1;cast();close(u.hp,351);close(u.max,2255);advance(61);
  assert.ok(hits.slice(4).every(h=>h[2]===19));assert.equal(hits.length,8);
});
test('Tibbers enrages at 30%, preserves other speed boosts, and refreshes only the decay on cast',()=>{
  const {u,ctx,cast,advance,shields}=board('Tibbers');
  u.hp=u.max*.30;X.taken(ctx,u,100,80,0);
  close(u.max,2300);close(u.hp,1040);close(u.speedFactor,3);close(u.adFactor,2);
  advance(91);close(u.speedFactor,2);u.speedFactor+=.25;
  cast();close(u.speedFactor,3.25);assert.deepEqual(shields[0],[u,650,4]);
  advance(272);close(u.speedFactor,1.25);close(u.max,2300);close(u.adFactor,2);
  const x=board('Tibbers',{strongestAnnie:{hp:1}});x.advance(3);close(x.u.max,1800);
  x.u.strongestAnnie.hp=0;x.advance(4);close(x.u.max,2300);
});
test('Zac gains durability only while charging, heals 40% up front, then leaps to a free adjacent hex',()=>{
  const {u,v,ctx,cast,advance,heal,hits,moves}=board('Zac');
  u.hp=1;const full=525+.12*u.max;
  cast();close(u.hp,1+.4*full);close(X.reduce(ctx,u,100,'physical'),85);
  v.c=5;advance(60);assert.equal(hits.length,0);
  advance(61);close(u.hp,1+full);assert.equal(heal.length,9);close(X.reduce(ctx,u,100,'physical'),100);
  assert.equal(moves.length,1);assert.equal(ctx.D(u,v),1);
  assert.equal(hits.length,2);assert.ok(hits.every(h=>h[2]===375));assert.equal(v.stun,76);
});
test('the real board handles legal star levels, ordinary attacks, resource gain and spells for all seven tanks',()=>{
  for(const en of Object.keys(X.skills))for(let star=1;star<=L.cap(en);star++){
    const row=L.row({en,team:0,star,c:3,r:3,items:[]});
    const target={...L.row({en:'Olaf',team:1,star:2,c:3,r:4,items:[]}),ad:35,hp:50000};
    const b=fight([row,target],{tps:30,seconds:32},{stage:4,seed:33,critSeed:7,teams:[{hype:200},{}]});
    assert.ok(b.events.some(e=>e.a===0&&e.type==='hit'&&e.kind==='attack'),en);
    assert.ok(b.units[0].castCount>0,en);
    if(en==='Annie')assert.ok(b.frames.some(f=>f[1].burn));
    for(const p of b.units)assert.ok(Number.isFinite(p.hp+p.max+p.dealt+p.absorbed+p.healed+p.taken),en);
  }
});
