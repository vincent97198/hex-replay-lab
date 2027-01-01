'use strict';
const test=require('node:test'),a=require('node:assert/strict');
const riot=require('./riot-data'),snapshot=require('./riot/catalog.json');
const local=require('./champs.json'),legacy=require('./locale-data.cjs')();
const L=require('./loadout'),E=require('./equipment').catalog;
test('Riot data maps every supported entry once without introducing unsupported items',()=>{
  const rows=riot.labels();
  a.equal(rows.length,94+143+49);
  a.equal(new Set(rows.map(r=>r.id)).size,rows.length);
  for(const r of rows){
    a.equal(riot.byId(r.id),riot.get(r.group,r.key));
    a.equal(r.names.length,5);
    if(r.url)a.match(r.url,/^https:\/\/ddragon\.leagueoflegends\.com\/cdn\/\d+\.\d+\.\d+\/img\/tft-(champion|item|trait)\/[\w-]+\.png$/);
    if(r.group==='item')a.equal(E[r.legacy].riotId,r.id);
    if(r.group==='trait')a.equal(riot.traits[r.key].riotId,r.id);
    if(r.group==='champion'){
      a.equal(L.pool[r.key].riotId,r.id);
      a.deepEqual(L.pool[r.key].traitIds,local[r.key].nativeTags.map(k=>riot.traits[k].riotId));
    }
  }
  if(riot.cdnVersion==='16.24.1'){
    a.equal(rows.filter(r=>r.source==='riot').length,283);
    a.equal(rows.filter(r=>r.bundled).length,134);
    a.deepEqual(rows.filter(r=>!r.url).map(r=>r.key).sort(),['badgeHyperpop','badgeManager']);
    a.equal(riot.get('item','badgeProdigy').source,'placeholder');
    a.equal(riot.get('item','badgeProdigy').id,'DA_Prodigy19_Emblem');
  }
  const row=L.row({en:'Jhin',team:0,c:1,r:1,star:2,items:['無盡之刃','光明無盡之刃']});
  a.deepEqual(row.itemIds,['DA_InfinityEdge','DA_InfinityEdgeRadiant']);
  a.deepEqual(L.replace([row],0,{items:[]})[0].itemIds,[]);
});
test('Display metadata cannot overwrite local simulation constants, profiles or abilities',()=>{
  const copy=structuredClone(snapshot);
  const target=copy.champion.DA_19_Ahri;
  Object.assign(target,{cost:7,tier:5,life:[0,0],ability:'ignore',nativeTags:[],en:'Other'});
  target.names.fill('Test');
  const modified=riot.assemble(copy);
  a.deepEqual(modified.pool.Ahri,{...riot.pool.Ahri,shopCost:7,tier:5});
  a.equal(modified.pool.Ahri.cost,local.Ahri.cost);
  a.equal(modified.get('champion','Ahri').names[0],'Test');
  a.notEqual(riot.get('champion','Ahri').names[0],'Test');
  a.equal(riot.pool.Rakan.shopCost,7);
  a.equal(riot.pool.Rakan.tier,5);
  a.equal(riot.pool.Rakan.cost,local.Rakan.cost);
  target.image.icon='../external.png';
  a.throws(()=>riot.assemble(copy),/Unsafe/);
  target.image.icon='Test.png';target.names[0]='</script>';
  a.throws(()=>riot.assemble(copy),/Invalid label/);
});
test('Missing rows, ambiguous placeholders and missing translations preserve local identities',()=>{
  const copy=structuredClone(snapshot);
  delete copy.champion.DA_AkaliKDA19;
  delete copy.item.DA_InfinityEdge;
  copy.item.TFT_Emblem_CHANGEME={names:['未知','Another Emblem']};
  copy.trait.DA_Encore19.names[2]=null;
  copy.trait.DA_Encore19.image.full='';
  const merged=riot.assemble(copy);
  for(const [group,key] of [['champion','AkaliKDA'],['item','infinity'],['item','badgeProdigy']]){
    const r=merged.get(group,key);
    a.equal(r.id,riot.get(group,key).id);
    a.equal(r.source,'local');a.equal(r.url,null);
    a.deepEqual(r.names,[r.legacy,...legacy[r.legacy]]);
  }
  const encore=merged.get('trait','Encore');
  a.equal(encore.names[2],legacy[encore.legacy][1]);
  a.equal(encore.url,null);
});
