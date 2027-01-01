'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const C=require('./carries'),pool=require('./champs.json');
const H=require('./hex'),Aim=require('./aim');

function simulate(en,{star=2,other=[],until=900,change={},kill=null,edm=false,bias=false,extra=0}={}){
  const hero=pool[en];
  const u={...hero,team:0,c:0,r:4,i:0,hp:hero.life[star-1],ad:hero.damage[star-1],
    max:hero.life[star-1],star,ap:1,adFactor:1,speedFactor:hero.role.endsWith('Fighter')?1.2:1,
    stepUntil:0,stun:0,critChance:.25,critMult:1.4,manaRegen:0,amp:1,drain:0,
    heartsteelBias:bias,edmUpgrade:edm,...change};
  const enemies=[{c:hero.range,r:4},...other].map((v,i)=>({
    team:1,i:i+1,tie:i+1,armor:60,speedFactor:1,hp:50000,items:[],...v}));
  const hits=[],attacks=[],casts=[],events=[];
  const ctx={t:0,D:H.distance,alive:[u,...enemies],queue:[],
    attack(){attacks.push(ctx.t-1);return extra},
    cast(){casts.push(ctx.t-1)},
    evt(type,a,b,extra){events.push({type,...extra})},
    captivate(p,seconds){p.captivatedUntil=ctx.t+seconds*30},
    hit(a,b,n,type,kind,p,m,id,at){
      hits.push({t:ctx.t-1,v:b.i,n,type,kind,p,m,id,at});
      C.onDamage(ctx,a,b,n,type,kind,false,id);
      if(kill&&kill(hits.at(-1))){b.hp=0;C.onKill(ctx,u,b,n/2)}
    }};
  C.init(u);
  for(ctx.t=1;ctx.t<=until;ctx.t++){
    C.tick(ctx,u);
    C.act(ctx,u,enemies.find(p=>p.hp>0));
    Aim.resolve(ctx);
  }
  return {u,enemies,hits,attacks,casts,events,spells:hits.filter(h=>h.kind==='spell')};
}

test('19 profiles match the Python stage-4 records and Kayle uses the fixed 19.2 duration',()=>{
  // Compact checks over 1,183 simulated attack and cast times in 60 seconds.
  // [first cast tick, sum of cast ticks, sum of attack launch ticks] from
  // sim_entry.run_trace with no equipment or active synergies on build 6179554.
  const reference={
    Katarina:[110,11220,42432],Kayn:[78,16857,48699],Neeko:[181,7120,32070],
    Varus:[138,5238,37383],Yunara:[95,3902,37236],Ziggs:[190,7540,37771],
    Ashe:[127,4415,52385],Jax:[77,38048,114441],Karthus:[175,6054,36620],
    Tristana:[208,5418,35812],Alune:[172,5412,38069],Bard:[210,6015,41454],
    Senna:[91,13965,26450],Syndra:[126,10118,31976],Viego:[104,9944,39433],
    Kayle:[163,4245,50635],Xayah:[233,5560,36793],Yasuo:[68,15876,49497],
    MissFortune:[185,7116,43615],TwistedFate:[160,5179,56938]
  };
  let count=0;
  const sum=ns=>ns.reduce((a,b)=>a+b,0);
  assert.deepEqual(Object.keys(C.skills).sort(),Object.keys(reference).sort());
  for(const en of Object.keys(reference)){
    const {casts,attacks}=simulate(en,{until:1800});
    // The historical Python checksum above predates the fixed 135-tick window.
    const expected=en==='Kayle'?[163,4275,50995]:reference[en];
    assert.deepEqual([casts[0],sum(casts),sum(attacks)],expected,en);
    count+=casts.length+attacks.length;
  }
  assert.equal(count,1183);
});

test('all 60 selectable star tiers cast and inflict finite skill damage with changed items',()=>{
  for(const en of Object.keys(C.skills))for(const star of [1,2,3]){
    const o=simulate(en,{star,until:630,extra:5,change:{ap:1.45,adFactor:1.6,
      speedFactor:1.8,manaRegen:1,critChance:.6,canSpellCrit:true}});
    assert.ok(o.casts.length&&o.spells.length,en+' '+star);
    assert.ok(o.hits.every(h=>Number.isFinite(h.n)&&h.n>0),en+' '+star);
    assert.ok(Number.isFinite(o.u.mana)&&o.u.mana>=0);
    assert.ok(o.spells.every(h=>h.p===.6));
  }
});

test('marks, area effects, fire delays and extra attacks use separate contacts',()=>{
  const other=[{c:3,r:4},{c:4,r:3}];
  const v=simulate('Varus',{other,until:180,change:{encore:.25}});
  assert.deepEqual(v.spells.map(h=>h.n),[415,207.5,207.5,103.75,51.875,51.875]);
  assert.ok(v.enemies.every(p=>p.speedFactor===.8));
  const n=simulate('Neeko',{until:250,change:{encore:.25}});
  assert.equal(n.spells.length,6);
  assert.equal(n.spells.filter(h=>h.n===27.5).length,3);
  const s=simulate('Senna',{until:240});
  assert.deepEqual(s.spells.map(h=>h.n),[300,450]);assert.equal(s.u.amp,1.08);
  const a=simulate('Alune',{other,until:235,bias:true});
  assert.equal(a.spells.filter(h=>h.n===52).length,5);
  assert.deepEqual(a.spells.filter(h=>h.t===204).map(h=>h.n),[645,170,170]);
  const x=simulate('Xayah',{until:330});
  assert.equal(x.spells.length,30);assert.equal(x.enemies[0].armor,30);
  assert.ok(x.spells.every(h=>h.at-1<h.t));
  assert.equal(simulate('Viego',{until:200}).spells.length,10);
  assert.equal(simulate('Ashe',{until:400}).spells.length,18);
  assert.equal(simulate('TwistedFate',{other,until:400}).spells.length,15);
});

test('combat state changes subsequent actions, damage, targeting and recovery',()=>{
  const other=[{c:3,r:4}];
  const r=simulate('Karthus',{other,until:270,kill:h=>h.kind==='spell'&&h.v===1});
  assert.deepEqual(r.spells.map(h=>h.v),[1,2]);
  assert.ok(Math.abs(r.spells[1].n-462)<1e-8);
  const j=simulate('Jax',{edm:true,other,until:120});
  assert.equal(j.u.drain,57);assert.ok(j.spells.length>=3);
  assert.ok(j.u.speedFactor>1.2);
  const k=simulate('Kayn',{bias:true,until:120,change:{hp:400}});
  assert.ok(k.u.combat.shadow);
  assert.ok(k.hits.some(h=>h.kind==='trait'&&h.type==='magic'));
  const y=simulate('Yasuo',{until:290});
  assert.equal(y.events.filter(e=>e.type==='stun').length,1);
  assert.deepEqual(y.spells.map(h=>h.n),[270,270,300,300,315]);
  const mf=simulate('MissFortune',{until:600,other});
  assert.deepEqual(mf.spells.slice(0,4).map(h=>h.v),[1,2,1,2]);
  assert.equal(mf.spells[5].n,50);
});
