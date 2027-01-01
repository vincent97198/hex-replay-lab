// Headless, isolated contact tests for the 6179554 board adapter. Buffs not
// under test are disabled. Use the same 30 Hz clock and flight queue as fight.
const test=require('node:test'),assert=require('node:assert/strict');
const C=require('./carries'),M=require('./combatants'),Aim=require('./aim');
const H=require('./hex'),pool=require('./champs.json'),badges=require('./emblems').tags;

function run(en,{star=2,until=300,other=[],settings={},stats={},kill,change,draw=()=>.55,pick}={}){
  const hero=pool[en],model=hero.model==='carry'?C:M;
  const u={...hero,team:0,c:2,r:4,i:0,hp:hero.life[star-1],ad:hero.damage[star-1],
    max:hero.life[star-1],star,ap:1,adFactor:1,speedFactor:hero.role.endsWith('Fighter')?1.2:1,
    stepUntil:0,stun:0,critChance:.25,critMult:1.4,manaRegen:0,amp:1,drain:0,
    kills:0,assists:0,settings,synergies:{},...stats};
  const foes=[{c:Math.min(6,u.c+hero.range),r:u.r},...other].map((p,k)=>({
    i:k+1,team:1,tie:k+1,armor:60,speedFactor:1,hp:1e5,items:[],blues:0,...p}));
  const hits=[],casts=[],rewards=[],moves=[],attacks=[],events=[];
  const ctx={t:0,D:H.distance,alive:[u,...foes],queue:[],seed:3,critSeed:3,uniform:draw,
    pickAttack:pick,attack(a,id,eff,v){attacks.push([this.t-1,id,eff,v?.i]);return 0},
    cast(){casts.push(this.t-1)},evt(type,a,b,extra){events.push({type,...extra})},
    reward(a,kind,n,note){rewards.push({kind,n,note})},captivate(){},guard(){},
    move(a,p){
      assert.ok(!this.alive.some(x=>x!==a&&x.hp>0&&!H.distance(x,p)));
      moves.push({c:p.c,r:p.r});a.c=p.c;a.r=p.r;a.move={};
    },
    hit(a,v,n,dtype,kind,p,m,id,at,meta){
      const h={t:this.t-1,v:v.i,n,dtype,kind,p,m,id,at,meta};
      hits.push(h);model.onDamage?.(this,a,v,n,dtype,kind,false,id);
      if(kill?.(h)){
        v.hp=0;a.kills++;
        model.onKill?.(this,a,v,n/2,h);
      }
      return false;
    }};
  model.init(u);
  for(ctx.t=1;ctx.t<=until;ctx.t++){
    change?.(ctx,u,foes);
    model.tick(ctx,u);model.act(ctx,u,foes.find(v=>v.hp>0));Aim.resolve(ctx);
  }
  return {u,hits,casts,attacks,rewards,moves,foes,events,spells:hits.filter(h=>h.kind==='spell')};
}

test('Yunara orbs are physical spell damage. Twelve stacks share eleven projectiles',()=>{
  for(const n of [1,11,12]){
    const b=run('Yunara',{until:70,change(c,u){u.combat.extra=n;u.mana=0}});
    const first=b.spells.slice(0,Math.min(11,n));
    assert.equal(first.length,Math.min(11,n));
    assert.ok(first.every(h=>h.dtype==='physical'));
    assert.ok(Math.abs(first.reduce((s,h)=>s+h.n,0)-26*n)<1e-7);
    assert.ok(!b.spells[first.length]||b.spells[first.length].t-first[0].t>15);
  }
});
test('Promoted four-star profiles use the fourth row, independent of three-star storage',()=>{
  for(const [en,first] of Object.entries({Evelynn:980,Qiyana:925,Lucian:381,Mel:340,Vladimir:9999,
      Jhin:210,Samira:134,Smeech:4000,Aurora:3400})){
    const four=run(en,{stats:{displayStar:4},until:420,star:3});
    assert.equal(four.spells[0]?.n,first,en);
  }
});

test('Live dispatch preserves spell effects and only carries rewards through Progress.next',()=>{
  const row=require('./loadout').row,fight=require('./fight'),ref=require('./traces.json'),P=require('./progress');
  const settings={neekoKills:4,bardHorn:true,smeechBeats:14,takedowns:7};
  function battle(en,hp=1e8){
    const actor=row({en,team:0,r:3,c:3,star:2,items:[]});
    const target={...row({en:'Gragas',team:1,star:1,r:4,c:3,items:[]}),hp,ad:0,as:.01,maxMana:1e7};
    return fight([actor,target],ref,{teams:[settings,{}]});
  }
  assert.equal(P.next(battle('Neeko',195))[0].neekoKills,5);
  assert.equal(P.next(battle('Viego',195))[0].takedowns,8);
  const sm=battle('Smeech');
  assert.equal(P.next(sm)[0].smeechBeats,14+sm.rewards[0].totals.beats);
  assert.ok(sm.rewards[0].totals.item>=1);
  assert.deepEqual(battle('Smeech').rewards,sm.rewards);
  assert.equal(battle('Bard').rewards[0].totals.xp,2);
  assert.equal(battle('Qiyana').rewards[0].totals.gold,1);
  const arrows=battle('Ashe').events.filter(h=>h.type==='hit'&&h.kind==='spell'&&h.a===0);
  assert.equal(arrows.length,90); // one hex, no arrows still in flight at 60 s
  assert.ok(arrows.every(h=>h.eff===.45));
  assert.deepEqual(settings,{neekoKills:4,bardHorn:true,smeechBeats:14,takedowns:7});
});

