// Opening-only controls. Cells are stored by board coordinates, never by index.
(()=>{
'use strict';
const panel=$('bandControls'),forms=['獨立歌手','明日之星','超級巨星'];
let choosing=-1;
const hasSpot=k=>!!battle?.active?.[k]?.Manager&&teamSettings[k].spotlight;
function refresh(k=editTeam){
 if(!battle)return;
 const spot=hasSpot(k);
 const hero=units.find(u=>u.team===k&&u.en==='SeraphineIndie');
 panel.hidden=!spot&&!hero;
 if(panel.hidden){panel.innerHTML='';return}
 let html='';
 if(spot){
   const on=units.find(u=>u.team===k&&u.managerSpot);
   html+='<div class="bandSpot"><strong>✦ '+coord(spot)+' · '+(on?on.name:'空格')+'</strong>'+
     (editing?'<button id="setSpot" aria-pressed="'+(choosing===k)+'">'+(choosing===k?'取消選格':'指定聚光格')+'</button>':'')+'</div>';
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
 if(choosing<0)return;
 choosing=-1;can.style.cursor='';refresh();render();
}
function set(k,key,value){
 const next=teamSettings.map(s=>({...s}));
 if(value)next[k][key]=value;else delete next[k][key];
 choosing=-1;applyTeams(next);refresh(k);
}
panel.onclick=e=>{
 if(!e.target.closest('#setSpot')||!editing)return;
 if(choosing!==-1){stop();return}
 globalThis.Placement?.cancel(false);globalThis.Transfer?.cancel();
 choosing=editTeam;refresh();render();
 $('placeHint').textContent=names[editTeam]+' · 點任意己方格子指定聚光格，Esc 取消';
};
panel.onchange=e=>{
 if(e.target.id==='pickForm'&&editing)set(editTeam,'seraphineForm',+e.target.value);
};
function choose(p){
 if(choosing<0)return false;
 const k=choosing;
 if(!p||Math.floor(p.r/4)!==k){
   $('placeHint').textContent='請選擇己方半場的格子';return true;
 }
 set(k,'spotlight',{c:p.c,r:p.r});
 $('placeHint').textContent=names[k]+' · 經紀人聚光格 '+coord(p);return true;
}
function paintHex(c,r,x,y){
 const k=+(r>=4),p=hasSpot(k);
 if(!p)return;
 const mark=p.c===c&&p.r===r;
 if(!mark&&choosing!==k)return;
 g.save();hex(x,y,52);g.fillStyle=mark?'#6c521c':'#ffc75f18';g.fill();
 g.lineWidth=mark?4:2;g.strokeStyle=mark?'#ffcc59':'#d3b574a1';g.stroke();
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
document.addEventListener('lineup-change',()=>{choosing=-1;refresh()});
document.addEventListener('team-focus',()=>{if(choosing!==-1&&choosing!==editTeam)stop()});
document.addEventListener('editor-mode',()=>{if(!editing)choosing=-1;refresh()});
window.addEventListener('keydown',e=>{if(e.key==='Escape'&&choosing!==-1)stop()});
document.addEventListener('pointerdown',e=>{
 if(choosing!==-1&&e.target!==can&&!e.target.closest?.('#setSpot'))stop();
},true);
globalThis.BandControls={paintHex,paintUnit,refresh,choose,choosing:()=>choosing!==-1};
})();
