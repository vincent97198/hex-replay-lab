'use strict';
const test=require('node:test'),a=require('node:assert/strict');
const L=require('./loadout'),fight=require('./fight');
const single=(en,c=3,r=3,items=[])=>L.row({en,c,r,team:+(r>=4),star:2,items});
const targets=(n=3)=>[[3,4],[2,4],[4,4],[3,5],[4,5],[0,7]].slice(0,n).map(([c,r])=>({...single('Gragas',c,r),nativeTags:[],hp:5e5,as:.01,ad:0,mr:0,armor:0,range:8,maxMana:1e6}));
const go=(rows,seconds=25,record=true)=>fight(rows,{tps:30,seconds},{record,stage:4,seed:19,critSeed:37});
const hits=(b,i=0,kind='spell')=>b.events.filter(e=>e.type==='hit'&&e.kind===kind&&e.a===i);
const casts=(b,i=0)=>b.events.filter(e=>e.type==='cast'&&e.a===i).map(e=>e.t);

const close=(x,y)=>a.ok(Math.abs(x-y)<1e-7,x+' ≠ '+y);
test('two-star Ahri starts at six, fires a heart and exactly fourteen fox-fires from cast five within two hexes',()=>{
 const rows=[single('Ahri'),...targets(6)],b=go(rows,30);
 const cs=casts(b),early=hits(b).filter(e=>e.t<cs[4]);
 a.deepEqual(cs.slice(0,5).map(t=>b.frames[t][0].fox),[6,8,10,12,14]);
 a.equal(early.length,36);
 a.ok(early.every(e=>e.value===40));
 const splash=hits(b).filter(e=>e.t>=cs[4]&&e.t<cs[5]);
 const heart=splash.filter(e=>e.value===350),fox=splash.filter(e=>e.value===40);
 a.equal(heart.length,1);a.equal(fox.length,14);
 a.equal(fox.filter(e=>e.b===heart[0].b).length,7);
 a.equal(new Set(fox.map(e=>e.b)).size,5);
 a.ok(fox.every(e=>require('./hex').distance(rows[heart[0].b],rows[e.b])<=2));
 a.equal(b.events.find(e=>e.fox===14).nearby,4);
 close(b.units[0].dealt,go(rows,30,false).units[0].dealt);
});
test('two-star Yuumi pops on five and spends only the four available quarter-shares, even when there are fewer enemies',()=>{
 for(const n of [1,2,3,5,6]){
  const rows=[single('Yuumi'),...targets(n)],b=go(rows,20);
  const pop=b.events.find(e=>e.discs===5);
  a.ok(pop);a.equal(pop.weight,5);
  a.equal(b.frames[pop.t-1][pop.b].discs,4);
  a.equal(b.frames[pop.t][pop.b].discs,0);
  const h=hits(b).filter(e=>e.t<casts(b)[5]);
  a.equal(h.filter(e=>e.value===300).length,5);
  a.deepEqual(h.filter(e=>e.value===675).map(e=>e.b),[pop.b]);
  const other=h.filter(e=>e.value===168.75);
  a.equal(other.length,Math.min(4,n-1));a.ok(other.every(e=>e.b!==pop.b));
  a.equal(new Set(other.map(e=>e.b)).size,other.length);
  close(b.units[0].dealt,go(rows,20,false).units[0].dealt);
 }
});
test('EDM only activates on Jax + Vi, increases slam count and changes actual healing. Beams do not contribute to bash healing',()=>{
 for(const en of ['Jax','Vi'])for(const on of [false,true]){
  const rows=[{...single(en),hp:10000},...on?[single(en==='Vi'?'Jax':'Vi',0,2)]:[],{...targets(1)[0],ad:365,as:1}];
  const b=go(rows,8),h=hits(b).map(e=>e.value),u=b.units[0];
  a.equal(!!b.active[0].EDM,on);
  a.equal(u.edmUpgrade,on);
  if(en==='Jax'){
   a.deepEqual(h,on?[285,63,63,285,63,63]:[285,285]);
   close(u.healed,114);
  }else{
   a.deepEqual(h,Array(on?6:5).fill(200));
   close(u.healed,on?180:0);
  }
  const r=go(rows,8,false).units[0];
  close(u.dealt,r.dealt);close(u.healed,r.healed);
 }
});
test('EDM pierces two adjacent units with 40 percent decay. Titan stacks once for the simulated launch, never per outgoing beam',()=>{
 const b=go([single('Jax',3,3,['泰坦的決意']),single('Vi',2,3),...targets(3)],6);
 const t=hits(b)[0].t,h=hits(b).filter(e=>e.t===t);
 a.equal(h.length,5);
 close(h[0].value,285*1.06);close(h[1].value,63*1.08);
 close(h[3].value,63*1.08*.60);close(h[4].value,63*1.08*.60);
 a.equal(b.frames[t-1][0].titan,3);a.equal(b.frames[t][0].titan,4);
});
test('Jax gains permanent additive haste per completed cast and releases subsequent attacks faster',()=>{
 const b=go([single('Jax'),...targets(1)],12);
 const cs=casts(b),autos=hits(b,0,'attack').map(e=>e.t);
 a.deepEqual(autos.slice(0,9),[11,44,77,106,135,165,194,220,247]);
 for(const [k,t] of cs.entries()){
  if(!b.frames[t+17])continue;
  close(b.frames[t+16][0].jaxHaste,k*.15);
  close(b.frames[t+17][0].attackSpeed,.75*(1.20+.15*(k+1)));
 }
});
test('Titan caps at 25 in replay and batch and applies its max HP bonus only once',()=>{
 const rows=[single('Jax',3,3,['泰坦的決意']),...targets(1)],b=go(rows,20);
 const tick=b.frames.findIndex(f=>f[0].titan===25);
 a.equal(tick,468);
 for(const [t,frame] of b.frames.entries()){
  const p=frame[0];a.ok(p.titan<=25);
  close(p.max,1350*(t>=tick?1.15:1));
  close(p.ap,1+p.titan*.02);
 }
 close(b.units[0].dealt,go(rows,20,false).units[0].dealt);
});
test('Each positive incoming spell packet gives one Titan stack',()=>{
 const b=go([single('Ahri'),{...targets(1)[0],items:['泰坦的決意']}],8);
 const attacks=hits(b,0,'attack'),spells=hits(b);
 a.equal(spells.length,6);
 a.equal(b.frames.at(-1)[1].titan,attacks.length+spells.length);
});
test('19.2 and the December 18 hotfix override stale rows after regenerating champion data',()=>{
 const p=L.pool;
 a.deepEqual(p.Annie.ability.ShieldAP,[300,350,475]);
 a.deepEqual(p.Jax.ability.APDamage,[190,285,450]);
 a.deepEqual(p.Jax.ability.EDM_APDamage,[42,63,100]);
 a.deepEqual(p.Ashe.ability.OnHitEffectivenessPerFlurryArrow,[.45,.45,.45]);
 a.deepEqual(p.Kayle.ability.Duration,[4.5,4.5,4.5]);
 a.deepEqual(p.LeeSin.ability.AutoAttackDamage,p.LeeSin.damage);
 a.equal(p.Zac.ability.HealAP[2]+p.Zac.life[0]*.12,1656);
 a.deepEqual(Object.keys(p).filter(k=>(p[k].shopCost??p[k].cost)===7).sort(),['BaronNashor','Rakan','Smeech','Sona']);
});
test('Kayle stays at global range for exactly 135 frames at different attack speeds',()=>{
 for(const items of [[],['鬼索的狂暴之刃','反曲弓','紅Buff'],['光明紅Buff','光明紅Buff','光明紅Buff']]){
  const b=go([single('Kayle',3,3,items),...targets(1)],16);
  const begin=b.frames.findIndex(f=>f[0].range===20);
  a.ok(begin>0);
  a.equal(b.frames.findIndex((f,t)=>t>begin&&f[0].range!==20)-begin,135);
 }
});
test('the documented EDM example round-trips with a legacy spotlight and manual Seraphine form',()=>{
 const pc=require('./position-code'),fs=require('node:fs');
 const data=fs.readFileSync(require('node:path').join(__dirname,'../docs/combat-v14.md'),'utf8');
 const input=data.split('```text')[1].split('```')[0].trim();
 const pos=pc.parse(input),teams=[{},{seraphineForm:3,spotlight:{c:3,r:4}}];
 a.deepEqual(pc.parse(pc.encode(pos.rows,[],teams)).teams,teams);
 a.deepEqual(pc.parse('A1 阿離 2\nB2 貓咪 1\nC5 非愛 1').rows.map(x=>x.en),['Ahri','Yuumi','Vi']);
 const original=fight(pos.rows.map(L.row),{tps:30,seconds:25},{teams,seed:19,critSeed:1});
 a.ok(!original.units.some(u=>u.managerSpot));
 const placed=pos.rows.map(u=>L.row(u.en==='Vi'?{...u,c:6,r:7}:u));
 const out=fight(placed,{tps:30,seconds:25},{teams,seed:19,critSeed:1});
 a.equal(out.units.find(u=>u.managerSpot).en,'Vi');
 a.equal(out.units.find(u=>u.en==='SeraphineIndie').seraphineForm,3);
 a.equal(out.active[1].EDM,2);
 a.ok(out.events.some(e=>e.why?.includes('兩道穿透光束')));
});
