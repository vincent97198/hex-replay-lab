// Unmodified fight dispatcher, real cannon/Quicksilver/Edge effects and roster
// coordinates. Dummy range and resource cap suppress movement and casting.
const test=require('node:test'),assert=require('node:assert/strict');
const L=require('./loadout'),fight=require('./fight'),ref=require('./traces.json');
const gear=require('./equipment').catalog;
const item=id=>Object.keys(gear).find(k=>gear[k].key===id);
const row=(en,team,r,c,ids=[])=>L.row({en,team,r,c,star:2,items:ids.map(item)});
function trial({range=2,cannon=true,pair=false,hp=1e6,items=[],ally=false,record=true,seed=pair?3:19}={}){
  const actor=row('Yasuo',0,3,3,cannon?['cannon']:[]);
  const dummy=(c,ids=[])=>({...row('Gragas',1,3+range,c,ids),hp:1e6,ad:0,as:.01,
    armor:0,mr:0,maxMana:1e7,range:8});
  const roster=[actor,{...dummy(pair?2:3,items),hp}];
  if(pair)roster.push(dummy(3));
  if(ally)roster.push(row('Alune',0,1,3));
  // With duplicate targets, seed 3 selects the first dummy as required
  // by the ranged scenarios. Seed 19 selects the other copy in melee.
  const b=fight(roster,ref,{stage:4,seed,critSeed:1,record});
  const casts=b.events.filter(e=>e.type==='cast'&&e.a===0).map(e=>e.t);
  const t=casts[2],events=b.events.filter(e=>e.a===0&&e.t>=t&&e.t<casts[3]);
  const spells=events.filter(e=>e.type==='hit'&&e.kind==='spell');
  return {b,casts,t,events,spells,phases:events.filter(e=>e.phase).map(e=>[e.t-t,e.phase]),
    stuns:events.filter(e=>e.type==='stun').map(e=>[e.t-t,e.value]),
    hits:spells.map(e=>[e.t-t,e.b,e.eff])};
}

test('Yasuo: adjacent third cast retains the melee 6179554 sequence, with or without a range item',()=>{
  for(const cannon of [false,true]){
    const o=trial({range:1,cannon});
    assert.deepEqual(o.phases,[]);
    assert.deepEqual(o.stuns,[[4,1]]);
    assert.deepEqual(o.hits,[[6,1,0],[16,1,0],[35,1,1]]);
    if(!cannon){
      assert.deepEqual(o.casts.slice(0,4),[69,158,247,359]);
      assert.deepEqual(o.spells.map(e=>e.value),[300,300,315]);
    }
  }
});
test('Yasuo: ranged third cast uses FireWind and one estimated handoff without extra damage or cast',()=>{
  const far=trial(),near=trial({range:1});
  assert.deepEqual(far.phases,[[10,'wind-fire'],[30,'wind-contact']]);
  assert.deepEqual(far.stuns,[[34,1]]);
  assert.deepEqual(far.hits,[[36,1,0],[46,1,0],[65,1,1]]);
  assert.deepEqual(far.spells.map(e=>e.value),near.spells.map(e=>e.value));
  assert.equal(far.casts[3]-near.casts[3],30);
  assert.equal(far.b.events.filter(e=>e.phase==='wind-fire').length,Math.floor(far.casts.length/3));
  const batch=trial({record:false}).b;
  assert.equal(batch.units[0].dealt,far.b.units[0].dealt);
  assert.equal(batch.units[0].castCount,far.b.units[0].castCount);
});
test('Yasuo: Quicksilver selects NoKnockup, retaining both strikes and slam',()=>{
  for(const range of [1,2]){
    const init=trial({range}),immune=trial({range,items:['quicksilver']});
    assert.deepEqual(immune.stuns,[]);
    assert.deepEqual(immune.phases.at(-1),[range===1?4:34,'no-knockup']);
    assert.deepEqual(immune.hits,init.hits);
    assert.deepEqual(immune.spells.map(h=>h.value),init.spells.map(h=>h.value));
  }
});
test('Yasuo: a nearby second copy stays targeted rather than silently switching to the first',()=>{
  const second=trial({pair:true,seed:19});
  assert.deepEqual(second.hits,[[6,2,0],[16,2,0],[35,1,1],[35,2,1]]);
  assert.deepEqual(second.phases,[]);
});
test('Yasuo: ranged slam includes a neighbor only if the original target survives',()=>{
  const pair=trial({pair:true});
  assert.deepEqual(pair.hits,[[36,1,0],[46,1,0],[65,1,1],[65,2,1]]);
  const dead=trial({pair:true,hp:1650});
  assert.equal(dead.b.units[1].dead,dead.t+36);
  assert.deepEqual(dead.hits,[[36,1,0]]);
});
test('Yasuo: in-flight KO and Edge of Night both cancel before contact, without retargeting',()=>{
  // Alune strikes five ticks after launch. The other dummy is adjacent to
  // the lost target and would also be hit by a stale-position slam.
  for(const hidden of [false,true]){
    const o=trial({pair:true,hp:hidden?3600:2200,items:hidden?['edge']:[],ally:true});
    assert.deepEqual(o.phases,[[10,'wind-fire'],[16,'wind-cancel']]);
    assert.ok(o.b.events.some(e=>e.t===o.t+15&&e.type===(hidden?'gear':'ko')&&e.b===1));
    assert.deepEqual(o.hits,[]);
    assert.deepEqual(o.stuns,[]);
  }
});
