// Browser-only optional inputs. Nothing is created and no state is copied
// until the user opens the dialog. Edits remain local until Apply.
(function(){
  'use strict';
  const trigger=$('teamConfig');
  if(!trigger)return;
  const sections=['開戰條件','羈絆與站位','角色強化'];
  const teamNames=['上方','下方'];
  const instrumentTypes=[
    [['rainstick','雨聲棒'],['maracas','沙鈴'],['bongos','邦哥鼓']],
    [['steeldrum','鋼鼓'],['panflute','排笛'],['ukelele','烏克麗麗']]
  ];
  const esc=x=>String(x??'').replace(/[&<>"']/g,k=>({
    '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'
  })[k]);
  const position=p=>String.fromCharCode(65+p.c)+(1+p.r);
  const parseCell=s=>({c:s.charCodeAt(0)-65,r:Number(s.slice(1))-1});
  const clone=x=>JSON.parse(JSON.stringify(x));
  const heroName=en=>Loadout.placeable[en]?.name||en;
  const options=(xs,value,empty='自動')=>
    '<option value="">'+esc(empty)+'</option>'+xs.map(([key,label])=>
      '<option value="'+esc(key)+'"'+(key===value?' selected':'')+'>'+esc(label)+'</option>').join('');
  const field=(label,control,classes='')=>'<label class="cfg-field '+classes+'"><span>'+esc(label)+'</span>'+control+'</label>';
  function group(title,content,hint=''){
    return '<fieldset><legend>'+esc(title)+'</legend><div class="cfg-grid">'+content+'</div>'+
      (hint?'<p class="cfg-hint">'+esc(hint)+'</p>':'')+'</fieldset>';
  }
  function render(team,data,roster){
    const names=[...new Set(roster.map(p=>p.en))];
    const empty=[];
    for(let r=team*4;r<team*4+4;r++)for(let c=0;c<7;c++){
      if(!roster.some(p=>p.r===r&&p.c===c))empty.push([position({r,c}),position({r,c})]);
    }
    const number=(key,title,initial=0,min=0,max=null,value=data[key])=>
      field(title,'<input name="'+key+'" type="number" step="'+
        (key==='smeechBeats'?'any':'1')+'" min="'+min+'"'+
        (max===null?'':' max="'+max+'"')+' value="'+esc(value)+'" placeholder="'+initial+'">');
    const select=(key,title,pairs,value=data[key],blank,classes='')=>
      field(title,'<select name="'+key+'">'+options(pairs,value,blank)+'</select>',classes);
    const toggle=(key,title)=>'<label class="cfg-toggle"><input type="checkbox" name="'+key+'"'+
      (data[key]?' checked':'')+'><span>'+esc(title)+'</span></label>';
    const location=(key,title,pairs,value=data[key])=>select(key,title,pairs,value?position(value):'');
    const selectedNames=(key,title,eligible=names,hint='')=>{
      const all=[...new Set([...eligible,...(data[key]||[])])];
      const choices=all.map(en=>'<label class="cfg-chip"><input type="checkbox" name="'+key+
        '" value="'+esc(en)+'"'+(data[key]?.includes(en)?' checked':'')+'><span>'+esc(heroName(en))+
        (names.includes(en)?'':' · 未上場')+'</span></label>').join('');
      return group(title,'<div class="cfg-chips">'+(choices||'<span class="cfg-hint">目前沒有符合條件的棋子</span>')+'</div>',hint);
    };
    const members=tag=>names.filter(en=>roster.some(p=>p.en===en&&
      (p.nativeTags?.includes(tag)||p.items?.some(n=>Emblems.tags[n]===tag))));
    const dataPanel=
      group('開場數值',number('level','玩家等級',8,1,11)+number('hats','初始帽子數')+
        number('instrumentsOwned','作曲家 · 持有樂器數',0,0,5))+
      group('唱片與稜鏡',select('tdSide','True Damage', [['A','A 面 · 求勝'],['B','B 面 · 求敗']],
        data.tdSide,'跟隨主畫面')+'<div class="cfg-prism">'+toggle('tdPrismatic','True Damage 稜鏡')+
        toggle('pentPrismatic','殺五社稜鏡')+toggle('heartPrismatic','心鋼稜鏡')+'</div>');
    const instruments=instrumentTypes.map((types,i)=>{
      const saved=(data.instruments||[]).find(p=>types.some(([key])=>key===p.type));
      return select('inst'+i,'樂器 '+(i+1),types,saved?.type,'不指定')+
        location('instCell'+i,'樂器 '+(i+1)+' 空格',empty,saved);
    }).join('');
    const groupPanel=
      group('站位與樂團',location('idol','搖滾 · 地獄神像',empty)+
        select('sonaBand','索娜 · 製作人',[['KDA','K/DA'],['Heartsteel','心鋼之聲'],['Pentakill','殺五社'],
          ['TrueDamage','True Damage'],['IonicSpark','Ionic Spark']]))+
      selectedNames('bias','心鋼之聲 · 主推',members('Heartsteel').concat(names.filter(en=>en==='Sona')),
        '最多選兩名，實際人數依羈絆層級決定。索娜需加入心鋼之聲。')+
      group('古風',select('scroll','卷軸',[['danger','猛獸卷軸'],['prayer','祈願卷軸']])+
        select('scrollHolder','持有者',members('GuFeng').map(en=>[en,heroName(en)])),
        '啟動 4 古風後，祈願卷軸會在開場給持有者 1 件臨時推薦裝備。')+
      group('海灘流行樂',instruments,'請把樂器放在空格。啟動 5 海灘流行樂可選第二件樂器。排笛在開場及每 5 秒從全隊選 1 人，給予 1 件臨時推薦裝備。')+
      '<p class="cfg-temp">兩種臨時裝備都只填空欄，同一人不重複取得同名裝備。滿 3 件會自動跳過。更換索敵種子可重抽。</p>'+
      group('ILLBEATS · 分貝分配',['物攻','魔攻','生命'].map((n,i)=>
        number('mix'+i,n,0,0,10,data.mix?.[i])).join(''),
        '留空會平均分配給物攻與魔攻。每軌最多 10 點，超出可用點數會依欄位順序截斷。')+
      selectedNames('collab','合作曲成員');
    const heroPanel=
      group('戰鬥前的累積值',number('neekoKills','妮可 · 技能擊殺次數')+number('takedowns','維爾戈 · 參與擊殺')+
        number('smeechBeats','斯米奇 · 累計節拍')+number('mundoHP','蒙多 · 額外生命')+
        number('rising','瑟菈紛 · 累計三星數')+number('fame','伊羅旖 · 名望（175 減傷）',0,0,175)+
        select('seraphineForm','瑟菈紛 · 型態',[['1','獨立歌手'],['2','明日之星'],['3','超級巨星']],String(data.seraphineForm||''),'依三星數自動')+
        number('hype','柯布柯 · 超流行熱度'))+
      group('銳空 · 分身站位',location('clone0','第一分身',empty,data.cloneCells?.[0])+
        location('clone1','第二分身',empty,data.cloneCells?.[1]),'留空會自動找己方空格。')+
      group('巴德',toggle('bardHorn','裝備漂泊旅人號角'),
        '裝備時技能消耗增加 130 魔力，改為召喚米普。')+
      selectedNames('contracts','合約角色');
    return [dataPanel,groupPanel,heroPanel].map((s,i)=>
      '<div class="cfg-screen" data-section="'+i+'" hidden>'+s+'</div>').join('');
  }

  trigger.onclick=()=>open(null,editTeam);
  globalThis.openTraitSettings=open;
  function open(fieldKey,which,rows=formation,initial=teamSettings,apply=applyTeams){
    if(playing)toggle();
    const draft=[0,1].map(i=>clone(initial[i]||{}));
    const dialog=document.createElement('dialog');
    dialog.id='teamOptions';
    dialog.setAttribute('aria-labelledby','teamOptionsTitle');
    dialog.innerHTML='<form novalidate><div class="cfg-top"><div class="cfg-title"><div>'+
      '<h2 id="teamOptionsTitle">戰鬥設定</h2><p>分別設定兩隊的開場條件。留空沿用預設值。</p></div>'+
      '<button type="button" data-action="cancel" aria-label="關閉設定">✕</button></div>'+
      '<div class="cfg-teams">'+teamNames.map((n,i)=>'<button type="button" data-side="'+i+'">'+n+'隊伍'+
        '<small>'+rows.filter(p=>p.team===i).length+' 人</small></button>').join('')+'</div>'+
      '<div class="cfg-nav">'+sections.map((n,i)=>'<button type="button" data-page="'+i+'">'+n+'</button>').join('')+
      '</div></div><div class="cfg-body"></div><div class="cfg-foot"><button type="button" data-action="reset">還原本隊預設</button>'+
      '<button type="button" data-action="cancel">取消</button><button type="submit">套用設定</button></div></form>';
    const form=dialog.querySelector('form'),body=dialog.querySelector('.cfg-body');
    let side=which,page=fieldKey==='bardHorn'?2:fieldKey?1:0;
    const current=()=>body.querySelector('[data-team="'+side+'"]');
    const controls=(key,scope=current())=>[...scope.querySelectorAll('[name="'+key+'"]')];
    const one=(key,scope)=>controls(key,scope)[0];
    function draw(i){
      const el=body.querySelector('[data-team="'+i+'"]');
      el.innerHTML=render(i,draft[i],formation.filter(u=>u.team===i));
    }
    function show(){
      dialog.querySelectorAll('[data-side]').forEach(b=>b.setAttribute('aria-pressed',String(+b.dataset.side===side)));
      dialog.querySelectorAll('[data-page]').forEach(b=>b.setAttribute('aria-pressed',String(+b.dataset.page===page)));
      body.querySelectorAll('[data-team]').forEach(el=>el.hidden=+el.dataset.team!==side);
      body.querySelectorAll('[data-section]').forEach(el=>el.hidden=+el.dataset.section!==page);
      body.scrollTop=0;
    }
    function capture(i){
      const panel=body.querySelector('[data-team="'+i+'"]');
      const input=k=>one(k,panel),value=k=>input(k).value;
      const result={...draft[i]};
      const set=(k,v)=>{if(v!==undefined&&v!=='')result[k]=v;else delete result[k]};
      for(const f of panel.querySelectorAll('input[type=number]')){
        if(!f.name.startsWith('mix'))set(f.name,f.value===''?undefined:f.valueAsNumber);
      }
      for(const k of ['tdPrismatic','heartPrismatic','pentPrismatic','bardHorn'])set(k,input(k).checked||undefined);
      for(const k of ['tdSide','scroll','scrollHolder','sonaBand'])set(k,value(k));
      set('seraphineForm',+value('seraphineForm')||undefined);
      if(result.scroll!==draft[i].scroll)delete result.scrollNew;
      delete result.spotlight;
      set('idol',value('idol')?parseCell(value('idol')):undefined);
      for(const k of ['bias','contracts','collab']){
        const picked=controls(k,panel).filter(x=>x.checked).map(x=>x.value);
        set(k,picked.length?picked:undefined);
      }
      const mix=[0,1,2].map(j=>value('mix'+j));
      set('mix',mix.some(Boolean)?[...mix.map(Number),0]:undefined);
      const cells=['clone0','clone1'].map(k=>value(k));
      if(cells[0]&&cells[0]===cells[1])input('clone1').setCustomValidity('兩個分身不能放在同一格');
      set('cloneCells',cells.some(Boolean)?cells.map(s=>s?parseCell(s):null):undefined);
      if(value('idol')&&cells.includes(value('idol')))input('idol').setCustomValidity('召喚物位置重複');
      const inst=[];
      for(const j of [0,1]){
        const type=value('inst'+j),pos=value('instCell'+j);
        if(type&&!pos)input('instCell'+j).setCustomValidity('請指定樂器的空格');
        if(type&&pos){
          if(inst.some(p=>position(p)===pos))input('instCell'+j).setCustomValidity('兩件樂器不能放在同一格');
          inst.push({type,...parseCell(pos)});
        }
      }
      set('instruments',inst.length?inst:undefined);
      if(result.hats!==draft[i].hats)delete result.hatCounts;
      return result;
    }
    body.innerHTML='<div data-team="0"></div><div data-team="1"></div>';
    draw(0);draw(1);show();
    dialog.onchange=e=>{
      if(e.target.name==='bias'){
        const picked=controls('bias').filter(x=>x.checked);
        if(picked.length>2){
          e.target.checked=false;e.target.setCustomValidity('最多選擇兩名心鋼主推');
          e.target.reportValidity();e.target.setCustomValidity('');
        }
      }
    };
    dialog.oninput=e=>e.target.setCustomValidity?.('');
    dialog.onclick=e=>{
      const b=e.target.closest('button');
      if(!b)return;
      if(b.dataset.side!==undefined){side=+b.dataset.side;show()}
      if(b.dataset.page!==undefined){page=+b.dataset.page;show()}
      if(b.dataset.action==='cancel')dialog.close();
      if(b.dataset.action==='reset'){draft[side]={};draw(side);show()}
    };
    form.onsubmit=e=>{
      e.preventDefault();
      for(const f of body.querySelectorAll('select'))f.setCustomValidity('');
      const next=[capture(0),capture(1)],bad=body.querySelector('input:invalid,select:invalid');
      if(bad){
        side=+bad.closest('[data-team]').dataset.team;
        page=+bad.closest('[data-section]').dataset.section;
        show();bad.focus();bad.reportValidity();return;
      }
      apply(next);dialog.close();
    };
    dialog.addEventListener('close',()=>dialog.remove(),{once:true});
    document.body.append(dialog);
    dialog.showModal();
    if(['scroll','inst0','bardHorn'].includes(fieldKey)){
      const field=one(fieldKey);
      field.closest('fieldset').scrollIntoView({block:'center'});
      field.focus({preventScroll:true});
    }
  }
})();
