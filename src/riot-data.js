// Runtime directory for the UI and interchange layer. The simulation worker
// receives only stable IDs plus the explicit shop/tier fields in CHAMPS.
// Display names never select combat behavior.
(function(root){
'use strict';
const node=typeof module==='object';
function directory(snapshot){
  const rows=snapshot.rows,byId=new Map(),byKey=new Map();
  for(const row of rows){
    if(byId.has(row.id)||byKey.has(row.group+':'+row.key))throw Error('Duplicate Riot ID '+row.id);
    byId.set(row.id,row);
    byKey.set(row.group+':'+row.key,row);
    Object.freeze(row.names);Object.freeze(row);
  }
  Object.freeze(rows);
  return Object.freeze({
    cdnVersion:snapshot.cdnVersion,version:snapshot.version,
    labels:()=>rows,byId:id=>byId.get(id),get:(group,key)=>byKey.get(group+':'+key)
  });
}
if(!node){
  root.RiotData=directory(RIOT_DIRECTORY);
  return;
}
const ids=require('./riot/ids.json'),official=require('./riot/catalog.json');
const champions=require('./champs.json'),traits=require('./traits-ui.json');
const cached=require('./riot/bundled.json');
const legacyTerms=require('./locale-data.cjs')();
const locales=['zh_TW','en_US','zh_CN','ja_JP','ko_KR'];
function icon(group,image,cdn){
  const file=group==='champion'?image?.icon:image?.full;
  if(!file)return null;
  if(image.group!=='tft-'+group||!/^[a-zA-Z0-9_-]+\.png$/.test(file))throw Error('Unsafe image path for '+group);
  return 'https://ddragon.leagueoflegends.com/cdn/'+cdn+'/img/'+image.group+'/'+file;
}
function assemble(catalog){
  if(!/^\d+\.\d+\.\d+$/.test(catalog.cdnVersion)||catalog.locales.join()!==locales.join())
    throw Error('Invalid Data Dragon release or locale order');
  const rows=[],pool={},info={};
  const itemKey=spec=>(spec.category==='光明'?'r_':'')+spec.key;
  function join(group,key,legacy){
    const id=ids[group][key];
    if(!id||!/^DA_[A-Za-z0-9_]+$/.test(id))throw Error('Missing Riot ID '+group+':'+key);
    let row=catalog[group][id],source=row?'riot':'local';
    // 16.24.1 has no canonical Prodigy emblem entry. Only the verified
    // bilingual placeholder is usable for labels/art, never as a storage ID.
    if(!row&&id==='DA_Prodigy19_Emblem'){
      const p=catalog.item.TFT_Emblem_CHANGEME;
      if(p?.names?.[0]==='不世之才徽章'&&p.names[1]==='Prodigy Emblem'){
        row=p;source='placeholder';
      }
    }
    const old=[legacy,...(legacyTerms[legacy]||[])];
    const names=locales.map((_,i)=>{
      const provided=row?.names?.[i];
      const name=provided||old[i]||legacy;
      if(typeof name!=='string'||!name.trim()||name.length>160||/[<>\x00-\x1f]/.test(name))throw Error('Invalid label '+id);
      // These two have the same official name in all five languages.
      if(provided&&group==='champion'&&key==='Akali_TrueDamage')return name+' TD';
      if(provided&&group==='champion'&&key==='AkaliKDA')return name+' K/DA';
      return name;
    });
    const url=icon(group,row?.image,catalog.cdnVersion);
    const bundled=!!url&&cached.cdnVersion===catalog.cdnVersion&&cached.icons[id]===url.split('/').pop();
    rows.push({id,key,group,legacy,names,source,url,bundled});
    return {id,row};
  }
  for(const [key,u] of Object.entries(champions)){
    const {id,row}=join('champion',key,u.name);
    // Cost remains the engine's legacy value for deterministic tiebreaks.
    // Never spread external metadata over abilities or per-star stats.
    const tier=row?.tier??u.cost,shopCost=row?.cost??u.shopCost??u.cost;
    if(![tier,shopCost].every(n=>Number.isInteger(n)&&n>0&&n<=99))throw Error('Invalid rank '+id);
    const traitIds=u.nativeTags.map(k=>ids.trait[k]);
    if(traitIds.some(id=>!id))throw Error('Unknown native trait on '+id);
    pool[key]={...u,riotId:id,tier,shopCost,traitIds};
  }
  for(const [key,t] of Object.entries(traits)){
    const {id}=join('trait',key,t.name);
    info[key]={...t,riotId:id};
  }
  for(const [legacy,spec] of Object.entries(require('./equipment').catalog)){
    join('item',itemKey(spec),legacy);
  }
  for(const group of ['champion','item','trait']){
    if(rows.filter(r=>r.group===group).length!==Object.keys(ids[group]).length)
      throw Error('Incomplete ID mapping for '+group);
  }
  const snapshot={cdnVersion:catalog.cdnVersion,version:catalog.version,rows};
  return {...directory(snapshot),snapshot,pool,traits:info};
}
module.exports={...assemble(official),assemble,ids};
})(globalThis);
