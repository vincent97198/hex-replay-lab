'use strict';
const test=require('node:test'),a=require('node:assert/strict');
const L=require('./loadout'),P=require('./position-code'),O=require('./opening'),S=require('./synergy');
const fight=require('./fight'),Draft=require('./position-draft'),Progress=require('./progress');
const Search=require('./search'),Bench=require('./bench'),lang=require('./i18n');
const row=(en,c,r,star=1,items=[])=>L.row({en,c,r,team:+(r>=4),star,items});
const run=(rows,opt={})=>fight(rows,{tps:30,seconds:12},{stage:4,seed:35,critSeed:24,...opt});
const rock=()=>[row('Olaf',1,3),row('Varus',5,1),row('Vayne',3,1)];
const xy=p=>[p.c,p.r],key=p=>p.r*7+p.c;
const idol={c:4,r:2},clones=[{c:3,r:0},{c:2,r:2}],voids=[{c:1,r:0}];
const opts={teams:[{idol,cloneCells:clones,voidCells:voids},{}]};
function mixed(){
  return [...rock(),row('Rakan',6,1),row('TrainingDummy',1,1,1,['虛空之門'])];
}
test('both Manager spots are the back-right corner. Empty spots never buff a different champion',()=>{
  const rows=[row('Alune',2,2),row('Leona',0,3),row('Lux',0,0),
    row('Lux',6,7),row('Alune',6,6),row('Vi',3,4,1,['經紀人徽章'])];
  rows[0].spotlight=true;
  const before=JSON.stringify(rows),legacy=[{spotlight:{c:2,r:2}},{spotlight:{c:3,r:4}}];
  a.deepEqual(S.pinSpotlights(rows,legacy),[{spotlight:{c:0,r:0}},{spotlight:{c:6,r:7}}]);
  const result=run(rows,{teams:legacy});
  a.deepEqual(result.units.filter(r=>r.managerSpot).map(u=>u.i),[2,3]);
  a.deepEqual(result.events.filter(e=>!e.t&&e.trait==='Manager').map(e=>xy(e.spotlight)),[[0,0],[6,7]]);
  a.equal(JSON.stringify(rows),before);
  const blank=run(rows.filter(r=>r.en!=='Lux'),{teams:legacy});
  a.equal(blank.active[0].Manager,2);a.equal(blank.active[1].Manager,2);
  a.ok(blank.units.every(u=>!u.managerSpot));
  a.ok(!blank.events.some(e=>e.trait==='Manager'));
});
test('Rock requires three different units, including emblem holders, and appears before the other side is ready',()=>{
  const two=rock().slice(0,2),preview=rows=>run(rows,{preview:true});
  a.equal(O.list(preview([...two,row('Varus',3,3)])).length,0);
  const third=row('TrainingDummy',4,2,1,['搖滾徽章']);
  const b=preview([...two,third]);
  a.equal(b.active[0].Rock,3);
  a.equal(O.list(b).length,1);
  a.equal(b.opening.length,4);
  const placements=O.remember([{},{}],O.list(b));
  a.ok(placements[0].idol);
  const without=run(two,{preview:true,teams:placements});
  a.deepEqual(O.remember(placements,O.list(without)),[{},{}]);
});
test('opening Idol, clones and Voidspawn keep separate starting cells across preview, replay and batch',()=>{
  const base=mixed(),preview=run(base,{...opts,preview:true,record:false});
  const rows=base.concat(row('Gragas',4,4,3),row('TrainingDummy',0,5,3));
  const b=run(rows,opts),fast=run(rows,{...opts,record:false});
  for(const scenario of [preview,b]){
    const summons=O.list(scenario);
    a.equal(summons.length,4);
    a.deepEqual(O.remember([{},{}],summons),opts.teams);
    a.ok(summons.every(s=>s.r<4));
    a.deepEqual(summons.map(x=>x.key).sort(),['cloneCells','cloneCells','idol','voidCells']);
  }
  a.equal(b.frames[0].length,rows.length+4);
  a.equal(b.units.filter(u=>u.ensembleKind==='idol').length,1);
  a.ok(b.units.find(u=>u.ensembleKind==='idol').dealt>0);
  for(const f of b.frames){
    const active=f.filter(u=>u.hp>0);
    a.equal(new Set(active.map(key)).size,active.length);
  }
  const result=x=>[x.winner,x.ticks,x.units.map(u=>[u.hp,u.dealt,u.taken,u.castCount])];
  a.deepEqual(result(b),result(fast));
});
test('full or crowded boards never spawn across sides or take another summon’s reserved spot',()=>{
  const rows=rock();
  for(let p=0;p<28;p++)if(!rows.some(r=>key(r)===p))rows.push(row('TrainingDummy',p%7,p/7|0));
  a.equal(O.list(run(rows,{preview:true})).length,0);
  const cells=[{c:0,r:0},{c:0,r:1},{c:1,r:1}];
  a.equal(O.choose(cells,0,{idol:cells[0],cloneCells:[cells[1]]},'voidCells',0),cells[2]);
  const real=run([...rock(),row('TrainingDummy',2,3,1,['虛空之門'])],{preview:true,teams:[{idol:{c:2,r:2}},{}]});
  a.deepEqual(xy(O.list(real).find(p=>p.key==='idol')),[2,2]);
});
test('summon placement swaps with allies and summons, rejects cross-side drops, and preserves actor order',()=>{
  const rows=mixed(),summons=O.list(run(rows,{...opts,preview:true})),p=summons.find(s=>s.key==='idol');
  const before=JSON.stringify([rows,opts,summons]),drag=to=>O.relocate(rows,opts.teams,summons,p.i,to);
  a.ok(drag({r:7,c:6}).error);a.ok(drag(null).error);a.ok(drag(p).cancel);
  const a1=drag(rows[0]);
  a.deepEqual(a1.rows.map(r=>r.en),rows.map(r=>r.en));
  a.deepEqual(xy(a1.rows[0]),xy(p));a.deepEqual(xy(a1.teams[0].idol),xy(rows[0]));
  const swapped=drag(clones[1]);
  a.deepEqual(swapped.teams[0].cloneCells,[clones[0],idol]);a.deepEqual(swapped.teams[0].idol,clones[1]);
  a.equal(JSON.stringify([rows,opts,summons]),before);
});
test('position codes and JSON round-trip summon cells and the local dummy with verified equipment',()=>{
  const rows=mixed();
  for(const repr of [P.json(rows,[],opts.teams),P.encode(rows,[],opts.teams)]){
    const data=P.parse(repr);
    a.deepEqual(data.teams,opts.teams);a.deepEqual(data.rows,rows);
    a.deepEqual(Draft.merge([],Draft.draft(data.rows),'both'),rows);
  }
  for(const clause of ['idol=A5','idol=A1:cloneCells=A1+B1','cloneCells=A1+B1+C1',
    'voidCells=B3+B3','idol=B4','idol=A1:voidCells=A1','voidCells=A5','idol=H1'])
    a.throws(()=>P.parse('TFT19:B4:Olaf:1;@0:'+clause),/第 /);
  for(const obj of [{idol:{r:1,c:2,other:'x'}},{cloneCells:'C5'},{voidCells:Array(29).fill(null)}])
    a.throws(()=>P.parse(JSON.stringify({rows:[],teams:[obj,{}]})),/第 /);
  for(const alias of ['dummy','假人','Target Dummy',...lang.languages.map(l=>lang.translate('訓練假人',l))]){
    a.equal(P.parse('C2 '+alias+' 2').rows[0].en,'TrainingDummy',alias);
  }
});
test('dummy is movable in the editor, uses no seats or three-star progress, and never walks, swings or casts',()=>{
  const input=Bench.add([],[],{en:'TrainingDummy',star:3},1,{c:1,r:0});
  const d=input.rows[0];
  a.equal(d.team,0);a.equal(d.hp,2106);
  a.equal(Progress.seats([d]),0);
  a.equal(Progress.seraphineForm({},[d]),1);
  a.equal(L.pool.TrainingDummy,undefined);
  a.equal(Bench.remove([d],[],0).rows.length,0);
  for(const star of [1,2,3]){
    const b=run([row('TrainingDummy',1,1,star),row('Jinx',0,7)]);
    const u=b.units[0];
    a.equal(u.max,[650,1170,2106][star-1]);a.equal(u.armor,30);a.equal(u.mr,30);
    a.ok(u.taken>0);
    a.ok(b.frames.every(f=>f[0].c===1&&f[0].r===1&&f[0].target===-1&&f[0].attackSpeed===0));
    a.equal(u.steps+u.dealt+u.castCount,0);
  }
  for(const name of Object.keys(require('./equipment').catalog)){
    const d=run([row('TrainingDummy',3,0,2,[name]),row('Lucian',3,4,2)],{record:false}).units[0];
    a.ok(Number.isFinite(d.hp+d.max+d.taken+d.dealt+d.speedFactor),name);
    a.equal(d.steps+d.autos+d.castCount,0,name);
  }
});
test('dropping onto a champion preserves an adjacent summon whenever there is a free alternative',()=>{
  const original=row('Varus',3,0);
  const blocked=[{c:2,r:0},{c:4,r:0},{c:2,r:1},{c:3,r:1}];
  const moved=Bench.add([original],[],{en:'Jhin'},0,original,blocked);
  a.ok(!blocked.map(key).includes(key(moved.rows[0])));
  a.equal(key(moved.rows[1]),key(original));
});
test('position search never assigns a champion to a reserved opening summon cell',()=>{
  const rows=rock().concat(row('Jhin',4,5)),reserved=key(idol);
  for(const depth of ['quick','deep']){
    let checked=0;
    Search.optimize(rows,{team:0,depth,teams:[{idol},{}]},candidate=>{
      a.ok(!candidate.some(u=>key(u)===reserved));checked++;
      return {winner:0,units:[{team:0,hp:10,max:100},{team:1,hp:20,max:100}]};
    });
    a.ok(checked>20);
  }
});
