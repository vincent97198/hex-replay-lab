// Adjustable-loadout calculations for the nine attackers in the submitted board.
// Numbers and action offsets: set19 build 6179554, ability rows/chronos,
// timings and role data. World tick 1 corresponds to the first sample at t=0.
(function(root){
'use strict';
const Aim=typeof module==='object'?require('./aim.js'):root.Aim;
const Emblems=typeof module==='object'?require('./emblems.js'):root.Emblems;
const T=30, up=seconds=>Math.max(0,Math.ceil(seconds*T-.06));
// Release time, animation duration, rate threshold in seconds, projectile speed.
const windups={
  Jhin:[.534,1.6506,0,2600],Lucian:[.2283,1.5,.6,2800],Mel:[.365,2.6667,.8664,1600],
  Smeech:[.1602,2.0333,0,0],Vladimir:[.38,1.0012,0,1600],Evelynn:[.3514,2.3333,.932,0],
  Qiyana:[.2992,2.1,.5867,0],Samira:[.2669,2.9,1.0533,2800],Aurora:[.3348,2.6,1.04,1750]
};
const stat=(u,key,a,b,c)=>u.displayStar===4&&u.fourth?.[key]!=null?u.fourth[key]:u.star===1?a:u.star===2?b:c;
const ap=u=>u.ap??1;
const ad=u=>(u.adFactor??1)+(u.en==='Jhin'?.8*Math.max(0,(u.speedFactor??1)-1):0);
const speed=u=>u.gear?.silvermere?.5:u.en==='Jhin'?stat(u,'BaseAttackSpeed',.84,.84,1.04):Math.max(.05,Math.min(5,u.as*(u.speedFactor??1)));
const cost=(ctx,u)=>ctx.maxMana?.(u)??u.maxMana;
const foes=(ctx,u)=>ctx.alive.filter(p=>p.team!==u.team&&p.hp>0&&!(p.gearHiddenUntil>ctx.t));
const nearest=(ctx,u)=>foes(ctx,u).sort((a,b)=>ctx.D(u,a)-ctx.D(u,b)||(a.tie??a.i)-(b.tie??b.i));
const canTarget=(ctx,u,p)=>p&&p.team!==u.team&&p.hp>0&&!p.untargetable&&ctx.D(u,p)<=u.range;
const group=u=>++u.combat.sequence;
function init(u){
  if(u.trace||!Object.hasOwn(windups,u.en))return;
  const caster=['Mel','Lucian','Aurora','Samira'].includes(u.en);
  u.combat={
    busyUntil:u.en==='Evelynn'?8:0,manaUntil:0,ready:Infinity,
    effects:[],next:null,activeTime:0,sequence:10000,shots:0,casts:0,beats:0,beatDraw:0,
    mpa:caster?7:10,regen:caster?2:0,regenIndex:1,ascended:false,
    normalMana:u.en!=='Jhin'&&u.en!=='Smeech'
  };
  u.mana=u.en==='Jhin'?4:u.en==='Smeech'?0:(u.mana??0);
  if(u.en==='Smeech'){
    u.combat.released=Math.max(0,Math.floor(u.settings?.smeechBeats??0));
    u.combat.emblems=[];
  }
}
// Only tanks receive the tank-specific damage-to-mana conversion. This board's
// nine attackers have caster, fighter or specialist resources.
function taken(){}
function after(ctx,u,dt,apply){
  u.combat.effects.push({at:ctx.t+dt,apply});
}
function gain(ctx,u,n){
  const s=u.combat;
  if(!s.normalMana||ctx.t<s.manaUntil||u.mana>=cost(ctx,u)&&ctx.t>s.ready)return;
  u.mana+=n*(u.manaFactor??1);
}
function tick(ctx,u){
  const s=u.combat;
  if(!s||u.hp<=0)return;
  const t=ctx.t-1;
  if(u.en==='Smeech'&&t>0&&t%T===0&&ctx.t>=s.manaUntil)
    u.mana=Math.min(4,u.mana+(stat(u,'ResourcePerSecond',1,1,4)));
  if(s.normalMana&&t>=Math.ceil(s.regenIndex*7.5)){
    ++s.regenIndex;gain(ctx,u,(s.regen+(u.manaRegen??0))*.25);
  }
  // Delayed casts follow combat time even when the attacker has had to move.
  // Projectiles already in flight are separately resolved by the board queue.
  for(let i=0;i<s.effects.length;){
    const e=s.effects[i];
    if(e.at>ctx.t){i++;continue}
    s.effects.splice(i,1);
    e.apply(ctx,u);
  }
  if(u.en!=='Jhin'&&u.mana>=cost(ctx,u)&&s.ready===Infinity)s.ready=ctx.t+1;
}
function windup(u){
  const [launch,length,threshold]=windups[u.en];
  const period=Math.round(T/speed(u))/T;
  const release=(a,l,k)=>a*(period>=l?period/l:k?Math.min(1,period/k):1);
  if(u.combat.ascended)return up(release(.2508,length,threshold));
  const base=release(launch,length,threshold);
  if(u.en!=='Qiyana')return up(base);
  const crit=release(launch,1.4667,threshold*1.4667/length);
  return up(base+(crit-base)*Math.min(1,u.critChance??.25));
}
function lock(ctx,u,busy,mana=busy-1){
  const s=u.combat;
  s.busyUntil=ctx.t+busy;s.manaUntil=ctx.t+mana;
  s.next=null;s.activeTime=0;
}
// Aim.resolve expects half damage against its 100-resistance reference.
// The caller applies dynamic amplification, eligibility, crit roll and defense.
function row(u,raw,type,kind,key,meta){
  const p=kind==='attack'||u.canSpellCrit?(u.critChance??.25):0;
  return [0,0,raw/2,type,kind,p,u.critMult??1.4,key,meta];
}
function missile(ctx,u,v,raw,velocity,type='physical',kind='spell',key=group(u),dt=null,meta){
  if(!v||v.hp<=0)return;
  const flight=dt??up(215*ctx.D(u,v)/velocity);
  (ctx.queue[ctx.t+Math.max(1,flight)]??=[]).push({u,v,row:row(u,raw,type,kind,key,meta),at:ctx.t});
}
function damage(ctx,u,v,raw,type='magic',kind='spell',key=group(u)){
  if(!v||v.hp<=0)return;
  const p=kind==='attack'||u.canSpellCrit?(u.critChance??.25):0;
  ctx.hit(u,v,raw,type,kind,p,u.critMult??1.4,key);
}
function jhin(ctx,u,v,id){
  const s=u.combat,n=(id-1)%4+1,fourth=n===4,asc=s.ascended;
  const repeat=u.encore||0,scalar=speed(u)/.8;
  const main=fourth?stat(u,'4thShotDamageAD',80,120,744)*ad(u)+stat(u,'4thShotDamageAP',14,21,104)*ap(u):u.ad*ad(u);
  const violin=stat(u,'ViolinDamageAD',25,38,124)*ad(u);
  const fire=(now,amount,kind,key,velocity,onHit=0)=>{
    if(!asc)missile(now,u,v,amount,velocity,'physical',kind,key,null,{onHit,shot:id});
    else for(const [i,{p,a}] of Aim.pierce(u,v,foes(now,u)).entries()){
      const falloff=i?.4:1;
      missile(now,u,p,amount*falloff,4000,'physical',kind,key,up(Math.max(0,a-50)/4000),
        {onHit:onHit*falloff,shot:id});
    }
  };
  u.mana=4-n;
  fire(ctx,main,fourth?'spell':'attack',id,fourth?4000:2600,1);
  const strings=(now,m)=>{
    for(let i=0;i<(asc?4:1);i++)
      fire(now,violin*m*(asc?1:n),'spell',group(u),fourth?4200:3000);
  };
  strings(ctx,1);
  if(repeat){
    after(ctx,u,up(.494/scalar),now=>strings(now,repeat));
    if(fourth)after(ctx,u,up(.1/scalar),now=>fire(now,main*repeat,'spell',group(u),4000,repeat));
  }
  if(fourth)after(ctx,u,up(.6/scalar),now=>{
    u.mana=4;
    if(!asc&&id>=4*stat(u,'Num4thShotsToAscend',3,3,1)){
      const delay=up(.8358);
      lock(now,u,delay+1);
      after(now,u,delay,()=>{s.ascended=true;u.range=20});
    }
  });
}
function shoot(ctx,u,v){
  const s=u.combat,id=++s.shots;
  v=ctx.pickAttack?.(u,v)??v;
  const extra=ctx.attack?.(u,id,1,v)??0;
  if(u.en==='Jhin'){jhin(ctx,u,v,id);return}
  if(u.en==='Smeech'){
    s.beats++;
    // One independent, reproducible roll per real auto. The tooltip gives
    // the inclusive limits; uniform weights match the reference model.
    if(ctx.critSeed!=null&&ctx.uniform){
      const z=ctx.uniform(ctx.critSeed,u.i,0x600000+id);
      s.beatDraw+=(u.star===3||u.displayStar===4)?4+Math.floor(z*7):1+Math.floor(z*4);
    }
  }
  const velocity=windups[u.en][3];
  if(velocity)missile(ctx,u,v,u.ad*ad(u),velocity,'physical','attack',id);
  else damage(ctx,u,v,u.ad*ad(u),'physical','attack',id);
  gain(ctx,u,s.mpa+extra);
}
// CT_Smeech19_BeatRequirements is per reward. The cumulative values agree
// with https://lolchess.gg/rewards/set19/smeech?hl=en . Only new releases
// advance the counter. Crossing a milestone doesn't affect the current fight.
const milestones=[15,120,330,675,1260,2085,3120,4380,5865,7600,9585,12070,17055];
function releaseBeats(ctx,u,count){
  if(!(count>0))return;
  const s=u.combat,before=s.released;
  s.released+=count;
  ctx.reward?.(u,'beats',count,'斯米奇 · 釋放節拍');
  const threshold=milestones.find(n=>n>before)??17055+4985*(1+Math.floor((before-17055)/4985));
  if(s.released<threshold)return;
  // A seeded approximation: draw from all supported inactive emblems. The
  // live selection weights aren't included in the public build.
  const pool=Object.entries(Emblems.tags).filter(([,tag])=>!u.synergies?.[tag]);
  if(!pool.length)return;
  const pick=ctx.uniform?.(ctx.seed,u.i,0x7b0000+threshold)??0;
  const [name]=pool[Math.floor(pick*pool.length)];
  s.emblems.push(name);
  ctx.reward?.(u,'item',1,'斯米奇 · '+name);
}
function smeech(ctx,u,v){
  const s=u.combat;
  // Source timer locks through the spin and four strikes. Its 3-star
  // cinematic is unavailable, so tier 3 uses the same sequence with the
  // published star-3 coefficients.
  const ratio=Math.max(0,Math.min(1,(speed(u)-1)/4.099999904632568));
  const duration=(2-.5*ratio)/4,step=up(.6322/.6356*duration);
  const start=up(1.0885);
  lock(ctx,u,start+4*step+1);
  // Mean total and mean remainder for the Python beat distribution.
  let per=s.beats?(s.beats*2.5+1.5)/4:0;
  if(s.beatDraw)per=(s.beatDraw+s.beatDraw%4)/4;
  else if((u.star===3||u.displayStar===4)&&s.beats){
    let r=[1,0,0,0];
    for(let n=0;n<s.beats;n++){
      const next=[0,0,0,0];
      for(let j=0;j<4;j++)for(let x=4;x<=10;x++)next[(j+x)%4]+=r[j]/7;
      r=next;
    }
    per=(s.beats*7+r[1]+2*r[2]+3*r[3])/4;
  }
  const count=s.beatDraw||s.beats*((u.star===3||u.displayStar===4)?7:2.5);
  s.beats=0;s.beatDraw=0;
  after(ctx,u,7,now=>now.guard(u,stat(u,'ShieldAP',250,325,40000)*ap(u),stat(u,'ShieldDuration',3,3,10)));
  after(ctx,u,up(.7235),now=>{
    releaseBeats(now,u,count);
    for(const p of foes(now,u))if(now.D(u,p)<=2)damage(now,u,p,stat(u,'AoEDamageAD',225,350,6600)*ad(u),'physical');
  });
  for(let k=0;k<4;k++)after(ctx,u,start+k*step+up(.2781/.6356*duration),now=>{
    now.launch?.(u,group(u),v);
    if(!canTarget(now,u,v))v=nearest(now,u).find(p=>canTarget(now,u,p));
    if(!v)return;
    if(per)damage(now,u,v,stat(u,'DamagePerBeat',10,15,350)*per*ad(u),'physical');
    damage(now,u,v,stat(u,'BaseDamagePerStrike',215,330,2600)*ad(u),'physical');
  });
}
function cast(ctx,u,v){
  const s=u.combat;
  s.casts++;s.ready=Infinity;
  u.mana=Math.max(0,u.mana-cost(ctx,u));
  ctx.cast(u,v);
  switch(u.en){
    case 'Smeech':smeech(ctx,u,v);break;
    case 'Lucian':{
      const extra=u.encore||0;
      // Four frames of dash plus the 6179554 cast/Encore projectile
      // offsets. A boxed-in cast still uses its original firing cadence.
      lock(ctx,u,extra?30:33);
      const offsets=extra?[7,10,13,16]:[9,14];
      offsets.forEach((dt,i)=>after(ctx,u,dt,now=>{
        // Keep the cast target. Do not trigger item procs for a lost shot.
        if(!v||v.hp<=0||v.gearHiddenUntil>now.t)return;
        now.launch?.(u,group(u),v);
        const raw=stat(u,'ADDamage',90,135,205)*ad(u)+stat(u,'APDamage',8,12,18)*ap(u);
        missile(now,u,v,raw*(i>1?extra:1),1800);
      }));
      break;
    }
    case 'Samira':
      lock(ctx,u,41);
      for(let i=0;i<10;i++)after(ctx,u,up(.1962+i*.0374933),now=>{
        if(!i)now.launch?.(u,group(u),v);
        missile(now,u,v,stat(u,'DamageAD',31,47,70)*ad(u)+stat(u,'DamageAP',4,6,9)*ap(u),1500);
      });
      break;
    case 'Mel':{
      const count=stat(u,'NumMissiles',30,30,60);
      lock(ctx,u,up(.5076+.04*count)+up(.3214)+1);
      // DA_Mel19.PercentDamageOnCurrentTarget = 0.70. Treat this as
      // 7 out of each 10 missiles; rotate the rest among the other two.
      // Reuse the original target when fewer than three enemies survive.
      let last=0;
      for(let i=1;i<=count;i++)after(ctx,u,up(.5076+(i-1)*.04),now=>{
        const pool=nearest(now,u).slice(0,3);
        if(!pool.length)return;
        if(!pool.includes(v))v=pool[0];
        let p=v;
        if(pool.length>1 && Math.floor(i*3/10)>Math.floor((i-1)*3/10)){
          const others=pool.filter(x=>x!==v);
          p=others[last++%others.length];
        }
        missile(now,u,p,stat(u,'APDamage',19,29,200)*ap(u),2100,'magic');
      });
      break;
    }
    case 'Vladimir':{
      const big=s.casts%stat(u,'NumCastsForChandelier',5,5,1)===0;
      lock(ctx,u,big?55:30);
      after(ctx,u,big?54:5,now=>{
        const pool=nearest(now,u);
        if(big){
          for(const p of pool)damage(now,u,p,stat(u,'ChandelierDamage',400,640,9999)*ap(u)*Math.max(.01,1-.1*now.D(p,v)));
        }else if(pool.length){
          if(pool.includes(v))pool.unshift(...pool.splice(pool.indexOf(v),1));
          for(let j=0;j<3;j++)damage(now,u,pool[j%pool.length],stat(u,'APDamage',110,165,1500)*ap(u));
        }
      });
      break;
    }
    case 'Evelynn':{
      lock(ctx,u,19,18);
      after(ctx,u,7,now=>{
        const xy=p=>[p.c+(p.r%2)*.5,p.r*Math.sqrt(.75)];
        const [sx,sy]=xy(u),[x,y]=xy(v),d=Math.hypot(x-sx,y-sy)||1;
        const ax=(x-sx)/d,ay=(y-sy)/d;
        damage(now,u,v,stat(u,'DamageTarget',230,345,550)*ap(u));
        for(const p of foes(now,u))if(p!==v){
          const [px,py]=xy(p),dx=px-x+ax*100/215,dy=py-y+ay*100/215,r=Math.hypot(dx,dy);
          if(r<=1.5&&ax*dx+ay*dy>=Math.cos(100*Math.PI/180)*r)
            damage(now,u,p,stat(u,'DamageNonTarget',90,135,215)*ap(u));
        }
      });
      break;
    }
    case 'Qiyana':{
      const epoch=Math.floor((ctx.t-1)/45);
      const draw=ctx.uniform?.(ctx.seed,u.i,0xabc000+epoch);
      // Independent Gold chance; the resolved colour still provides its
      // ordinary combat effect. No change to the player's economy here.
      u.gold=(ctx.uniform?.(ctx.seed,u.i,0xabd000+epoch)??1)<stat(u,'GoldChanceIndependent',.10,.10,.20);
      const colour=['Red','Green','Blue'][draw==null?epoch%3:Math.floor(draw*3)];
      u.green=colour==='Green';
      const raw=(stat(u,'DamageAD',210,315,475)*ad(u)+stat(u,'DamageAP',30,45,70)*ap(u))*(colour==='Red'?1.2:1);
      const key=group(u),wave=n=>row(u,n,'physical','spell',key);
      const moved=(Aim.dashWave||Aim.castWave)(ctx,u,v,wave(raw),wave(raw/2),colour);
      const dt=moved?12:0;
      after(ctx,u,12+dt,now=>{
        now.launch?.(u,group(u),v);
        if(u.gold)now.reward?.(u,'gold',1,'姬亞娜 · 金色圓環');
      });
      lock(ctx,u,34+dt,26+dt);
      if(colour==='Blue')after(ctx,u,26+dt,()=>{u.mana+=10*(u.manaFactor??1)});
      break;
    }
    case 'Aurora':{
      lock(ctx,u,62);
      u.blinkAt=ctx.t;
      let mark=[],home=null;
      after(ctx,u,15,now=>{home=Aim.blink(now,u,v)});
      after(ctx,u,21,now=>{
        const pool=foes(now,u);
        if(pool.length)mark=Aim.beam(u,pool.includes(v)?v:pool[0],pool);
      });
      after(ctx,u,33,now=>{
        for(const [i,p] of mark.entries())damage(now,u,p,(i<2?stat(u,'PrimaryDamageAP',320,480,2000):stat(u,'AOEDamageAP',95,145,1500))*ap(u));
      });
      after(ctx,u,53,now=>Aim.back(now,u,home));
      break;
    }
  }
}
function act(ctx,u,v){
  const s=u.combat;
  if(!s||u.hp<=0||ctx.t<s.busyUntil||ctx.t<u.stun||ctx.t<u.stepUntil||!canTarget(ctx,u,v))return;
  if(u.en!=='Jhin'&&ctx.t>=s.ready&&u.mana>=cost(ctx,u)){
    cast(ctx,u,v);
    return;
  }
  if(s.next===null)s.next=windup(u);
  if(s.activeTime++>=Math.round(s.next)){
    s.next+=T/speed(u);
    shoot(ctx,u,v);
    if(u.en!=='Jhin'&&u.mana>=cost(ctx,u)&&s.ready===Infinity)s.ready=ctx.t+1;
  }
}
const Combatants=Object.freeze({init,tick,act,taken});
if(typeof module==='object'&&module.exports)module.exports=Combatants;
else root.Combatants=Combatants;
})(globalThis);
