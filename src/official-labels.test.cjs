'use strict';
const test=require('node:test'),a=require('node:assert/strict'),vm=require('node:vm');
const fs=require('node:fs'),path=require('node:path');
const read=name=>fs.readFileSync(path.join(__dirname,name+'.js'),'utf8');
const dictionary=require('./locale-data.cjs')();
const sample=[
  ['champion','BaronNashor','DA_BaronNashor19','巴龍'],
  ['champion','Gwen','DA_Gwen19','關'],
  ['champion','Nunu','DA_Nunu19','努努'],
  ['trait','Encore','DA_Encore19','安可曲'],
  ['trait','Collab','DA_Collab19','聯動'],
  ['trait','ILLBEATS','DA_Illbeats19','ILLBEATS'],
  ['item','r_infinity','DA_InfinityEdgeRadiant','光明無盡之刃'],
  ['item','spark','DA_IonicSpark','離子星火'],
  ['trait','IonicSpark','DA_IonicSpark19','Ionic Spark'],
  ['item','partSparringGloves','DA_Component_SparringGloves','格鬥手套']
].map(([group,key,id,legacy])=>({group,key,id,legacy,names:require('./riot/catalog.json')[group][id].names}));
function api(rows=sample){
  const root={LANGUAGE_DATA:dictionary,RiotData:{labels:()=>rows}};
  vm.runInNewContext(read('i18n'),root);
  return root.SiteLocale;
}
function verify(locale,rows){
  for(const {legacy,names,id,key} of rows){
    const aliases=locale.aliases(legacy);
    for(const [i,lang] of locale.languages.entries()){
      a.equal(locale.translate(legacy,lang),names[i],legacy+' '+lang);
      a.equal(locale.translate('  '+legacy+' ',lang),'  '+names[i]+' ');
      a.ok(locale.translate(legacy+' · 3★',lang).includes(names[i]),legacy+' '+lang+' tooltip');
    }
    for(const s of [legacy,...dictionary[legacy],...names]){
      a.ok(aliases.includes(s),legacy+' alias '+s);
      a.ok(locale.matches(legacy,s),legacy+' search '+s);
    }
    for(const s of [id,key].filter(Boolean))a.ok(locale.matches(legacy,s.toLowerCase()),legacy+' '+s);
  }
}
test('Official display names replace only canonical names, preserving every prior language alias',()=>{
  const before=JSON.stringify(dictionary),l=api();
  verify(l,sample);
  a.equal(JSON.stringify(dictionary),before);
  a.equal(l.translate('上方巴龍首次施法 4.00s','zh-Hant'),'上方巴龍納什首次施法 4.00s');
  a.equal(l.translate('選擇放置關','en'),'Place Gwen');
  a.equal(l.translate('已移除巴龍 · Ctrl+Z 復原','zh-Hant'),'已移除巴龍納什 · Ctrl+Z 復原');
  a.equal(l.translate('巴龍已加入上方隊伍 · 2★','zh-Hant'),'巴龍納什已加入上方隊伍 · 2★');
  a.equal(l.translate('安可曲 3','zh-Hant'),'要不要來首安可曲 3');
  a.equal(l.translate('ILLBEATS 2','zh-Hant'),'IllBeats 2');
  a.equal(l.translate('穿戴光明無盡之刃','zh-Hant'),'穿戴聖光無盡之刃');
  a.equal(l.translate('離子星火','zh-Hant'),'Ionic Spark');
  a.equal(l.translate('關閉設定','en'),dictionary['關閉設定'][0]);
  a.equal(l.translate('DA_ILLBEATS19','ja'),'DA_ILLBEATS19');
  a.equal(l.translate('合作曲成員','en'),dictionary['合作曲成員'][0]);
  a.equal(l.translate('聯動中的新功能','zh-Hant'),'聯動中的新功能');
  const desc=require('./traits-ui.json').Encore.brief;
  for(const [i,lang] of l.languages.entries())a.equal(l.translate(desc,lang),i?dictionary[desc][i-1]:desc);
});
test('Available catalog gives the same five labels, aliases and IDs through CommonJS and browser APIs',()=>{
  const rows=require('./riot-data').labels();
  a.ok(rows.length>200);
  verify(require('./i18n'),rows);
  verify(api(rows),rows);
});
test('Item actions keep the whole label after a space, while hex counts and close actions retain their meaning',()=>{
  const l=require('./i18n'),rows=require('./riot-data').labels();
  for(const {legacy,names} of rows.filter(r=>r.group==='item'))for(const [i,lang] of l.languages.entries()){
    for(const prefix of ['卸下 ','裝備欄 1 ','卸下第 1 件 ']){
      const out=l.translate(prefix+legacy,lang);
      a.ok(out.endsWith(names[i]),lang+' '+prefix+legacy+' → '+out);
    }
  }
  a.equal(l.translate('卸下 格鬥手套','en'),'Remove Sparring Gloves');
  a.equal(l.translate('裝備欄 1 格鬥手套','en'),'Item slot 1 Sparring Gloves');
  a.equal(l.translate('3 格','en'),'3 hexes');
  a.equal(l.translate('選取 關','en'),'Select Gwen');
  a.equal(l.translate('選取 關閉','en'),'Select Close');
});
test('Short queries do not match the common ID prefix or an appended icon ID',()=>{
  const l=require('./i18n');
  a.equal(l.matches('關','DA'),false);
  a.equal(l.matches('K/DA','da'),true);
  a.equal(l.matches('關','da_gwe'),true);
  a.equal(l.matches('關','DAGwen19'),true);
  a.equal(l.matches('格鬥手套 DA_Component_SparringGloves','da',['格鬥手套']),false);
  a.equal(l.matches('格鬥手套 DA_Component_SparringGloves','DA_Component_SparringGloves',['格鬥手套']),true);
  a.equal(l.matches('光明無盡之刃 DA_InfinityEdgeRadiant','DA_InfinityEdge',['光明無盡之刃']),false);
});
test('Observer updates Traditional Chinese, dynamic labels, title, ARIA and canvas without changing option values',()=>{
  const text=s=>({nodeType:3,nodeValue:s,isConnected:true});
  const element=(tagName,child,...siblings)=>{
    const attributes=new Map(),children=child?[child,...siblings]:[];
    children.forEach((x,i)=>x.nextSibling=children[i+1]);
    return {nodeType:1,tagName,firstChild:child,isConnected:true,
      hasAttribute:k=>attributes.has(k),setAttribute:(k,v)=>attributes.set(k,v),getAttribute:k=>attributes.get(k)};
  };
  const opt=element('OPTION',text('5 費　巴龍')),raw=element('OPTION',text('安可曲'));
  opt.setAttribute('value','BaronNashor');raw.value='安可曲';
  const button=element('BUTTON',text('離子星火'));
  button.setAttribute('title','巴龍 · 5 費');button.setAttribute('aria-label','選擇放置巴龍');
  button.setAttribute('data-item','離子星火');
  const keep=element('CODE',text('巴龍'));keep.setAttribute('data-keep-language','');
  const controls=element('SELECT'),body=element('BODY',opt,raw,button,keep),written=[];
  let notify,active=false;
  const env=vm.createContext({LANGUAGE_DATA:dictionary,RiotData:{labels:()=>sample},ART:{},Image:class{},
    document:{readyState:'complete',documentElement:{},body,getElementById:id=>id==='language'?controls:{}},
    addEventListener(){},navigator:{language:'zh-TW'},MutationObserver:class{
      constructor(f){notify=f}observe(){active=true}disconnect(){active=false}
    },ctx:{save(){},restore(){},fillRect(){},fillText(s){written.push(s)}}
  });
  vm.runInContext(read('i18n'),env);
  vm.runInContext(read('effects'),env);
  a.equal(active,true);a.equal(opt.firstChild.nodeValue,'5 費　巴龍納什');
  a.equal(raw.getAttribute('value'),'安可曲');
  a.equal(raw.firstChild.nodeValue,'要不要來首安可曲');
  a.equal(button.firstChild.nodeValue,'Ionic Spark');
  a.equal(button.getAttribute('title'),'巴龍納什 · 5 費');
  a.equal(button.getAttribute('aria-label'),'選擇放置巴龍納什');
  const fresh=text('努努');keep.nextSibling=fresh;
  const icon=element('BUTTON');fresh.nextSibling=icon;
  icon.setAttribute('aria-label','卸下 格鬥手套');
  icon.setAttribute('title','裝備欄 1 格鬥手套');
  icon.setAttribute('data-item','格鬥手套');
  notify([{type:'childList',target:body,addedNodes:[fresh,icon]}]);
  a.equal(fresh.nodeValue,'努努和威朗普');
  for(const i of [1,2,3,4,0]){
    controls.value=env.SiteLocale.languages[i];controls.onchange();
    const label=sample[0].names[i];
    a.ok(opt.firstChild.nodeValue.includes(label));
    a.ok(button.getAttribute('title').includes(label));
    a.ok(button.getAttribute('aria-label').includes(label));
    a.equal(button.firstChild.nodeValue,sample[7].names[i]);
    a.equal(button.getAttribute('data-item'),'離子星火');
    a.equal(opt.getAttribute('value'),'BaronNashor');a.equal(raw.getAttribute('value'),'安可曲');
    a.equal(keep.firstChild.nodeValue,'巴龍');
    a.equal(fresh.nodeValue,sample[2].names[i]);
    a.ok(icon.getAttribute('aria-label').endsWith(sample[9].names[i]));
    a.ok(icon.getAttribute('title').endsWith(sample[9].names[i]));
    a.equal(icon.getAttribute('data-item'),'格鬥手套');
    icon.setAttribute('aria-label','卸下第 1 件 格鬥手套');
    notify([{type:'attributes',target:icon,attributeName:'aria-label'}]);
    a.ok(icon.getAttribute('aria-label').endsWith(sample[9].names[i]));
    vm.runInContext("drawToken(ctx,{en:'BaronNashor',name:'巴龍',items:[],star:2},0,0)",env);
    a.equal(written.at(-1),label);
  }
});
test('Tray, trait shortcuts and workshop accept official IDs, new and legacy labels, and effect text',()=>{
  const nodes=new Map(),noop=()=>{},document=new EventTarget();
  const $=key=>{
    if(!nodes.has(key))nodes.set(key,Object.assign(new EventTarget(),{
      value:'',dataset:{},style:{},classList:{toggle:noop},click(){this.onclick?.()},
      setAttribute:noop,querySelectorAll:()=>[],querySelector:()=>null,showModal:noop
    }));
    return nodes.get(key);
  };
  const traits=require('./traits-ui.json'),Loadout=require('./loadout'),Equipment=require('./equipment');
  const row=Loadout.row({en:'Jhin',items:[],c:3,r:1,star:1,team:0});
  const preview={units:[{...row,tags:row.nativeTags,gear:{},adFactor:1,speedFactor:1,ap:1,critChance:.25,critMult:1.4}],active:[{},{}]};
  const ctx=vm.createContext({$,document,Event,window:new EventTarget(),can:$('map'),
    Loadout,Equipment,Hex:require('./hex'),Transfer:{mount:noop,cancel:noop},nav:[],tierColor:[],
    SiteLocale:require('./i18n'),TRAIT_INFO:traits,Synergy:require('./synergy'),Progress:require('./progress'),
    traitNames:Object.fromEntries(Object.entries(traits).map(([key,x])=>[key,x.name])),
    skill:{},thumb:()=>'',coord:()=>'',fmt:String,render:noop,editing:true,mode:0,
    editTeam:0,selected:0,formation:[row],names:['上方','下方'],grab:null,playing:false,
    battle:preview,units:preview.units,runBattle:()=>preview,TRACES:{},teamSettings:[{},{}],side:'A',tieSeed:7
  });
  for(const name of ['item-library','tray','traitpanel','workshop'])vm.runInContext(read(name),ctx);
  const search=(q,expected,tray=true)=>{
    const input=$(tray?'trayQuery':'itemQuery');
    input.value=q;input.oninput();
    a.ok($(tray?'trayGrid':'stock').innerHTML.includes(expected),q+' → '+expected);
  };
  $('unitTab').click();
  search('關','data-en="Gwen"');
  a.equal($('trayGrid').innerHTML.match(/data-en=/g).length,1);
  search('DA','data-en="AkaliKDA"');
  a.doesNotMatch($('trayGrid').innerHTML,/data-en="Gwen"/);
  for(const key of ['DA_BaronNashor19','BaronNashor','巴龍納什','巴龍',...sample[0].names])search(key,'data-en="BaronNashor"');
  for(const key of ['DA_Encore19','Encore','安可曲','要不要來首安可曲'])search(key,'data-en="Jhin"');
  $('traitList').onclick({target:{closest:()=>({dataset:{filtertag:'Encore'}})}});
  a.equal($('trayQuery').value,'要不要來首安可曲');
  a.match($('trayGrid').innerHTML,/data-en="Jhin"/);
  $('itemTab').click();$('editUnit').click();
  for(const tray of [true,false]){
    search('DA_InfinityEdge','data-item="無盡之刃"',tray);
    a.doesNotMatch($(tray?'trayGrid':'stock').innerHTML,/data-item="光明無盡之刃"/);
    search('DA_Component_SparringGloves','data-item="格鬥手套"',tray);
  }
  const item='光明無盡之刃';
  for(const q of ['DA_InfinityEdgeRadiant','r_infinity',...sample[6].names,...dictionary[item],item,Equipment.catalog[item].desc.slice(-9)]){
    for(const tray of [true,false])search(q,'data-item="'+item+'"',tray);
  }
  a.equal($('chooseHero').value,'Jhin');
  a.deepEqual(row.items,[]);
});
