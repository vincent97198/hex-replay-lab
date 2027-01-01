'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const Draft=require('./position-draft'),L=require('./loadout'),Code=require('./position-code');
const {draft,merge,covers}=Draft;
function unit(en='Jhin',c=0,r=0,star=1,items=[]){
  return L.row({en,c,r,star,team:Number(r>=4),items});
}
const original=()=>[unit('Evelynn',2,5,3),unit('Jhin',3,0,2,['無盡之刃']),
  unit('Qiyana',3,5,3),unit('Gragas',3,3,1)];
const snapshot=xs=>JSON.parse(JSON.stringify(xs));
function freezeRows(xs){
  for(const x of xs){
    if(Array.isArray(x.items))Object.freeze(x.items);
    if(Array.isArray(x.issues))Object.freeze(x.issues);
    Object.freeze(x);
  }
  return Object.freeze(xs);
}
test('selected half replaces its own slots, preserves opponents and appends surplus in imported order',()=>{
  const before=freezeRows(original()),saved=snapshot(before);
  const a=unit('Bard',1,1),b=unit('Jhin',3,0,2,['巨人殺手']),c=unit('Jhin',4,0);
  const d=unit('Sona',6,7),e=unit('Neeko',0,5,3),f=unit('Thresh',2,4);
  const roster=[a,d,b,e,c,f],incoming=freezeRows(draft(roster));
  const copy=snapshot(incoming);
  for(const [scope,expect] of [
    ['0',[before[0],a,before[2],b,c]],
    ['1',[d,before[1],e,before[3],f]],
    ['both',roster]
  ]){
    const result=merge(before,incoming,scope);
    assert.deepEqual(result,expect);
    assert.notEqual(result,before);
    assert.equal(result.filter(p=>covers(scope,p)).length,scope==='both'?6:3);
  }
  assert.deepEqual(before,saved);assert.deepEqual(incoming,copy);
});
test('shorter and single-team imports retain the unselected half, including its equipment',()=>{
  const before=original(),upper=unit('Smeech',3,0),lower=unit('Kayn',3,5);
  assert.deepEqual(merge(before,draft([upper]),'0'),[before[0],upper,before[2]]);
  assert.deepEqual(merge(before,draft([lower]),'1'),[lower,before[1],before[3]]);
  assert.deepEqual(merge([],draft([upper]),'0'),[upper]);
  assert.deepEqual(merge([upper],draft([lower]),'1'),[upper,lower]);
  assert.deepEqual(merge(before,draft([lower]),'both'),[lower]);
  const unresolved={en:null,r:6,c:4,star:1,items:[],issues:['請選英雄']};
  assert.deepEqual(merge(before,draft([upper,unresolved]),'0'),[before[0],upper,before[2]]);
  assert.throws(()=>merge(before,draft([upper,unresolved]),'both'),/角色|辨識/);
});
test('same names are legal, occupied old positions may be reused, duplicate incoming cells are not legal',()=>{
  const before=original();
  const same=[unit('Jhin',3,0),unit('Jhin',4,0,2),unit('Jhin',4,4)];
  assert.deepEqual(merge(before,draft(same),'both'),same);
  const collision=draft([...same,unit('Ashe',4,0)]);
  assert.throws(()=>merge(before,collision,'both'),/同一格|重複/);
  assert.throws(()=>merge(before,collision,'0'),/同一格|重複/);
  assert.deepEqual(merge(before,collision,'1'),[same[2],before[1],before[3]]);
});
test('empty or invalid selection never deletes the existing board, including after deleting the final preview tile',()=>{
  const before=original(),copy=snapshot(before),preview=draft([unit()]);
  for(const scope of ['all','top','bottom','',null,undefined,0,1,'__proto__','both ']){
    assert.throws(()=>merge(before,preview,scope),/隊伍|選擇/);
  }
  assert.throws(()=>merge(before,preview,'1'),/棋子|隊伍/);
  preview.pop();
  for(const scope of ['0','1','both'])assert.throws(()=>merge(before,preview,scope),/棋子|隊伍/);
  assert.deepEqual(before,copy);
});
test('recognition uncertainty is local to the draft; correction revalidates the selected champion and items',()=>{
  const raw=freezeRows([{r:4,c:6,en:null,star:3,items:['K/DA徽章','辨識不清'],
    issues:['無法確認英雄，請手動選擇','星級不清，請核對','星級不清，請核對']}]);
  const saved=snapshot(raw),preview=draft(raw),p=preview[0];
  assert.equal(p.en,null);assert.equal(p.team,1);assert.equal(p.star,3);
  assert.deepEqual(p.items,['K/DA徽章']);
  assert.equal(p.issues.filter(s=>s==='星級不清，請核對').length,1);
  assert.ok(p.issues.some(s=>s.includes('辨識不清')));
  assert.throws(()=>merge([],preview,'both'),/角色|辨識/);
  p.en='Evelynn';p.issues=[];
  assert.throws(()=>merge([],preview,'both'),/羈絆/);
  p.items=['納什之牙','正義手套'];
  const imported=merge([],preview,'both');
  assert.deepEqual(imported,[unit('Evelynn',6,4,3,p.items)]);
  p.items.pop();assert.equal(imported[0].items.length,2);
  assert.deepEqual(raw,saved);
});
test('preview identifies invalid items and duplicate uniques without losing valid repeats',()=>{
  const bad=['無此裝備','K/DA徽章','K/DA徽章','石像鬼磐核','石像鬼磐核','巨人殺手'];
  const [p]=draft([{...unit(),items:bad}]);
  assert.deepEqual(p.items,['K/DA徽章','石像鬼磐核','石像鬼磐核']);
  assert.ok(p.issues.length>=3);
  const [native]=draft([{...unit('Evelynn'),items:['K/DA徽章']}]);
  assert.equal(native.items.length,0);
  assert.ok(native.issues.some(s=>s.includes('羈絆')));
});
test('all high-cost profiles are clamped visibly in the preview; illicit star edits are independently rejected',()=>{
  for(const hero of Object.values(L.pool)){
    const [p]=draft([{en:hero.en,r:2,c:1,star:3,items:[]}]);
    const high=hero.cost>=4;
    assert.equal(p.star,high?2:3,hero.en);
    assert.equal(p.issues.some(s=>s.includes('星')),high,hero.en);
    if(high)assert.throws(()=>merge([],[{...p,star:3}],'both'),/星/);
    assert.equal(merge([],[{...p,issues:[]}],'both')[0].star,p.star);
  }
  const [p]=draft([{...unit('Vladimir'),star:0}]);
  assert.equal(p.star,1);assert.ok(p.issues.length);
});
test('commit rejects malformed coordinates, invalid names, prototype keys, invalid stars and forged gear',()=>{
  const before=original(),saved=snapshot(before),[valid]=draft([unit()]);
  const invalid=[{team:1},{team:'0'},{team:false},{r:-1},{r:8,team:1},{r:1.1},
    {c:7},{c:-1},{c:'0'},{c:NaN},{r:Infinity},{star:0},{star:NaN},{star:'2'},{star:1.1},
    {en:null},{en:'toString'},{en:'__proto__'},{en:'constructor'},{en:'<unknown>'},
    {items:'無盡之刃'},{items:null},{items:['constructor']},{items:['__proto__']},
    {items:['unknown']},{items:['K/DA徽章','K/DA徽章']},{items:Array(4).fill('無盡之刃')}];
  for(const change of invalid){
    assert.throws(()=>merge(before,[{...valid,...change}],'both'),Error,JSON.stringify(change));
  }
  assert.deepEqual(before,saved);
});
test('object keys cannot be fabricated through array-to-string coercion; bias must be a boolean',()=>{
  const [p]=draft([unit('KSante',3,2)]);
  for(const change of [{en:['Jhin']},{items:[['無盡之刃']]},{bias:'false'},{bias:1}]){
    assert.throws(()=>merge([],[{...p,...change}],'both'),Error,JSON.stringify(change));
  }
  const [subject]=draft([{...p,en:['Jhin']}]);
  assert.equal(subject.en,null);assert.deepEqual(subject.items,[]);
  assert.ok(subject.issues.length);
});
test('preview rejects malformed records, nested equipment, non-string diagnostics and forged boolean settings',()=>{
  const base=unit('KSante',3,2);
  for(const payload of [null,'A1 Jhin',{},[null],[[]],[123]])assert.throws(()=>draft(payload),/格式/);
  for(const change of [{items:[['無盡之刃']]},{items:'巨人殺手'},{items:[{}]},
    {issues:'unclear'},{issues:[{}]},{bias:'false'},{bias:1},{bias:null}]){
    assert.throws(()=>draft([{...base,...change}]),/格式/,JSON.stringify(change));
  }
});
test('recognition and editable previews cannot inject actor stats, arbitrary html, identifiers or combat state',()=>{
  const clean=unit('KSante',3,6,2,['石像鬼磐核']);
  clean.bias=true;
  const spoof={id:'jhin',name:'<img src=x>',maxMana:0,hp:1e20,ad:1e20,live:false,
    nativeTags:['Classical'],gear:{},ability:{},model:'defender',cost:99,range:99,extra:'<script>'};
  const [p]=draft([{...clean,...spoof,team:0}]);
  assert.equal(p.team,1);assert.equal(p.bias,true);
  assert.ok(Object.keys(spoof).every(k=>!Object.hasOwn(p,k)));
  const result=merge([],[{...p,...spoof}],'both');
  assert.deepEqual(result,[clean]);
  assert.equal(result[0].id,'ksante2');
});
test('position-code to preview to commit preserves the source interleaving and every seeded combat event',()=>{
  const before=original(),encoded=Code.encode(before);
  const rows=merge([],draft(Code.parse(encoded).rows),'both');
  assert.deepEqual(rows,before);
  const run=require('./fight'),ref=require('./traces.json');
  const simulate=xs=>run(xs,ref,{seed:154,critSeed:51}).events;
  const events=simulate(before);
  assert.ok(events.some(e=>e.type==='hit'));
  assert.deepEqual(simulate(rows),events);
});
