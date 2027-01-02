'use strict';
// Offline thumbnails are outside the worker source.
const images={},tierColor=['#e7ad70','#b8c4d5','#54d6a1','#71b4ff','#cd90ff','#ffcc68','#ffcc68','#fba8ed'];
const thumb=(key,extra='')=>'<i class="thumb '+extra+'" data-pic="'+key+'" aria-hidden="true">'+
  (globalThis.RiotArt?.picture(key)||'')+'</i>';
const artCSS=[];
// Original local target glyph. Dummies are not Data Dragon champions.
const targetGlyph='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 72 72">'+
  '<rect width="72" height="72" rx="9" fill="#203041"/><path stroke="#cb9761" stroke-width="7" d="M36 18v46M7 32h58"/>'+
  '<path stroke="#ffd896" stroke-width="2" d="M5 29h62M19 64h34"/>'+
  '<circle cx="36" cy="13" r="9" fill="#e4b578"/><path d="M30 13h12" stroke="#58402f" stroke-width="3"/>'+
  '<circle cx="36" cy="37" r="19" fill="#c55f48" stroke="#ffedc7" stroke-width="3"/>'+
  '<circle cx="36" cy="37" r="11" fill="none" stroke="#ffedc7" stroke-width="4"/>'+
  '<circle cx="36" cy="37" r="4" fill="#ffde80"/></svg>';
