// Pure opening-board edits. Reserve indices address a single shared array;
// the saved team and cell always belong to the piece, never the drag token.
(function(root){
  'use strict';
  const Loadout=typeof module==='object'?require('./loadout.js'):root.Loadout;
  const Hex=typeof module==='object'?require('./hex.js'):root.Hex;
  const validTeam=team=>team===0||team===1;
  const validIndex=(xs,i)=>Number.isInteger(i)&&i>=0&&i<xs.length&&!!xs[i];
  const validCell=p=>p&&Number.isInteger(p.c)&&Number.isInteger(p.r)&&
    p.c>=0&&p.c<7&&p.r>=0&&p.r<8;
  const copy=u=>({...u,items:u.items.slice()});
  const side=team=>team===0?'上方':'下方';
  const validArrays=(rows,reserves)=>Array.isArray(rows)&&Array.isArray(reserves);
  const invalid={error:'棋盤或備戰區資料不完整'};

  function vacancy(rows,team,reach,anchor){
    const used=new Set(rows.map(u=>u.r*7+u.c));
    // Prefer the centre of a suitable rank when there is no dropped cell.
    // Mirrored rows keep both sides equally far from the combat line.
    const depth=reach>=3?3:reach===2?1:0;
    const rank=team===0?3-depth:4+depth;
    const cells=[];
    for(let r=team*4;r<team*4+4;r++)for(let c=0;c<7;c++){
      if(!used.has(r*7+c))cells.push({r,c});
    }
    const d=p=>anchor?Hex.distance(p,anchor):0;
    cells.sort((a,b)=>d(a)-d(b)||Math.abs(a.r-rank)-Math.abs(b.r-rank)||
      Math.abs(a.c-3)-Math.abs(b.c-3)||a.c-b.c||a.r-b.r);
    return cells[0];
  }

  function add(rows,reserves,token,team,to=null,extra=[]){
    if(!validArrays(rows,reserves))return {...invalid};
    if(validCell(to))team=Math.floor(to.r/4);
    if(!validTeam(team))return {error:'請先選擇上方或下方隊伍'};
    if(to!==null&&!validCell(to))return {error:'請放在棋盤格子內'};
    if(!token||typeof token!=='object')return {error:'請選擇要上場的角色'};
    const restore=Object.hasOwn(token,'reserve');
    if(restore&&!validIndex(reserves,token.reserve))return {error:'備戰區已找不到這枚棋子'};
    const saved=restore?reserves[token.reserve]:null;
    if(saved&&saved.team!==team)return {error:'備戰棋子只能回到原隊伍'};
    if(saved&&token.en!=null&&token.en!==saved.en)return {error:'備戰區已變動，請重新選擇棋子'};
    const en=restore?saved.en:token.en;
    if(typeof en!=='string'||!Object.hasOwn(Loadout.placeable,en))return {error:'找不到此角色'};
    const requested=restore?saved.star:token.star===undefined?1:token.star;
    if(!Number.isInteger(requested)||requested<1||requested>3)return {error:'請選擇 1 至 3 星'};
    const star=Math.min(requested,Loadout.cap(en));
    const anchor=to??(validCell(saved)&&Math.floor(saved.r/4)===team?saved:null);
    // Avoid displacing a positioned summon when a tray drop nudges a hero.
    const reach=Loadout.placeable[en].range;
    const cell=(extra.length&&vacancy(rows.concat(extra),team,reach,anchor))||vacancy(rows,team,reach,anchor);
    if(!cell)return {error:side(team)+'棋盤已滿，請先移除一名角色'};
    const occupied=to?rows.findIndex(u=>u.c===to.c&&u.r===to.r):-1;
    let unit;
    try{
      unit=Loadout.row({...saved,en,team,c:to?.c??cell.c,r:to?.r??cell.r,star,items:restore?saved.items:[]});
    }catch(err){
      return {error:err.message};
    }
    // Actor indices seed tie/crit draws. A direct bench-and-return must not
    // reorder either team, even if the piece was in the middle of a lineup.
    const firstLower=rows.findIndex(u=>u.team===1);
    const split=firstLower<0?rows.length:firstLower;
    const first=team===0?0:split,last=team===0?split:rows.length;
    const index=Number.isInteger(saved?.oldIndex)?
      Math.max(first,Math.min(saved.oldIndex,last)):rows.length;
    const next=rows.slice();
    if(occupied!==-1)next[occupied]={...rows[occupied],c:cell.c,r:cell.r};
    next.splice(index,0,unit);
    const remaining=reserves.slice();
    if(restore)remaining.splice(token.reserve,1);
    const moved=anchor&&Hex.distance(cell,anchor)>0;
    const action=restore?'回到':'加入';
    return {rows:next,reserves:remaining,index,
      message:unit.name+'已'+action+side(team)+'隊伍'+(occupied!==-1?'，'+rows[occupied].name+'已移至鄰近空格':moved?'，改放在最近空格':'')+
        (star<requested?' · 四費以上自動以二星加入':' · '+star+'★')};
  }

  function remove(rows,reserves,i){
    if(!validArrays(rows,reserves)||!validIndex(rows,i))return {error:'請先選擇要移除的角色'};
    const next=rows.slice(),[piece]=next.splice(i,1);
    return {rows:next,reserves:reserves.slice(),index:Math.min(i,next.length-1),
      message:'已移除'+piece.name+' · Ctrl+Z 復原'};
  }

  function store(rows,reserves,i){
    if(!validArrays(rows,reserves))return {...invalid};
    if(!validIndex(rows,i))return {error:'請先選擇要下場的角色'};
    const piece=rows[i];
    if(!validCell(piece)||piece.team!==Math.floor(piece.r/4)||!Array.isArray(piece.items))
      return {...invalid};
    const next=rows.slice();
    next.splice(i,1);
    return {rows:next,reserves:[...reserves,{...copy(piece),oldIndex:i}],index:Math.min(i,next.length-1),
      message:piece.name+'已移到'+side(piece.team)+'備戰區，保留星級與裝備'};
  }

  function discard(rows,reserves,i){
    if(!validArrays(rows,reserves))return {...invalid};
    if(!validIndex(reserves,i))return {error:'備戰區已找不到這枚棋子'};
    const next=reserves.slice(),[piece]=next.splice(i,1);
    return {rows:rows.slice(),reserves:next,index:-1,message:'已從備戰區移除'+piece.name};
  }

  const Bench=Object.freeze({add,remove,store,discard});
  if(typeof module==='object'&&module.exports)module.exports=Bench;
  else root.Bench=Bench;
})(globalThis);
