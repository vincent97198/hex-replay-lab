// Reuse the actual canvas, filters and cards. No second roster, estimate or undo stack.
(function(root){
'use strict';
root.mountTouchEditor=function({show,selection,abort}){
  const page=$('touchPlace');
  if(!page||!root.matchMedia||!can.parentElement)return;
  const media=root.matchMedia('(max-width:735px), (pointer:coarse)');
  const compact=()=>media.matches;
  const arena=can.parentElement,dock=$('touchDock'),done=$('touchDone');
  const bar=$('touchLaunch'),undo=$('touchUndo'),cancel=$('touchCancel');
  const viewport=root.visualViewport;
  const moves=[];
  let lastIcon='';
  function update(error=null){
    bar.hidden=!editing;
    if(!page.open)return;
    const {chosen,hero,rank}=selection();
    const summon=root.BandControls?.selection?.();
    const u=summon||(chosen?Loadout.placeable[chosen.en]:formation?.[selected]);
    const key=summon?({idol:'trait_Rock',cloneCells:'Rakan',voidCells:'虛空之門'})[summon.key]:u?.en||'';
    if(lastIcon!==key){
      lastIcon=key;
      $('touchIcon').innerHTML=key?thumb(key):'';
    }
    undo.disabled=$('undoMove').disabled;
    cancel.hidden=!chosen&&!summon;
    const title=chosen?u.name+' '+rank:u?u.name+' · '+coord(u):hero?'點角色，再點棋格':'先點棋子，再點裝備';
    const help=error||(summon?'請選擇己方半場的格子':chosen?(dropPreview?names[+(dropPreview.r>=4)]+' · '+coord(dropPreview):'點棋格放置'):
      hero?(u?'點角色，再點棋格':'上下滑動角色庫'):(u?'先點棋子，再點裝備':'請先加入角色'));
    $('touchStatus').dataset.bad=String(!!error);
    $('touchName').textContent=title;
    $('touchHelp').textContent=help;
    $('touchStatus').title=title+' · '+help;
  }
  function move(node,to,before=null){
    const slot=document.createComment('editor slot');
    node.before(slot);moves.push([node,slot]);
    to.insertBefore(node,before);
  }
  // Mobile keyboards may resize only the visual viewport. Keep search
  // results available and restore the board as soon as the keyboard hides.
  function fit(){
    if(!page.open)return;
    if(viewport){
      page.style.setProperty('--usable-height',Math.floor(viewport.height)+'px');
      page.style.setProperty('--usable-top',Math.round(viewport.offsetTop)+'px');
    }
  }
  function open(hero=true,preserve=false){
    if(page.open||!compact()||!editing||grab)return;
    if(!preserve){abort();show(hero)}
    const returnScroll=$('trayGrid').scrollTop;
    move(arena,page,dock);
    move($('trayHeader'),dock);
    move($('tray'),dock);
    page.showModal();
    fit();update();resize();
    $('trayGrid').scrollTop=returnScroll;
    done.focus({preventScroll:true});
  }
  function close(){
    if(!moves.length)return;
    const grid=$('trayGrid'),top=grid.scrollTop;
    if(page.open)page.close();
    abort();
    for(const [node,slot] of moves.splice(0))slot.replaceWith(node);
    grid.scrollTop=top;
    resize();
    if(compact()&&arena.getBoundingClientRect().bottom<0)
      arena.scrollIntoView({block:'center'});
  }
  $('touchAdd').onclick=()=>open(true);
  $('touchEquip').onclick=()=>open(false);
  done.onclick=close;
  cancel.onclick=()=>{abort();update()};
  undo.onclick=()=>{abort();$('undoMove').click();update()};
  page.addEventListener('close',()=>{if(!page.open)close()});
  page.addEventListener('cancel',e=>{
    if(selection().chosen||grab||root.BandControls?.choosing()){
      e.preventDefault();abort();update();
    }
  });
  page.addEventListener('keydown',e=>{
    if(e.key==='Enter'&&e.target===$('trayQuery')){
      e.preventDefault();e.target.blur();
    }
  });
  media.addEventListener?.('change',()=>{if(!compact())close()});
  viewport?.addEventListener('resize',fit);
  viewport?.addEventListener('scroll',fit);
  document.addEventListener('editor-mode',()=>{if(!editing)close();update()});
  document.addEventListener('lineup-change',()=>update());
  document.addEventListener('inspect-change',()=>update());
  document.addEventListener('summon-choice',()=>update());
  return {open,compact,update,isOpen:()=>page.open};
};
})(globalThis);
