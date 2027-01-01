// Additional combat-only artifacts. December 23 Tencent equip.json type 6
// supplies the live effects. The local December 10 MetaTFT curveTable fills
// gaps. The two dates disagree on Jewel (2 vs 3) and Idol (50% vs 40%).
(function(root){
'use strict';
const H=typeof module==='object'?require('./hex'):root.Hex;
const T=30;
function register(add){
 const put=(name,key,suffix,stats,desc,unique=false)=>add(name,key,'神器','DA_Artifact_'+suffix,stats,desc,unique);
 put('黎明聖盾','aegisDawn','AegisOfDawn',{hp:400,armor:50},
  '每 2.5 秒偷取鄰格敵人各 3 物防，並按自身物防的 20% 治療。搭配黃昏聖盾時改為每 1.25 秒。階段加成為估算。');
 put('黃昏聖盾','aegisDusk','AegisOfDusk',{hp:400,mr:70},
  '每 2.5 秒偷取鄰格敵人各 3 魔防，再造成自身魔防 18% 的魔法傷害。搭配黎明聖盾時改為每 1.25 秒。階段加成為估算。');
 put('枯萎寶石','blighting','BlightingJewel',{ap:.20,manaRegen:2},
  '造成魔法傷害時降低目標 2 魔防。魔防已為零則回復 2 魔力。持續傷害每名敵人每 0.5 秒最多觸發一次。');
 put('死亡之蔑','defiance','DeathsDefiance',{adFactor:.25,armor:40,speedFactor:.15,vamp:.25},
  '將 50% 所受傷害延後至 4 秒內分攤，最低保留 1 生命。每人限一件。',true);
 put('永恆契約','pact','EternalPact',{ap:.35,manaRegen:1},
  '綁定最大生命最高的友軍。對方施法時獲得 10 魔力，每 6 秒給對方自身魔攻 200% 的護盾。對方陣亡後每秒回魔增加 10，魔攻提高 40%。');
 put('禁忌之像','forbidden','ForbiddenIdol',{hp:500,manaRegen:2},
  '將獲得護盾的 50% 轉為最大生命，僅保留剩餘的護盾。');
 put('光盾之紋','lightshield','LightshieldCrest',{armor:55,mr:55},
  '每 3 秒給生命比例最低的友軍相當於自身雙防總和 70% 的護盾，持續 5 秒。陣亡時給全體友軍此護盾。');
 put('小手套','mittens','Mittens',{speedFactor:.65,amp:.15},
  '縮小體型並提高移速，免疫緩速、灼燒與重創。');
 put('權貴之甲','mogul','MogulsMail',{hp:300},
  '每次受傷增加 1 物防、1 魔防與 3 生命，最多 35 層。每人限一件。',true);
 put('不屈鬥魂','indomitable','TheIndomitable',{hp:500,armor:20,mr:20},
  '最大生命增加 15%，移速大幅降低，免疫控制。將當前目標拉至近戰範圍。每人限一件。',true);
 put('虛空武鬥場','voidGauntlet','VoidGauntlet',{hp:300},
  '減傷 10%。儲存最大生命的 30%，每秒再儲存 2.5%，最多累積 24 秒。陣亡時由 4 格內敵人分攤等量魔法傷害。每人限一件。',true);
 put('中婭悖論之鐘','zhonyas','ZhonyasParadox',{ap:.25,armor:25,mr:25},
  '首次降至 40% 生命時免疫傷害、控制且無法被指定，持續 3 秒。每人限一件。',true);
}
const living=p=>p&&p.hp>0;
const ally=(u,v)=>living(v)&&v.team===u.team;
const foe=(c,u,v)=>living(v)&&v.team!==u.team&&!(v.gearHiddenUntil>c.t);
const notify=(c,u,v,why)=>c.evt?.('gear',u,v,{why});
const tier=(c,u)=>Math.min(6,Math.max(1,c.stage||u.stage||4));
const tie=(a,b)=>(a.tie??a.i)-(b.tie??b.i);
function mana(c,u,n){
 if(!living(u)||!(u.maxMana>0)||/_(Time|Ammo|Manaless|Rage)$/.test(u.role))return;
 if(c.t<(u.combat?.manaUntil??u.front?.busyUntil??0))return;
 const cap=c.maxMana?.(u)??u.maxMana;
 u.mana=Math.max(u.mana,Math.min(cap,u.mana+n*(u.manaFactor??1)));
}
function init(u){
 const g=u.gear;
 if(g.indomitable)u.max*=1.15;
 if(g.mittens||g.indomitable){
  g.relicScale=.75**(g.mittens||0);
  g.relicMoveSpeed=(300+1500*(g.mittens||0))*(g.indomitable?.2:1)-300;
 }
 if(g.mogul)g.mogulStacks=0;
 if(g.blighting)g.dotTargets=new Map();
 if(g.defiance)g.deferred=[];
}
function unstoppable(c,u){return !!(u.gear?.indomitable||u.gear?.zhonyasEnd>c.t)}
function shield(u,amount){
 if(!u.gear?.forbidden||!living(u)||!(amount>0))return amount;
 // Repeated copies convert a fraction of what remains. Do not create
 // extra shields, recursively trigger guard, or heal from each refresh.
 const remaining=amount*(.5**u.gear.forbidden),converted=amount-remaining;
 u.max+=converted;u.hp+=converted;
 return remaining;
}
function aegis(c,u){
 const g=u.gear,period=g.aegisDawn&&g.aegisDusk?1.25*T:2.5*T;
 if(c.t<Math.ceil(((g.aegisPulses||0)+1)*period))return;
 g.aegisPulses=(g.aegisPulses||0)+1;
 const targets=c.alive.filter(v=>foe(c,u,v)&&c.D(u,v)<=1);
 if(!targets.length)return;
 function steal(stat,count){
  for(const p of targets){
   const n=Math.max(0,Math.min(p[stat],3*count));
   p[stat]-=n;u[stat]+=n;
  }
 }
 // StageScalingMultiplier and StageScalingModifier are listed, but the
 // stage origin and formula are not. Use linear scaling from stage 1.
 if(g.aegisDawn){
  steal('armor',g.aegisDawn);
  c.hp(u,u.armor*.20*(1+.20*(tier(c,u)-1))*g.aegisDawn);
 }
 if(g.aegisDusk){
  steal('mr',g.aegisDusk);
  const n=u.mr*.18*(1+.15*(tier(c,u)-1))*g.aegisDusk;
  for(const p of targets)c.hit(u,p,n,'magic','item');
 }
}
function light(c,u,all){
 const team=c.alive.filter(v=>ally(u,v));
 if(!team.length)return;
 const n=.7*(u.armor+u.mr)*u.gear.lightshield;
 if(!all)team.sort((a,b)=>a.hp/a.max-b.hp/b.max||tie(a,b));
 for(const p of all?team:team.slice(0,1))c.guard(p,n,5,'lightshield'+u.i);
}
function bind(c,u){
 const choices=c.alive.filter(v=>v!==u&&ally(u,v)&&!v.summoned).sort((a,b)=>b.max-a.max||tie(a,b));
 const v=choices[0];
 if(!v)return;
 u.gear.pactTarget=v;
 (v.gear.boundTo??=[]).push(u);
 notify(c,u,v,'永恆契約');
}
function cast(c,u){
 for(const p of u.gear?.boundTo||[])if(living(p))mana(c,p,10*p.gear.pact);
}
function pull(c,u){
 const v=u.target;
 if(!foe(c,u,v)||v.untargetable||c.t<u.stun||c.unstoppable?.(v)||!c.move)return;
 if(c.D(u,v)<=1||u.gear.pulled===v)return;
 const dest=H.neighbors(u).filter(p=>!c.alive.some(a=>living(a)&&c.D(a,p)===0))
   .sort((a,b)=>c.D(v,a)-c.D(v,b)||a.r-b.r||a.c-b.c)[0];
 if(!dest)return;
 c.move(v,dest,true);v.path=[];u.gear.pulled=v;
 notify(c,u,v,'不屈鬥魂');
}
// Defer health damage only, after shield absorption. Sixteen quarter-second
// installments approximate the continuous four-second nonlethal damage.
// Attribute these to their sources without reapplying on-hit effects.
function split(c,v,n,group=[]){
 const g=v.gear;
 if(!g?.defiance||!(n>0))return n;
 const total=group.reduce((sum,p)=>sum+p.n,0),amount=n*.5;
 const shares=total?group.map(p=>({u:p.u,kind:p.kind,part:p.n/total})):[];
 (g.deferred??=[]).push({start:c.t,part:amount/16,count:0,shares});
 return n-amount;
}
function settle(c,u){
 const debt=u.gear.deferred;
 if(!debt?.length)return;
 let keep=0;
 for(const d of debt){
  if(c.t>=d.start+Math.ceil((d.count+1)*T/4)){
   d.count++;
   const loss=u.gearHiddenUntil>c.t?0:Math.max(0,Math.min(u.hp-1,d.part));
   if(loss){
    u.hp-=loss;u.taken=(u.taken||0)+loss;
    for(const {u:source,kind,part} of d.shares){
     const value=part*loss;
     source.dealt=(source.dealt||0)+value;
     if(kind==='item')source.itemDamage=(source.itemDamage||0)+value;
     if(kind==='trait')source.traitDamage=(source.traitDamage||0)+value;
     c.evt?.('hit',source,u,{value,kind,dtype:'true',critical:false,group:null,eff:0,deferred:true});
    }
   }
  }
  if(d.count<16)debt[keep++]=d;
 }
 debt.length=keep;
}
function afterDamage(c,u){
 const g=u.gear;
 if(g.zhonyas&&!g.zhonyasUsed&&u.hp>0&&u.hp<=.4*u.max+1e-8){
  g.zhonyasUsed=true;g.zhonyasEnd=c.t+3*T;
  u.gearHiddenUntil=Math.max(u.gearHiddenUntil||0,g.zhonyasEnd);
  u.untargetable=true;u.stun=0;u.taunt=null;
  notify(c,u,u,'中婭悖論之鐘');
 }
}
function onDamage(c,u,v,value,type,kind){
 if(!(value>0))return;
 const g=v.gear;
 if(g.mogul&&g.mogulStacks<35&&living(v)){
  g.mogulStacks++;v.armor++;v.mr++;v.max+=3;v.hp+=3;
 }
 if(type!=='magic'||!u.gear?.blighting)return;
 const source=u.gear;
 // Multi-projectile abilities are individual hits. Apply the periodic
 // cooldown only to tagged periodic damage or identified ongoing auras.
 if(kind==='dot'||kind==='spell'&&['Swain','Kennen','Mordekaiser','Janna'].includes(u.en)){
  if((source.dotTargets.get(v)??-Infinity)+15>c.t)return;
  source.dotTargets.set(v,c.t);
 }
 for(let i=0;i<source.blighting;i++){
  if(v.mr>0)v.mr=Math.max(0,v.mr-2);
  else mana(c,u,2);
 }
}
function tick(c,u){
 const g=u.gear;
 if(g.defiance)settle(c,u);
 if(g.mittens){
  g.burn=null;u.slowUntil=0;
  if(u.slowed){u.slowed=false;u.speedFactor+=.2}
 }
 if(g.pact){
  if(c.t===1)bind(c,u);
  const v=g.pactTarget;
  if(living(v)&&c.t%(6*T)===0)c.guard(v,200*u.ap*g.pact,6,'pact'+u.i);
 }
 if(g.indomitable)pull(c,u);
 if(g.aegisDawn||g.aegisDusk)aegis(c,u);
 if(g.lightshield&&c.t%(3*T)===0)light(c,u,false);
 if(g.voidGauntlet){
  if(g.storedHealth==null)g.storedHealth=.30*u.max;
  if(c.t%T===0&&c.t<=24*T)g.storedHealth+=.025*u.max;
 }
}
function death(c,u){
 const g=u.gear;
 if(g.pactTarget)g.pactTarget=null;
 for(const p of g.boundTo||[])if(living(p)&&p.gear.pactTarget===u){
  p.gear.pactTarget=null;p.manaRegen+=10*p.gear.pact;
  p.ap+=.40*p.gear.pact*(p.apFactor??1);
  notify(c,p,u,'永恆契約');
 }
 if(g.lightshield)light(c,u,true);
 if(!g.voidGauntlet||g.voidReleased)return;
 g.voidReleased=true;
 const amount=g.storedHealth??.30*u.max;
 const targets=c.alive.filter(p=>foe(c,u,p)&&c.D(u,p)<=4);
 if(!targets.length)return;
 const release=now=>{
  for(const v of targets)if(foe(now,u,v))now.hit(u,v,amount/targets.length,'magic','item');
 };
 (c.queue[c.t+1]??=[]).push({release,voidBlast:true});
 notify(c,u,u,'虛空武鬥場');
}
const Relics=Object.freeze({register,init,tick,cast,afterDamage,onDamage,unstoppable,shield,split,death});
if(typeof module==='object'&&module.exports)module.exports=Relics;
else root.Relics=Relics;
})(globalThis);
