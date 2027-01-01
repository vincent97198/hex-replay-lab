// Worn items stay on their original unit until Loadout validates both
// directions. Pointer cancellation never needs to restore a partial edit.
(function(root){
'use strict';
const node=typeof module==='object'&&module.exports;
const load=node?require('./loadout'):root.Loadout;
const arrange=node?require('./arrange'):root.Arrange;
const dx=(count,slot)=>20*(slot-(count-1)/2);
function locate(rows,x,y){
  const cell=arrange.pick(x,y);
  if(!cell)return null;
  const index=rows.findIndex(u=>u.r===cell.r&&u.c===cell.c);
  const n=rows[index]?.items.length||0;
  // effects.drawToken paints 18px icons at y+18, centered 20px apart.
  // Include the 1px gap on either side, leaving the name and face draggable.
  const localX=x-(62+96*cell.c+48*(cell.r%2)),localY=y-(61+83.14*cell.r);
  if(localY>=17&&localY<=37)for(let j=0;j<n;j++){
    if(Math.abs(localX-dx(n,j))<=10)return {index,slot:j,cell};
  }
  return {index,slot:null,cell};
}
function token(rows,owner,slot){
  const item=rows[owner]?.items[slot];
  return item&&Number.isInteger(owner)&&Number.isInteger(slot)?{item,owner,slot}:null;
}
function unequip(rows,source){
  if(!source?.item||token(rows,source.owner,source.slot)?.item!==source.item)
    return {error:'原裝備已變更，請重新選取'};
  const index=source.owner,items=rows[index].items.slice();
  items.splice(source.slot,1);
  return {rows:load.replace(rows,index,{items}),index};
}
function drop(rows,to,source,slot=null){
  if(!source?.item)return {error:'找不到裝備'};
  if(source.owner!=null){
    if(token(rows,source.owner,source.slot)?.item!==source.item)return {error:'原裝備已變更，請重新選取'};
    const from=rows[source.owner];
    if(to?.c===from.c&&to.r===from.r){
      if(slot==null||slot===source.slot)return {cancel:true};
      if(!token(rows,source.owner,slot))return {error:'無效的裝備欄'};
      const items=from.items.slice();
      [items[slot],items[source.slot]]=[items[source.slot],items[slot]];
      return {rows:load.replace(rows,source.owner,{items}),index:source.owner};
    }
  }
  return load.drop(rows,to,source,slot);
}
// DOM bridge. The canvas and the right-hand worn-item buttons share one
// gesture. During a pointer capture the hit is still read in canvas space.
let held=null,press=null,hover=null,bar=null,dropHint=null,note,place,commit,ignoreDoubleUntil=0;
const active=()=>!!held;
// A hex miss is not a discard. The gaps between tiles and the board corners
// must cancel, including when the canvas has been scaled for a retina screen.
function outside(e){
  const b=can.getBoundingClientRect();
  if(!b.width||!b.height||!scale||!Number.isFinite(e.clientX)||!Number.isFinite(e.clientY))return false;
  const x=e.clientX-b.left,y=e.clientY-b.top;
  if(x<0||x>b.width||y<0||y>b.height)return true;
  const localX=(x*cw/b.width-ox)/scale,localY=(y*ch/b.height-oy)/scale;
  return localX<0||localY<0||localX>748||localY>704;
}
function markRemoval(on){
  $('reserveZone').classList.toggle('removing-item',on);
  if(dropHint)dropHint.hidden=!on;
  if(press?.ghost)press.ghost.dataset.unequip=String(on);
}
function board(e){
  const b=can.getBoundingClientRect();
  if(!scale||!b.width||!b.height)return null;
  return locate(formation,((e.clientX-b.left)*cw/b.width-ox)/scale,((e.clientY-b.top)*ch/b.height-oy)/scale);
}
function target(e){
  const b=document.elementFromPoint?.(e.clientX,e.clientY)?.closest?.('#gear [data-worn]');
  if(!b)return board(e);
  return {index:selected,slot:+b.dataset.worn,cell:formation[selected]};
}
function paint(){
  if(bar)bar.hidden=!held;
  for(const b of $('gear').querySelectorAll?.('[data-worn]')||[]){
    const on=held?.owner===selected&&held.slot===+b.dataset.worn;
    b.setAttribute('aria-pressed',String(on));
  }
  dropPreview=held?formation[hover?.index]||null:null;
  can.style.cursor=held?'grabbing':'default';
  can.title='';
  render();
}
function release(){
  const p=press;
  press=null;
  if(!p)return;
  markRemoval(false);
  p.ghost?.remove();
  if(p.el.hasPointerCapture?.(p.id))p.el.releasePointerCapture(p.id);
}
function clear(message=''){
  if(!held)return false;
  release();
  held=hover=null;
  paint();
  if(message)note(message);
  return true;
}
function cancel(){return clear('已取消移裝')}
function choose(t){
  if(!t||!editing)return;
  held=t;hover=null;
  paint();
  note(t.item+' · 點棋子移裝、點裝備互換，或拖出棋盤卸下');
}
function removeHeld(){
  if(!editing||!held||!commit)return cancel();
  const t=held,u=formation[t.owner],result=unequip(formation,t);
  clear();
  if(result.error){note(result.error,true);return}
  commit(result,u.name+' · 已卸下'+t.item+' · Ctrl+Z 復原');
}
function submit(hit){
  const t=held;
  if(!editing||!hit||hit.index<0||!t)return cancel();
  clear();
  place(hit.cell,t,hit.slot);
}
function down(e,button=null){
  if(!editing||!battle||!place||grab||e.button!==0||!e.isPrimary)return false;
  if(press)return true;
  const pos=button?{index:selected,slot:+button.dataset.worn}:board(e);
  const next=token(formation,pos?.index,pos?.slot);
  if(!held&&!next)return false;
  e.preventDefault();
  const second=!!held,el=button||can;
  if(!second)choose(next);
  press={id:e.pointerId,el,second,x:e.clientX,y:e.clientY};
  el.setPointerCapture?.(e.pointerId);
  return true;
}
function move(e){
  if(!editing||!held)return false;
  if(press&&e.pointerId!==press.id)return true;
  if(press){
    if(!press.moved&&Math.hypot(e.clientX-press.x,e.clientY-press.y)<4)return true;
    press.moved=true;
    e.preventDefault();
    if(!press.ghost&&document.createElement){
      const ghost=press.ghost=document.createElement('div');
      ghost.id='dragThumb';ghost.innerHTML=thumb(held.item);
      document.body.append(ghost);
    }
    if(press.ghost)press.ghost.style.transform='translate('+(e.clientX-25)+'px,'+(e.clientY-25)+'px)';
  }
  const h=target(e);
  const remove=!!press?.moved&&!h&&outside(e);
  markRemoval(remove);
  if(hover&&h&&h.index===hover.index&&h.slot===hover.slot)return true;
  hover=h;
  paint();
  const u=formation[h?.index];
  if(!u){
    note(remove?'放開卸下 '+held.item+'，Esc 取消':
      held.item+(press?' · 空格不移裝，拖出棋盤可卸下':' · 點棋子移裝、點裝備互換，或拖出棋盤卸下'),remove);
    return true;
  }
  const outcome=drop(formation,h.cell,held,h.slot);
  if(outcome.error){note(outcome.error,true);can.style.cursor='not-allowed';return true}
  note(outcome.cancel?'放回原位 · 取消移裝':held.item+(h.slot!=null?' ↔ '+u.name+' 的 '+u.items[h.slot]:
    ' → '+u.name+(outcome.choose!=null?' · 選擇互換裝備':'')));
  return true;
}
function up(e){
  if(!press||press.id!==e.pointerId)return false;
  const dragged=press.moved||Math.hypot(e.clientX-press.x,e.clientY-press.y)>=4;
  const finish=press.second||dragged;
  const h=finish?target(e):null;
  // Worn buttons in the inspector are outside the canvas. A valid slot
  // there is an exchange destination and always takes precedence.
  const remove=dragged&&!h&&outside(e);
  release();
  ignoreDoubleUntil=performance.now()+500;
  if(remove)removeHeld();
  else if(finish)submit(h);
  return true;
}
function lost(e){if(press?.id===e.pointerId)cancel()}
function keyboard(i,slot){
  if(held)submit({index:i,cell:formation[i],slot});
  else choose(token(formation,i,slot));
}
function draw(g,i,x,y){
  if(!held)return;
  const slot=i===held.owner?held.slot:hover?.index===i?hover.slot:null;
  const n=formation[i]?.items.length;
  if(slot==null||!n)return;
  g.save();
  g.strokeStyle=i===held.owner?'#ffda74':'#86ffe7';g.lineWidth=2;
  g.strokeRect(x+dx(n,slot)-10,y+17,20,20);
  g.restore();
}
function mount(show,apply,save){
  note=show;place=apply;commit=save;
  if(document.createElement){
    bar=document.createElement('button');bar.id='cancelTransfer';bar.hidden=true;
    bar.textContent='取消移裝';bar.title='取消移裝 (Esc)';bar.onclick=cancel;
    $('placeHint').after?.(bar);
    dropHint=document.createElement('span');dropHint.id='itemDropHint';dropHint.hidden=true;
    dropHint.textContent='放開卸下這件裝備 · Esc 取消';
    $('offBoardHint').after?.(dropHint);
  }
  document.addEventListener('pointerdown',e=>{
    if(held&&e.target!==can&&e.target!==bar&&!e.target.closest?.('#gear [data-worn]'))clear();
  },true);
  document.addEventListener('lineup-change',()=>clear());
  document.addEventListener('editor-mode',()=>{if(!editing)clear()});
  window.addEventListener('blur',cancel);
}
const Transfer=Object.freeze({locate,drop,token,unequip,mount,active,down,move,up,lost,keyboard,draw,cancel,
  ignoreDouble:()=>active()||performance.now()<ignoreDoubleUntil});
if(node)module.exports=Transfer;else root.Transfer=Transfer;
})(globalThis);
