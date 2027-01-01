'use strict';
const test=require('node:test'),a=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const L=require('./loadout'),H=require('./arrange');
function setup(){
  const nodes=new Map(),noop=()=>{},document=new EventTarget(),window=new EventTarget();
  const $=id=>{
    if(!nodes.has(id))nodes.set(id,Object.assign(new EventTarget(),{
      style:{},dataset:{},classList:{toggle:noop},setAttribute:noop,removeAttribute:noop,click(){if(!this.disabled)this.onclick?.()},
      getBoundingClientRect:()=>({left:25,top:37,width:374,height:352})
    }));
    return nodes.get(id);
  };
  let dialog=false,n=0;
  document.querySelector=()=>dialog?{}:null;
  const row=(en,team,c,r,items=[])=>L.row({en,c,r,team,items,star:1});
  const formation=[row('Lux',0,2,1,['精進之矛']),row('Jinx',1,5,7),row('Rakan',1,1,4)];
  const event=type=>document.dispatchEvent(new Event(type));
  const ctx=vm.createContext({
    document,window,Event,$,can:$('map'),formation,reserves:[],Loadout:L,Arrange:H,
    battle:{},editing:true,playing:false,grab:null,dropPreview:null,position:0,selected:0,
    cw:748,ch:704,scale:.8,ox:34,oy:12,render:noop,coord:u=>String.fromCharCode(65+u.c)+(1+u.r),
    Placement:{active:()=>false,dragging:()=>false},Transfer:{active:()=>false,cancel:()=>false},
    loadBoard(rows){
      ctx.formation=rows;event('lineup-change');event('inspect-change');
    },
    select(i){ctx.selected=i;event('inspect-change')}
  });
  for(const f of ['drag.js','stars.js'])vm.runInContext(fs.readFileSync(path.join(__dirname,f),'utf8'),ctx);
  document.addEventListener('lineup-change',()=>n++);
  event('DOMContentLoaded');
  const fire=(el,type,data)=>el.dispatchEvent(Object.assign(new Event(type,{cancelable:true}),data));
  function key(value,options={}){return fire(document,'keydown',{key:String(value),...options})}
  function click(rank){$('stars').onclick({target:{closest:()=>({dataset:{rank:String(rank)}})}})}
  function wheel(i,d,options={}){
    const p=formation[i],x=62+p.c*96+48*(p.r%2),y=61+p.r*83.14;
    return fire($('map'),'wheel',{clientX:25+(x*.8+34)/2,clientY:37+(y*.8+12)/2,
      deltaY:d,shiftKey:true,...options});
  }
  return {ctx,document,window,$,click,key,wheel,fire,event,changes:()=>n,dialog:v=>dialog=v};
}
test('click and number key edits each submit one opening and are undoable through drag history',()=>{
  const {ctx,$,click,key,changes}=setup();
  const original=ctx.formation;
  a.equal($('stars').dataset.editable,'true');
  a.equal(($('stars').innerHTML.match(/data-rank=/g)||[]).length,3);
  click(1);a.equal(changes(),0);
  click(3);a.equal(changes(),1);a.equal(ctx.formation[0].star,3);
  a.equal(ctx.formation[0].hp,L.pool.Lux.life[2]);a.equal(ctx.formation[0].ad,L.pool.Lux.damage[2]);
  a.deepEqual(ctx.formation[0].items,original[0].items);a.equal(original[0].star,1);
  key(3);a.equal(changes(),1);key(2);a.equal(changes(),2);
  a.equal(ctx.formation[0].star,2);
  $('undoMove').click();a.equal(ctx.formation[0].star,3);
  $('redoMove').click();a.equal(ctx.formation[0].star,2);
});
test('4-cost and higher units reject the third star from all shortcuts',()=>{
  const {ctx,$,click,key,wheel,changes}=setup();
  for(const i of [1,2]){
    ctx.select(i);a.match($('stars').innerHTML,/data-rank="3"[^>]*disabled/);
    key(2);const n=changes();
    key(3);click(3);wheel(i,-120);
    a.equal(ctx.formation[i].star,2);a.equal(changes(),n);
  }
});
test('Wheel targets the hovered hex at the actual canvas scale and offsets with or without Shift',()=>{
  const {ctx,wheel,changes}=setup();
  a.equal(wheel(1,-120,{shiftKey:false}),false);a.equal(changes(),1);
  a.equal(ctx.formation[1].star,2);a.equal(ctx.formation[0].star,1);
  a.equal(wheel(1,120,{shiftKey:false}),false);a.equal(changes(),2);
  a.equal(wheel(1,0,{shiftKey:false,deltaX:100}),true);
  a.equal(wheel(1,1,{shiftKey:false,deltaX:40}),true);
  a.equal(wheel(1,-120,{ctrlKey:true}),true);a.equal(changes(),2);
  a.equal(wheel(1,-120,{clientX:0,clientY:0}),true);a.equal(changes(),2);
  a.equal(wheel(1,-120),false);a.equal(ctx.selected,1);a.equal(ctx.formation[1].star,2);
  a.equal(ctx.formation[0].star,1);a.equal(wheel(1,0,{deltaX:100}),false);
  a.equal(ctx.formation[1].star,1);a.equal(changes(),4);
});
test('dialogs, focused fields, composition, modifiers, board drags and pending items never change stars',()=>{
  const {ctx,document,window,key,wheel,changes,fire,dialog}=setup();
  for(const field of ['INPUT','TEXTAREA','SELECT']){document.activeElement={tagName:field};key(2);wheel(0,-100)}
  document.activeElement={isContentEditable:true};key(2);document.activeElement=null;
  for(const flag of ['isComposing','repeat','ctrlKey','metaKey','shiftKey','altKey'])key(2,{[flag]:true});
  dialog(true);key(2);wheel(0,-100);dialog(false);
  for(const k of ['grab','dropPreview']){ctx[k]={};key(2);wheel(0,-100);ctx[k]=null}
  for(const [obj,k] of [[ctx.Transfer,'active'],[ctx.Placement,'active'],[ctx.Placement,'dragging']]){
    obj[k]=()=>true;key(2);wheel(0,-100);obj[k]=()=>false;
  }
  document.closest=q=>q==='#trayGrid,#gear';fire(document,'pointerdown',{pointerId:3});key(2);
  fire(window,'blur',{});a.equal(changes(),0);key(2);a.equal(changes(),1);
});
test('playback shows the actual frame star as text only and empty boards accept no edits',()=>{
  const {ctx,$,click,key,wheel,changes,event}=setup();
  ctx.editing=false;ctx.position=150;
  ctx.StarControl.draw(ctx.formation[0],{star:4});a.equal($('stars').textContent,'★★★★');
  a.equal($('stars').dataset.editable,'false');click(2);key(2);wheel(0,-120);
  ctx.position=0;ctx.playing=true;key(3);wheel(0,-120);
  ctx.editing=true;ctx.playing=false;ctx.selected=-1;ctx.formation=[];event('inspect-change');
  click(2);key(2);a.equal(changes(),0);a.equal($('stars').textContent,'');
});
test('small trackpad deltas accumulate before committing and momentum does not jump past two stars',()=>{
  const {ctx,wheel,changes}=setup();
  for(let i=0;i<3;i++)wheel(0,-5,{shiftKey:false});
  a.equal(changes(),0);
  for(let i=0;i<25;i++)wheel(0,-8,{shiftKey:false});
  a.equal(changes(),1);a.equal(ctx.formation[0].star,2);
  wheel(0,100,{shiftKey:false});a.equal(ctx.formation[0].star,1);
  wheel(0,-100,{shiftKey:false});wheel(0,-100,{shiftKey:false});
  a.equal(ctx.formation[0].star,3);
});
test('a team promotion only touches that team’s one-stars and is a single undoable edit',()=>{
  const {ctx,$,changes}=setup();
  ctx.formation.push(L.row({en:'Jax',team:1,star:3,c:4,r:5,items:['泰坦的決意']}));
  const initial=ctx.formation;
  $('raiseBottom').click();
  a.deepEqual(ctx.formation.map(u=>u.star),[1,2,2,3]);
  a.equal(ctx.formation[3],initial[3]);
  a.equal(changes(),1);a.ok($('raiseBottom').disabled);
  $('raiseBottom').click();a.equal(changes(),1);
  $('undoMove').click();a.deepEqual(ctx.formation.map(u=>u.star),[1,1,1,3]);
  $('redoMove').click();a.deepEqual(ctx.formation.map(u=>u.star),[1,2,2,3]);
  $('raiseTop').click();a.deepEqual(ctx.formation[0].items,['精進之矛']);
  a.equal(ctx.formation[0].hp,L.pool.Lux.life[1]);
});
test('spotlight selection, combat and placement suspend the new shortcuts',()=>{
  const {ctx,$,changes,wheel}=setup();
  ctx.BandControls={choosing:()=>true};wheel(0,-120,{shiftKey:false});$('raiseTop').click();
  ctx.BandControls=null;ctx.playing=true;$('raiseBottom').click();ctx.StarControl.cycle(0);
  ctx.playing=false;ctx.Placement.active=()=>true;$('raiseBottom').click();
  a.equal(changes(),0);
});
