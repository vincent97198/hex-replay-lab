// Supplement to equipment.js for six S19 items omitted by the DPS export.
// Effects: AlphaJCC/data/tft_official/equip.json, Tencent 16.24 (2026.S19).
// Flat stats: https://lum.gg/tft/items/set19/{warmogs-armor,dragons-claw,
// bramble-vest,protectors-vow,steadfast-heart,evenshroud}. Warmog +550 also
// agrees with TFT Flow and TFT Flex, while OP.GG displays +500.
// Riot 19.2 overrides the older Dragon's Claw tooltip: 6% -> 9%.
// https://teamfighttactics.leagueoflegends.com/en-us/news/game-updates/teamfight-tactics-patch-19-2/
(function(root){
'use strict';
const T=30;
const Radiant=typeof module==='object'?require('./radiant'):root.Radiant;
function register(add){
  add('好戰者鎧甲','warmog','坦克','',{hp:550},
    '額外增加 18% 最大生命。固定生命採 550，部分資料庫列為 500。');
  add('龍之爪','dragon','坦克','',{mr:60},
    '額外增加 9% 最大生命，每 2 秒回復 2.5% 最大生命。');
  add('刺藤胸甲','bramble','坦克','',{armor:50},
    '額外增加 6% 最大生命。普攻減傷 5%，受到普攻時對相鄰敵人造成 100 魔法傷害，冷卻 2 秒。');
  add('保衛者之誓','vow','坦克','',{armor:25,mr:25,manaRegen:1},
    '開戰獲得 20 魔力。首次降至 40% 生命時獲得 15 魔力及 20% 最大生命護盾。');
  add('堅定之心','steadfast','坦克','',{hp:300,armor:20,critChance:.20},
    '生命高於 50% 時減傷 15%，其餘時間減傷 5%。');
  add('均等法衣','even','坦克','',{mr:20,hp:250},
    '兩格內敵人物防降低 30%，不與其他降物防效果疊加。開戰前 15 秒增加 15 物防與魔防。');
}
const usesMana=u=>u.maxMana>0&&!/_(Time|Ammo|Rage|Manaless)$/.test(u.role||'');
const hpRatio=g=>Radiant.sum(g,'sunfire',.08)+Radiant.sum(g,'warmog',.18)+
  Radiant.sum(g,'dragon',.09,.28)+Radiant.sum(g,'bramble',.06);
function init(u){
  const g=u.gear;
  // Apply one additive ratio after every slot has supplied its flat HP.
  g.hpBase=u.max;
  const ratio=g.hpRatio=hpRatio(g);
  if(ratio)u.max*=1+ratio;
  if(g.vow&&usesMana(u))u.mana+=Radiant.sum(g,'vow',20);
  if(g.even){
    g.evenBonus=15*Radiant.base(g,'even');
    g.evenRadiant=50*Radiant.count(g,'even');
    u.armor+=g.evenBonus+g.evenRadiant;u.mr+=g.evenBonus+g.evenRadiant;
  }
}
// Reprice only the equipment part of maximum HP. Combat gains (e.g. a
// transformation) are already included in u.max and must not be replayed.
function addDuring(u,spec,t){
  const g=u.gear,ratio=hpRatio(g),base=g.hpBase+(spec.stats.hp||0);
  const extra=base*(1+ratio)-g.hpBase*(1+g.hpRatio);
  if(extra>0){
    const delta=extra*(u.traitHpFactor??1);
    u.max+=delta;u.hp+=delta;
    if(!u.boosted&&u.frontGainFactor)u.frontGain+=extra*u.frontGainFactor;
    g.hpBase=base;g.hpRatio=ratio;
  }
  // Vow and Blue grant mana at combat start only. Evenshroud's deadline
  // is relative to combat start. Healing timers start on receipt.
  const enhanced=spec.category==='光明';
  if(spec.key==='even'&&t<(enhanced?20:15)*T){
    const key=enhanced?'evenRadiant':'evenBonus',bonus=enhanced?50:15;
    g[key]=(g[key]||0)+bonus;
    u.armor+=bonus;u.mr+=bonus;
  }
}
function sundered(ctx,v){
  return !!ctx.alive?.some(p=>p.team!==v.team&&p.hp>0&&p.gear?.even&&
    ctx.D(p,v)<=(Radiant.count(p.gear,'even')?3:2));
}
function tick(ctx,u){
  const g=u.gear,t=ctx.t;
  if(g.evenBonus&&t>=15*T){
    u.armor-=g.evenBonus;u.mr-=g.evenBonus;g.evenBonus=0;
  }
  if(g.evenRadiant&&t>=20*T){
    u.armor-=g.evenRadiant;u.mr-=g.evenRadiant;g.evenRadiant=0;
  }
  if(u.hp<=0)return;
  const age=t-(g.acquired?.dragon||0);
  if(g.dragon&&age>0&&age%(2*T)===0)ctx.hp(u,u.max*Radiant.sum(g,'dragon',.025));
  // Do not append damage to a partially resolved simultaneous packet.
  // Targets are sampled at contact and retaliation lands the following tick.
  if(g.retaliate && t>=g.retaliate.at){
    const {targets}=g.retaliate;
    g.retaliate=null;
    for(const v of targets)if(v.hp>0&&!(v.gearHiddenUntil>t))
      ctx.hit(u,v,Radiant.sum(g,'bramble',100),'magic','item');
  }
}
function reduce(ctx,v,n,dtype,kind){
  if(dtype==='true')return n;
  const g=v.gear;
  if(g.steadfast){
    const high=v.hp>.5*v.max;
    n*=(high?.85:.95)**Radiant.base(g,'steadfast')*(high?.70:.90)**Radiant.count(g,'steadfast');
  }
  if(g.bramble&&kind==='attack')n*=.95**Radiant.base(g,'bramble')*.90**Radiant.count(g,'bramble');
  return n;
}
function onDamage(ctx,u,v,value,dtype,kind){
  const g=v.gear;
  if(!g.bramble||kind!=='attack'||value<=0||v.hp<=0||g.brambleReady>ctx.t)return;
  const targets=(ctx.alive||[]).filter(p=>p.team!==v.team&&p.hp>0&&
    !(p.gearHiddenUntil>ctx.t)&&ctx.D(p,v)===1);
  if(!targets.length)return;
  g.brambleReady=ctx.t+2*T;
  g.retaliate={at:ctx.t+1,targets};
}
function afterDamage(ctx,u){
  const g=u.gear;
  if(!g.vow||g.vowUsed||u.hp<=0||u.hp>.4*u.max+1e-8)return;
  g.vowUsed=true;
  if(usesMana(u))u.mana+=Radiant.sum(g,'vow',15);
  // No timed expiration in the published tooltip. Keep the shield until
  // consumed, using the host's independently keyed shield layers.
  ctx.guard(u,u.max*Radiant.sum(g,'vow',.2,.5),Infinity,'vow');
  ctx.evt?.('gear',u,u,{why:'保衛者之誓 · 生命降至 40% 時獲得護盾'});
}
const TankItems={register,init,addDuring,tick,sundered,reduce,onDamage,afterDamage};
if(typeof module==='object'&&module.exports)module.exports=TankItems;
else root.TankItems=TankItems;
})(globalThis);
