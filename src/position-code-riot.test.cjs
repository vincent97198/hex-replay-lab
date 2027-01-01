'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const P=require('./position-code'),L=require('./loadout'),E=require('./equipment');
const R=require('./riot-data'),legacy=require('./locale-data.cjs')();
const heroIds=R.labels().filter(x=>x.group==='champion');
const itemIds=R.labels().filter(x=>x.group==='item');
function row(en,c=0,r=0,items=[],star=1){
  return L.row({en,c,r,team:Number(r>=4),items,star});
}
function one(source){return P.parse(source).rows[0]}
function boardJson(unit){return JSON.stringify([{cell:'F8',...unit}])}
test('Riot board export accepts old codes and preserves roster order, variants, item slots and custom team options',()=>{
 const roster=[row('Evelynn',3,4,[],3),row('Jhin',0,0,['無盡之刃','巨人殺手'],2),
   row('Ahri',6,7),row('SeraphineIndie',0,2)];
 const teams=[{spotlight:{r:1,c:5},rising:7},{seraphineForm:2}];
 const compact='TFT19:D5:DA_Evelynn19:3;A1:DA_Jhin19:2:DA_InfinityEdge+DA_GiantSlayer;G8:DA_19_Ahri:1;A3:DA_Seraphine19_Indie:1;@0:spotlight=F2:rising=7;@1:seraphineForm=2';
 const original='TFT19:D5:Evelynn:3;A1:Jhin:2:infinity+giant;G8:Ahri:1;A3:SeraphineIndie:1;@0:spotlight=F2:rising=7;@1:seraphineForm=2';
 assert.equal(P.encode(roster,[],teams),compact);
 for(const s of [compact,original,P.json(roster,[],teams),JSON.stringify({rows:roster,teams})]){
   const parsed=P.parse(s);
   assert.deepEqual(parsed.rows,roster);
   assert.deepEqual(parsed.teams,teams);
   assert.equal(P.encode(parsed.rows,parsed.bench,parsed.teams),compact);
 }
 assert.deepEqual(P.parse(P.text(roster)).rows,roster);
 assert.deepEqual(P.parse(P.encode([],[],teams)).teams,teams);
});
test('every supported champion and item accepts stable IDs, canonical and legacy names and all localized aliases',()=>{
 assert.equal(heroIds.length,Object.keys(L.pool).length);
 assert.equal(itemIds.length,Object.keys(E.catalog).length);
 for(const d of heroIds){
   const expected=row(d.key);
   for(const token of [d.id,d.key,d.legacy,...d.names,...(legacy[d.legacy]||[])]){
     assert.equal(one('A1 '+token+' 1').en,d.key,token);
   }
   assert.deepEqual(one(JSON.stringify([{cell:'A1',riotId:d.id}])),expected);
   assert.equal(P.encode([expected]),'TFT19:A1:'+d.id+':1');
   assert.equal(JSON.parse(P.json([expected])).rows[0].riotId,d.id);
 }
 for(const d of itemIds){
   const en=Object.keys(L.pool).find(en=>!L.reason(en,[d.legacy]));
   assert.ok(en,d.legacy);
   const expected=row(en,0,0,[d.legacy]);
   for(const token of [d.id,d.key,d.legacy,...d.names,...(legacy[d.legacy]||[])]){
     assert.deepEqual(one('A1 '+en+' 1 '+token).items,[d.legacy],token);
   }
   assert.deepEqual(one(JSON.stringify([{cell:'A1',en,itemIds:[d.id]}])),expected);
   assert.equal(P.encode([expected]),'TFT19:A1:'+R.get('champion',en).id+':1:'+d.id);
   assert.deepEqual(JSON.parse(P.json([expected])).rows[0].itemIds,[d.id]);
 }
});
test('Akali always needs a variant, in each script; explicit IDs resolve shared display labels',()=>{
 for(const name of ['Akali','阿卡莉','阿卡丽','アカリ','아칼리']){
   assert.throws(()=>P.parse('A1 '+name+' 2'),/TD.*K\/DA/);
   assert.throws(()=>P.parse(boardJson({name})),/TD.*K\/DA/);
   for(const [tag,en] of [['TD','Akali_TrueDamage'],['K/DA','AkaliKDA']]){
     const riotId=R.get('champion',en).id;
     for(const alias of [name+' '+tag,tag+' '+name,name+' ('+tag+')',riotId])
       assert.equal(one('B2 '+alias+' 2').en,en,alias);
     assert.equal(one(boardJson({name,riotId})).en,en);
   }
 }
 assert.throws(()=>P.parse(boardJson({en:'AkaliKDA',riotId:'DA_Akali_TrueDamage19'})),/riotId 與角色不符/);
});
test('normal and radiant aliases stay separate, and the placeholder never leaves the program as an ID',()=>{
 const q=P.parse('TFT19:B1:Lux:2:infinity+r_infinity+r_archangel');
 const ids=['DA_InfinityEdge','DA_InfinityEdgeRadiant','DA_ArchangelsStaffRadiant'];
 assert.equal(P.encode(q.rows),'TFT19:B1:DA_Lux19:2:'+ids.join('+'));
 assert.deepEqual(one('A1 Lux IE DA_InfinityEdgeRadiant').items,['無盡之刃','光明無盡之刃']);
 const token='DA_Prodigy19_Emblem';
 const holder=one('A1 Jhin 1 不世之才徽章');
 assert.equal(P.encode([holder]),'TFT19:A1:DA_Jhin19:1:'+token);
 assert.deepEqual(one('A1 Jhin 1 '+token).items,['不世之才徽章']);
 assert.throws(()=>one(boardJson({en:'Jhin',itemIds:['TFT_Emblem_CHANGEME']})),/itemIds/);
 assert.throws(()=>one('A1 Jhin 1 TFT_Emblem_CHANGEME'),/裝備/);
 assert.equal(one('A1 非愛 1').en,'Vi');assert.equal(one('A1 龍女 1').en,'Shyvana');
});
test('JSON identity fields are strict, scoped by category, and never confused with the runtime id',()=>{
 const source={riotId:'DA_Jhin19',itemIds:['DA_InfinityEdge','DA_GiantSlayer'],id:'ekko',star:2};
 const expected=row('Jhin',5,7,['無盡之刃','巨人殺手'],2);
 assert.deepEqual(one(boardJson(source)),expected);
 assert.deepEqual(one(boardJson({...source,en:'Jhin',items:['IE','GS']})),expected);
 assert.throws(()=>one(boardJson({id:'DA_Jhin19'})),/角色/);
 assert.throws(()=>one(boardJson({...source,en:'Vi'})),/riotId 與角色不符/);
 assert.throws(()=>one(boardJson({...source,name:'伊芙琳'})),/riotId 與角色不符/);
 for(const items of [[],['IE'],['GS','IE'],['IE','IE']]){
   assert.throws(()=>one(boardJson({...source,items})),/itemIds 與裝備不符/);
 }
 for(const riotId of ['Jhin','DA_Unknown19','DA_InfinityEdge','DA_Mosher19',null,['DA_Jhin19'],{}]){
   assert.throws(()=>one(boardJson({...source,riotId})),/riotId/);
 }
 for(const bad of ['IE',null,{},[null],['infinity'],[['DA_GiantSlayer']],['DA_Jhin19'],Array(4).fill('DA_InfinityEdge')]){
   assert.throws(()=>one(boardJson({...source,itemIds:bad})),/itemIds/);
 }
 const raw='[\n {"cell":"A1","en":"Jhin"},\n {"cell":"C1","en":"Vi","riotId":"DA_Jhin19"}\n]';
 assert.throws(()=>P.parse(raw),/第 3 行.*riotId/);
});
test('export regenerates IDs from an edited row while conflicting JSON imports are rejected',()=>{
 const old=row('Jhin',1,2,['巨人殺手'],2);
 const edited={...old,en:'Lux',items:['正義手套'],riotId:'DA_Jhin19',itemIds:['DA_GiantSlayer']};
 const before=JSON.stringify(edited);
 const expected=row('Lux',1,2,['正義手套'],2);
 assert.equal(P.encode([edited]),'TFT19:B3:DA_Lux19:2:DA_HandOfJustice');
 for(const s of [P.text([edited]),P.json([edited])])assert.deepEqual(one(s),expected);
 assert.equal(JSON.stringify(edited),before);
 assert.throws(()=>one(JSON.stringify([edited])),/riotId 與角色不符/);
 const bench={...row('KSante',4,4),oldIndex:4,bias:true};
 for(const s of [P.json([expected],[bench]),P.encode([expected],[bench])]){
   const b=P.parse(s);assert.deepEqual(b.bench,[bench]);assert.deepEqual(b.rows,[expected]);
   assert.equal(b.bench[0].id,'ksante2');
 }
});
test('browser decoding works with the directory or a minimal legacy embed',()=>{
 const src=fs.readFileSync(require.resolve('./position-code'),'utf8');
 const upgraded={Equipment:E,Loadout:L,RiotData:R};
 vm.runInNewContext(src,upgraded);
 const old='TFT19:A1:Jhin:2:infinity+giant',now=P.encode([one(old)]);
 assert.equal(upgraded.PositionCode.encode([one(old)]),now);
 assert.equal(upgraded.PositionCode.parse(now).rows[0].en,'Jhin');
 const legacyOnly={Equipment:E,Loadout:L};
 vm.runInNewContext(src,legacyOnly);
 assert.equal(legacyOnly.PositionCode.parse(old).rows[0].en,'Jhin');
 const stale={en:'Jhin',r:0,c:0,items:['巨人殺手'],star:1,team:0};
 assert.equal(legacyOnly.PositionCode.parse('A1 燼 1 GS').rows[0].items[0],stale.items[0]);
});
