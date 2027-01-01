'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const L=require('./loadout'),f=require('./fight'),tr=require('./traces.json'),OT=require('./overtime');
const hero=(en,team,items=[],star=2,c=3)=>L.row({en,team,items,star,c,r:team?4:3});
const run=(rows,opts={})=>f(rows,tr,{record:true,seed:19,critSeed:37,...opts});
const pair=(en,items=[],star=2)=>[hero(en,0,items,star),hero(en,1,items,star)];
const target=(team=1,ad=0,as=1)=>({...hero('Gragas',team),hp:2e6,ad,as,mr:0,armor:0,range:8,maxMana:1e9,nativeTags:[]});

const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-6,a+' vs '+b);
test('overtime begins at 30s with 15 discrete samples and no extra tick at 45s',()=>{
  assert.equal(OT.at(899),null);
  const curve=[1.1,1.21,1.331,1.4641,1.61051,1.771,1.9481,2.1428,2.35708,2.5927,2.8512,3.1361,3.443,3.7873,4.16603];
  for(let i=0;i<15;i++){
    const start=900+i*30,state=OT.at(start);
    assert.equal(state,OT.at(start+29));assert.equal(state.stack,i+1);
    close(state.mult,curve[i]);close(state.recovery,Math.max(.3,.9-i*.1));
    assert.equal(state.immune,i>=8);
    close(state.cc,i>=8?0:state.recovery);
  }
  assert.equal(OT.at(1350),OT.at(1320));assert.equal(OT.at(1351),null);
});
test('ordinary attacks gain final damage and shorter release intervals, with no AD or AP inflation',()=>{
 const b=run([target(0,100),target(1,100)]),frames=b.frames;
 for(const [t,n] of [[899,1],[900,1.1],[930,1.21],[1110,2.1428],[1349,4.16603]]){
   close(frames[t][0].attackSpeed,n);close(frames[t][0].ad,1);close(frames[t][0].ap,1);
 }
 const hits=b.events.filter(e=>e.type==='hit'&&e.a===0);
 const at=t=>hits.find(e=>e.t===t);
 close(at(886).value,100);close(at(916).value,110);close(at(943).value,121);
 close(at(1322).value,416.603);
 assert.ok(hits.filter(e=>e.t>=1200).length>2*hits.filter(e=>e.t>=750&&e.t<900).length);
});
test('healing and newly granted shields fall in steps and remain at 30 percent',()=>{
 const heal=run([{...hero('Olaf',0),hp:50000},target(1,950)]);
 const delta=t=>heal.frames[t][0].healed-heal.frames[t-1][0].healed;
 for(const [t,n] of [[865,516],[915,464.4],[960,361.2],[1091,154.8],[1140,154.8]])close(delta(t),n);
 const guard=run([{...hero('Annie',0),hp:200000},target(1,200)]);
 for(const [t,n] of [[677,350],[917,315],[1085,105],[1246,105]])close(guard.frames[t][0].shield,n);
});
test('reduction does not reapply to existing shields or bleed into a new replay',()=>{
 const rows=[{...hero('Annie',0),hp:200000},target(1,200)];
 const b=run(rows);
 for(const t of [929,930,931])close(b.frames[t][0].shield,b.frames[929][0].shield);
 const again=run(rows);
 assert.equal(rows[0].ot,undefined);
 assert.deepEqual(b.events,again.events);
});
test('speed locks, caps and arrivals in overtime remain distinct',()=>{
 const unit={as:1.6,speedFactor:2,stun:9999,slowUntil:9999,taunt:{until:1500}};
 OT.apply(unit,OT.at(1200));close(OT.speed(unit),5);
 assert.equal(unit.stun,0);assert.equal(unit.slowUntil,0);assert.equal(unit.taunt,null);
 const ordinary=run([hero('Jhin',0),target()]),locked=run([hero('Gragas',0,['銀織黎明']),target()]);
 close(ordinary.frames[1300][0].attackSpeed,.84);close(locked.frames[1300][0].attackSpeed,.5);
 const n=run([{...hero('Nunu',0),hp:200000},target(1,200)]);
 const steps=n.events.filter(e=>e.type==='move'&&e.a===0).map(e=>[e.t,n.frames[e.t][0].move.duration]);
 assert.ok(steps.some(([t,dt])=>t<900&&dt>=13));
 assert.ok(steps.some(([t,dt])=>t>=900&&dt===8));
});
test('timed-out survivors are a double loss, reset both streaks and award neither player a win',()=>{
 const rows=[target(0,100),target(1,1)];
 const teams=[{wins:3,losses:0},{losses:6,wins:0}];
 const b=run(rows,{teams}),batch=run(rows,{teams,record:false});
 for(const r of [b,batch]){
   assert.equal(r.ticks,1350);assert.equal(r.winner,-1);assert.equal(r.outcome,'timeout');
   assert.ok(r.units[0].hp>r.units[1].hp&&r.units[1].hp>0);
   assert.deepEqual(require('./progress').next(r).map(s=>[s.wins,s.losses]),[[0,0],[0,0]]);
 }
 assert.equal(b.frames.length,1351);
 assert.deepEqual(b.units.map(u=>[u.hp,u.dealt]),batch.units.map(u=>[u.hp,u.dealt]));
 const short=f(rows,{tps:30,seconds:15});
 assert.equal(short.winner,null);assert.equal(short.outcome,'cutoff');
 const mutual=run(pair('Jax'));
 assert.equal(mutual.winner,-1);assert.equal(mutual.outcome,'mutual');
 assert.ok(mutual.ticks<900);
});
test('a surviving tank cannot still display an expired taunt during CC immunity',()=>{
 const b=run(pair('KSante',['龍之爪','振奮盔甲','石像鬼磐核']),{critSeed:1});
 assert.equal(b.outcome,'timeout');
 assert.ok(b.frames.some(frame=>frame.some(p=>p.taunted)));
 assert.ok(b.frames.slice(1140).every(frame=>frame.every(p=>!p.taunted&&!p.stun&&p.reason!=='卡桑帝嘲諷')));
});
test('paired simulations resolve a sustained matchup and agree with or without the replay',()=>{
 const rows=pair('Ekko');
 const r=run(rows),b=run(rows,{record:false});
 assert.equal(r.outcome,'victory');assert.ok(r.ticks>900&&r.ticks<1350);
 assert.deepEqual([r.winner,r.ticks,r.outcome],[b.winner,b.ticks,b.outcome]);
 assert.equal(r.units[1-r.winner].hp,0);
});
test('redirection and True Damage share the original hit multiplier exactly once',()=>{
 const mel=hero('Mel',1),rell=hero('Rell',1,[],2,1);
 for(const row of [mel,rell])Object.assign(row,{hp:1e6,mr:0,armor:0,as:.1,ad:0,maxMana:1e9});
 const split=run([target(0,100),mel,rell]);
 const first=b=>b.events.filter(e=>e.a===0&&e.t>=900&&e.type==='hit').slice(0,2);
 const [main,redirect]=first(split);
 assert.equal(redirect.kind,'redirect');assert.equal(main.t,redirect.t);
 close(main.value,33);close(redirect.value,77);
 const ekko={...hero('Ekko',0),ad:100,as:1,maxMana:1e9};
 const td=run([ekko,hero('Kennen',0,[],2,1),hero('Qiyana',0,[],2,6),target()]);
 const [parent,extra]=first(td);
 assert.equal(extra.kind,'trait');assert.equal(parent.t,extra.t);
 close(parent.value,110);close(extra.value,19.8);
});
