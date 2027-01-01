'use strict';
// Real ability and equipment dispatchers on a fixed 30 Hz timeline. The
// callback controls only the incoming CC duration; damage and cast schedules
// must survive even if the effective duration is zero.
const test=require('node:test'),assert=require('node:assert/strict');
const H=require('./hex'),L=require('./loadout'),Gear=require('./equipment'),Aim=require('./aim'),Front=require('./front'),P=require('./progress'),Synergy=require('./synergy');
const modules={
 KSante:Front,Galio:Front,Nasus:Front,Braum:require('./guests'),Yasuo:require('./carries'),Varus:require('./carries'),
 Sona:require('./festival'),Rakan:require('./expansion-casts'),Alistar:require('./expansion-tanks'),
 Taliyah:require('./special'),Amumu:require('./defenders'),Yorick:require('./defenders'),BaronNashor:require('./legends')
};
function actor(en,i=0,items=[]){
 const p=L.row({en,team:i?1:0,c:3,r:i?4:3,star:2,items});
 Object.assign(p,{i,tie:i,stun:0,stepUntil:0,ap:1,max:p.hp,gearHiddenUntil:0,shield:0,dealt:0,synergies:{},activeTags:[],tags:p.nativeTags.slice()});
 Gear.init(p);
 return p;
}
function sample(en,ccTicks,opts={}){
 const u=actor(en),v=actor('Gragas',1),units=[u,v],events=[],marks=[],hits=[];
 const model=modules[en];
 const c={t:opts.t||901,ccTicks,units,alive:units,queue:[],D:H.distance,
   evt(type,a,b,extra){events.push({type,...extra,t:c.t,stun:b?.stun,taunt:b?.taunt?.until})},
   unstoppable(){return !!opts.immune},cast(){},guard(){},hp(){},hit(){hits.push(c.t)},
   attack(){return 0},captivate(p,seconds){marks.push(seconds)},uniform(){return .35},
   maxMana(p){return p.maxMana},
   move(a,b){a.move={};a.r=b.r;a.c=b.c}};
 model.init(u);if(en==='Nasus')v.max=v.hp=100;u.target=v;u.mana=u.maxMana;
 if(u.combat){u.combat.ready=c.t;if(en==='Yasuo'||en==='Taliyah')u.combat.casts=2}
 if(opts.mittens)v.gear.mittens=1;
 if(opts.stun)v.stun=opts.stun;
 model.act(c,u,v);
 const start=c.t;
 let slow=null;
 for(;c.t<start+182;c.t++){
   model.tick(c,u);Aim.resolve(c);
   if(v.slowUntil&&slow===null)slow={at:c.t,duration:v.slowUntil-c.t,speed:v.speedFactor};
 }
 return {u,v,c,events,hits,slow,marks};
}
const half=n=>Math.ceil(n/2);
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,a+' vs '+b);
const cc=(sample,type='stun')=>sample.events.find(e=>e.type===type);
test('all ten hard-CC champion paths use impact-time ccTicks and report effective seconds',()=>{
  const durations={KSante:38,Galio:30,Braum:30,Yasuo:30,Sona:60,Rakan:23,
    Alistar:53,Taliyah:15,Amumu:45,BaronNashor:30};
  for(const [en,base] of Object.entries(durations)){
    const normal=sample(en),identity=sample(en,n=>n),reduced=sample(en,half),blocked=sample(en,()=>0);
    assert.deepEqual(normal.events,identity.events,en);
    for(const [result,ticks] of [[normal,base],[reduced,half(base)]]){
      const e=cc(result);
      assert.ok(e,en+' should apply a stun');
      assert.equal(e.stun-e.t,ticks,en);
      close(e.value,ticks/30);
    }
    assert.equal(cc(normal).t,cc(reduced).t,en+' unchanged hit frame');
    assert.equal(cc(blocked),undefined,en);
    assert.equal(blocked.v.stun,0,en);
    assert.deepEqual(reduced.hits,normal.hits,en+' damage schedule');
    assert.deepEqual(blocked.hits,normal.hits,en+' no damage loss when immune');
  }
});
test('K’Sante applies stun and the later taunt separately; the callback is not reapplied each tick',()=>{
 const requests=[];
 const b=sample('KSante',n=>{requests.push(n);return n===38?31:13});
 assert.deepEqual(requests,[38,45]);
 const stun=cc(b),taunt=cc(b,'taunt');
 assert.equal(stun.stun-stun.t,31);close(stun.value,31/30);
 assert.equal(taunt.t-stun.t,15);assert.equal(taunt.taunt-taunt.t,13);
 assert.deepEqual(taunt.targets,[b.v.i]);close(taunt.seconds,13/30);
 const baseline=cc(sample('KSante'),'taunt');
 assert.equal(baseline.taunt-baseline.t,45);assert.equal(baseline.seconds,1.5);
 assert.equal(cc(sample('KSante',()=>0),'taunt'),undefined);
});
test('timed slows change duration, keep their magnitude, and do not trigger on Mittens',()=>{
 for(const en of ['Varus','Yorick']){
  const base=sample(en),short=sample(en,half);
  assert.equal(base.slow.duration,120);assert.equal(short.slow.duration,60);
  assert.equal(short.slow.at,base.slow.at);
  assert.equal(short.slow.speed,base.slow.speed);
  if(en==='Varus'){close(short.slow.speed,.8);close(short.v.speedFactor,1)}
  for(const options of [{immune:true},{mittens:true}])assert.equal(sample(en,half,options).slow,null);
  assert.equal(sample(en,()=>0).slow,null);
 }
});
test('Nasus Captivation is a damage marker, not hard crowd control',()=>{
  const logs=sample('Nasus',()=>assert.fail('must not reduce Captivation'));
  assert.ok(logs.marks.length>0);assert.ok(logs.marks.every(x=>x===.55));
});
function pair(ccTicks){
 const u=actor('Jhin',0,['銀織黎明']),v=actor('Gragas',1),events=[];
 const c={t:1,alive:[u,v],units:[u,v],classic:{},teams:[{},{}],session:[],queue:[],bg:[false,false],
   ccTicks,unstoppable:()=>false,D:H.distance,hit(){},
   evt(type,a,b,extra){if(type==='stun')events.push({t:c.t,value:extra.value})}};
 return {c,u,v,events};
}
test('Silvermere applies shortened stuns, never shortens an existing longer effect, and emits no zero-length stun',()=>{
 for(const [fn,ticks] of [[undefined,24],[half,12],[()=>0,0]]){
  const {c,u,v,events}=pair(fn);c.t=932;
  Gear.onDamage(c,u,v,100,'physical','attack');
  assert.equal(v.stun,ticks?c.t+ticks:0);
  assert.equal(events.length,ticks?1:0);
  if(ticks)close(events[0].value,ticks/30);
  v.stun=1011;Gear.onDamage(c,u,v,100,'physical','attack');assert.equal(v.stun,1011);
 }
});
test('K/DA, Heartsteel and Janna’s opening tornado report their adjusted durations',()=>{
 for(const [fn,reduce] of [[undefined,n=>n],[half,half],[()=>0,()=>0]]){
  for(const source of ['KDA','Heartsteel','Janna']){
   const {c,u,v,events}=pair(fn);
   let expected;
   if(source==='KDA'){
     u.kda=true;u.lastKDA=0;u.synergies.KDA=13;Synergy.state(c,Gear);expected=24;
   }else if(source==='Heartsteel'){
     u.band={heartPrismatic:true,roster:[u],a:{},s:{},lead:()=>u};
     require('./ensembles').setup(c);expected=30;
   }else{
     const j=actor('Janna');c.units=c.alive=[j,v];P.setup(c);
     for(;c.t<=12;c.t++)Aim.resolve(c);
     expected=Math.ceil(30*j.ability.UniqueKnockupDuration[1]);
   }
   const ticks=reduce(expected);
   assert.equal(events.length,ticks?1:0,source);
   if(ticks){assert.equal(v.stun-events[0].t,ticks);close(events[0].value,ticks/30)}
   else assert.equal(v.stun,0);
  }
 }
});
// End-to-end cases use the real clock and no duration override. A passive
// enemy and very high HP keep both sides in play through the 38s boundary.
function duel(name,items=[]){
  const row=(en,team,items=[])=>({...L.row({en,team,star:2,r:3+team,c:3,items}),hp:1e9});
  const dummy={...row('Gragas',1),ad:0,as:.01,maxMana:1e5};
  return require('./fight')([row(name,0,items),dummy],require('./traces.json'));
}
test('live 30s boundary preserves an earlier stun and shortens a later taunt from the same cast',()=>{
  const b=duel('KSante',Array(3).fill('精進之矛'));
  const stun=b.events.find(e=>e.type==='stun'&&e.t<900&&e.t+e.value*30>900);
  assert.ok(stun);close(stun.value,38/30);
  const taunt=b.events.find(e=>e.type==='taunt'&&e.t===stun.t+15);
  assert.ok(taunt&&taunt.t>=900&&taunt.t<930);close(taunt.seconds,41/30);
  const status=(t,k)=>b.frames[t][1][k];
  assert.equal(status(stun.t+37,'stun'),true);assert.equal(status(stun.t+38,'stun'),false);
  assert.equal(status(taunt.t+40,'taunted'),true);assert.equal(status(taunt.t+41,'taunted'),false);
});
test('live Silvermere stun and Varus slow scale at impact and stop at CC immunity',()=>{
  const b=duel('Gragas',['銀織黎明']);
  const events=b.events.filter(e=>e.type==='stun'&&e.a===0);
  assert.ok(events.some(e=>e.t<900));assert.ok(events.some(e=>e.t>=1080));
  for(const e of events){
    const factor=e.t<900?1:Math.max(.3,.9-Math.floor((e.t-900)/30)*.1);
    const duration=Math.ceil(24*factor-1e-8);
    assert.ok(e.t<1140);close(e.value,duration/30);
    assert.ok(b.frames[e.t][1].stun);
    assert.equal(b.frames[e.t+duration][1].stun,false);
  }
  const v=duel('Varus');
  const slow=v.frames.map(([u,p])=>p.speed<1);
  const first=slow.indexOf(true),later=slow.indexOf(true,900);
  assert.ok(first>0&&later>=900);
  assert.equal(slow.indexOf(false,first)-first,120);
  const factor=Math.max(.3,.9-Math.floor((later-900)/30)*.1);
  assert.equal(slow.indexOf(false,later)-later,Math.ceil(120*factor-1e-8));
  assert.ok(v.events.some(e=>e.t>=1140&&e.type==='hit'&&e.kind==='spell'));
  assert.ok(slow.slice(1140).every(x=>!x));
});
