// Opening-only controls. Cells are stored by board coordinates, never by index.
(()=>{
'use strict';
const panel=$('bandControls'),forms=['獨立歌手','明日之星','超級巨星'];
let chosen=null,starts=[];
const notify=()=>document.dispatchEvent(new Event('summon-choice'));
const at=cell=>cell&&starts.find(p=>p.c===cell.c&&p.r===cell.r);
const hasSpot=k=>!!battle?.active?.[k]?.Manager&&teamSettings[k].spotlight;
function refresh(k=editTeam){
 if(!battle)return;
 const spot=hasSpot(k);
 const hero=units.find(u=>u.team===k&&u.en==='SeraphineIndie');
 const summons=starts.filter(p=>p.team===k);
 panel.hidden=!spot&&!hero&&!summons.length;
 if(panel.hidden){panel.innerHTML='';return}
 let html='';
 if(spot){
   const on=units.find(u=>u.team===k&&u.managerSpot);
   html+='<div class="bandSpot"><span>✦ 經紀人聚光格</span><strong>'+coord(spot)+' · '+(on?on.name:'空格')+'</strong></div>';
 }
 if(summons.length){
   html+='<div class="bandSpawns">'+summons.map(p=>
     '<div class="bandSpot"><strong>'+p.name+' · '+coord(p)+'</strong>'+
     (editing?'<button type="button" data-summon="'+p.i+'" aria-pressed="'+(chosen?.i===p.i)+'">'+
       (chosen?.i===p.i?'取消選格':'移動召喚物')+'</button>':'')+'</div>').join('')+'</div>';
 }
 if(hero){
   const pick=teamSettings[k].seraphineForm||0;
   html+='<div class="bandSinger">'+thumb(hero.formEn||hero.en)+'<strong>'+forms[hero.seraphineForm-1]+'</strong>'+
     '<small>'+ (pick?'指定型態':'累計三星 '+hero.settings.rising)+'</small></div>';
   if(editing)html+='<select id="pickForm" aria-label="瑟菈紛 · 型態">'+['依三星數自動',...forms].map((s,i)=>
     '<option value="'+i+'"'+(i===+pick?' selected':'')+'>'+s+'</option>').join('')+'</select>';
 }
 panel.innerHTML=html;
}
function stop(){
 if(!chosen)return;
 chosen=null;can.style.cursor='';refresh();render();notify();
 $('placeHint').textContent='已取消放置';
}
function pick(p){
 if(!p||!editing)return;
 if(chosen===p){stop();return}
 globalThis.Placement?.cancel(false);globalThis.Transfer?.cancel();
 editTeam=p.team;$('optimTeam').value=String(p.team);
 chosen=p;
 document.dispatchEvent(new Event('team-focus'));refresh();render();notify();
 $('placeHint').textContent=p.name+' · 點選己方格子換位，Esc 取消';
}
function move(p,to){
 if(!p||!editing)return false;
 const result=Opening.relocate(formation,teamSettings,starts,p.i,to);
 if(result.error){$('placeHint').textContent=result.error;notify();return true}
 chosen=null;
 if(result.cancel){refresh();render();notify();$('placeHint').textContent='已取消放置';return true}
 applyTeams(result.teams,result.rows);
 $('placeHint').textContent=p.name+' '+coord(p)+' → '+coord(to);
 return true;
}
panel.onclick=e=>{
 const b=e.target.closest('button[data-summon]');
 if(b)pick(starts.find(p=>p.i===+b.dataset.summon));
};
panel.onchange=e=>{
 if(e.target.id!=='pickForm'||!editing)return;
 const next=teamSettings.map(s=>({...s})),form=+e.target.value;
 if(form)next[editTeam].seraphineForm=form;else delete next[editTeam].seraphineForm;
 chosen=null;applyTeams(next);refresh();
};
function paintHex(c,r,x,y){
 const k=+(r>=4),p=hasSpot(k),mark=p&&p.c===c&&p.r===r;
 if(!mark&&chosen?.team!==k)return;
 g.save();hex(x,y,52);g.fillStyle=mark?'#6c521c':'#45e7c222';g.fill();
 g.lineWidth=mark?4:2;g.strokeStyle=mark?'#ffcc59':'#65d9beab';g.stroke();
 if(mark){
   hex(x,y,44);g.strokeStyle='#ffda887a';g.lineWidth=2;g.stroke();
   if(!formation.some(u=>u.c===c&&u.r===r))text(x,y+7,'✦','#ffdf95',31);
   text(x,y+42,coord(p),'#ffe799',13);
 }
 g.restore();
}
function paintUnit(u,x,y){
 if(!u?.managerSpot&&!u?.seraphineForm)return;
 if(u.managerSpot)text(x-30,y-20,'✦','#ffd665',22);
 if(u.seraphineForm)text(x+30,y-20,['I','II','III'][u.seraphineForm-1],'#ffb7ef',15);
}
document.addEventListener('lineup-change',()=>{chosen=null;starts=Opening.list(battle);refresh()});
document.addEventListener('team-focus',()=>{if(chosen&&chosen.team!==editTeam)stop()});
document.addEventListener('editor-mode',()=>{if(!editing)chosen=null;refresh()});
window.addEventListener('keydown',e=>{if(e.key==='Escape')stop()});
window.addEventListener('blur',stop);
document.addEventListener('pointerdown',e=>{
 if(chosen&&e.target!==can&&!e.target.closest?.('button[data-summon]'))stop();
},true);
globalThis.BandControls={paintHex,paintUnit,refresh,at,move,pick,stop,selection:()=>chosen,choose:to=>move(chosen,to),choosing:()=>!!chosen};
})();
