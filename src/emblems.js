// 19.2b build 6179554. Mirror nonzero Emblem* stats from items/emblems.py
// and the build item rows. K/DA and Slayer already live in equipment.js.
(function(root){
'use strict';
const entries=[
  ['心鋼之聲徽章','Heartsteel',{adFactor:.15,ap:.15,armor:20,mr:20},'本命會額外獲得已啟動心鋼成員加成的 125%。'],
  ['奧術大師徽章','Arcanist',{ap:.25},'擊殺時獲得 10 魔力。'],
  ['ILLBEATS徽章','Illbeats',{hp:300,speedFactor:.2},'依混音分配獲得物攻、魔攻、生命或參與擊殺掉金機率。'],
  ['Ionic Spark徽章','IonicSpark',{armor:20,mr:20,speedFactor:.2},'計入樂團成員。'],
  ['搖滾徽章','Rock',{hp:250,speedFactor:.15,critChance:.2},'計入神像星級，4 人起造成傷害可治療神像。'],
  ['海灘流行樂徽章','BeachPop',{hp:250,manaRegen:2},'在樂器旁享有攻速、生命與魔力回復。'],
  ['殺五社徽章','Pentakill',{hp:250,adFactor:.15,ap:.15},'增加雙攻，達門檻後可處決低血敵人並召喚援軍。'],
  ['爵士樂徽章','Jazz',{hp:100,speedFactor:.10},'計入爵士樂成員。'],
  ['True Damage徽章','TrueDamage',{hp:150,adFactor:.10,ap:.10},'A 面享受羈絆額外真實傷害。'],
  ['迅捷先鋒徽章','Swiftstriker',{speedFactor:.20},'普攻依階段附加 12／22／33／42／50 真實傷害。'],
  ['叛徒徽章','Renegade',{critChance:.20},'暴擊時有 50% 機率增加 40% 暴擊傷害。期望值模式取平均。'],
  ['古典樂徽章','Classical',{mr:20,armor:20,speedFactor:.20},'技能命中造成 3 秒著迷。'],
  ['編舞者徽章','Choreographer',{hp:200,manaRegen:1},'前兩排提高 25% 受治療與護盾，後兩排提高 20% 攻速及 300 移速。'],
  ['經紀人徽章','Manager',{hp:250,manaRegen:2},'施法時轉贈 20% 消耗魔力給聚光燈目標。'],
  ['金曲製造機徽章','Hitmaker',{adFactor:.25},'持有者另列為金曲製造機主力。'],
  ['超流行徽章','Hyperpop',{hp:250,speedFactor:.20},'計入超流行成員，依羈絆等級增加生命與攻速。'],
  ['不世之才徽章','Prodigy',{hp:150,manaRegen:1},'每次施法每消耗 15 魔力，增加 1% 最大生命。'],
  ['保鑣徽章','Bodyguard',{armor:30,mr:30},'將總物防的 20% 轉為額外物攻，總魔防的 20% 轉為額外魔攻。','DA_Bodyguard19_Emblem'],
  ['主唱徽章','Frontman',{hp:200},'每 5 秒，下一次攻擊附帶相當於自身最大生命 12% 的魔法傷害。','DA_Frontman19_Emblem'],
  ['重裝戰士徽章','Juggernaut',{hp:250},'免疫控制。每 1000 點最大生命增加 5% 傷害增幅。','DA_Juggernaut19_Emblem']
];
const tags=Object.freeze(Object.fromEntries([['K/DA徽章','KDA'],['殺戮者徽章','Slayer'],
  ...entries.map(([name,tag])=>[name,tag])]));
function register(add){
  for(const [name,tag,stats,note,icon] of entries){
    add(name,'badge'+tag,'徽章',icon||tag+'Emblem',stats,'加入'+name.slice(0,-2)+'。'+note);
  }
}
function front(u){return u.r>=2&&u.r<=5}
function init(u){
  const g=u.gear;
  // Match items/emblems.py for expected damage. In sampled combat the hit
  // handler substitutes an independent 0% or 40% for this 20% mean.
  if(g.badgeRenegade)u.critMult+=.5*.4;
  if(g.badgeChoreographer){
    if(front(u)){
      u.incomingHealFactor=1.25;u.incomingShieldFactor=1.25;
    }else{
      u.speedFactor+=.2;u.emblemMoveSpeed=300;
    }
  }
  if(g.badgeSwiftstriker){
    const stage=Math.max(1,Math.min(6,Math.floor(u.stage||4)));
    u.emblemTrue=[0,12,12,22,33,42,50][stage];
  }
}
// Extra Set 19 emblem rows are present in the December MetaTFT item curves
// and Tencent descriptions, but absent from the 6179554 single-unit build.
function update(ctx,u){
  const g=u.gear;
  if(!g)return;
  if(g.badgeBodyguard){
    const aura=(ctx.bg?.[u.team]??!!u.synergies?.Bodyguard)?u.bgDefense||0:0;
    const armor=ctx.resist?.(u,'physical')??u.armor+aura;
    const mr=ctx.resist?.(u,'magic')??u.mr+aura;
    const ad=Math.max(0,armor)*.002,ap=Math.max(0,mr)*.002;
    // Track the unmultiplied contribution: dynamic item gains can modify the
    // AP / AD multiplier without resetting any of the existing modifiers.
    u.adFactor+=(ad-(g.guardAD||0))*(u.deathbladeFactor??1);
    u.ap+=(ap-(g.guardAP||0))*(u.apFactor??1);
    g.guardAD=ad;g.guardAP=ap;
  }
  if(g.badgeJuggernaut){
    const bonus=.05*Math.floor(u.max/1000);
    u.amp+=bonus-(g.jugAmp||0);g.jugAmp=bonus;
  }
  if(g.badgeFrontman&&ctx.t>=(g.frontNext??150)){
    g.frontReady=true;g.frontNext=(Math.floor(ctx.t/150)+1)*150;
  }
}
function extra(ctx,u,v,kind,eff,shotId){
  const g=u.gear;
  if(!g?.badgeFrontman||!g.frontReady||kind!=='attack'||!(eff>0)||!v||v.hp<=0||
    v.team===u.team||v.gearHiddenUntil>ctx.t||shotId!=null&&g.frontShot===shotId)return;
  g.frontReady=false;g.frontShot=shotId;
  ctx.hit(u,v,.12*u.max,'magic','item');
}
function unstoppable(u){return !!u.gear?.badgeJuggernaut}
const Emblems=Object.freeze({tags,register,init,front,update,extra,unstoppable});
if(typeof module==='object'&&module.exports)module.exports=Emblems;
else root.Emblems=Emblems;
})(globalThis);