test('Kayn and Yasuo choose vacant landing hexes and strike aligned enemies',()=>{
  for(const en of ['Kayn','Yasuo']){
    const o=run(en,{other:[{c:3,r:3}],until:98});
    assert.equal(o.moves.length,1);
    assert.deepEqual(o.moves[0],{c:2,r:5});
    assert.deepEqual(o.spells.map(h=>h.v),[1,2]);
    if(en==='Yasuo'){
      assert.equal(o.spells[0].t-o.casts[0],13);
      assert.ok(o.spells.every(h=>h.meta.onHit===1));
    }
  }
  const immobile=run('Yasuo',{until:91});
  assert.equal(immobile.moves.length,0);
  assert.equal(immobile.spells[0].t-immobile.casts[0],6);
});

test('Katarina follows a target leaving range during the windup',()=>{
  const original=run('Katarina',{until:170});
  const moved=run('Katarina',{until:170,change(ctx,u,foes){if(ctx.t===116)foes[0].c=4}});
  assert.equal(original.moves.length,0);
  assert.equal(moved.moves.length,1);
  assert.equal(original.spells[1].t-original.casts[0],25);
  assert.equal(moved.spells[1].t-moved.casts[0],39);
});

test('Neeko imports permanent AP, then awards only a skill kill',()=>{
  const o=run('Neeko',{settings:{neekoKills:8},until:230,kill:h=>h.kind==='spell'});
  assert.ok(Math.abs(o.spells[0].n-118.8)<1e-9);
  assert.equal(o.rewards[0].kind,'ap');assert.equal(o.rewards[0].n,1);
  assert.equal(o.u.ap,1.09);
  const a=run('Neeko',{settings:{neekoKills:3},until:150,kill:h=>h.kind==='attack'});
  assert.equal(a.rewards.length,0);
});

test('Viego prior takedowns and current assists cross the 8-takedown breakpoint',()=>{
  const settings={takedowns:7};
  const before=run('Viego',{until:170,settings});
  const after=run('Viego',{until:170,settings,change(ctx,u){
    if(ctx.t===12){u.assists++;C.onAssist(ctx,u)}
  }});
  assert.equal(before.spells.length,10);
  assert.equal(after.spells.length,11);
  assert.equal(after.rewards[0].kind,'takedowns');
});

test('Bard horn trades the damage wave for a higher-cost XP meep',()=>{
  const normal=run('Bard',{until:470});
  const horn=run('Bard',{until:470,settings:{bardHorn:true}});
  assert.equal(normal.casts[0],210);
  assert.equal(horn.casts[0],450);
  assert.equal(horn.u.maxMana,210);
  assert.deepEqual(horn.rewards.map(r=>[r.kind,r.n]),[['xp',1]]);
  assert.equal(horn.spells.length,0);assert.equal(normal.rewards.length,0);
});

test('Smeech only awards newly crossed cumulative milestones, with deterministic inactive emblems',()=>{
  const options={settings:{smeechBeats:106},stats:{synergies:{Slayer:2,KDA:3}},until:155,draw:()=>.999};
  const a=run('Smeech',options),b=run('Smeech',options);
  assert.equal(a.u.combat.released,122);assert.deepEqual(a.rewards,b.rewards);
  assert.equal(a.u.combat.emblems.length,1);
  const emblem=a.u.combat.emblems[0];
  assert.ok(badges[emblem]&&!a.u.synergies[badges[emblem]]);
  assert.deepEqual(a.rewards.map(r=>[r.kind,r.n]),[['beats',16],['item',1]]);
  assert.equal(run('Smeech',{...options,settings:{smeechBeats:120}}).u.combat.emblems.length,0);
});

test('Ashe, Twisted Fate and Jhin propagate hit effectiveness and original attack identities',()=>{
  const a=run('Ashe',{until:400});
  assert.equal(a.spells.length,18);
  assert.ok(a.spells.every(h=>h.meta.onHit===.45));
  assert.equal(new Set(a.spells.map(h=>h.meta.shot)).size,6);
  const t=run('TwistedFate',{until:370,other:[{c:5,r:4},{c:5,r:3}]});
  assert.equal(t.spells.filter(h=>h.meta.onHit===1).length,5);
  assert.equal(t.spells.filter(h=>h.meta.onHit===.3).length,10);
  const j=run('Jhin',{until:620,other:[{c:5,r:4}]});
  assert.ok(j.spells.some(h=>h.meta?.onHit===1&&h.meta.shot===4));
  assert.ok(j.hits.some(h=>h.meta?.onHit===.4));
});

test('Samira and Twisted Fate shots ricochet in flight and roll each impact separately',()=>{
  for(const en of ['Samira','TwistedFate']){
    const s=run(en,{until:290,other:[{c:5,r:4},{c:4,r:4}],
      stats:{trickshot:.3,synergies:{Trickshot:4},canSpellCrit:true}});
    const first=s.hits.slice(0,3);
    assert.deepEqual(first.map(h=>h.v),[1,2,3]);
    assert.equal(new Set(first.map(h=>h.id)).size,3);
    assert.ok(first[0].t<first[1].t&&first[1].t<first[2].t);
    assert.ok(Math.abs(first[2].n/first[0].n-.09)<1e-9);
    assert.ok(s.hits.every(h=>h.meta.skipRicochet));
    assert.ok(s.spells.some(h=>h.v===2&&h.p>0));
  }
});

test('target override affects ordinary autos, not the selected spell target',()=>{
  const extra=[{c:5,r:4}];
  const pick=(u,v)=>({i:9,c:4,r:4,hp:500,team:1});
  for(const en of ['Lucian','Neeko']){
    const o=run(en,{until:250,other:extra,pick});
    assert.ok(o.hits.some(h=>h.kind==='attack'&&h.v===9));
    assert.ok(o.spells.length>0&&o.spells.every(h=>h.v===1));
  }
});
