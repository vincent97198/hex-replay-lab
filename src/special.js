// Supplemental abilities. Timing is in board ticks. Coefficients come from
// the unit's own pinned ability rows. Cast locks with no chrono are estimates.
(function(root){
'use strict';
const OT=typeof module==='object'?require('./overtime'):root.Overtime;
const G=typeof module==='object'?require('./guests'):root.Guests;
const H=typeof module==='object'?require('./hex'):root.Hex;
const skills={
 Zoe:'朝最遠敵人發射彈球。命中路徑上的第一人，擊殺後將溢傷彈給下一人。',
 RenataGlasc:'主目標疊兩層毒素，附近兩人各一層。毒素持續 15 秒，低星目標著迷時間加倍。',
 Camille:'扇形橫掃。原目標陣亡時鉤向下個目標，落地打擊。',
 Malzahar:'引導兩秒光束並引爆四次，降低周圍一格敵人的魔防。',
 Draven:'唱片命中後留下三秒漩渦，將傷害分攤至一格內的敵人。',
 Vayne:'受擊或施法時最多翻滾三格，減傷兩秒，冷卻四秒。施法後三次攻擊附帶最大生命真傷。',
 Taliyah:'投擲三枚岩石。每第三次施法改為沿直線滑行並擊飛，三星每次觸發。安可曲追加岩石或浪潮。',
 Graves:'強化下兩擊，衝向敵人並扇形散射五發子彈，每發觸發 40% 命中特效。擊殺追加一次強化。',
 Briar:'自療並撲向三格內最遠的敵人，造成範圍傷害，接著加速連擊三次。',
 Gnar:'每第三次攻擊擲出巨石並永久提升攻速。'
};
const val=(u,k)=>u.ability[k][u.star-1];
const up=seconds=>Math.max(1,Math.ceil(seconds*30-.06));
const grid=Array.from({length:56},(_,i)=>({c:i%7,r:Math.floor(i/7)}));
const open=(ctx,p)=>!ctx.alive.some(x=>x.hp>0&&!ctx.D(x,p));
const xy=p=>[p.c+(p.r%2)/2,p.r*Math.sqrt(.75)];
const gap=(a,b)=>Math.hypot(xy(a)[0]-xy(b)[0],xy(a)[1]-xy(b)[1]);
const flight=(a,b,speed)=>up(215*gap(a,b)/speed);
const eligible=(c,u,v)=>v&&v.hp>0&&u.team!==v.team&&!(v.gearHiddenUntil>c.t);
function pool(c,u,at=u,n=20){
  return c.alive.filter(p=>eligible(c,u,p)&&c.D(p,at)<=n)
    .sort((a,b)=>c.D(a,at)-c.D(b,at)||a.tie-b.tie);
}
function later(c,u,dt,fn,flight=false){
  (c.queue[c.t+dt]??=[]).push({release:now=>{if(flight||u.hp>0)fn(now)}});
}
function hit(c,u,v,n,type='magic',kind='spell',id=++u.combat.sequence,at=null,meta){
  if(eligible(c,u,v)&&!(kind==='attack'&&v.untargetable))c.hit(u,v,n,type,kind,0,1,id,at,meta);
}
function line(c,u,v,cone=false){
  const [x,y]=xy(u),[tx,ty]=xy(v),len=Math.hypot(tx-x,ty-y)||1;
  return pool(c,u).filter(p=>{
    const [a,b]=xy(p),along=((a-x)*(tx-x)+(b-y)*(ty-y))/len;
    const side=Math.abs((a-x)*(ty-y)-(b-y)*(tx-x))/len;
    return along>0&&(cone?along<=2.1&&side<=1.2*along+.01:side<=.500001);
  }).sort((a,b)=>gap(u,a)-gap(u,b)||a.tie-b.tie);
}
function hop(c,u,v,away=false){
  const opts=H.neighbors(away?u:v).filter(p=>open(c,p))
    .sort((a,b)=>away?c.D(b,v)-c.D(a,v):c.D(a,u)-c.D(b,u));
  if(opts[0]){c.move(u,opts[0],true);u.path=[];return true}
  return false;
}
function tumble(c,u,v){
  const s=u.combat;
  if(s.tumble>c.t||!v||u.stun>c.t||u.stepUntil>c.t)return;
  s.tumble=c.t+30*val(u,'TumbleCooldown');
  s.durabilityUntil=c.t+30*val(u,'DurabilityDuration');
  const base=val(u,'TumbleDurability');
  // GenericCalc1 / GenericCalc2 in DA_Vayne19.ability.calcs.
  s.durability=base*u.ap/(1-base+base*u.ap);
  const threats=pool(c,u),safety=p=>Math.min(...threats.map(e=>c.D(e,p)));
  const dest=grid.filter(p=>open(c,p)&&c.D(u,p)<=val(u,'MaxTumbleHexDistance')&&c.D(v,p)<=u.range)
    .sort((a,b)=>safety(b)-safety(a)||c.D(b,v)-c.D(a,v)||c.D(a,u)-c.D(b,u))[0];
  if(dest){
    c.move(u,dest,true);u.path=[];
    s.busyUntil=Math.max(s.busyUntil,c.t+up(.2224));
  }
}
function init(u){
  G.init(u);
  u.combat.extra=0;
  if(u.en==='Gnar')u.mana=3;
  if(u.en==='Zoe')u.combat.balls=new Map();
  if(u.en==='Briar')u.combat.mpa=10;
}
function tick(c,u){
  const s=u.combat;
  if(u.en==='Gnar')return;
  G.tick(c,u);
  if(u.en==='Camille'&&s.last?.hp<=0&&u.stun<=c.t&&u.stepUntil<=c.t&&!(s.hookUntil>c.t)){
    const p=pool(c,u).find(x=>!x.untargetable);
    if(!p)return;
    const dt=up(.0922)+flight(u,p,3600);
    s.last=p;s.hookUntil=c.t+dt+up(.2191);
    s.busyUntil=Math.max(s.busyUntil,s.hookUntil);
    later(c,u,dt,now=>{
      if(!eligible(now,u,p)||p.untargetable||u.stun>now.t)return;
      if(now.D(u,p)>1&&!hop(now,u,p))return;
      u.target=p;
      later(now,u,up(.2191),land=>{
        if(land.D(u,p)<=1)hit(land,u,p,val(u,'PassiveDamage')*u.adFactor,'physical');
      });
    });
  }
  if(u.en==='Vayne'&&s.roll){s.roll=false;tumble(c,u,u.target)}
}
function buff(u,n,speed){
  const s=u.combat;
  if(s.extra<=0){s.speed=speed;u.speedFactor+=speed}
  s.extra+=n;
}
function paddle(c,u,origin,targets,amount){
  const [v,...next]=targets.filter(p=>eligible(c,u,p));
  if(!v)return;
  const id=++u.combat.sequence,at=c.t;
  later(c,u,flight(origin,v,2500),now=>{
    if(!eligible(now,u,v))return;
    if(next.length)u.combat.balls.set(id,{v,next});
    hit(now,u,v,amount,'magic','spell',id,at);
    // Damage and KO are resolved in the current frame after the launch queue.
    if(next.length)later(now,u,1,()=>u.combat.balls.delete(id),true);
  },true);
}
function poison(c,u,v,stacks,ap){
  if(!eligible(c,u,v))return;
  const n=stacks*val(u,'ToxinDamageAP')*ap/60;
  v.poison=c.t+450;c.captivate(v,u.star>v.star?6:3);
  for(let i=1;i<=60;i++)later(c,u,Math.ceil(i*7.5),now=>hit(now,u,v,n),true);
}
function stones(c,u,v,ap){
  // CD_Taliyah19_SmallCast contains separate launch marks for EncoreRock.
  const s=u.combat;
  s.busyUntil=c.t+up(1.9113);s.manaUntil=s.busyUntil-1;
  for(const [amount,times] of [[1,[.2171,.6538,1.0691]],[u.encore,[.4104,.8954,1.303]]]){
    if(!amount)continue;
    for(const at of times)later(c,u,up(at),now=>{
      const p=eligible(now,u,v)?v:pool(now,u)[0];
      if(!p)return;
      const raw=val(u,'SmallSpellDamageAP')*ap*amount,launched=now.t;
      later(now,u,flight(u,p,2100),land=>hit(land,u,p,raw,'magic','spell',undefined,launched),true);
    });
  }
}
function surf(c,u,v,ap){
  const s=u.combat;
  later(c,u,up(1.3191),now=>s.shadowUntil=now.t+2);
  later(c,u,up(1.3488),now=>{
    const p=eligible(now,u,v)?v:pool(now,u)[0];
    if(!p)return;
    const src={c:u.c,r:u.r},targets=line(now,u,p),last=targets.at(-1)||p;
    const duration=flight(src,last,1600),launched=now.t;
    s.shadowUntil=now.t+duration;s.busyUntil=s.shadowUntil+up(.5807);s.manaUntil=s.busyUntil-1;
    for(const q of targets){
      const dt=flight(src,q,1600),raw=ap*(val(u,'SpellDamageAP')+q.max*val(u,'PercentMaxHPDamageAP'));
      later(now,u,dt,land=>{
        if(!eligible(land,u,q))return;
        hit(land,u,q,raw,'magic','spell',undefined,launched);
        if(!land.unstoppable?.(q)){
          const base=up(val(u,'KnockupDuration')),ticks=land.ccTicks?.(base)??base;
          if(ticks<=0)return;
          q.stun=Math.max(q.stun||0,land.t+ticks);
          land.evt('stun',u,q,{value:ticks/30});
        }
      },true);
      if(u.encore)later(now,u,dt+up(.2),land=>hit(land,u,q,raw*u.encore,'magic','spell',undefined,launched+up(.2)),true);
    }
    later(now,u,duration,land=>{
      const dest=H.neighbors(last).filter(q=>open(land,q))
        .sort((a,b)=>gap(b,src)-gap(a,src))[0];
      if(dest){land.move(u,dest,true);u.path=[]}
    });
  });
}
function cast(c,u,v){
  const s=u.combat,V=k=>val(u,k),ad=u.adFactor,ap=u.ap;
  u.mana=Math.max(0,u.mana-c.maxMana(u));s.casts++;s.ready=Infinity;
  s.busyUntil=c.t+u.lock;s.manaUntil=s.busyUntil-1;s.activeTime=0;s.next=null;
  c.cast(u,v);
  switch(u.en){
    case 'Zoe':{
      // The outbound projectile does no damage. Choose the line on redirect.
      later(c,u,up(1.3167+.0291),now=>{
        const far=pool(now,u).at(-1);
        if(far)paddle(now,u,u,line(now,u,far),V('SpellDamageAP')*ap);
      });
      break;
    }
    case 'RenataGlasc':{
      const dt=up(.1974)+flight(u,v,1800);
      s.busyUntil=c.t+Math.max(up(.9328),dt)+up(.6578);s.manaUntil=s.busyUntil-1;
      later(c,u,up(.1974),now=>{
        later(now,u,flight(u,v,1800),land=>{
          if(!eligible(land,u,v))return;
          poison(land,u,v,2,ap);
          const nearby=pool(land,u,v).filter(p=>p!==v)
            .sort((a,b)=>Number(a.poison>land.t)-Number(b.poison>land.t));
          for(const q of nearby.slice(0,2))
            later(land,u,flight(v,q,1800),next=>poison(next,u,q,1,ap),true);
        },true);
      });
      break;
    }
    case 'Camille':
      later(c,u,up(.5251),now=>{for(const p of line(now,u,v,true))hit(now,u,p,V('ADDamage')*ad+V('APDamage')*ap,'physical')});
      break;
    case 'Malzahar':
      s.busyUntil=c.t+61;s.manaUntil=c.t+60;
      for(let i=1;i<=8;i++)later(c,u,Math.ceil(i*7.5),now=>{
        if(!eligible(now,u,v))return;
        hit(now,u,v,V('DamageAP')*ap/8);
        if(i%2===0)for(const p of pool(now,u,v,1)){
          p.gear.shredUntil=now.t+120;hit(now,u,p,V('SecondaryDamageAP')*ap);
        }
      });
      break;
    case 'Draven':{
      later(c,u,up(.6566),now=>{
        // Blade accelerates from 1500 to 2500 in 0.5 s, covering 1000 units.
        const distance=gap(u,v)*215,launched=now.t;
        const travel=distance<=1000?(Math.sqrt(1500**2+4000*distance)-1500)/2000:.5+(distance-1000)/2500;
        later(now,u,up(travel),land=>{
          if(!eligible(land,u,v))return;
          hit(land,u,v,V('BladeDamage')*ad,'physical','spell',undefined,launched);
          for(let i=1;i<=6;i++)later(land,u,15*i,tick=>{
            const group=pool(tick,u,v,1);
            for(const p of group)hit(tick,u,p,(V('BladeRiftPerSecondAD')*ad+V('BladeRiftPerSecondAP')*ap)/2/group.length,'physical');
          },true);
        },true);
      });
      break;
    }
    case 'Vayne':tumble(c,u,v);s.extra=V('NumAttacks');break;
    case 'Taliyah':
      if(s.casts%V('WaveEveryNthCast')!==0)stones(c,u,v,ap);
      else surf(c,u,v,ap);
      break;
    case 'Graves':buff(u,V('NumAttacks'),V('AttackSpeed'));break;
    case 'Briar':{
      c.hp(u,V('HealFrenzyAP')*ap);
      const far=pool(c,u,u,V('HexRangeSnack')).at(-1)||v;
      const long=c.D(u,far)>1;
      s.busyUntil=c.t+up(.191)+up(long?.9422:.8003);s.manaUntil=s.busyUntil-1;
      later(c,u,up(.191)+up(long?.6731:.5311),now=>{
        if(now.D(u,far)>1)hop(now,u,far);
        for(const p of pool(now,u,far,V('HexRangeAOE')))hit(now,u,p,V('DamageAOE_AD')*ad,'physical');
        buff(u,V('NumFrenzyAttacks'),V('FrenzyAS'));
      });
      break;
    }
  }
}
function volley(c,u,v,id,raw){
  const n=val(u,'NumMissiles'),weight=val(u,'OnHitEffectivenessPerBullet');
  const [x,y]=xy(u),[tx,ty]=xy(v),theta=Math.atan2(ty-y,tx-x);
  const half=Math.atan2(val(u,'ConeWidth')/2,215*u.range),at=c.t;
  const near=pool(c,u,u,u.range).filter(p=>!p.untargetable);
  for(let i=0;i<n;i++){
    const angle=theta+half*(2*i/(n-1)-1),dx=Math.cos(angle),dy=Math.sin(angle);
    const p=near.find(q=>{
      const [a,b]=xy(q);
      return (a-x)*dx+(b-y)*dy>0&&Math.abs((a-x)*dy-(b-y)*dx)<=.500001;
    })??(near.includes(v)?v:null);
    if(!p)continue;
    const group=i?++u.combat.sequence:id;
    later(c,u,flight(u,p,2500),land=>hit(land,u,p,raw,'physical','attack',group,at,{onHit:weight,shot:id}),true);
  }
}
function act(c,u,v){
  const s=u.combat;
  if(c.t<s.busyUntil||u.stepUntil>c.t||u.stun>c.t||!eligible(c,u,v)||v.untargetable||c.D(u,v)>u.range)return;
  s.last=v;
  if(u.en!=='Gnar'&&c.t>=s.ready&&u.mana>=c.maxMana(u)){cast(c,u,v);return}
  if(s.next===null)s.next=Math.max(1,Math.round(u.release/Math.max(1,OT.speed(u,.1)/u.as)));
  if(s.activeTime++<Math.round(s.next))return;
  s.next+=30/OT.speed(u,.1);
  v=c.pickAttack?.(u,v)??v;
  if(!eligible(c,u,v)||v.untargetable)return;
  const id=++s.shots,bonus=c.attack(u,id,1,v)??0,V=k=>val(u,k),ad=u.adFactor;
  let raw=u.ad*ad,shoot=true,extra=0,velocity=u.projectile;
  if(u.en==='Gnar'){
    u.mana=3-id%3;
    if(id%3===0){raw=V('ADDamage')*ad;velocity=1800;u.speedFactor+=V('AttackSpeedAP')*u.ap}
  }else if(s.extra>0){
    if(u.en==='Vayne'){raw=V('DamageAD')*ad;extra=V('PercentMaxHealthDamage')*v.max;velocity=3100}
    if(u.en==='Briar')raw=V('DamageFrenzyAD')*ad;
    if(u.en==='Graves'){
      shoot=false;
      const damage=V('ADDamage')*ad+V('APDamage')*u.ap;
      if(c.D(u,v)>1){
        s.busyUntil=c.t+up(.3964);
        later(c,u,up(.3964),now=>{
          if(!eligible(now,u,v))return;
          if(now.D(u,v)>1)hop(now,u,v);
          volley(now,u,v,id,damage);
        });
      }else volley(c,u,v,id,damage);
    }
    if(--s.extra===0&&s.speed){u.speedFactor-=s.speed;s.speed=0}
  }
  if(shoot){
    const specialBolt=u.trickshot&&(extra>0||u.en==='Gnar'&&id%3===0);
    const trueRate=extra>0?V('PercentMaxHealthDamage'):0;
    const at=c.t,apply=now=>{
      if(specialBolt&&eligible(now,u,v)&&!v.untargetable){
        const bands=typeof module==='object'?require('./ensembles'):root.Ensembles;
        bands.ricochet(now,u,v,raw,'physical','attack',[],{speed:extra?1900:1800,trueRate});
      }
      hit(now,u,v,raw,'physical','attack',id,at,{onHit:1,shot:id,skipRicochet:!!specialBolt});
      if(extra&&!v.untargetable)hit(now,u,v,extra,'true','spell',id,at,{onHit:0,shot:id,skipRicochet:true});
    };
    if(velocity)later(c,u,flight(u,v,velocity),apply,true);
    else apply(c);
  }
  if(u.en!=='Gnar'&&u.mana<c.maxMana(u)){
    u.mana+=(s.mpa+bonus)*u.manaFactor;
    if(u.mana>=c.maxMana(u))s.ready=c.t+1;
  }
}
function onKill(ctx,u,v,overkill,finalHit){
  if(u.en==='Graves')buff(u,val(u,'ExtraAttackPerKill'),val(u,'AttackSpeed'));
  if(u.en!=='Zoe'||!(overkill>0)||finalHit?.kind!=='spell')return;
  const ball=u.combat.balls.get(finalHit.group);
  if(!ball||ball.v!==v)return;
  u.combat.balls.delete(finalHit.group);
  const share=finalHit.total>0?finalHit.n/finalHit.total:1;
  const amount=Math.min(finalHit.n??Infinity,overkill*share);
  if(amount>0)paddle(ctx,u,v,ball.next,amount);
}
const Special={init,tick,act,skills,onKill,taken(c,u){if(u.en==='Vayne')u.combat.roll=true}};
if(typeof module==='object')module.exports=Special;else root.Special=Special;
})(globalThis);