for(const [key,url] of Object.entries({...ART,TrainingDummy:'data:image/svg+xml,'+encodeURIComponent(targetGlyph)})){
  const img=images[key]=new Image();img.src=url;
  artCSS.push('.thumb[data-pic="'+key+'"]{background-image:url("'+url+'")}');
}
document.getElementById('thumbRules').textContent=artCSS.join('');
function drawToken(ctx,u,x,y,frame=null,form=null,editableRank=false){
  const icon=images[form||u.en],accent=tierColor[u.tier??u.cost]||'#d4b9ff';
  if(u.summoned){
    ctx.save();ctx.fillStyle='#2f2945';ctx.fillRect(x-48,y-48,96,96);ctx.textAlign='center';
    ctx.font='bold 15px "Microsoft JhengHei",sans-serif';ctx.fillStyle='#f9dc92';const sigil=images[u.clone?'Rakan':u.ensembleKind==='idol'?'trait_Rock':u.openingKey==='voidCells'?'虛空之門':''];
    if(sigil?.naturalWidth)ctx.drawImage(sigil,x-13,y-34,26,26);
    else ctx.fillText('◆',x,y-12);
    ctx.fillStyle='#f5f6ff';ctx.fillText(globalThis.SiteLocale?.translate(u.name)??u.name,x,y+9,80);ctx.font='12px sans-serif';const badge=u.openingKey&&!frame?'可拖曳':'召喚';
    ctx.fillText(globalThis.SiteLocale?.translate(badge)??badge,x,y+26,72);ctx.restore();return;
  }
  const items=frame?.items??u.items,star=frame?.star??u.star;
  ctx.save();
  ctx.fillStyle='#101a27';ctx.fillRect(x-49,y-52,98,104);
  if(icon?.naturalWidth)ctx.drawImage(icon,x-36,y-37,72,72);
  ctx.fillStyle='#07111ac9';ctx.fillRect(x-42,y+(items.length?5:17),84,32);
  ctx.textAlign='center';
  if(!editableRank){
    ctx.fillStyle='#0b1724d9';ctx.fillRect(x-30,y-49,60,21);
    ctx.font='bold 13px sans-serif';ctx.fillStyle=star===3?'#ffd44e':star===2?'#e4eaff':'#c3cbd9';
    ctx.fillText('★'.repeat(star),x,y-28);
    ctx.fillStyle=accent;ctx.fillRect(x-21,y-28,42,1);
  }
  ctx.font='bold 12px "Microsoft JhengHei",sans-serif';ctx.fillStyle='#f8fbff';
  ctx.fillText(globalThis.SiteLocale?.translate(u.name)??u.name,x,y+(items.length?16:29),76);
  items.forEach((name,j)=>{
    const dx=x+(j-(items.length-1)/2)*20-9;
    if(images[name]?.naturalWidth)ctx.drawImage(images[name],dx,y+18,18,18);
    if(frame?.tempItems?.some(item=>item.name===name)){
      ctx.strokeStyle='#ffda79';ctx.lineWidth=1.6;ctx.strokeRect(dx+.5,y+18.5,17,17);
      ctx.fillStyle='#ffda79';ctx.fillRect(dx,y+18,5,5);
    }
  });
  ctx.restore();
}
function dashText(e){
  return '衝刺 '+coord(e.origin)+' → '+coord(e.to)+' · '+e.why;
}
function skillText(e){
  if(e.type==='dashBlocked')return '原地射擊 · '+e.why;
  const names=indices=>indices.map(i=>label(i)+' '+coord(frames[e.t][i])).join('、')||'無目標';
  if(e.type==='wave')return (e.gold?'金環 · ':'')+({Red:'紅環增傷',Green:'綠環治療',Blue:'藍環回魔'})[e.colour]+
    (e.dashed?' · 衝刺':' · 原地')+' · 掃過 '+e.targets.length+' 人，'+names(e.targets);
  if(e.type==='shield')return '護盾 +'+fmt(e.value)+' · '+e.seconds+' 秒';
  if(e.type==='taunt')return '嘲諷 '+e.targets.length+' 人 · '+Number(e.seconds.toFixed(2))+' 秒，'+names(e.targets);
  if(e.type==='slam')return '重擊 '+label(e.b);
  if(e.type==='charge')return (e.immune?'無法推動 ':e.value?'衝撞推開 ':'衝撞受阻 ')+label(e.b)+(e.value?'　'+coord(e.origin)+' → '+coord(e.to):'');
  if(e.type==='stun')return '暈眩 '+label(e.b)+' · '+(e.value===38/30?'1.25':Number(e.value.toFixed(2)))+' 秒';
  if(e.type==='cast')return '施放技能 → '+label(e.b);
  return e.why;
}
const special=['dashBlocked','wave','shield','taunt','charge','slam','stun','miss','cast','trait','gear'];
function skillHistory(t){
  const log=[];
  const groups=new Map();
  for(const e of events){
    if(e.t>t)break;
    if(e.a!==selected)continue;
    if(e.dash){log.push({t:e.t,desc:dashText(e)});continue}
    if(special.includes(e.type)){log.push({t:e.t,desc:skillText(e)});continue}
    if(e.type!=='hit'||e.kind!=='spell')continue;
    // Group a single wave, a beam or one salvo. Keep victims and totals.
    const key=e.group!=null&&units[selected].en==='Qiyana'?'q'+e.group:e.t;
    if(!groups.has(key)){
      const row={t:e.t,hits:new Map(),total:0};groups.set(key,row);log.push(row);
    }
    const row=groups.get(key);
    row.total+=e.value;row.hits.set(e.b,(row.hits.get(e.b)||0)+e.value);
    row.t=e.t;row.crit||=e.critical;
  }
  return log.sort((a,b)=>b.t-a.t).map(row=>{
    const detail=row.desc||[...row.hits].map(([i,n])=>label(i)+' '+fmt(n)).join('、');
    return '<button class="skillHit" data-t="'+row.t+'"><time>'+sec(row.t)+'</time><span>'+detail+'</span>'+
      (row.hits?'<b>'+(row.crit?'✦ ':'')+fmt(row.total)+'</b>':'')+'</button>';
  }).join('');
}
function drawSkillEffects(recent,pos,damage){
  for(const e of recent){
    const age=position-e.t;
    if(age<0||age>19)continue;
    const [x,y]=pos[e.a];g.save();g.globalAlpha=Math.min(1,(20-age)/7);
    if(e.dash&&age<e.duration+5){
      const a=cx(e.origin),b=cy(e.origin);
      g.globalAlpha=.7*Math.max(0,1-age/(e.duration+5));
      stroke(a,b,x,y,'#88dfff',6);
      stroke(a,b,x,y,'#ddf8ff',2);
    }else if(e.phase==='wind-fire'&&position<e.arrival){
      // Show the tracked projectile only up to the current replay frame.
      const cancelled=recent.some(q=>q.a===e.a&&q.t>=e.t&&q.t<=position&&q.phase==='wind-cancel');
      if(!cancelled&&pos[e.b]){
        const [tx,ty]=pos[e.b],start=frames[e.t][e.a];
        const a=cx(start),b=cy(start),p=age/(e.arrival-e.t),dx=a+(tx-a)*p,dy=b+(ty-b)*p;
        g.globalAlpha=.93;
        stroke(a,b,tx,ty,'#88eaffaa',2,[4,6]);
        for(let j=0;j<3;j++){
          const angle=age*.4+j*2;
          g.beginPath();g.ellipse(dx,dy+9-9*j,7+4*j,4+2*j,0,angle,angle+Math.PI*1.65);
          g.strokeStyle=j===2?'#e4fcff':'#6bdeff';g.lineWidth=3;g.stroke();
        }
      }
    }else if(e.phase==='wind-contact'||e.phase==='wind-cancel'||e.phase==='no-knockup'){
      const [tx,ty]=pos[e.b]||[x,y];
      text(tx,ty-59,e.phase==='wind-contact'?'旋風命中':e.phase==='no-knockup'?'免疫擊飛':'失去目標','#a9eeff',14);
    }else if(e.type==='gear'&&e.item&&e.source&&position>0){
      text(x,y-61,'＋'+e.item,'#ffdc83',14);
    }else if(e.type==='wave'&&e.from){
      const a=cx(e.from),b=cy(e.from),dx=cx(e.to)-a,dy=cy(e.to)-b,d=Math.hypot(dx,dy)||1;
      const color=e.gold?'#ffcf55':({Green:'#73f4ae',Blue:'#67c9ff',Red:'#ff8266'})[e.colour];
      const length=d+192,f=Math.min(length,(age+1)*18);
      const half=(e.width||107.25)*96/215;
      stroke(a,b,a+length*dx/d,b+length*dy/d,color+'25',half*2);
      for(const i of e.targets){
        const victim=frames[e.t][i];hex(cx(victim),cy(victim),48);
        g.lineWidth=3;g.strokeStyle=color;g.stroke();
      }
      stroke(a,b,a+length*dx/d,b+length*dy/d,color,2,[6,6]);
      stroke(a+(f*dx-half*dy)/d,b+(f*dy+half*dx)/d,a+(f*dx+half*dy)/d,b+(f*dy-half*dx)/d,color,5);
      text(x,y-50,(e.dashed?'衝刺':'原地')+' · '+e.targets.length+' 人',color,14);
    }else if(e.type==='charge'||e.type==='slam'){
      const [tx,ty]=pos[e.b];
      stroke(x,y,tx,ty,'#ffcf73',e.type==='charge'?7:3);
      g.beginPath();g.arc(tx,ty,20+2*age,0,2*Math.PI);g.lineWidth=3;g.strokeStyle='#ffbc62';g.stroke();
      text(tx,ty-47,e.type==='slam'?'重擊':e.immune?'免疫位移':e.value?'推進':'碰撞','#ffd283',15);
    }else if(e.type==='taunt'){
      for(const i of e.targets)stroke(x,y,...pos[i],'#ffb36c',3,[6,4]);
      text(x,y-48,'嘲諷 × '+e.targets.length,'#ffd18d',14);
    }else if(e.type==='shield'){
      const offset=damage?.has(e.a)?(y>86?-76:68):-48;
      text(x,y+offset,'護盾 +'+fmt(e.value),'#bfe9ff',15);
    }
    g.restore();
  }
}
