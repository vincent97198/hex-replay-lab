'use strict';
// Only opening positions are editable. Playback always starts from an immutable layout.
(()=>{
  const past=[],future=[];
  const snapshot=()=>({rows:formation,waiting:reserves,settings:typeof teamSettings==='undefined'?null:structuredClone(teamSettings)});
  let previous=formation?snapshot():null,rewinding=false;
  const same=Loadout.same;
  const sameBench=(a,b)=>same(a,b)&&a.every((u,i)=>u.team===b[i].team&&u.oldIndex===b[i].oldIndex);
  const hint=(s,bad=false)=>{
    $('placeHint').textContent=s;$('placeHint').dataset.bad=String(bad);
  };
  function update(){
    $('backToEdit').hidden=editing;
    $('reserveZone').hidden=!editing;$('reserveZone').classList.toggle('accepting',false);
    $('undoMove').disabled=!past.length;
    $('redoMove').disabled=!future.length;
    $('resetBoard').disabled=!formation?.length&&!reserves.length;
    can.style.cursor='default';
    can.title='';
    hint(!editing?'回放中 · 點棋子查看狀態':formation?.length?'拖棋子可換位或換隊，點或拖裝備移裝':
      '從角色庫拖入，或先選角色再點格子');
  }
  document.addEventListener('editor-mode',update);
  document.addEventListener('lineup-change',()=>{
    const next=snapshot();
    if(previous&&!rewinding&&(!same(previous.rows,formation)||!sameBench(previous.waiting,reserves)||
      JSON.stringify(previous.settings)!==JSON.stringify(next.settings))){
      past.push(previous);if(past.length>100)past.shift();
      future.length=0;
    }
    previous=next;update();
  });
  if(formation)update();
  const locate=e=>{
    const b=can.getBoundingClientRect();
    const x=((e.clientX-b.left)*cw/b.width-ox)/scale;
    const y=((e.clientY-b.top)*ch/b.height-oy)/scale;
    return {x,y,to:Arrange.pick(x,y)};
  };
  const summonAt=to=>globalThis.BandControls?.at?.(to);
  const indexAt=to=>to?formation.findIndex(p=>p.r===to.r&&p.c===to.c):-1;
  function clear(){
    if(!grab)return;
    const id=grab.id;grab=null;
    if(can.hasPointerCapture(id))can.releasePointerCapture(id);
    update();render();
  }
  function apply(rows,i,message,waiting=reserves){
    loadBoard(rows,waiting);
    if(i>=0){
      select(i);
      $('optimTeam').value=String(rows[i].team);
    }
    hint(message);
  }
  function historyStep(list,other,description){
    if(!list.length||grab)return;
    const {rows,waiting,settings}=list.pop();
    const changed=rows.findIndex((u,i)=>!same([u],[formation[i]]));
    other.push(snapshot());rewinding=true;
    if(settings)teamSettings=settings;
    try{apply(rows,changed,description,waiting)}finally{rewinding=false}
  }
  $('undoMove').onclick=()=>historyStep(past,future,'已復原上一步');
  $('redoMove').onclick=()=>historyStep(future,past,'已重做上一步');
  $('resetBoard').textContent='清空棋盤';
  $('resetBoard').title='清空所有棋子，可復原';
  $('resetBoard').onclick=()=>{
    if(formation?.length||reserves.length){
      if(typeof teamSettings!=='undefined')teamSettings=[{},{}];
      apply([],-1,'已清空棋盤，可按復原',[]);
    }
  };
  $('backToEdit').onclick=()=>seek(0);
  function dragMove(e){
    if(!battle)return;
    if(globalThis.Placement?.move(e))return;
    if(Transfer.move(e))return;
    const p=locate(e);
    if(!grab){
      const h=editing&&Transfer.locate(formation,p.x,p.y);
      const item=h?.slot!=null&&formation[h.index].items[h.slot];
      const rank=editing&&globalThis.StarControl?.hit(h?.index,p);
      globalThis.StarControl?.hover(rank?h.index:-1);
      const summon=editing&&summonAt(p.to);
      can.title=item?item+' · 點選或拖到另一位棋子移裝':rank?StarControl.tip:summon?summon.name+' · 可拖曳':'';
      can.style.cursor=item||rank?'pointer':editing?(summon||indexAt(p.to)>=0?'grab':'default'):'pointer';
      return;
    }
    if(e.pointerId!==grab.id)return;
    if(!grab.moving&&Math.hypot(e.clientX-grab.pageX,e.clientY-grab.pageY)<4)return;
    e.preventDefault();Object.assign(grab,p,{moving:true});
    if(grab.summon){
      const u=grab.summon,bad=!p.to||Math.floor(p.to.r/4)!==u.team;
      can.style.cursor=bad?'not-allowed':'grabbing';
      hint(bad?'請選擇己方半場的格子':u.name+' '+coord(u)+' → '+coord(p.to),bad);
      render();return;
    }
    const u=formation[grab.i],j=indexAt(p.to);
    $('reserveZone').classList.toggle('accepting',!p.to);
    can.style.cursor='grabbing';
    if(!p.to)hint('放開移除 '+u.name+'，Esc 取消',true);
    else hint(u.name+' '+coord(u)+(j===grab.i?' · 原位':j>=0?' ↔ '+formation[j].name+' '+coord(p.to):' → '+coord(p.to))+
      (Math.floor(p.to.r/4)!==u.team?' · 換隊':''));
    render();
  }
  can.addEventListener('contextmenu',e=>{
    if(!editing)return;
    e.preventDefault();
    if(grab)return;
    globalThis.Placement?.cancel();Transfer.cancel();
    const i=indexAt(locate(e).to);
    if(i>=0){can.focus?.({preventScroll:true});select(i);$('removeUnit').click()}
  });
  can.tabIndex=0;
  can.addEventListener('pointerdown',e=>{
    if(!battle||grab||!e.isPrimary||e.button!==0)return;
    can.focus?.({preventScroll:true});
    if(globalThis.Placement?.down(e))return;
    if(Transfer.down(e))return;
    const p=locate(e);
    if(editing&&globalThis.BandControls?.choose(p.to)){e.preventDefault();return}
    if(!editing){
      const i=frames[Math.floor(position)].findIndex(u=>{
        const [a,b]=positionOf(u,position);return u.hp&&Math.hypot(p.x-a,p.y-b)<46;
      });
      if(i>=0)select(i);
      return;
    }
    const summon=summonAt(p.to),i=summon?.i??indexAt(p.to);if(i<0)return;
    e.preventDefault();can.setPointerCapture(e.pointerId);
    grab={...p,id:e.pointerId,i,summon,moving:false,rank:!summon&&globalThis.StarControl?.hit(i,p),
      pageX:e.clientX,pageY:e.clientY};
    if(!summon)select(i);
    can.style.cursor='grabbing';
  });
  can.addEventListener('dblclick',e=>{
    if(!battle||!editing||grab||globalThis.Placement?.ignoreDouble()||Transfer.ignoreDouble())return;
    const p=locate(e),i=indexAt(p.to);
    if(globalThis.StarControl?.hit(i,p)){e.preventDefault();return}
    if(i>=0){select(i);$('editUnit').click()}
  });
  can.addEventListener('pointermove',dragMove);
  can.addEventListener('pointerup',e=>{
    if(globalThis.Placement?.up(e))return;
    if(Transfer.up(e))return;
    if(!grab||e.pointerId!==grab.id)return;
    dragMove(e);
    const {moving,i,to,rank,summon}=grab;
    const cycle=rank&&!moving&&editing&&StarControl.hit(i,locate(e));
    clear();
    if(summon){
      if(moving)BandControls.move(summon,to);else BandControls.pick(summon);
      return;
    }
    if(cycle){StarControl.cycle(i);return}
    const u=formation[i];
    if(!moving||!editing){hint(u.name+' · '+coord(u)+'　拖曳換位或跨半場換隊');return}
    if(!to){select(i);$('removeUnit').click();return}
    const other=summonAt(to);
    if(other&&other.team===u.team){BandControls.move(other,u);return}
    const rows=Arrange.move(formation,i,to);
    if(rows===formation)return;
    const j=indexAt(to),target=j<0?' → '+coord(to):' ↔ '+formation[j].name+' '+coord(to);
    apply(rows,i,u.name+' '+coord(u)+target);
  });
  for(const ev of ['pointercancel','lostpointercapture'])can.addEventListener(ev,e=>{
    globalThis.Placement?.lost(e);
    Transfer.lost(e);
    if(grab?.id===e.pointerId)clear();
  });
  window.addEventListener('blur',clear);
  window.addEventListener('keydown',e=>{
    if(e.key==='Escape'&&(globalThis.Placement?.cancel()||Transfer.cancel()||grab)){clear();e.preventDefault();return}
    if(document.querySelector('dialog[open]')||['INPUT','SELECT','TEXTAREA'].includes(e.target.tagName))return;
    if(e.key==='Escape'){clear();return}
    if(!(e.ctrlKey||e.metaKey)||e.altKey||grab)return;
    const key=e.key.toLowerCase();if(!['z','y'].includes(key))return;
    e.preventDefault();$(key==='y'||e.shiftKey?'redoMove':'undoMove').click();
  });
})();
