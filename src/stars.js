// Star edits use the same opening records, history and estimate events as
// the workshop. Never write back a simulated unit or its temporary items.
((root)=>{
  'use strict';
  const host=$('stars');
  const tip='點星星循環切換，或在棋子上滾輪升降星。選取後也可按 1、2、3。';
  const limit='四費以上角色最多二星';
  const pointers=new Set();
  let stamp='',lastWheel=null,hovered=-1;
  const teamButtons=[$('raiseTop'),$('raiseBottom')];
  function refreshTeams(){
    hovered=-1;
    $('rankActions').hidden=!formation?.length;
    teamButtons.forEach((button,team)=>{
      button.disabled=!formation?.some(u=>u.team===team&&!u.summoned&&u.star===1);
    });
  }
  function promote(team){
    if(blocked())return;
    let count=0;
    const next=formation.map(u=>{
      if(u.team!==team||u.star!==1||u.summoned)return u;
      count++;
      return Loadout.row({...u,star:2});
    });
    if(!count)return;
    // Single commit, undo step and batch estimate, regardless of team size.
    loadBoard(next);
    const hint=$('placeHint');
    hint.textContent=(team?'下方':'上方')+' · 1★ → 2★ × '+count+' · Ctrl+Z 復原';
    hint.dataset.bad='false';
  }
  teamButtons.forEach((button,team)=>button.onclick=()=>promote(team));
  document.addEventListener('lineup-change',refreshTeams);
  document.addEventListener('editor-mode',refreshTeams);
  function hit(i,p){
    const u=formation?.[i];
    if(!editing||playing||position!==0||!u||u.summoned||!p||root.BandControls?.choosing?.())return false;
    const dx=p.x-cx(u),dy=p.y-cy(u);
    return Math.abs(dx)<=32&&dy>=-50&&dy<=-13&&p.to?.c===u.c&&p.to.r===u.r;
  }
  function cycle(i){
    if(blocked()||!formation?.[i])return;
    const u=formation[i];
    if(change(i,u.star%Loadout.cap(u.en)+1))can.style.cursor='pointer';
  }
  function hover(i){
    if(hovered===i)return;
    hovered=i;
    if(editing&&!grab)render();
  }
  can.addEventListener('pointerleave',()=>hover(-1));
  function paint(ctx,i,x,y){
    const n=formation[i].star;
    const hot=hovered===i&&!grab&&!root.Transfer?.active?.()&&!root.Placement?.active?.();
    const ink=hot?'#15212c':['','#c7d5e7','#9de5ff','#ffda76'][n];
    ctx.save();
    ctx.beginPath();ctx.roundRect(x-22,y-42,44,24,9);
    ctx.fillStyle=hot?'#ffe19a':['','#172337','#0d3249','#4c330c'][n];ctx.fill();
    ctx.lineWidth=hot?2.8:1.75;ctx.strokeStyle=hot?'#fff3ca':ink;ctx.stroke();
    ctx.textAlign='center';ctx.font='bold 18px "Segoe UI", sans-serif';
    ctx.fillStyle=ink;ctx.fillText(n+'★',x,y-24);ctx.restore();
  }
  function draw(u,v){
    const row=editing&&formation?.[selected];
    if(!row||!u||u.summoned||playing||position!==0){
      const value=u?'★'.repeat(v?.star??u.star):'';
      if(stamp!=='read'+value){
        stamp='read'+value;host.textContent=value;host.title='';
        host.dataset.editable='false';
        host.removeAttribute?.('role');host.removeAttribute?.('aria-label');
      }
      return;
    }
    const cap=Loadout.cap(row.en),key=cap+'-'+row.star;
    if(stamp===key)return;
    stamp=key;
    host.dataset.editable='true';host.setAttribute('role','group');host.setAttribute('aria-label','調整棋子星級');
    host.title=cap<3?limit+'。'+tip:tip;
    host.innerHTML=[1,2,3].map(n=>{
      const label='設定為 '+n+' 星';
      return '<button type="button" data-rank="'+n+'" aria-label="'+label+'" aria-pressed="'+
        String(n===row.star)+'" title="'+(n>cap?limit:tip)+'" '+
        (n>cap?'disabled':'aria-keyshortcuts="'+n+'"')+'>'+n+'<span aria-hidden="true">★</span></button>';
    }).join('');
  }
  function inspect(){
    if(!editing)return;
    const u=formation?.[selected];draw(u,u);
  }
  function typing(el){
    return !!el&&(el.isContentEditable||['INPUT','TEXTAREA','SELECT'].includes(el.tagName)||
      !!el.closest?.('[contenteditable="true"],[role="textbox"]'));
  }
  function blocked(){
    return !battle||!editing||playing||position!==0||grab||dropPreview||pointers.size||
      root.Transfer?.active?.()||root.Placement?.active?.()||root.Placement?.dragging?.()||root.BandControls?.choosing?.()||
      document.querySelector('dialog[open]:not(#touchPlace)');
  }
  function change(i,star){
    const row=formation?.[i];
    if(!row||row.summoned||row.star===star||!Number.isInteger(star)||star<1)return false;
    if(star>Loadout.cap(row.en)){
      if(star===3){$('placeHint').textContent=limit;$('placeHint').dataset.bad='true'}
      return false;
    }
    const next=formation.slice();
    next[i]=Loadout.row({...row,star});
    loadBoard(next);
    select(i);
    $('optimTeam').value=String(row.team);
    $('placeHint').textContent=row.name+' '+coord(row)+' · '+'★'.repeat(star);
    $('placeHint').dataset.bad='false';
    return true;
  }
  host.onclick=e=>{
    const b=e.target.closest?.('button[data-rank]');
    if(!b||b.disabled||blocked())return;
    const rank=+b.dataset.rank;
    if(change(selected,rank))host.querySelector?.('[data-rank="'+rank+'"]')?.focus?.({preventScroll:true});
  };
  document.addEventListener('pointerdown',e=>{
    if(e.target===can||e.target.closest?.('#trayGrid,#gear'))pointers.add(e.pointerId);
  },true);
  for(const kind of ['pointerup','pointercancel','lostpointercapture'])
    document.addEventListener(kind,e=>pointers.delete(e.pointerId),true);
  window.addEventListener('blur',()=>pointers.clear());
  document.addEventListener('keydown',e=>{
    if(e.defaultPrevented||e.repeat||e.isComposing||e.ctrlKey||e.metaKey||e.altKey||e.shiftKey||
       !/^[123]$/.test(e.key)||typing(e.target)||typing(document.activeElement)||blocked()||!formation?.[selected])return;
    e.preventDefault();
    change(selected,+e.key);
  });
  can.addEventListener('wheel',e=>{
    const delta=e.deltaY||(e.shiftKey&&e.deltaX);
    if(e.defaultPrevented||e.ctrlKey||e.metaKey||e.altKey||e.buttons||!delta||
       (!e.shiftKey&&Math.abs(e.deltaX||0)>Math.abs(delta))||
       typing(document.activeElement)||blocked()||!scale)return;
    const box=can.getBoundingClientRect();
    const p=Arrange.pick(((e.clientX-box.left)*cw/box.width-ox)/scale,
      ((e.clientY-box.top)*ch/box.height-oy)/scale);
    if(!p)return;
    const i=formation.findIndex(u=>u.c===p.c&&u.r===p.r);
    if(i<0)return;
    e.preventDefault();
    // Filter light trackpad drift and count one continuous gesture once.
    // A mouse notch or an explicit direction change still acts immediately.
    const d=delta<0?1:-1,prev=lastWheel,now=e.timeStamp;
    const same=prev?.i===i&&prev.d===d&&now-prev.t<160;
    const track=!e.deltaMode&&(Math.abs(delta)<40||same&&prev.track);
    const amount=Math.abs(delta)+(same&&track?prev.amount:0);
    lastWheel={i,d,t:now,track,amount,used:!!(same&&prev.track&&prev.used)};
    if(track&&(lastWheel.used||amount<24))return;
    lastWheel.used=true;
    change(i,formation[i].star+d);
  },{passive:false});
  root.StarControl=Object.freeze({draw,paint,hit,cycle,hover,tip});
  document.addEventListener('inspect-change',inspect);
  document.addEventListener('DOMContentLoaded',inspect,{once:true});
  if(typeof formation!=='undefined'){inspect();refreshTeams()}
})(globalThis);
