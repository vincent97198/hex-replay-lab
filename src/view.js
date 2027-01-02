'use strict';
const $=id=>document.getElementById(id), can=$('map'), g=can.getContext('2d');
const colors=['#ff927c','#56e3c2'],names=['上方','下方'];
const fmt=x=>Math.round(x).toLocaleString('en-US'), sec=t=>(t/30).toFixed(2)+'s';
const rad=Math.PI/180, cx=u=>62+u.c*96+(u.r%2)*48,cy=u=>61+u.r*83.14;
const coord=p=>String.fromCharCode(65+p.c)+(p.r+1);
let battle,units,frames,events,limit,position=0,playing=false,previous=null,mode=0,selected=-1,show=true;
let cw,ch,scale,ox,oy,tabTime=-1,formation;
let reserves=[],editTeam=1,ready=false,teamSettings=[{},{}];
let grab=null,editing=false,dropPreview=null;
let critSeed=1,tieSeed=19,side='A';
const skill={
  trainingDummy:'假人不會自行移動、普攻或施法。可穿戴裝備與徽章，不佔人口。',
  jhin:'普攻與小提琴齊射，第四擊強化。第四輪進入穿透階段。',
  lucian:'朝相鄰空格衝刺，保留原目標並連射兩發。安可曲另加兩發。模型優先減少貼身敵人，再選側移或後撤。無合適空格時原地射擊。',
  mel:'飛彈分攤給最近的三名敵人。每名敵人獨立累積藍調，每三層增加 5% 此技能傷害。',
  smeech:'旋轉攻擊兩格內敵人，獲得魔法護盾並連擊四次。每次普攻抽取節拍，累計釋放節拍達標後，記錄本場獲得的徽章。',
  vladimir:'攻擊最近三個目標並使其著迷，每第五次施法（三星為每次）改為全場吊燈。依距離衰減，附帶自身全能吸血。',
  galio:'獲得 4 秒護盾，對已造成最多傷害的可選敵人造成魔法傷害並擊暈 1 秒。',
  ksante1:'先獲得 4 秒護盾，再推開目標，碰撞的敵人暈眩 1.25 秒。落地後嘲諷鄰格敵人並重擊原目標。受阻時不穿過棋子。',
  nasus:'5 秒領域內持續自療、群療並傷害兩格內敵人，使最大生命低於自己的敵人著迷。',
  thresh:'每 6 秒使遠處敵人著迷。主動治療並吸取最多 3 名附近敵人的最大生命，吸取期間獲得 15% 減傷。',
  evelynn:'開場跳到目標背後。至少有 3 名其他隊友存活時，前 15 秒隱蔽並減傷。半圓斬擊無視 35% 魔防。',
  kennen:'無魔力。每次受擊扣除固定傷害，每秒對鄰格敵人施放電擊。',
  ekko:'將失去生命的 35% 分 4 秒回復。施法取回未結算的回溯量，再治療並敲擊敵人。',
  gragas:'5 秒內持續回血，普攻附帶依最大生命與魔攻計算的魔法傷害。計入隊上三星 K/DA 數量。',
  qiyana:'可衝刺調整角度。波刃直線延伸到目標後兩格，主目標全傷，其他命中者半傷。同一波共用暴擊。紅環增傷 20%，綠環治療 20%，藍環回 10 魔力。',
  samira:'向目標連射 10 發。Renegade 生效時技能可暴擊。',
  aurora:'在四格內尋找攻擊直線並跳回。光束對線上生命值最高的兩個目標造成主要傷害，其餘傷害較低。'
};
skill.ksante2=skill.ksante1;
Object.assign(skill,{
  jinx:'依額外攻速增加火箭數，飛彈優先命中主目標，部分分給周圍及其他敵人。',
  vi:'為自己及鄰近隊友加盾，再對主目標連續重擊，並波及其兩格內的敵人。',
  shyvana:'生命降到門檻後變身，提高最大生命和攻速，每第三擊造成範圍魔傷。施法獲得 4 秒護盾。',
  ahri:'初始 6 團狐火，施法後增加至 14 團。心流時向目標發射愛心，狐火分給附近敵人。',
  lux:'光束分裂命中主目標和附近一名敵人，每次技能擊殺回復 8 魔力。',
  kaisa:'每第三次攻擊發出三枚飛彈。施法永久增加 15% 攻速。',
  lillia:'自療後攻擊目標周圍一格，降低敵人 10% 傷害增幅，持續 5 秒。',
  ezreal:'標記並引爆目標，波及鄰格。心鋼升級後增傷，每第三次擴大範圍。',
  yone:'依物攻或魔攻中較高者計算傷害。多段打擊後重斬主目標。心鋼升級後追加兩擊並忽略 30% 防禦。',
  braum:'獲得 4 秒護盾，猛擊地面對周圍敵人造成魔法傷害並暈眩 1 秒。'
});
for(const table of [Special,Carries,Legends,Defenders,Festival,globalThis.ExpansionTanks,globalThis.ExpansionCasts]){
  for(const [en,desc] of Object.entries(table?.skills||{}))skill[CHAMPS[en]?.id||en]=desc;
}
const traitNames={KDA:'K/DA',TrueDamage:'True Damage',RnB:'R&B',Classical:'古典樂',Jazz:'爵士',Slayer:'殺戮者',Renegade:'叛逆者',Heartsteel:'心鋼',Juggernaut:'重裝戰士',Frontman:'領銜主唱',Bodyguard:'保鑣',Arcanist:'奧術師',Encore:'安可',IonicSpark:'Ionic Spark',Prodigy:'神童',Hitmaker:'金曲製作人',Trickshot:'彈射射手',EDM:'電子舞曲',Swiftstriker:'迅捷先鋒',Choreographer:'編舞者',Pentakill:'殺五社',Rock:'搖滾',Hyperpop:'超流行',BeachPop:'海灘流行樂',Manager:'經紀人',GuFeng:'古風'};
for(const [k,v] of Object.entries(TRAIT_INFO))traitNames[k]=v.name;
const showTrait=(k,team)=>thumb('trait_'+k)+(traitNames[k]||k)+' '+battle.active[team][k]+(k==='KDA'?'★':'');
const tagLine=team=>Object.keys(battle.active[team]).map(k=>showTrait(k,team)).join('、');
const colorsFor=i=>colors[units[i].team];
function positionOf(u,t){
  let x=cx(u),y=cy(u);
  if(u.move){
    const m=u.move,s=Math.min(1,(t-m.start)/m.duration),d=m.dash?s:s*s*(3-2*s);
    x=cx(m.origin)*(1-d)+x*d;y=cy(m.origin)*(1-d)+y*d;
    if(m.jump)y-=Math.sin(Math.PI*s)*45;
  }
  return [x,y];
}
function hex(x,y,size){
  g.beginPath();
  for(let k=0;k<6;k++)g.lineTo(x+Math.cos((60*k-30)*rad)*size,y+Math.sin((60*k-30)*rad)*size);
  g.closePath();
}
function stroke(x1,y1,x2,y2,color,w=2,dash=[]){
  g.beginPath();g.moveTo(x1,y1);g.lineTo(x2,y2);g.strokeStyle=color;g.lineWidth=w;
  g.setLineDash(dash);g.stroke();g.setLineDash([]);
}
function text(x,y,str,color,size=16){
  str=globalThis.SiteLocale?.translate(str)??str;
  g.font='bold '+size+'px "Segoe UI","Microsoft JhengHei",sans-serif';g.textAlign='center';
  g.lineWidth=4;g.strokeStyle='#0c121c';g.strokeText(str,x,y);g.fillStyle=color;g.fillText(str,x,y);
}
function render(){
  if(!battle||!scale)return;
  const t=Math.floor(position),f=frames[t];
  // The editor flag is updated by panel() after drawing. Derive this frame's
  // state directly so seeking to zero restores the manual item hit boxes.
  const opening=position===0&&!playing;
  if(selected>=f.length||(!t&&selected>=formation.length))selected=formation.length?0:-1;
  const sel=f[selected];
  const pos=f.map(u=>positionOf(u,position));
  const recent=events.filter(e=>e.t<=position && e.t>position-24);
  g.setTransform(1,0,0,1,0,0);g.clearRect(0,0,can.width,can.height);
  g.setTransform(scale,0,0,scale,ox,oy);
  const back=['#251f27','#14282d'];
  for(let r=0;r<8;r++)for(let c=0;c<7;c++){
    const x=cx({c,r}),y=cy({r});
    hex(x,y,53);g.fillStyle=back[+(r>=4)];g.fill();
    g.strokeStyle=r>=4?'#29454a':'#40313c';g.lineWidth=1.6;g.stroke();
    if(globalThis.BandControls)BandControls.paintHex(c,r,x,y);
    if(grab?.moving){
      g.fillStyle=r<4?'#ff927c10':'#68f4cd0a';g.fill();
      g.strokeStyle=r<4?'#95685e':'#569b92';g.lineWidth=2;g.stroke();
    }
    if(dropPreview?.c===c&&dropPreview.r===r){
      g.fillStyle='#70efce45';g.fill();
      g.lineWidth=4;g.strokeStyle='#70efce';g.stroke();
    }
    if(c===(r%2?0:6))text(r%2?27:720,y+5,String(r+1),'#657487',15);
  }
  // Show trajectory without revealing any future targeting decisions.
  if(show&&sel){
    const moves=events.filter(e=>e.a===selected&&e.t<=position&&(e.type==='move'||e.type==='jump'));
    for(const m of moves){
      stroke(cx(m.origin),cy(m.origin),cx(m.to),cy(m.to),'#ecf5ffbb',3,[5,5]);
      g.beginPath();g.arc(cx(m.origin),cy(m.origin),5,0,Math.PI*2);g.fillStyle='#ecf5ff';g.fill();
    }
    if(sel.hp>0){
      for(const p of sel.stepsLeft){
        g.beginPath();g.arc(cx(p),cy(p),7,0,Math.PI*2);g.fillStyle='#ffcf77';g.fill();
      }
      if(sel.target>=0)stroke(...pos[selected],...pos[sel.target],'#ffd685',3.6,[8,4]);
    }
  }
  const damage=new Map(),cast=new Set(),fall=new Set();
  for(const e of recent){
    const age=position-e.t;
    if(e.type==='cast'&&age<12)cast.add(e.a);
    if(e.type==='ko')fall.add(e.b);
    if(e.type!=='hit'||age>18)continue;
    if(age<8){
      const [sx,sy]=pos[e.a],[tx,ty]=pos[e.b];
      g.globalAlpha=.88*(1-age/8);
      stroke(sx,sy,tx,ty,e.dtype==='magic'?'#b8a3ff':colorsFor(e.a),e.kind==='attack'?2.5:5);
      g.globalAlpha=1;
    }
    const hit=damage.get(e.b)||{n:0};
    damage.set(e.b,{n:hit.n+e.value,age,magic:e.dtype==='magic',crit:hit.crit||e.critical});
  }
  f.forEach((u,i)=>{
    let [x,y]=pos[i];
    if(u.hp<=0){
      if(fall.has(i))text(x,y+7,'×',colorsFor(i),34);
      return;
    }
    const color=colorsFor(i), active=i===selected;
    g.save();
    if(grab?.moving&&i===grab.i)g.globalAlpha=.22;
    if(active || cast.has(i)){
      g.shadowColor=active?'#ffce71':'#c5aaff';g.shadowBlur=12;
      hex(x,y,53);g.lineWidth=3;g.strokeStyle=active?'#ffd481':'#d4b9ff';g.stroke();g.shadowBlur=0;
    }
    hex(x,y,48);g.save();g.clip();
    const face=formation[i]||units[i];
    const editableRank=opening&&!!formation[i]&&!!globalThis.StarControl;
    drawToken(g,face,x,y,opening?null:u,units[i].formEn,editableRank);
    if(damage.get(i)?.age<4){g.fillStyle='#ffffff48';g.fillRect(x-42,y-49,84,98)}
    g.restore();
    g.strokeStyle=color;g.lineWidth=2.6;g.stroke();
    if(editableRank)StarControl.paint(g,i,x,y);
    if(globalThis.BandControls)BandControls.paintUnit(units[i],x,y);
    if(opening&&typeof Transfer!=='undefined'&&formation[i])Transfer.draw(g,i,x,y);
    if(u.taunted&&!u.stun)text(x,y-12,'嘲諷','#ffcf8b',14);
    if(u.hidden||u.stun){
      if(u.stun)text(x,y-11,'暈眩','#ffe695',15);
      else {g.setLineDash([4,4]);hex(x,y,44);g.strokeStyle='#dfbeff';g.lineWidth=2;g.stroke()}
    }
    if(show&&sel?.hp>0&&sel.target===i){
      hex(x,y,51);g.strokeStyle='#ffd481';g.lineWidth=3;g.setLineDash([5,4]);g.stroke();
    }
    g.fillStyle='#070e16';g.fillRect(x-36,y+37,72,10);g.fillStyle=color;
    g.fillRect(x-34,y+39,68*u.hp/u.max,6);
    if(u.shield>0){g.fillStyle='#e0f0ff';g.fillRect(x-34,y+35,68*Math.min(1,u.shield/u.max),3)}
    g.restore();
  });
  drawSkillEffects(recent,pos,damage);
  if(grab?.moving){
    const {x,y,i,to}=grab;
    g.save();
    if(to){
      hex(cx(to),cy(to),52);
      g.strokeStyle='#ffe6a5';
      g.fillStyle=g.strokeStyle+'33';g.fill();g.lineWidth=5;g.stroke();
    }
    hex(x,y,50);g.shadowColor='#000';g.shadowBlur=16;g.fillStyle='#192435';g.fill();
    g.save();g.clip();drawToken(g,formation[i]||units[i],x,y);g.restore();
    g.strokeStyle='#ffd580';g.lineWidth=3;g.stroke();g.restore();
  }
  if(position>0){
    for(const [i,d] of damage){
      if(d.n<1)continue;
      const [x,y]=pos[i];g.globalAlpha=Math.min(1,(19-d.age)/8);
      text(x,Math.max(23,y-29-d.age*1.4),(d.crit?'✦':'−')+fmt(d.n),d.crit?'#ffe150':d.magic?'#d2b8ff':'#ffdda0',d.n>240?24:18);
      g.globalAlpha=1;
    }
  }
  if(t!==tabTime){tabTime=t;panel(t,f)}
}
function resize(){
  let b=can.getBoundingClientRect(),d=Math.max(1.6,devicePixelRatio);
  can.width=cw=Math.round(b.width*d);can.height=ch=Math.round(b.height*d);
  scale=Math.min(cw/748,ch/704);ox=(cw-748*scale)/2;oy=(ch-704*scale)/2;render();
}
const nav=[...document.querySelectorAll('nav button')];
function label(i){return i<0?'等待':units[i].name}
function temporarySource(item){
  return item.source+' · '+(item.t===0?'開場':sec(item.t))+'取得';
}
function gearRow(item,j,manual){
  const {name,temp}=item;
  const hint=name+' · '+(temp?'臨時裝備 · '+temporarySource(temp)+' · ':'')+Equipment.catalog[name].desc;
  if(!temp&&editing&&manual[j]===name){
    return '<span class="worn"><button data-worn="'+j+'" title="'+hint+'">'+thumb(name)+'<span>'+name+'</span></button>'+
      '<button class="eject" data-unwear="'+j+'" aria-label="卸下 '+name+'" title="卸下 '+name+'">×</button></span>';
  }
  // Read-only entries deliberately have no button or data-worn attribute.
  return '<span class="worn"><span class="gearLabel'+(temp?' temporary':'')+'" title="'+hint+'">'+
    thumb(name)+(temp?'<b>臨</b>':'')+'<span>'+name+'</span></span></span>';
}
function battleResult(b,simulation=false){
  if(b.winner===0||b.winner===1)return names[b.winner]+'獲勝'+(simulation?' · 模擬':'');
  if(b.outcome==='timeout')return '超時雙敗';
  if(b.outcome==='mutual')return '同歸於盡 · 雙敗';
  return b.outcome==='cutoff'?'測試截短':b.winner===null?'時間到':'雙敗';
}
function overtimeLabel(state){return '加時 '+state.stack+'/15'}
function scoreStatus(t,status){
  // Use the displayed frame even when paused, scrubbing or replaying a finished round.
  const state=globalThis.Overtime?.at(t),bar=$('scoreBar'),values=$('otValues');
  $('status').textContent=state?overtimeLabel(state)+' · '+status:status;
  const stack=String(state?.stack??0);
  if(bar.dataset.stack===stack)return;
  bar.dataset.stack=stack;
  values.hidden=!state;
  if(!state)return;
  const multiplier=x=>'×'+x.toFixed(2);
  $('otPower').textContent=multiplier(state.mult);
  $('otRecovery').textContent=multiplier(state.recovery);
  $('otControl').textContent=state.immune?'免控（估）':'控制時間 '+multiplier(state.cc);
}
function panel(t,f){
  const open=position===0&&!playing;
  if(open!==editing){editing=open;document.dispatchEvent(new Event('editor-mode'))}
  const u=units[selected],v=f[selected];
  if(!playing)document.dispatchEvent(new Event('inspect-change'));
  $('up').textContent=f.filter((a,i)=>a.hp&&units[i].team===0).length;
  $('down').textContent=f.filter((a,i)=>a.hp&&units[i].team===1).length;
  document.querySelectorAll('#health i').forEach((node,k)=>{
    let sum=0,max=0;
    f.forEach((a,i)=>{if(units[i].team===k){sum+=a.hp;max+=a.max}});
    node.style.width=(max?100*sum/max:0)+'%';
  });
  $('slider').value=t;
  $('clock').innerHTML=sec(t)+' <small>/ '+sec(limit)+'</small>';
  scoreStatus(t,t===limit?battleResult(battle,true):(playing?'交戰中':t===0?$('up').textContent+' 對 '+$('down').textContent+' · 準備開戰':'已暫停'));
  $('play').textContent=playing?'Ⅱ 暫停':t===limit?'↻ 重播':t?'▶ 繼續':'▶ 開戰';
  if(!ready){
    $('status').textContent=!units.length?'加入雙方棋子':'請加入'+($('up').textContent==0?'上方':'下方')+'棋子';
    $('play').textContent='▶ 開戰';
  }
  $('settlement').hidden=!ready||t!==limit;
  $('inspect').hidden=!u;
  $('removeUnit').disabled=$('editUnit').disabled=!u||!!u.summoned;
  if(!u){
    $('tdCount').innerHTML=thumb('trait_TrueDamage')+'True Damage · 0';$('sideHint').textContent='未啟動';
    $('compare').disabled=true;$('list').innerHTML='';$('foot').textContent='';
    $('gear').innerHTML='';$('stripWorn').hidden=true;
    $('decision').textContent='從角色庫加入雙方棋子後即可開戰';
    document.dispatchEvent(new Event('opening-panel'));return;
  }
  $('portrait').innerHTML=thumb(u.formEn||u.en);
  $('selected').textContent=u.name;$('selected').style.color=colorsFor(selected);
  if(globalThis.StarControl)globalThis.StarControl.draw(u,v);
  else $('stars').textContent='★'.repeat(v.star||u.star);
  $('job').textContent=Hex.title(u);
  $('label').textContent=names[u.team]+' · '+(u.summoned?'召喚物':coord(formation[selected]));$('label').style.color=colorsFor(selected);
  $('removeUnit').hidden=!editing;
  if(!ready)$('decision').textContent='雙方都有人上場後即可開戰';
  else if(u.dummy)$('decision').textContent=skill.trainingDummy;
  else if(t===0){
    $('decision').innerHTML='<button id="review">看開場判定 →</button><b>等距索敵</b>坦克優先';
    $('review').onclick=()=>{nav[2].click();select(units.some(x=>x.id==='kennen')?units.findIndex(x=>x.id==='kennen'):selected);seek(1)};
  }else{
    const last=events.findLast(e=>e.t<=t && e.a===selected && e.type==='focus');
    const options=last?.ties?.length?' · 同距離 '+last.ties.map(label).join('、'):'';
    $('decision').innerHTML=!v.hp?'<b>已退場</b>擊倒 '+v.kills+' 名對手':v.target<0?'<b>索敵</b>等待可用目標':'<b>鎖定依據</b>'+(v.reason||'原目標仍在射程內')+options;
  }
  const flags=[v.hidden?'隱蔽':'',v.burn?'灼燒':'',v.captivated?'著迷':'',v.stun?'暈眩':'',v.taunted?'嘲諷':''].filter(Boolean);
  if(v.titan!=null)flags.push('泰坦 '+v.titan+'/25');
  if(u.en==='Jax')flags.push('累計攻速 +'+Math.round((v.jaxHaste||0)*100)+'%');
  if(v.fox)flags.push('狐火 '+v.fox+'/14'+(v.flow?' ✦':''));
  if(v.discs)flags.push('唱片 '+v.discs+'/5');
  $('detail').textContent='攻速 '+(v.attackSpeed??u.as).toFixed(2)+'　'+(v.mana!==null&&v.cap>0?(u.id==='smeech'?'計時 ':'魔力 ')+fmt(Math.min(v.cap,v.mana))+' / '+fmt(v.cap)+'　':'')+'治療 '+fmt(v.healed)+'　吸收 '+fmt(v.absorbed)+(flags.length?'　'+flags.join(' · '):'');
  const td=battle.active.map(x=>x.TrueDamage||0);
  $('tdCount').innerHTML=thumb('trait_TrueDamage')+'True Damage · '+(td[0]&&td[1]?td.join(' / '):Math.max(...td));
  const tdInfo=td.map((count,k)=>count?names[k]+' '+(teamSettings[k].tdSide||side)+' 面':'').filter(Boolean);
  $('sideHint').textContent=tdInfo.length?tdInfo.join(' / ')+' · 真傷 '+fmt(f.reduce((s,a,i)=>s+(units[i].td?a.traitDamage:0),0)):'尚未啟動';
  $('compare').disabled=!ready||!td.some(Boolean);
  const manual=formation[selected]?.items??[];
  const worn=(v.items??manual).map(name=>({name,temp:v.tempItems?.find(item=>item.name===name)}));
  const chance=v.critChance??.25;
  $('gear').innerHTML=worn.map((item,j)=>gearRow(item,j,manual)).join('')||'未裝備道具';
  $('stripWorn').hidden=!editing||manual.length<2;
  $('hp').textContent='生命 '+fmt(v.hp)+' / '+fmt(v.max)+(v.shield?'  +'+fmt(v.shield):'');
  $('hpFill').style.width=v.hp/v.max*100+'%';$('hpFill').style.color=colorsFor(selected);
  $('focus').textContent=!v.hp?sec(u.dead)+' 陣亡':v.stun?'暈眩中':v.target>=0?'鎖定 '+label(v.target):'射程 '+(v.range>8?'無限':v.range+' 格');
  $('metrics').innerHTML=[['累積傷害',fmt(v.damage)],['承受傷害',fmt(v.taken)],['移動格數',v.steps]].map(([s,n])=>'<div><small>'+s+'</small><b>'+n+'</b></div>').join('');
  const list=$('list');
  $('critbar').hidden=mode!==3;
  if(!mode){
    const ranked=f.map((a,i)=>({...a,i})).sort((a,b)=>b.damage-a.damage);
    const high=ranked[0].damage||1;
    list.innerHTML=ranked.map(a=>'<button data-i="'+a.i+'" class="'+(a.i===selected?'sel ':'')+(a.hp?'':'out')+'"><span class="dot" style="color:'+colorsFor(a.i)+'"></span>'+thumb(units[a.i].formEn||units[a.i].en)+'<span class="name">'+label(a.i)+(a.hp?'':' ×')+'</span><span class="bar"><i style="color:'+colorsFor(a.i)+';width:'+a.damage/high*100+'%"></i></span><span class="num">'+fmt(a.damage)+'</span></button>').join('');
  }else if(mode===4){
    const baseAD=v.star===4?u.ad:formation[selected]?.ad??u.ad;
    const attackSpeed=v.attackSpeed??(worn.some(item=>Equipment.catalog[item.name].key==='silvermere')?.5:
      u.en==='Jhin'?(v.star===3?1.04:.84):Math.min(5,u.as*v.speed));
    const rows=[['技能 · '+v.casts+' 次施法',skill[u.id]||'召喚物依羈絆規則攻擊。'],
      ['當前數值','物攻 '+fmt(baseAD*(v.ad+(u.en==='Jhin'?.8*Math.max(0,v.speed-1):0)))+'　魔攻 '+fmt(v.ap*100)+'%　攻速 '+attackSpeed.toFixed(2)+'　暴擊 '+fmt(chance*100)+'%'],
      ...(worn.length?worn.map(({name,temp})=>[name+(temp?' <small class="gearSource">臨時 · '+temporarySource(temp)+'</small>':''),Equipment.catalog[name].desc]):[['裝備','目前未裝備道具。']]),
      ['生效羈絆',u.activeTags.map(k=>showTrait(k,u.team)).join('、')||'無'],
      ['額外傷害','裝備直接傷害 '+fmt(v.itemDamage)+'　True Damage 真傷 '+fmt(v.traitDamage)],
      ['全隊羈絆',tagLine(u.team)]];
    list.innerHTML=skillHistory(t)+rows.map(([title,desc])=>'<div class="section"><strong>'+title+'</strong><br>'+desc+'</div>').join('');
  }else if(mode===3){
    $('critbar').textContent='暴擊率 '+Math.round(100*chance)+'% · 技能'+(v.canSpellCrit?'可':'不可')+'暴擊 · '+(critSeed===null?'平均傷害':v.crits+' / '+v.rolls+' 次暴擊');
    const rolls=events.filter(e=>e.t<=t&&e.type==='roll'&&e.a===selected).reverse();
    list.innerHTML=rolls.map(e=>{
      const action=e.kind==='attack'?'普攻':'技能';
      const result=e.critical?'<b class="gold">✦ 暴擊 ×'+e.mult.toFixed(2)+'</b>':'一般命中';
      const nashor=frames[e.t]?.[selected]?.nashor||0;
      const note=nashor&&e.critical&&e.kind==='attack'&&u.maxMana&&!/_(Ammo|Time)$/.test(u.role)?' · 納什額外 +'+(2*nashor)+' 魔力':'';
      return '<button data-t="'+e.t+'"><time>'+sec(e.t)+'</time><span class="detail">'+action+' → '+label(e.b)+'<span class="explain">抽值 '+(100*e.draw).toFixed(2)+'% · 門檻 '+Math.round(100*e.p)+'%'+note+'</span></span>'+result+'</button>';
    }).join('')||'<p class="sub">'+(critSeed===null?'平均傷害模式不抽取暴擊。':'此棋子尚無暴擊判定。')+'</p>';
  }else{
    const prevScroll=list.scrollTop;
    const history=events.filter(e=>e.t<=t && (mode===1?(special.includes(e.type)||e.type==='ko'||e.type==='jump'):e.a===selected&&['move','jump','dashBlocked','focus','wait'].includes(e.type))).reverse();
    list.innerHTML=history.map(e=>{
      let desc=e.dash?dashText(e):special.includes(e.type)?skillText(e):e.type==='focus'?(e.b<0?'等待目標':'鎖定 '+label(e.b))+'<span class="explain">'+e.why+'</span>':e.type==='wait'?'等待空格 '+coord(e.to):e.type==='ko'?'擊倒 '+label(e.b):e.type==='cast'?'施放技能':(e.type==='jump'?'跳躍 ':'移動 ')+coord(e.origin)+' → '+coord(e.to);
      return '<button data-a="'+e.a+'" data-t="'+e.t+'"><time>'+sec(e.t)+'</time><span style="color:'+colorsFor(e.a)+'">'+label(e.a)+'</span><span class="detail">'+desc+'</span></button>';
    }).join('')||'<p class="sub">'+(t?'目前沒有紀錄。':'開戰後會顯示'+(mode===2?'所選棋子的尋路和索敵。':'施法與擊倒時間。') )+'</p>';
    if(!playing)list.scrollTop=prevScroll;
  }
  if(editing)document.dispatchEvent(new Event('opening-panel'));
  $('foot').textContent=mode===4?'點紀錄跳到命中時刻。傷害含吸收，扣除溢傷。':mode===0?'點棋子查看技能與裝備 · 19.2b 近似模擬':mode===1?'點擊事件可跳回當時的棋盤。':mode===3?'抽值小於暴擊率即暴擊。同一波穿透只抽一次。':'A–G 由左到右，1–8 由上到下。點擊紀錄可回看。';
}
function select(i,focus=true){selected=i;if(focus&&editing&&formation[i])editTeam=formation[i].team;tabTime=-1;render()}
nav.forEach((b,i)=>b.onclick=()=>{mode=i;nav.forEach(n=>n.classList.toggle('active',n===b));$('list').scrollTop=0;select(selected)});
$('list').onclick=e=>{
  const btn=e.target.closest('button');if(!btn)return;
  if(btn.dataset.i!==undefined)select(+btn.dataset.i);
  else {
    if(btn.dataset.a!==undefined)selected=+btn.dataset.a;
    $('list').scrollTop=0;seek(+btn.dataset.t);
  }
};
let req;
function seek(t,paused=false){
  cancelAnimationFrame(req);playing=false;position=Math.max(0,Math.min(t,limit));tabTime=-1;render();
  if(!paused&&position===0)globalThis.RollControl?.arm();
}
function play(now){
  if(!playing)return;
  // The first animation timestamp can precede the click. Only compare frame timestamps.
  const elapsed=previous===null?0:Math.max(0,Math.min(100,now-previous));
  previous=now;
  position+=elapsed*30/1000*Number($('rate').value);
  if(position>=limit){seek(limit);return}
  render();req=requestAnimationFrame(play);
}
function toggle(){
  if(!battle||!ready)return;
  if(playing){seek(Math.floor(position),true);return}
  if(position>=limit)position=0;
  tabTime=-1;playing=true;previous=null;
  render();
  req=requestAnimationFrame(play);
}
function playRequested(){
  globalThis.RollControl?.beforePlay();
  toggle();
}
$('play').onclick=playRequested;
$('start').onclick=()=>seek(0);
$('end').onclick=()=>seek(limit);
$('slider').oninput=e=>seek(+e.target.value);
$('lines').onclick=()=>{show=!show;$('lines').setAttribute('aria-pressed',String(show));render()};
$('guideOpen').onclick=()=>{if(playing)toggle();$('guide').showModal()};
$('guideClose').onclick=()=>$('guide').close();
$('help').onclick=()=>{if(playing)toggle();$('about').showModal()};
$('close').onclick=()=>$('about').close();
document.onkeydown=e=>{
  if(document.querySelector('dialog[open]')||['INPUT','SELECT'].includes(e.target.tagName))return;
  if(grab||dropPreview||e.target.closest?.('#trayGrid button,#rollBar button,#oddsRefresh,#stars button,#rankActions button,#newStars button')||globalThis.Placement?.active())return;
  if(e.code==='Space'){e.preventDefault();playRequested()}
  if(e.key==='ArrowRight'||e.key==='ArrowLeft'){e.preventDefault();seek(Math.floor(position)+(e.key==='ArrowRight'?1:-1))}
};
$('policy').onchange=$('stage').onchange=()=>loadBoard(formation);
$('waveStyle').onchange=()=>{loadBoard(formation);$('about').close()};
function changeSide(value){
  if(value===side&&!teamSettings.some(s=>s.tdSide))return;
  teamSettings=teamSettings.map(s=>({...s,tdSide:''}));
  const end=position>=limit, last=position, wasPlaying=playing, i=selected, view=mode;
  side=value;loadBoard(formation);
  nav[view].click();select(i);seek(end?limit:Math.min(last,limit));
  if(wasPlaying&&position<limit)toggle();
}
$('sideA').onclick=()=>changeSide('A');
$('sideB').onclick=()=>changeSide('B');
function loadBoard(roster,waiting=reserves,reseed=false){
  for(const key of ['A','B'])$('side'+key).setAttribute('aria-pressed',String(teamSettings.every(opt=>(opt.tdSide||side)===key)));
  if(!roster[0]?.live)roster=roster.map(Loadout.row);
  if(roster.some(u=>u.star>Loadout.cap(u.en)))roster=roster.map(u=>u.star>Loadout.cap(u.en)?Loadout.row({...u,star:Loadout.cap(u.en)}):u);
  const width=+$('waveStyle').value||107.25;
  if(roster.some(u=>u.en==='Qiyana'&&u.waveWidth!==width))
    roster=roster.map(u=>u.en==='Qiyana'?{...u,waveWidth:width}:u);
  const playable=roster.some(u=>u.team===0)&&roster.some(u=>u.team===1);
  const pins=globalThis.Synergy?.pinSpotlights?.(roster,teamSettings)??teamSettings;
  const settings={teams:pins,policy:$('policy').value,critSeed,seed:tieSeed,side,stage:+$('stage').value};
  // Commit only after the whole new board can be rendered. A failed import
  // must leave both the old replay and its edit history intact.
  let next;
  if(playable)next=runBattle(roster,TRACES,settings);
  else{
    const base=roster.length?runBattle(roster,TRACES,{...settings,preview:true}):{units:[],active:[{},{}],opening:[]};
    next={...base,events:[],frames:[base.opening],ticks:0,winner:null};
  }
  if(grab&&can.hasPointerCapture?.(grab.id))can.releasePointerCapture(grab.id);
  grab=null;dropPreview=null;position=0;playing=false;
  teamSettings=globalThis.Opening?Opening.remember(pins,Opening.list(next)):pins;
  reserves=waiting;ready=playable;formation=roster;battle=next;
  ({units,frames,events,ticks:limit}=battle);
  const pick=$('optimTeam').options;
  if(pick)for(let k=0;k<2;k++)pick[k].textContent=names[k]+' '+roster.filter(u=>u.team===k).length+' 人';
  for(const key of ['play','end','start','slider','searchBtn','rate'])$(key).disabled=!ready;
  $('slider').max=limit;selected=roster.length?Math.max(0,Math.min(selected,roster.length-1)):-1;
  if(!reseed){
    mode=0;
    document.dispatchEvent(new Event('lineup-change'));
  }
  nav.forEach((n,i)=>n.classList.toggle('active',i===mode));$('list').scrollTop=0;
  seek(0);resize();
}
function importPosition(rows,bench=[],settings=null){
  if(!Array.isArray(rows)||!Array.isArray(bench))throw Error('棋盤資料不完整');
  const cells=new Set();
  for(const u of rows){
    if(!u||!Number.isInteger(u.c)||!Number.isInteger(u.r)||u.c<0||u.c>6||u.r<0||u.r>7||
       u.team!==Math.floor(u.r/4))throw Error('棋子位置不在所屬半場');
    const k=u.r*7+u.c;
    if(cells.has(k))throw Error(coord(u)+' 有重複棋子');
    cells.add(k);
  }
  // Keep imported rows independent from subsequent dialog edits. Preserve
  // the incoming order because it determines seeded rolls.
  const copy=u=>{
    if(!u||![0,1].includes(u.team))throw Error('請指定棋子所屬的隊伍');
    return Loadout.row(u);
  };
  if(bench.length)throw Error('請只匯入場上的棋子');
  const next=rows.map(copy);
  const previous=teamSettings;
  if(settings)teamSettings=settings;
  try{loadBoard(next,[])}catch(e){teamSettings=previous;throw e}
  if(next.length)select(Math.max(0,next.findIndex(u=>u.team===editTeam)));
}
// Let every page module register its editor and history listeners before
// the first lineup-change. Opening an empty board needs no decoded image.
function startEditor(){
  if(!battle)loadBoard([],[]);
  new ResizeObserver(resize).observe(can);
}
if(document.readyState==='complete')startEditor();
else document.addEventListener('DOMContentLoaded',startEditor,{once:true});
