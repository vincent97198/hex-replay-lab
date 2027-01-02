// Per-combat player state. Only the explicit "carry forward" action in the
// editor can reuse a result. Previews, search and side comparisons are pure.
(function(root){
'use strict';
const bars=[50000,80000,125000,175000,275000,500000,700000,1000000];
const hypeLevels=[5,15,50,100,200,350,450,600,750,900,1050,1300,1600,2050,2400,2650,2900,3300,3750];
const phases=['Indie','RisingStar','Superstar'];
// DA_Seraphine19_{Indie,RisingStar,Superstar}Trait (6179554). The supplied
// count is cumulative, so units currently fielded are a lower bound, not an
// additional set of upgrades. Multiple copies do not inflate that bound.
function threeStars(team,history){
 const n=Number(history);
 const current=new Set(team.filter(p=>!p.summoned&&!p.dummy&&p.star===3).map(p=>p.en)).size;
 return Math.max(current,Number.isFinite(n)?Math.floor(n):0);
}
function seraphineForm(settings={},team=[]){
 const pick=Number(settings.seraphineForm);
 if(Number.isInteger(pick)&&pick>=1&&pick<=3)return pick;
 const count=threeStars(team,settings.rising);
 return count>=4?3:count>=1?2:1;
}
function resolveSeraphine(u,s){
 // Only the trait and spell branches change. All three build profiles use
 // the same caster role, 0/50 mana, base stats, stars, gear and attack cycle.
 // Keep the roster ID stable for emblems, seeded search and round transfer.
 u.seraphineForm=seraphineForm(s);
 const tag=phases[u.seraphineForm-1];
 u.formEn='Seraphine'+tag;
 u.formId='DA_'+u.formEn+'19';
 u.nativeTags=[tag];
 // The older local MetaTFT curve has 2110. Each 6179554 trait has 1955.
 u.fourth={...u.fourth,DamageAP:1955};
}
const seats=rows=>rows.reduce((a,u)=>a+(u.summoned||u.dummy?0:u.en==='BaronNashor'?2:1),0);
const actor=(team,en)=>team.filter(u=>u.en===en).sort((a,b)=>b.star-a.star||b.items.length-a.items.length||a.i-b.i)[0];
function prepare(units,input=[],side='A'){
 const teams=[0,1].map(k=>{
   const option=input[k]||{};
   const s={gold:30,level:8,health:100,match:1,heartTooltip:true,...option};
   if(!['A','B'].includes(s.tdSide))s.tdSide=side;
   const list=units.filter(u=>u.team===k);
   s.rising=threeStars(list,s.rising);
   const mal=actor(list,'Malzahar'),md=actor(list,'DrMundo');
   const links=actor(list,'TwistedFate');
   const partner=links&&list.filter(p=>p!==links&&!p.dummy).sort((a,b)=>rootHex.distance(a,links)-rootHex.distance(b,links)||a.i-b.i)[0];
   for(const u of list){
     u.settings=s;u.assists=0;u.damagers=new Set();
     u.tango=!!partner&&(u===partner||u===links);
     u.bankGold=u.gold=s.gold;u.hats=s.hatCounts?.[u.en+'#'+list.filter(p=>p.en===u.en&&p.i<u.i).length]??s.hats??0;u.fame=s.fame||0;u.tdSide=s.tdSide;
     if(u.en==='SeraphineIndie')resolveSeraphine(u,s);
     if(u.en==='Sona'){
       const band=['Heartsteel','KDA','Pentakill','TrueDamage','IonicSpark'].includes(s.sonaBand)?s.sonaBand:null;
       u.sonaBand=band;
       u.nativeTags=['Producer','Collab',...(band?[band]:[])];
     }
     u.ap=1+(mal?Math.min(5,s.instrumentsOwned||0)*.03*(u.en==='Malzahar'?2:1):0);
     if(u.tango)u.speedFactor=1.15;
     if(md===u&&s.mundoHP){u.hp+=s.mundoHP;u.max+=s.mundoHP}
     if(md&&s.contracts?.includes(u.en)){u.contracted=true;u.amp=1.05}
   }
   return s;
 });
 return teams;
}
const rootHex=typeof module==='object'?require('./hex'):root.Hex;
function settleStats(u){
 if(u.en==='Sett'){
   let total=u.max;
   // Base health was multiplied during init. Any later positive change also
   // grants current HP by the EXTRA part; the caller adds the original part.
   Object.defineProperty(u,'max',{enumerable:true,configurable:true,get(){return total},set(n){
     const extra=Math.max(0,n-total)*.3;total=n+extra;if(u.hp>0)u.hp+=extra;
   }});
 }
 if(u.en==='Sona')convert(u);
}
function convert(u){
 const amount=(u.adFactor-1)+u.as*(u.speedFactor-1);
 u.ap+=(amount-(u.converted||0))*u.apFactor;u.converted=amount;
}
function setup(c){
 for(const k of [0,1]){
   const team=c.units.filter(u=>u.team===k&&!u.summoned),s=c.teams[k];
   const nunu=actor(team,'Nunu'), tf=actor(team,'TwistedFate'), j=actor(team,'Janna');
   const state=c.session[k]={team,nunu,md:actor(team,'DrMundo'),score:actor(team,'MissFortune'),
     teemo:actor(team,'Teemo'),akali:actor(team,'Akali_TrueDamage'),tally:0};
   if(tf){
     const p=team.find(u=>u!==tf&&u.tango);
     if(p)c.evt('trait',tf,p,{why:'探戈 · 舞伴 '+p.name+'，雙方增加 15% 攻速'});
     const names=(s.shop||[]).filter(Boolean).slice(0,5);
     if(names.length===5){
       const count=Math.max(...names.map(n=>names.filter(m=>n===m).length));
       if(count===5){
         c.reward(tf,'gold',12,'逆命 · 五條');
         c.reward(tf,'copy',1,'逆命 · 五條取得逆命');
         c.reward(tf,'item',1,'逆命 · 基礎裝備鍛造器');
       }else c.reward(tf,count<=2?'gold':count===3?'copy':'item',count<=2&&tf.star===3?100:1,
         '逆命 · '+['','單張','對子','三條隨機英雄','四條神祕箱','五條皇家神祕箱'][count]);
     }
   }
   if(j){
     const forward=k===0?1:-1;
     const x=p=>p.c+p.r%2/2;
     for(const p of c.units.filter(p=>p.team!==k&&Math.abs(x(p)-x(j))<=.5&&(p.r-j.r)*forward>0)){
       const tick=c.t+Math.round(4*c.D(j,p)),seconds=j.ability.UniqueKnockupDuration[j.star-1];
       (c.queue[tick]??=[]).push({release:now=>{
         if(p.hp<=0||now.unstoppable(p)||p.gearHiddenUntil>now.t)return;
         const base=Math.ceil(seconds*30),ticks=now.ccTicks?.(base)??base;
         if(ticks<=0)return;
         p.stun=Math.max(p.stun||0,now.t+ticks);
         now.evt('stun',j,p,{value:ticks/30});
       }});
     }
     c.evt('trait',j,j,{why:'風之祝福 · 開場龍捲風'});
   }
   if(nunu)c.evt('trait',nunu,nunu,{why:'迪斯可 · 每秒全隊治療'});
 }
}
function tick(c){
 for(const state of c.session){
   if(!state?.nunu)continue;
   if(c.t%30===0)for(const p of state.team)if(p.hp>0)c.hp(p,p.max*.008);
 }
 for(const u of c.alive)if(u.en==='Sona')convert(u);
}
function cast(c,u){
 const state=c.session[u.team];
 if(u===state.nunu&&u.castCount===5){
   for(const p of state.team)p.speedFactor+=1.25;
   c.evt('trait',u,u,{why:'迪斯可狂熱 · 全隊增加 125% 攻速'});
 }
}
function ko(c,killer,v){
 const s=c.session[killer.team];
 if(!s||v.summoned)return;
 if(killer.contracted&&s.md){
   c.reward(s.md,'mundoHP',25,'合約藝人擊殺 · 永久生命');
   if(s.md.hp>0){s.md.max+=25;s.md.hp+=25}
 }
}
function finish(c,winner){
 for(const [i,state] of c.session.entries()){
   const {team,teemo,score,akali}=state,s=c.teams[i];
   const hero=en=>actor(team,en);
   const q=hero('SeraphineIndie');
   if(q){
     const gift=c.pool[Math.floor(c.uniform(c.seed,q.i,0x987123)*c.pool.length)];
     c.reward(q,'copy',1,'瑟菈紛 · 隨機角色 '+gift.name+'（等權取樣）');
     const before=s.previousForm||1;
     if(q.seraphineForm>before)c.reward(q,'item',q.seraphineForm-before,'瑟菈紛 · 訂閱者獎勵，內容待結算');
   }
   const mal=hero('Malzahar');
   if(mal){
     c.reward(mal,'composerDamage',mal.dealt,'作曲家 · 傷害進度');
     if((s.instrumentsOwned||0)>=5&&(s.composerDamage||0)<60000&&(s.composerDamage||0)+mal.dealt>=60000)
       c.reward(mal,'unlock',1,'作曲家 · 解鎖巴龍');
   }
   if(state.md&&(s.match-1)%4===0)c.reward(state.md,'contract',1,'音樂界巨頭 · 新合約');
   if(score){
     const points=Math.floor(team.reduce((a,u)=>a+u.dealt*(u.en==='MissFortune'?3:1),0));
     c.reward(score,'score',points,'8-Bit · 本場分數');
     const old=s.score||0;
     for(const b of bars)if(old<b&&old+points>=b)c.reward(score,'item',1,'8-Bit · '+b+' 分獎勵，內容待結算');
   }
   const pop=team.filter(u=>u.activeTags.includes('Hyperpop'));
   if(pop.length){
     const n=pop[0].synergies.Hyperpop,mult=n>=5?3:n>=4?2.5:n>=3?1.5:1;
     const extra=teemo?pop.reduce((a,u)=>a+Math.floor(u.dealt/2500)+Math.floor(u.taken/2500),0):0;
     const earned=Math.floor(pop.reduce((a,u)=>a+[0,3,6,12,40][u.displayStar||u.star]+u.kills+u.assists,0)*mult)+extra;
     c.reward(teemo||pop[0],'hype',earned,'超流行 · 含額外熱度 '+extra);
     const old=s.hype||0;
     for(const b of hypeLevels)if(old<b&&old+earned>=b)c.reward(pop[0],'item',1,'超流行 · '+b+' 熱度獎勵，內容待結算');
   }
   if(akali){
     const count=akali.kills+akali.assists,level=akali.star-1;
     const times=Math.floor(((s.akaliCount||0)%4+count)/4);
     c.reward(akali,'akaliCount',count,'阿卡莉 · 參與擊殺');
     if(times)c.reward(akali,akali.tdSide==='B'?'health':'gold',times*(akali.tdSide==='B'?[1,1,10]:[2,3,20])[level],'自由發揮 · 每四次參與擊殺');
   }
 }
}
function next(b){
 return b.teams.map((old,i)=>{
   const n={...old},g=b.rewards[i].totals;
   for(const key of ['gold','health','xp','bling','hype','score','composerDamage','mundoHP','akaliCount','fame','inspirations','classicalMisses']){
     n[key]=Math.max(0,(old[key]||0)+(g[key]||0));
   }
   const team=b.units.filter(u=>u.team===i&&!u.summoned);
   n.neekoKills=(old.neekoKills||0)+(g.ap||0);
   n.takedowns=(old.takedowns||0)+(g.takedowns||0);
   n.smeechBeats=(old.smeechBeats||0)+(g.beats||0);
   n.hatCounts={};
   for(const u of team)if(u.gear.cappa)n.hatCounts[u.en+'#'+team.filter(p=>p.en===u.en&&p.i<u.i).length]=u.gear.hats;
   if(team.filter(u=>u.gear.cappa).length===1)n.hats=team.find(u=>u.gear.cappa).gear.hats;
   const q=team.find(u=>u.en==='SeraphineIndie');
   if(q)n.previousForm=Math.max(old.previousForm||1,q.seraphineForm);
   n.match=(old.match||1)+1;n.wins=b.winner===i?(old.wins||0)+1:0;
   n.losses=b.winner===1-i?(old.losses||0)+1:0;
   if(n.tdSide===undefined)delete n.tdSide;
   n.shop=[];n.scrollNew=false;
   return n;
 });
}
const Progress={prepare,setup,tick,cast,ko,finish,next,settleStats,seats,seraphineForm};
if(typeof module==='object')module.exports=Progress;else root.Progress=Progress;
})(globalThis);
