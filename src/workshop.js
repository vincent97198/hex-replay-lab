// Edits are transactional. Discard a draft on Escape and apply a complete
// loadout to playback, comparison, undo and placement search in one operation.
(()=>{
  const dialog=$('workshop'),pool=Object.values(Loadout.pool).sort((a,b)=>(a.shopCost??a.cost)-(b.shopCost??b.cost)||a.en.localeCompare(b.en));
  const catalog=Equipment.catalog;
  const colors={物攻:'#ffb085',魔法:'#bcabff',坦克:'#87caff',功能:'#75e4d2',徽章:'#ffda81',神器:'#fcb6e6',光明:'#ffe082',輔助:'#83f9e1',散件:'#bbcad9',棋手:'#e9c1ff'};
  let draft,who=0,slot=0,filter='全部';
  const unit=()=>draft[who];
  const fitted=name=>{
    const items=[...unit().items];
    items[slot]=name;
    return items.filter(Boolean);
  };
  const explain=name=>{
    const entry=catalog[name];
    $('itemExplain').innerHTML=entry?'<strong>'+name+'</strong>'+entry.desc:
      '選擇清單中的裝備即可裝上。點擊已穿戴的欄位可以替換，點 × 卸下。';
  };
  function inventory(reset=false){
    const q=$('itemQuery').value.trim().toLowerCase(),u=unit(),stock=$('stock'),scroll=stock.scrollTop;
    const all=Object.entries(catalog).filter(([name,o])=>(filter==='全部'||filter===o.category)&&
      (globalThis.SiteLocale?.matches(name+o.desc+o.icon+o.key,q,[name])??(name+o.desc+o.icon+o.key).toLowerCase().includes(q)));
    stock.innerHTML=all.map(([name,o])=>{
      const error=Loadout.reason(u.en,fitted(name)),n=u.items.filter(i=>i===name).length;
      return '<button draggable="true" data-item="'+name+'" aria-label="'+name+'" title="'+(error||o.desc)+'" '+(error?'disabled':'')+
        '> '+thumb(name)+name+(n?'<small>×'+n+'</small>':'')+'</button>';
    }).join('')||'<p>沒有符合的裝備</p>';
    stock.scrollTop=reset?0:scroll;
    for(const b of $('shopFilter').querySelectorAll('button'))b.setAttribute('aria-pressed',b.dataset.filter===filter);
  }
  function slots(){
    const items=unit().items;
    $('slots').innerHTML=[0,1,2].map(i=>'<div class="'+(slot===i?'chosen':'')+'"><button data-slot="'+i+
      '" aria-label="裝備欄 '+(i+1)+' '+(items[i]||'空欄')+'"><i>0'+(i+1)+'</i>'+(items[i]?thumb(items[i])+items[i]:'＋ 空欄')+'</button>'+
      (items[i]?'<button data-clear="'+i+'" aria-label="卸下第 '+(i+1)+' 件 '+items[i]+'">×</button>':'')+'</div>').join('');
    $('stripItems').disabled=!items.length;
    inventory();
    explain(items[slot]);
  }
  function paint(){
    const u=unit();
    const {units:stats,active}=runBattle(draft,TRACES,{teams:teamSettings,seed:tieSeed,side,preview:true,record:false,stage:+$('stage').value});
    const st=stats[who],count=draft.filter((r,i)=>!Loadout.same([r],[formation[i]])).length;
    $('shopSummary').textContent=pool.length+' 位角色 · '+Object.keys(catalog).length+' 件裝備'+(count?'　已修改 '+count+' 格':'');
    $('shopRoster').innerHTML=draft.map((r,i)=>(!i||draft[i-1].team!==r.team?
      '<strong class="'+(r.team?'b':'a')+'">'+names[r.team]+'隊伍</strong>':'')+
      '<button data-who="'+i+'" aria-pressed="'+(who===i)+'"><i>'+coord(r)+'</i>'+thumb(r.en)+r.name+
      '<small>'+('★'.repeat(r.star))+'</small></button>').join('');
    $('unitRestore').disabled=Loadout.same([formation[who]],[u]);
    $('unitRestore').title='還原此格至開啟編輯器時的狀態';
    $('chooseHero').value=u.en;
    for(const b of $('chooseStar').querySelectorAll('button')){
      b.disabled=+b.dataset.star>Loadout.cap(u.en);b.title=b.disabled?'四費以上限二星':'';
      b.setAttribute('aria-pressed',+b.dataset.star===u.star);
    }
    $('biasWrap').hidden=!st.tags.includes('Heartsteel')||!(active[u.team].Heartsteel>=3);
    $('biasPick').checked=!!st.heartsteelBias;
    $('heroSkill').textContent=(Loadout.cap(u.en)===2?'四費以上限二星。':'')+skill[u.id];
    const atk=st.adFactor+(st.en==='Jhin'?.8*Math.max(0,st.speedFactor-1):0);
    const speed=st.gear.silvermere?.5:st.en==='Jhin'?(st.star===3?1.04:.84):Math.min(5,st.as*st.speedFactor);
    const list=[['開場生命',fmt(st.max)],['物攻',fmt(st.ad*atk)],['魔攻',fmt(st.ap*100)+'%'],
      ['攻速',speed.toFixed(2)],['暴擊率',fmt(st.critChance*100)+'%'],['物防 / 魔防',fmt(st.armor+def(st))+' / '+fmt(st.mr+def(st))]];
    function def(a){return active[a.team].Bodyguard?a.bgDefense:0}
    $('shopStats').innerHTML=list.map(([k,v])=>'<span>'+k+'<b>'+v+'</b></span>').join('');
    $('shopTags').innerHTML='<b>'+st.tags.map(k=>thumb('trait_'+k)+(traitNames[k]||k)).join('　')+'</b>　'+
      (st.canSpellCrit?'技能可暴擊':'技能不暴擊')+'　暴擊傷害 '+fmt(st.critMult*100)+'%<br>'+
      names[u.team]+'生效　'+(Object.entries(active[u.team]).map(([k,v])=>thumb('trait_'+k)+(traitNames[k]||k)+' '+v+(k==='KDA'?'★':'')).join('、')||'無');
    slots();
  }
  function change(fields){
    draft=Loadout.replace(draft,who,fields);
    paint();
  }
  function choose(i){
    who=i;slot=unit().items.length%3;
    filter='全部';$('itemQuery').value='';
    paint();$('stock').scrollTop=0;
  }
  $('editUnit').onclick=()=>{
    if(!battle||grab||!formation[selected])return;
    if(playing)toggle();
    draft=formation.slice();
    $('chooseHero').innerHTML=pool.map(u=>'<option value="'+u.en+'">'+(u.shopCost??u.cost)+' 費　'+u.name+'</option>').join('');
    $('shopFilter').innerHTML=['全部',...Object.keys(colors)].map(k=>'<button data-filter="'+k+'">'+k+'</button>').join('')+
      '<input id="itemQuery" type="search" placeholder="找名稱或效果" aria-label="搜尋裝備">';
    $('itemQuery').oninput=()=>inventory(true);
    choose(selected);dialog.showModal();
    $('shopRoster').querySelector('[aria-pressed=true]')?.scrollIntoView({block:'nearest',inline:'nearest'});
  };
  $('shopRoster').onclick=e=>{const b=e.target.closest('button');if(b)choose(+b.dataset.who)};
  $('chooseHero').onchange=e=>{
    const en=e.target.value;
    const items=unit().items.filter(item=>!Loadout.reason(en,[item]));
    const removed=unit().items.filter(item=>!items.includes(item));
    slot=items.length%3;
    const clipped=unit().star>Loadout.cap(en);
    change({en,items,bias:false,star:Math.min(unit().star,Loadout.cap(en))});
    if(clipped)$('heroSkill').textContent='已自動降為二星。'+skill[unit().id];
    if(removed.length)$('itemExplain').textContent='新角色已有此羈絆，已卸下 '+removed.join('、')+'。';
  };
  $('chooseStar').onclick=e=>{if(e.target.dataset.star)change({star:+e.target.dataset.star})};
  $('biasPick').onchange=e=>change({bias:e.target.checked});
  $('unitRestore').onclick=()=>{
    const origin=formation[who];
    if(!origin)return;
    const {en,star,items}=origin;
    slot=items.length%3;change({en,star,items,bias:origin.bias});
  };
  $('stripItems').onclick=()=>{slot=0;change({items:[]})};
  $('slots').onclick=e=>{
    const b=e.target.closest('button');if(!b)return;
    if(b.dataset.clear!=null){
      const items=unit().items.filter((_,i)=>i!==+b.dataset.clear);
      slot=items.length;change({items});
    }else{slot=+b.dataset.slot;slots()}
  };
  $('shopFilter').onclick=e=>{if(e.target.dataset.filter){filter=e.target.dataset.filter;inventory(true)}};
  $('stock').onmouseover=$('stock').onfocusin=e=>{
    const b=e.target.closest('button');if(b)explain(b.dataset.item);
  };
  $('stock').onclick=e=>{
    const b=e.target.closest('button');if(!b||b.disabled)return;
    const name=b.dataset.item,items=fitted(name);
    slot=items.length<3?items.length:slot;
    change({items});explain(name);
  };
  let held=null;
  $('stock').ondragstart=e=>{
    const b=e.target.closest('button');
    if(!b||b.disabled){e.preventDefault();return}
    held=b.dataset.item;e.dataTransfer.setData('text/plain',held);e.dataTransfer.effectAllowed='copy';
  };
  $('stock').ondragend=()=>held=null;
  $('slots').ondragover=e=>{if(held){e.preventDefault();e.dataTransfer.dropEffect='copy'}};
  $('slots').ondrop=e=>{
    if(!held)return;
    e.preventDefault();
    const box=e.target.closest('#slots>div');
    if(!box)return;
    const item=held;held=null;slot=[...$('slots').children].indexOf(box);
    const items=fitted(item),error=Loadout.reason(unit().en,items);
    if(error){$('itemExplain').textContent=error;return}
    change({items});explain(item);
  };
  $('shopCancel').onclick=()=>dialog.close();
  $('shopSave').onclick=()=>{
    const same=Loadout.same(formation,draft);
    if(!same)loadBoard(draft);
    else seek(0);
    select(who);$('optimTeam').value=String(unit().team);
    dialog.close();
    $('placeHint').textContent=unit().name+' '+unit().star+'★ · '+coord(unit())+'　已套用';
  };
})();
