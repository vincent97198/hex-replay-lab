// S19. Flat offensive stats are from local build 6179554. The twelve
// other profiles and two missing base items use the Dec 10 MetaTFT curves.
// Effect descriptions use Tencent equip.json (Dec 23, type 3, no chest).
(function(root){
  'use strict';
  const definitions=[
    ['helm','DA_AdaptiveHelm_Radiant',{mr:40,manaRegen:6,manaFactor:.30},'坦克和鬥士增加 85 雙防，其他職業增加 35% 雙攻。'],
    ['archangel','DA_ArchangelsStaffRadiant',{ap:.60,manaRegen:2},'每 5 秒增加 40% 魔攻。'],
    ['blood','DA_BloodthirsterRadiant',{adFactor:.30,ap:.30,mr:40,vamp:.40},'首次降至半血時獲得 50% 最大生命護盾，持續 5 秒，並增加 30% 全能吸血。'],
    ['blue','DA_BlueBuffRadiant',{adFactor:.40,ap:.40,manaRegen:12},'開戰獲得 20 魔力。'],
    ['bramble','DA_BrambleVestRadiant',{armor:100},'最大生命增加 12%，普攻減傷 10%。受到普攻時對鄰敵造成 200 魔法傷害，冷卻 2 秒。'],
    ['crownGuard','DA_CrownguardRadiant',{hp:200,armor:20,ap:.10},'開戰時獲得 30% 最大生命護盾，持續 8 秒。受到的治療及護盾提高 50%。'],
    ['deathblade','DA_DeathbladeRadiant',{adFactor:1},'所有額外物攻再提高 30%。'],
    ['dragon','DA_DragonsClawRadiant',{mr:120},'最大生命增加 28%，每 2 秒回復 5% 最大生命。'],
    ['edge','DA_EdgeOfNightRadiant',{adFactor:.30,ap:.30,armor:40,speedFactor:.30},'首次降至 40% 生命時淨化、免疫 1 秒並治療全部已損生命。'],
    ['even','DA_EvenshroudRadiant',{hp:500,mr:40},'三格內敵人物防降低 30%。開戰前 20 秒增加 50 雙防。'],
    ['plate','DA_GargoyleStoneplate_Radiant',{hp:400,armor:50,mr:50},'每被一名敵人鎖定，增加 20 雙防。'],
    ['giant','DA_GiantSlayer_Radiant',{adFactor:.30,ap:.30,speedFactor:.30,amp:.30},'對坦克再增加 30% 傷害增幅。'],
    ['rageblade','DA_GuinsoosRagebladeRadiant',{ap:.20,speedFactor:.25},'每秒增加 16% 攻速。'],
    ['justice','DA_HandOfJusticeRadiant',{critChance:.40,manaRegen:2},'獲得 35% 雙攻和 25% 全能吸血。半血以上雙攻加倍，低於半血吸血加倍。'],
    ['gunblade','DA_HextechGunbladeRadiant',{adFactor:.40,ap:.40,vamp:.30,manaRegen:2},'治療生命比例最低的其他友軍，治療量為傷害的 40%。'],
    ['infinity','DA_InfinityEdgeRadiant',{adFactor:.75,critChance:.75},'技能可暴擊。已能暴擊時增加 10% 暴擊傷害。'],
    ['spark','DA_IonicSparkRadiant',{hp:700,ap:.30,mr:70},'兩格內敵人魔防降低 30%，施法時受到耗魔量 300% 的魔法傷害。'],
    ['jeweled','DA_JeweledGauntletRadiant',{ap:.75,critChance:.75},'技能可暴擊。已能暴擊時增加 10% 暴擊傷害。'],
    ['kraken','DA_KrakensFury_Radiant',{adFactor:.20,speedFactor:.20,mr:40},'普攻疊加 7% 物攻，最多 15 層。滿層再增加 30% 攻速。'],
    ['whisper','DA_LastWhisperRadiant',{adFactor:.45,speedFactor:.40,critChance:.40},'普攻與技能命中使敵人物防降低 30%，持續至戰鬥結束。'],
    ['morello','DA_MorellonomiconRadiant',{hp:300,ap:.35,manaRegen:2},'普攻與技能施加 2% 灼燒和 33% 重創，持續 10 秒。'],
    ['nashor','DA_NashorsToothRadiant',{hp:300,ap:.30,speedFactor:.20,critChance:.40},'普攻額外回復 4 魔力，暴擊時改為 6。'],
    ['vow','DA_ProtectorsVowRadiant',{armor:50,mr:50,manaRegen:2},'開戰獲得 40 魔力。首次降至 40% 生命時獲得 30 魔力及 50% 最大生命護盾。'],
    ['quicksilver','DA_QuicksilverRadiant',{mr:40,speedFactor:.40,critChance:.40},'開戰前 45 秒免疫控制，每秒增加 6% 攻速。'],
    ['deathcap','DA_RabadonsDeathcap_Radiant',{ap:1.15},'所有額外魔攻再提高 30%。'],
    ['red','DA_RedBuffRadiant',{amp:.06,speedFactor:.80},'普攻與技能施加 2% 灼燒和 33% 重創，持續 5 秒。'],
    ['shojin','DA_SpearOfShojinRadiant',{adFactor:.35,ap:.35,manaRegen:2},'普攻額外回復 10 魔力。'],
    ['visage','DA_SpiritVisage_Radiant',{hp:700,manaRegen:4},'減傷 18%，每秒回復 4% 已損生命。'],
    ['steadfast','DA_SteadfastHeartRadiant',{hp:500,armor:40,critChance:.40},'生命高於半血時減傷 30%，其餘時間減傷 10%。'],
    ['sterak','DA_SteraksGageRadiant',{hp:600,adFactor:.90},'首次降至 60% 生命時獲得 80% 最大生命護盾，在 6 秒內逐漸衰減。'],
    ['flail','DA_StrikersFlailRadiant',{hp:300,speedFactor:.20,critChance:.40,amp:.20},'暴擊後增傷 10%，持續 5 秒，最多 4 層。'],
    ['sunfire','DA_SunfireCape_Radiant',{hp:300,armor:40},'最大生命增加 16%。每 2 秒使兩格內一名敵人受 2% 灼燒和 33% 重創，持續 10 秒。'],
    ['thief','DA_ThiefsGlovesRadiant',{hp:150,critChance:.20},'占用三格，每回合隨機穿戴兩件光明裝備。'],
    ['titan','DA_TitansResolve_Radiant',{armor:40,speedFactor:.20},'普攻或受傷疊加 4% 雙攻。滿 25 層時增加 30% 最大生命並免疫控制。'],
    ['void','DA_VoidStaffRadiant',{ap:.75,speedFactor:.30,manaRegen:2},'普攻與技能命中使敵人魔防降低 30%，持續至戰鬥結束。'],
    ['warmog','DA_WarmogsArmorRadiant',{hp:1300},'最大生命增加 36%。']
  ];
  function register(add,catalog){
    add('皇冠守衛','crownGuard','坦克','Crownguard',{hp:100,armor:20,ap:.10},
      '開戰時獲得 20% 最大生命護盾，持續 8 秒。受到的治療及護盾提高 25%。');
    add('竊賊手套','thief','功能','ThiefsGloves',{hp:150,critChance:.20},
      '占用三格，每回合隨機穿戴兩件合成裝備。',true);
    const names=Object.fromEntries(Object.entries(catalog).map(([name,spec])=>[spec.key,name]));
    for(const [key,icon,stats,desc] of definitions){
      if(!names[key])throw Error('缺少對應一般裝備 '+key);
      add('光明'+names[key],key,'光明',icon,stats,desc,key==='thief');
    }
  }
  // Existing modules read total copies at g[k]. Track the radiant subset
  // separately so a mixed loadout doesn't upgrade its normal copies.
  const count=(g,k)=>g.radiantCounts?.[k]||0;
  const base=(g,k)=>(g[k]||0)-count(g,k);
  const sum=(g,k,normal,radiant=2*normal)=>base(g,k)*normal+count(g,k)*radiant;
  function init(u){
    const bonus=sum(u.gear,'crownGuard',.25);
    if(!bonus)return;
    u.incomingHealFactor=(u.incomingHealFactor??1)+bonus;
    u.incomingShieldFactor=(u.incomingShieldFactor??1)+bonus;
  }
  function start(c,u){
    if(!u.gear.crownGuard)return;
    c.guard(u,u.max*sum(u.gear,'crownGuard',.20,.30),8,'crownGuard');
  }
  const Radiant=Object.freeze({register,count,base,sum,init,start});
  if(typeof module==='object'&&module.exports)module.exports=Radiant;
  else root.Radiant=Radiant;
})(globalThis);
