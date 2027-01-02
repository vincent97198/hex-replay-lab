// The same transaction is used for click, touch and mouse drops.
(()=>{
  const heroes=Object.values(Loadout.placeable).sort((a,b)=>(a.shopCost??a.cost)-(b.shopCost??b.cost)||a.en.localeCompare(b.en));
  const grid=$('trayGrid'),query=$('trayQuery'),filter=$('trayFilter'),tip=$('trayTip');
  const section=$('tray'),catalog=Equipment.catalog;
  let hero=true,open=true,drag=null,pending=null,shown=false;
  let chosen=null,pressed=null,ignoreUntil=0,touch;
  // This preference belongs to this page only. It is not part of a saved
  // lineup, a unit, team settings, or the undo history.
  let newStar=1;
  const addStars=document.createElement?.('div'),starHint=document.createElement?.('div');
  const rank=token=>Math.min(token.star??newStar,Loadout.cap(token.en))+'★';
  function paintStars(){
    if(!addStars)return;
    addStars.hidden=!editing||!open||!hero;
    starHint.hidden=addStars.hidden||newStar!==3;
    for(const b of addStars.querySelectorAll?.('button')||[])
      b.setAttribute('aria-pressed',String(+b.dataset.newStar===newStar));
  }
  if(addStars){
    addStars.id='newStars';
    addStars.setAttribute('role','group');addStars.setAttribute('aria-label','新增星級');
    addStars.title='只影響往後加入的角色，場上棋子不變。';
    addStars.innerHTML='<span>新增星級</span>'+[1,2,3].map(n=>
      '<button type="button" aria-pressed="'+(n===newStar)+'" aria-label="新增角色設為 '+n+' 星" data-new-star="'+n+'">'+n+'★</button>').join('');
    starHint.id='newStarHint';starHint.setAttribute('role','status');
    starHint.textContent='四費以上自動以二星加入';
    filter.after?.(addStars);filter.parentElement?.after?.(starHint);
    addStars.onclick=e=>{
      const b=e.target.closest('button[data-new-star]');
      if(!b||!hero||!open||!editing||drag||grab||pressed!==null)return;
      const next=+b.dataset.newStar;
      if(next===newStar||![1,2,3].includes(next))return;
      newStar=next;paintStars();
      if(chosen){chosen={...chosen,star:newStar};mark();note(prompt())}
      else tip.textContent=prompt();
    };
    addStars.onkeydown=e=>{if(e.code==='Space')e.stopPropagation()};
    paintStars();
  }
  const resting='拖出棋盤或按右鍵可移除，Ctrl+Z 復原';
  const cancelPick=document.createElement?.('button');
  if(cancelPick){
    cancelPick.id='cancelPlacement';cancelPick.type='button';cancelPick.hidden=true;
    cancelPick.textContent='取消放置';cancelPick.onclick=()=>cancel();
    $('offBoardHint').after?.(cancelPick);
  }
  const note=(s,bad=false)=>{
    $('placeHint').textContent=s;$('placeHint').dataset.bad=String(bad);
    touch?.update(bad?s:null);
  };
  const prompt=()=>chosen?'已選 '+Loadout.placeable[chosen.en].name+' '+rank(chosen)+'，點棋格放置。Esc 取消。':
    hero?'拖到棋格，或選角色再點棋格。落點決定隊伍。':'點裝備穿戴，點或拖已穿裝備移裝。點 × 卸下。';
  const describe=token=>{
    if(!token.en)return token.item+' · '+catalog[token.item].desc;
    const u=Loadout.placeable[token.en];
    if(u.dummy)return u.name+' · 不佔人口 · 不移動、不普攻、不施法';
    return u.name+' · '+(u.shopCost??u.cost)+' 費 · '+Hex.title(u)+'　'+u.nativeTags.map(k=>traitNames[k]||k).join('、');
  };
  const tokenFor=b=>b.dataset.en?{en:b.dataset.en,star:newStar}:b.dataset.item?{item:b.dataset.item}:
    {item:formation[selected].items[+b.dataset.worn],owner:selected,slot:+b.dataset.worn};
  const categories=ItemLibrary.tabs;
  const typeBar=$('quickTypes'),groupSelect=$('itemGroupSelect');
  function groups(tab){
    groupSelect.hidden=hero||!['普通','光明'].includes(tab);
    groupSelect.innerHTML=groupSelect.hidden?'':'<option value="">全部分類</option>'+
      ItemLibrary.sections.filter(s=>s.tab===tab).map(s=>'<option value="'+s.title+'">'+s.title+'</option>').join('');
    groupSelect.value='';
  }
  typeBar.onclick=e=>{
    const b=e.target.closest('button');
    if(!b)return;
    query.value='';filter.value=b.dataset.type;groups(filter.value);fill();
  };
  function fill(){
    const q=query.value?.trim().toLowerCase()||'',f=filter.value||(hero?'全部':'普通');
    if(q)groupSelect.value='';
    if(!hero)for(const b of typeBar.querySelectorAll('button'))b.setAttribute('aria-pressed',String(!q&&b.dataset.type===f));
    const cards=hero?heroes.filter(u=>{
      if(f!=='全部'&&String(u.shopCost??u.cost)!==f)return false;
      const label=describe(u)+' '+u.en+' '+u.nativeTags.join(' '),names=[u.name,...u.nativeTags.map(k=>traitNames[k]||k)];
      return globalThis.SiteLocale?.matches(label,q,names)??label.toLowerCase().includes(q);
    }).map(u=>'<button aria-pressed="'+String(chosen?.en===u.en)+'" data-en="'+u.en+'" aria-label="選擇放置'+u.name+
      '" style="--edge:'+tierColor[u.tier??u.cost]+'" title="'+describe(u)+'">'+thumb(u.en)+
      '<span>'+u.name+'</span><small>'+(u.dummy?'◎':u.shopCost??u.cost)+'</small></button>').join(''):
      ItemLibrary.render(f,q,(name,spec)=>'<button data-item="'+name+'" aria-label="穿戴'+name+
        '" title="'+describe({item:name})+'">'+thumb(name)+'<span>'+name+'</span></button>',thumb,groupSelect.value);
    grid.innerHTML=cards||'<span>找不到符合的項目</span>';
    grid.scrollTop=0;tip.textContent=prompt();
  }
  function setup(){
    query.value='';query.placeholder=hero?'搜尋角色':'搜尋所有裝備';
    query.title=hero?'找角色、職業或羈絆':'找裝備或效果';
    filter.innerHTML=(hero?['全部',1,2,3,4,5,7]:categories)
      .map(v=>'<option value="'+v+'">'+v+(typeof v==='number'?' 費':'')+'</option>').join('');
    filter.hidden=!hero;typeBar.hidden=hero;
    typeBar.innerHTML=hero?'':ItemLibrary.buttons('type');
    filter.value=hero?'全部':'普通';groups(filter.value);grid.className=hero?'heroes':'items';fill();
  }
  function target(team){
    $('tray').dataset.team=String(team);
    editTeam=team;$('optimTeam').value=String(team);
    tip.textContent=prompt();
    document.dispatchEvent(new Event('team-focus'));
  }
  function chooseTeam(k){
    const i=formation.findIndex(p=>p.team===k);
    target(k);
    if(editing&&i>=0&&formation[selected]?.team!==k)select(i);
  }
  document.addEventListener('team-selected',()=>chooseTeam(editTeam));
  document.addEventListener('lineup-change',()=>{
    cancel(false);
    if(drag)finish();
    if(pending){pending=null;$('chooseSlot').close()}
    if(!formation.length&&(!hero||!open))show(true);
  });
  function paint(){
    const active=editing&&open;
    paintStars();
    $('inspect').classList.toggle('compact',active);
    $('trayHeader').hidden=!editing;section.hidden=!active;
    $('unitTab').setAttribute('aria-pressed',String(active&&hero));
    $('itemTab').setAttribute('aria-pressed',String(active&&!hero));
    $('list').hidden=$('foot').hidden=active;
    $('critbar').hidden=active||mode!==3;
    nav.forEach((b,i)=>b.classList.toggle('active',!active&&i===mode));
    if(active&&!shown)setup();
    if(editing)target(editTeam);
    shown=active;
    touch?.update();
  }
  function show(isHero){
    cancel(false);
    hero=isHero;open=true;paint();setup();
  }
  function commit(result,message){
    if(result.error){note(result.error,true);return}
    const {rows,index}=result;
    if(!Loadout.same(formation,rows))loadBoard(rows);
    select(index);$('optimTeam').value=String(rows[index].team);
    const u=rows[index];
    note(message||u.name+' '+coord(u)+(result.removed?.length?' · 卸下重複羈絆的徽章':' · 已更新'));
  }
  function adjust(result,team){
    if(result.error){note(result.error,true);return}
    if(team!=null)editTeam=team;
    loadBoard(result.rows,result.reserves);
    if(result.index>=0){
      const sameSide=result.rows.findIndex(p=>p.team===editTeam);
      select(result.rows[result.index].team!==editTeam&&sameSide>=0?sameSide:result.index);
    }
    $('optimTeam').value=String(editTeam);
    note(result.message);
  }
  function place(to,token,slot=null){
    if(!editing)return;
    if(token.en){
      if(!to){pick(token);return}
      const team=Number(to.r>=4);
      adjust(Bench.add(formation,reserves,token,team,to,globalThis.Opening?.cells(teamSettings[team])),team);
      return;
    }
    if(!to){note('請先選擇場上的棋子',true);return}
    const result=Transfer.drop(formation,to,token,slot);
    if(result.cancel){note('已取消移裝');return}
    if(result.choose!==undefined){
      const u=formation[result.choose];pending={to,token};
      $('slotTitle').textContent=u.name+' · 替換裝備';
      $('slotNote').innerHTML=thumb(token.item)+token.item+'　'+(token.owner==null?'要替換哪一件？':'選擇一件與 '+formation[token.owner].name+' 交換');
      $('slotList').innerHTML=u.items.map((n,j)=>{
        const error=Transfer.drop(formation,to,token,j).error;
        return '<button data-replace="'+j+'" '+(error?'disabled':'')+'>'+thumb(n)+'<span>'+n+'<small>'+(error||catalog[n].desc)+'</small></span></button>';
      }).join('');
      $('chooseSlot').showModal();
    }else{
      const target=formation[result.index];
      commit(result,target&&token.owner!=null?token.item+(slot!=null?' ↔ '+target.name+' 的 '+target.items[slot]:' → '+target.name):'');
    }
  }
  Transfer.mount(note,place,commit);
  $('slotList').onclick=e=>{
    const b=e.target.closest('button');if(!b||!pending)return;
    const {to,token}=pending;pending=null;
    $('chooseSlot').close();place(to,token,+b.dataset.replace);
  };
  $('slotCancel').onclick=()=>$('chooseSlot').close();
  $('chooseSlot').onclose=()=>{
    if(pending)note(pending.token.owner!=null?'已取消移裝':'已取消替換');
    pending=null;
  };
  $('stripWorn').onclick=()=>{
    if(!editing||!formation[selected]?.items.length)return;
    commit({rows:Loadout.replace(formation,selected,{items:[]}),index:selected},formation[selected].name+' · 已卸下全部裝備');
  };
  $('removeUnit').onclick=()=>{
    if(!editing||!formation[selected])return;
    adjust(Bench.remove(formation,reserves,selected),formation[selected].team);
  };
  $('unitTab').onclick=()=>show(true);$('itemTab').onclick=()=>show(false);
  groupSelect.onchange=()=>{query.value='';fill()};
  query.oninput=filter.onchange=fill;
  for(const b of nav)b.addEventListener('click',()=>{cancel(false);open=false;paint()});
  document.addEventListener('editor-mode',()=>{
    if(editing)open=true;
    else {cancel(false);if(drag)finish()}
    paint();
  });
  document.addEventListener('opening-panel',paint);
  if(formation)paint();
  const lookup=e=>{
    const b=can.getBoundingClientRect();
    if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)return null;
    return Arrange.pick(((e.clientX-b.left)*cw/b.width-ox)/scale,((e.clientY-b.top)*ch/b.height-oy)/scale);
  };
  function mark(){
    for(const b of grid.querySelectorAll?.('[data-en]')||[])
      b.setAttribute('aria-pressed',String(chosen?.en===b.dataset.en));
    $('offBoardHint').textContent=chosen?prompt():resting;
    if(cancelPick)cancelPick.hidden=!chosen;
    tip.textContent=prompt();
    touch?.update();
    can.style.cursor=chosen?'copy':'default';can.title='';
  }
  function release(){
    const id=pressed;pressed=null;
    if(id!==null&&can.hasPointerCapture?.(id))can.releasePointerCapture(id);
  }
  function cancel(announce=true){
    if(!chosen)return false;
    release();chosen=null;dropPreview=null;mark();
    if(announce)note('已取消放置');
    render();return true;
  }
  function pick(token){
    if(chosen?.en===token.en){cancel();return}
    Transfer.cancel();
    chosen=token;dropPreview=null;mark();note(prompt());render();
    if(touch?.compact()&&!touch.isOpen())touch.open(true,true);
  }
  function preview(to,token){
    dropPreview=to;
    if(!to){note(chosen?prompt():'拖至棋盤，放在棋盤外取消');render();return}
    const current=formation.find(p=>p.r===to.r&&p.c===to.c);
    if(token.en){
      const team=Number(to.r>=4),add=Bench.add(formation,reserves,token,team,to,globalThis.Opening?.cells(teamSettings[team]));
      if(add.error){dropPreview=null;render();note(add.error,true);return}
      note(names[team]+' '+coord(to)+' · 放置 '+Loadout.placeable[token.en].name+' '+rank(token)+
        (current?'，'+current.name+' 移至鄰近空格':''));
    }else note(current?coord(to)+' · 裝備給 '+current.name:'需要先放置角色',!current);
    render();
  }
  // Commit on pointerup. A cancelled touch or a lost capture must leave
  // the formation unchanged, even when the initial contact was over a unit.
  globalThis.Placement=Object.freeze({
    active:()=>!!chosen,dragging:()=>!!drag,cancel,ignoreDouble:()=>!!chosen||performance.now()<ignoreUntil,
    down(e){
      if(!chosen||!editing)return false;
      if(pressed===null){
        e.preventDefault();pressed=e.pointerId;can.setPointerCapture?.(pressed);
        preview(lookup(e),chosen);
      }
      return true;
    },
    move(e){
      if(!chosen||!editing)return false;
      if(pressed===null||pressed===e.pointerId){
        const to=lookup(e);
        if(to?.r!==dropPreview?.r||to?.c!==dropPreview?.c)preview(to,chosen);
      }
      return true;
    },
    up(e){
      if(!chosen||e.pointerId!==pressed)return false;
      release();ignoreUntil=performance.now()+500;
      const to=lookup(e);
      if(to&&editing)place(to,chosen);else cancel();
      return true;
    },
    lost(e){if(pressed===e.pointerId)cancel()}
  });
  can.addEventListener('pointerleave',()=>{if(chosen&&pressed===null)preview(null,chosen)});
  document.addEventListener('pointerdown',e=>{
    if(chosen&&e.target!==can&&e.target!==cancelPick&&!e.target.closest?.('#trayGrid [data-en],#newStars,#touchCancel'))cancel();
  },true);
  function finish(){
    const saved=drag;
    drag=null;dropPreview=null;
    if(!saved)return;
    saved.ghost?.remove();
    if(saved.el.hasPointerCapture(saved.id))saved.el.releasePointerCapture(saved.id);
    render();tip.textContent=prompt();
    return saved;
  }
  for(const area of [grid,$('gear')]){
    area.onpointerover=e=>{
      const b=e.target.closest('button');
      if(!drag&&b&&editing&&!b.dataset.tool&&b.dataset.unwear==null){
        const token=tokenFor(b);tip.textContent=describe(token)+(token.en?' · '+rank(token):'');
      }
    };
    area.onpointerleave=()=>{if(!drag)tip.textContent=prompt()};
    area.onpointerdown=e=>{
      const b=e.target.closest('button');
      if(!b||b.dataset.tool||b.dataset.unwear!=null||!editing||drag||grab||!e.isPrimary||e.button!==0)return;
      if(b.dataset.worn!=null){Transfer.down(e,b);return}
      // On a touchscreen, a swipe scrolls the library. The following tap
      // on the board still uses the normal placement transaction.
      const tapOnly=e.pointerType==='touch'&&touch?.compact();
      drag={token:tokenFor(b),id:e.pointerId,el:b,x:e.clientX,y:e.clientY,tapOnly};
      b.setPointerCapture(e.pointerId);
    };
    area.onpointermove=e=>{
      if(area===$('gear')&&Transfer.move(e))return;
      if(!drag||e.pointerId!==drag.id)return;
      if(drag.tapOnly){
        if(Math.hypot(e.clientX-drag.x,e.clientY-drag.y)>12)drag.scrolled=true;
        return;
      }
      if(!drag.ghost&&Math.hypot(e.clientX-drag.x,e.clientY-drag.y)<5)return;
      e.preventDefault();
      if(!drag.ghost){
        cancel(false);
        const ghost=drag.ghost=document.createElement('div');
        ghost.id='dragThumb';ghost.innerHTML=thumb(drag.token.en||drag.token.item);
        (touch?.isOpen()?$('touchPlace'):document.body).append(ghost);
      }
      drag.ghost.style.transform='translate('+(e.clientX-25)+'px,'+(e.clientY-25)+'px)';
      preview(lookup(e),drag.token);
    };
    area.onpointerup=e=>{
      if(Transfer.up(e))return;
      if(!drag||drag.id!==e.pointerId)return;
      const d=finish();
      if(!editing)return;
      if(d.tapOnly){
        if(!d.scrolled&&Math.hypot(e.clientX-d.x,e.clientY-d.y)<=12){
          query.blur?.();
          place(d.token.en?null:formation[selected],d.token);
        }
        return;
      }
      if(d.ghost||Math.hypot(e.clientX-d.x,e.clientY-d.y)>=5){
        cancel(false);
        const to=lookup(e);
        if(to)place(to,d.token);
        else note('已取消拖放');
      }else place(d.token.en?null:formation[selected],d.token);
    };
    area.onclick=e=>{
      if(!editing)return;
      const b=e.target.closest('button');
      if(!b)return;
      if(b.dataset.tool){
        globalThis.openTraitSettings(b.dataset.tool,editTeam);
        return;
      }
      if(b.dataset.unwear!=null){
        const key=b.dataset.unwear,u=formation[selected];
        const items=key==='all'?[]:u.items.filter((_,i)=>i!==+key);
        commit({rows:Loadout.replace(formation,selected,{items}),index:selected},
          u.name+' · 已卸下'+(key==='all'?'全部裝備':u.items[+key]));
        return;
      }
      if(e.detail!==0)return;
      if(area!==$('gear')){const token=tokenFor(b);place(token.en?null:formation[selected],token)}
      else if(b.dataset.worn!=null)Transfer.keyboard(selected,+b.dataset.worn);
    };
    area.onpointercancel=area.onlostpointercapture=e=>{
      Transfer.lost(e);
      if(drag?.id===e.pointerId)finish();
    };
  }
  touch=globalThis.mountTouchEditor?.({
    show,selection:()=>({chosen,hero,rank:chosen?rank(chosen):''}),
    abort:()=>{cancel(false);if(drag)finish();Transfer.cancel();globalThis.BandControls?.stop?.()}
  });
  window.addEventListener('blur',()=>{cancel();if(drag)finish()});
  window.addEventListener('keydown',e=>{if(drag&&e.key==='Escape'){finish();note('已取消拖放')}});
})();
