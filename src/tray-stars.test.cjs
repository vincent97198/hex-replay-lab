'use strict';
const test=require('node:test'),a=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const script=fs.readFileSync(path.join(__dirname,'tray.js'),'utf8');
function session(compact=false){
  let changes=0;
  const noop=()=>{},nodes=new Map(),window=new EventTarget(),document=new EventTarget();
  function element(){
    return Object.assign(new EventTarget(),{
      style:{},dataset:{},attributes:{},classList:{toggle:noop},value:'',
      setAttribute(k,v){this.attributes[k]=v},append:noop,remove:noop,
      after(b){nodes.set(b.id,b)},querySelectorAll(){return this.id==='newStars'?buttons:[]},
      setPointerCapture(id){this.pointer=id},hasPointerCapture(id){return this.pointer===id},
      releasePointerCapture(){delete this.pointer},click(){this.onclick?.()},
      getBoundingClientRect:()=>({left:0,top:0,width:748,height:704,right:748,bottom:704})
    });
  }
  const buttons=[1,2,3].map(n=>Object.assign(element(),{dataset:{newStar:String(n)}}));
  const $=k=>{if(!nodes.has(k))nodes.set(k,element());return nodes.get(k)};
  $('trayFilter').parentElement=element();
  Object.assign(document,{createElement:element,body:element()});
  const ctx=vm.createContext({$,window,document,Event,performance,can:$('map'),cw:748,ch:704,scale:1,ox:0,oy:0,
    ItemLibrary:require('./item-library'),Loadout:require('./loadout'),Equipment:require('./equipment'),Hex:require('./hex'),Arrange:require('./arrange'),
    Bench:require('./bench'),Transfer:{mount:noop,cancel:noop,lost:noop,up:()=>false},
    mountTouchEditor:()=>({compact:()=>compact,isOpen:()=>compact,update:noop}),
    names:['上方','下方'],traitNames:{},tierColor:[],thumb:()=>'',coord:()=>'',editing:true,grab:null,dropPreview:null,
    editTeam:1,formation:[],reserves:[],selected:-1,nav:[],mode:0,render:noop,
    loadBoard(rows,reserves){ctx.formation=rows;ctx.reserves=reserves;changes++;document.dispatchEvent(new Event('lineup-change'))},
    select(i){ctx.selected=i;document.dispatchEvent(new Event('opening-panel'))}
  });
  vm.runInContext(script,ctx);
  const choose=n=>$('newStars').onclick({target:{closest:()=>buttons[n-1]}});
  const pick=en=>$('trayGrid').onclick({target:{closest:()=>({dataset:{en}})},detail:0});
  const point=(c,r)=>({clientX:62+96*c+(r%2)*48,clientY:61+83.14*r,pointerId:1,isPrimary:true,button:0,preventDefault:noop});
  const tap=(c,r)=>{ctx.Placement.down(point(c,r));ctx.Placement.up(point(c,r))};
  function drag(en,c,r){
    const b=element();b.dataset.en=en;
    const send=(kind,e)=>$('trayGrid')['onpointer'+kind]({...e,target:{closest:()=>b}});
    send('down',{...point(c,r),clientX:850});send('move',point(c,r));send('up',point(c,r));
  }
  function touch(en,dy=0,cancel=false){
    const b=element();b.dataset.en=en;
    const send=(kind,y)=>$('trayGrid')['onpointer'+kind]({...point(1,1),pointerType:'touch',clientY:y,target:{closest:()=>b}});
    send('down',650);send('move',650+dy);
    if(cancel)send('cancel',650+dy);else send('up',650+dy);
  }
  return {ctx,$,choose,pick,tap,drag,touch,changes:()=>changes,buttons};
}
test('new units start at one star by default and the preference lasts only for this page',()=>{
  const f=session();
  a.equal(f.$('newStars').hidden,false);a.equal(f.buttons[0].attributes['aria-pressed'],'true');
  f.pick('Lux');f.tap(1,2);const old=f.ctx.formation[0];a.equal(old.star,1);
  f.choose(2);a.equal(f.changes(),1);a.equal(f.ctx.formation[0],old);
  f.drag('Vi',5,5);f.pick('Gragas');f.tap(0,3);
  a.deepEqual(f.ctx.formation.map(u=>u.star),[1,2,2]);
  const fresh=session();fresh.drag('Vi',2,5);a.equal(fresh.ctx.formation[0].star,1);
});
test('the same cap applies on both paths and a pending click can still change its incoming level',()=>{
  const f=session();
  f.pick('Lux');f.choose(3);
  a.ok(f.ctx.Placement.active());a.match(f.$('offBoardHint').textContent,/3★/);
  a.equal(f.$('newStarHint').hidden,false);a.match(f.$('newStarHint').textContent,/四費/);
  f.tap(3,5);a.equal(f.ctx.formation[0].star,3);
  f.pick('Jinx');a.match(f.$('offBoardHint').textContent,/2★/);f.tap(2,3);
  a.equal(f.ctx.formation[1].star,2);a.match(f.$('placeHint').textContent,/四費/);
  f.drag('Rakan',3,5);a.equal(f.ctx.formation[2].star,2);a.equal(f.ctx.formation[0].star,3);
  f.drag('Kennen',1,4);a.equal(f.ctx.formation[3].star,3);
  f.choose(1);a.equal(f.$('newStarHint').hidden,true);a.equal(f.changes(),4);
});
test('changing the level leaves the live search and scroll alone, and item and replay views hide the controls',()=>{
  const f=session(),q=f.$('trayQuery'),filter=f.$('trayFilter'),grid=f.$('trayGrid');
  q.value='Lux';filter.value='2';q.oninput();grid.scrollTop=55;
  const before=grid.innerHTML;f.choose(3);
  a.equal(q.value,'Lux');a.equal(filter.value,'2');a.equal(grid.scrollTop,55);a.equal(grid.innerHTML,before);
  f.$('itemTab').click();a.ok(f.$('newStars').hidden&&f.$('newStarHint').hidden);
  f.$('unitTab').click();a.equal(f.$('newStars').hidden,false);a.equal(f.$('newStarHint').hidden,false);
  f.ctx.editing=false;f.ctx.document.dispatchEvent(new Event('editor-mode'));a.ok(f.$('newStars').hidden);
  f.ctx.editing=true;f.ctx.document.dispatchEvent(new Event('editor-mode'));f.drag('Lux',4,1);
  a.equal(f.ctx.formation[0].star,3);
});

test('small touchscreen scrolls never place units, slight finger movement still selects a card',()=>{
  const {ctx,touch,choose,tap,changes}=session(true);
  touch('Lux',-76);a.equal(ctx.Placement.active(),false);
  touch('Vi',3,true);a.equal(ctx.Placement.dragging(),false);
  a.equal(changes(),0);
  choose(2);touch('Jhin',9);
  a.ok(ctx.Placement.active());a.equal(changes(),0);
  tap(0,0);a.equal(changes(),1);a.equal(ctx.formation[0].team,0);a.equal(ctx.formation[0].star,2);
  touch('TrainingDummy',0);tap(6,7);a.equal(changes(),2);
  a.equal(ctx.formation[1].team,1);a.equal(ctx.formation[1].dummy,true);
  a.equal(ctx.Placement.active(),false);
});
