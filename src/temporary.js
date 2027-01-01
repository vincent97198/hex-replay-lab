// Combat-only, seeded item grants. Eligibility is evaluated independently
// per team. Temporary items are copied onto this battle's units only.
(function(root){
'use strict';
const Equipment=typeof module==='object'?require('./equipment'):root.Equipment;
const pools=typeof module==='object'?require('./recommended.json'):RECOMMENDED;
const PRAYER='祈願卷軸',FLUTE='排笛',PERIOD=150;
const catalog=Equipment.catalog,glove=name=>catalog[name]?.key==='thief';
const radiant=Object.keys(catalog).filter(n=>catalog[n].category==='光明'&&!glove(n));
const normal=radiant.map(n=>n.slice(2)).filter(n=>catalog[n]&&!glove(n));
const legal=u=>u&&u.hp>0&&!u.summoned&&u.items.length<3&&!u.items.some(glove);
const choices=u=>(pools[u.en]||[]).filter(name=>!u.items.some(n=>catalog[n].key===catalog[name].key));
const pick=(ctx,values,id,salt)=>values[Math.floor(ctx.uniform(ctx.seed,id,salt)*values.length)];
function rollGloves(ctx,u){
  const source=u.items.find(glove);
  if(!source||u.items.length!==1)return;
  // No stage-specific pair table is available. Sample two distinct
  // completed items without replacement, excluding the gloves themselves.
  const pool=catalog[source].category==='光明'?radiant:normal;
  const first=pick(ctx,pool,u.i,0x719000);
  const second=pick(ctx,pool.filter(name=>name!==first),u.i,0x719001);
  u.items=[source,first,second];
  u.tempItems=[first,second].map(name=>({name,source,t:0}));
  for(const item of [first,second])ctx.evt('gear',u,u,{why:source+' · 暫時裝備 '+item,source,item});
}
function receive(ctx,u,source,salt){
  if(!legal(u))return false;
  const names=choices(u);
  if(!names.length)return false;
  const name=pick(ctx,names,u.i,salt),t=ctx.t;
  // At frame zero the normal init pass applies the complete loadout,
  // including starting mana, K/DA shields, and one-off multipliers.
  if(t===0)u.items=[...u.items,name];
  else if(!Equipment.grant(u,name,t))return false;
  u.tempItems=[...(u.tempItems||[]),{name,source,t}];
  ctx.evt('gear',u,u,{why:source+' · 暫時裝備 '+name,source,item:name});
  ctx.reward?.(u,'item',1,source+' · 本場裝備 '+name);
  return true;
}
function flute(ctx,b){
  // The instrument's own trigger can select any allied champion. The
  // separate Beach Pop adjacency bonuses remain in ensembles.js.
  const candidates=b.roster.filter(legal).sort((a,b)=>a.i-b.i);
  if(!candidates.length)return;
  const beat=ctx.t/PERIOD;
  const target=pick(ctx,candidates,b.roster[0].team,0x716000+beat);
  receive(ctx,target,FLUTE,0x717000+beat);
}
function start(ctx){
  const bands=[];
  for(const u of ctx.units)if(!u.summoned&&u.items?.some(glove))rollGloves(ctx,u);
  for(const k of [0,1]){
    const b=ctx.units.find(u=>u.team===k)?.band;
    if(!b)continue;
    if(b.scroll&&b.s.scroll==='prayer'){
      if(!receive(ctx,b.scroll,PRAYER,0x718000))
        ctx.evt('gear',b.scroll,b.scroll,{why:PRAYER+' · 已滿裝，本場不替換原裝備'});
    }
    if(b.instruments.some(p=>p.type==='panflute')){
      bands.push(b);flute(ctx,b);
    }
  }
  return bands;
}
function tick(ctx,bands){
  if(ctx.t>0&&ctx.t%PERIOD===0)for(const b of bands)flute(ctx,b);
}
const api={start,tick};
if(typeof module==='object'&&module.exports)module.exports=api;else root.Temporary=api;
})(globalThis);
