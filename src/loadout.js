// A row is an opening configuration. Never reuse a simulated unit, its gear
// stacks or its item-adjusted stats as input to the next battle.
(function(root){
'use strict';
const pool=typeof module==='object'?require('./riot-data').pool:CHAMPS;
// Separate from the official champion directory, shop and random champion pools.
// Riot patch 19.1 gives 650 base HP, 13.24 gives 30 base resistances.
// Manual stars use the local 1.8x health curve, as in the other profiles.
const dummy=Object.freeze({en:'TrainingDummy',id:'trainingDummy',name:'訓練假人',dummy:true,
  role:'Tank_Manaless',cost:0,tier:0,range:0,as:0,critChance:0,mana:0,maxMana:0,
  armor:30,mr:30,life:[650,1170,2106],damage:[0,0,0],nativeTags:[],traitIds:[]});
const placeable=Object.freeze({...pool,TrainingDummy:dummy});
const equipment=typeof module==='object'?require('./equipment'):root.Equipment;
const emblems=(typeof module==='object'?require('./emblems'):root.Emblems).tags;
function reason(en,items){
  const c=Object.hasOwn(placeable,en)&&placeable[en];
  if(!c)return '尚未支援此角色';
  if(!Array.isArray(items)||items.length>3)return '每位角色最多三件裝備';
  for(const name of items){
    const spec=equipment.catalog[name];
    if(!spec)return '找不到裝備 '+name;
    if(spec.key==='thief'&&items.length!==1)return '竊賊手套需要三個空欄，請先卸下其他裝備';
    if(spec.unique&&items.indexOf(name)!==items.lastIndexOf(name))return '此道具每位角色只能穿戴一件';
    if(c.nativeTags.includes(emblems[name]))return c.name+' 已具備此羈絆';
  }
  return '';
}
function row(o){
  const {en,team,c,r,star,items}=o;
  const error=reason(en,items);
  if(error)throw Error(error);
  if(![1,2,3].includes(star))throw Error('請選擇 1 至 3 星');
  const hero=placeable[en];
  return {...hero,id:en==='KSante'?'ksante'+(1+team):hero.id,team,c,r,star,items:items.slice(),itemIds:items.map(name=>equipment.catalog[name].riotId),
    hp:hero.life[star-1],ad:hero.damage[star-1],live:true,
    bias:!!o.bias&&(hero.nativeTags.includes('Heartsteel')||items.some(n=>emblems[n]==='Heartsteel'))};
}
function replace(rows,i,changes){
  const next=row({...rows[i],...changes});
  return rows.map((u,j)=>i===j?next:next.bias&&u.team===next.team&&u.bias?{...u,bias:false}:u);
}
function same(a,b){
  return !!a&&!!b&&a.length===b.length&&a.every((u,i)=>{
    const v=b[i];
    return !!v&&u.c===v.c&&u.r===v.r&&u.en===v.en&&u.star===v.star&&!!u.bias===!!v.bias&&
      u.items.length===v.items.length&&u.items.every((n,j)=>n===v.items[j]);
  });
}
function drop(rows,to,token,slot=null){
  if(!to||!Number.isInteger(to.r)||!Number.isInteger(to.c)||to.r<0||to.r>7||to.c<0||to.c>6)
    return {error:'請放在棋盤格子內'};
  const team=Number(to.r>=4);
  const index=rows.findIndex(p=>p.r===to.r&&p.c===to.c);
  const current=rows[index];
  if(token.en){
    if(!Object.hasOwn(placeable,token.en))return {error:'找不到此角色'};
    if(current){
      const items=current.items.filter(item=>!reason(token.en,[item]));
      return {rows:replace(rows,index,{en:token.en,items,bias:current.en===token.en&&current.bias}),
        index,removed:current.items.filter(n=>!items.includes(n))};
    }
    const next=rows.slice();
    const insert=team?rows.length:rows.findIndex(p=>p.team===1);
    const pos=insert<0?next.length:insert;
    next.splice(pos,0,row({en:token.en,team,c:to.c,r:to.r,items:[],star:token.star??1}));
    return {rows:next,index:pos,added:true};
  }
  if(!current)return {error:'請將裝備放到棋子上'};
  if(token.owner!=null&&token.owner===index&&slot==null)return {error:'裝備已在此角色身上'};
  const glove=name=>equipment.catalog[name]?.key==='thief';
  if(glove(token.item)&&current.items.length>1)return {error:'竊賊手套需要三個空欄，請先卸下其他裝備'};
  if(slot==null&&(current.items.length===3||current.items.some(glove)||
     current.items.length===1&&glove(token.item)))return {choose:index};
  const items=current.items.slice(),at=slot??items.length;
  if(!Number.isInteger(at)||at<0||at>items.length||at>2)return {error:'無效的裝備欄'};
  const old=items[at];
  items[at]=token.item;
  const error=reason(current.en,items);
  if(error)return {error};
  let next=replace(rows,index,{items});
  if(token.owner!=null){
    const source=rows[token.owner],from=source.items.slice();
    if(from[token.slot]!==token.item||token.owner===index)return {error:'無效的裝備來源'};
    if(old)from[token.slot]=old;
    else from.splice(token.slot,1);
    const problem=reason(source.en,from);
    if(problem)return {error:problem};
    next=replace(next,token.owner,{items:from});
  }
  return {rows:next,index};
}
function remove(rows,i){
  if(rows.filter(p=>p.team===rows[i].team).length<=1)return {error:'每一方至少要保留一位角色'};
  const next=rows.filter((_,j)=>j!==i);
  return {rows:next,index:Math.min(i,next.length-1)};
}
const cap=en=>pool[en]?.cost>=4?2:3;
const Loadout={cap,pool,placeable,reason,row,replace,same,drop,remove};
if(typeof module==='object')module.exports=Loadout;else root.Loadout=Loadout;
})(globalThis);
