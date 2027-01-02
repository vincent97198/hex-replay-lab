// Presentation groups only. The combat engine and every exported item ID
// still use Equipment.catalog. Standard and Radiant share the same order.
(function(root){
'use strict';
const catalog=(typeof module==='object'?require('./equipment'):root.Equipment).catalog;
const tabs=['普通','紋章','神器','光明','特性','額外'];
const regular=[
  ['坦克','vow steadfast plate bramble visage warmog crownGuard dragon'],
  ['效用','sunfire morello spark even whisper red'],
  ['靈活','gunblade flail rageblade giant thief justice'],
  ['物理攻擊','infinity deathblade kraken',3],
  ['魔法攻擊','archangel deathcap void nashor jeweled',5],
  ['法力','blue helm shojin',3],
  ['鬥士','blood sterak edge quicksilver titan',5]
];
const components='partBFSword partRecurveBow partNeedlesslyLargeRod partTearOfTheGoddess partChainVest partNegatronCloak partGiantsBelt partSpatula partSparringGloves partFryingPan';
const all=Object.keys(catalog);
const byCategory=cat=>all.filter(n=>catalog[n].category===cat);
const byKey=new Map(all.map(n=>[id(catalog[n]),n]));
function id(o){return (o.category==='光明'?'r_':'')+o.key}
function ordered(str,radiant=false){
  return str.split(' ').map(key=>{
    const item=byKey.get((radiant?'r_':'')+key);
    if(!item)throw Error('Unknown equipment key '+key);
    return item;
  });
}
const sections=[];
function add(tab,title,items,span=8){sections.push({tab,title,items,span})}
for(const [title,keys,span] of regular)add('普通',title,ordered(keys),span);
add('普通','組件',ordered(components));
add('紋章','紋章',byCategory('徽章'));
add('神器','神器',byCategory('神器'));
for(const [title,keys,span] of regular)add('光明',title,ordered(keys,true),span);
add('額外','輔助',byCategory('輔助'));
add('額外','棋手',byCategory('棋手'));
const assigned=sections.flatMap(s=>s.items);
if(assigned.length!==all.length||new Set(assigned).size!==all.length)throw Error('Incomplete item library');
const specials=[
  {field:'scroll',icon:'trait_GuFeng',title:'古風卷軸',terms:'猛獸卷軸 祈願卷軸 饕餮之卷 天祈之卷'},
  {field:'inst0',icon:'trait_BeachPop',title:'海灘流行樂樂器',terms:'雨聲棒 沙鈴 邦哥鼓 鋼鼓 排笛 烏克麗麗'},
  {field:'bardHorn',icon:'Bard',title:'巴德的漂泊旅人號角',terms:'巴德 裝備漂泊旅人號角'}
];
const language=typeof module==='object'?require('./i18n'):null;
const matches=(s,q,entities)=>(language||root.SiteLocale)?.matches(s,q,entities)??s.toLowerCase().includes(q);
function buttons(attr){
  return tabs.map(k=>'<button type="button" data-'+attr+'="'+k+'">'+k+'</button>').join('');
}
// Typing searches across every tab, including old names and exact Riot IDs.
function render(tab,q,button,thumb,group=''){
  const groups=[];
  for(const section of sections){
    if(!q&&(section.tab!==tab||group&&section.title!==group))continue;
    const items=section.items.filter(name=>{
      if(!q)return true;
      const spec=catalog[name];
      return matches(name+spec.desc+' '+spec.icon+' '+spec.key+' '+section.title+' '+section.tab,q,[name]);
    });
    if(!items.length)continue;
    const title=q&&section.title!==section.tab?section.tab+' · '+section.title:section.title;
    const span=q?8:section.span;
    groups.push('<div class="itemGroup span'+span+'"><h4>'+title+'</h4><div class="itemCells">'+
      items.map(name=>button(name,catalog[name])).join('')+'</div></div>');
  }
  if(tab==='特性'||q){
    const choices=specials.filter(x=>!q||matches(x.title+' '+x.terms+' 特性',q,[x.title]));
    if(choices.length)groups.push('<div class="itemGroup traitTools"><h4>特性道具</h4>'+
      choices.map(x=>'<button type="button" data-tool="'+x.field+'">'+thumb(x.icon)+
        '<span>'+x.title+'</span><b aria-hidden="true">›</b></button>').join('')+
        '<p>點選後開啟戰鬥設定，依隊伍與羈絆生效。</p></div>');
  }
  return groups.length?'<div class="itemGroups">'+groups.join('')+'</div>':'';
}
const api=Object.freeze({tabs,sections,buttons,render});
if(typeof module==='object')module.exports=api;else root.ItemLibrary=api;
})(globalThis);
