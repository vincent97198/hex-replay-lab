// Translate only presentation strings. Canonical unit/item keys and form
// values stay identical for every locale, including workers and exports.
(function(root){
'use strict';
const langs=['zh-Hant','en','zh-Hans','ja','ko'];
const preferenceKey='hex-replay-locale';
function systemLanguage(nav={}){
  // Use the browser's ordered preferences. An explicit script wins over region.
  const candidates=Array.isArray(nav.languages)?nav.languages:[];
  for(const tag of [...candidates,nav.language]){
    if(typeof tag!=='string'||!tag)continue;
    let locale;
    try{locale=new Intl.Locale(tag.replaceAll('_','-'))}catch{continue}
    const {language,script,region}=locale;
    if(language==='zh'){
      if(script==='Hant'||script==='Hans')return 'zh-'+script;
      return ['TW','HK','MO'].includes(region)?'zh-Hant':'zh-Hans';
    }
    if(langs.includes(language))return language;
  }
  return 'en';
}
const source=typeof module==='object'?require('./locale-data.cjs')():LANGUAGE_DATA;
const exact=key=>Object.hasOwn(source,key)?source[key]:null;
const data=typeof module==='object'?require('./riot-data'):root.RiotData;
// Always translate *from* a canonical legacy name. Official names can be
// ambiguous across groups (for example, an item and trait called Ionic Spark).
const labels=new Map(),search=new Map(),officialIds=new Set();
const norm=v=>v.normalize('NFKC').toLowerCase().replace(/[\s’‘'._/\-·]/g,'');
const ascii=[];
for(const entry of data?.labels?.()??[]){
  const {legacy,key,id,names}=entry;
  if(!legacy||!Array.isArray(names)||labels.has(legacy))continue;
  const previous=[legacy,...(exact(legacy)||[])];
  const display=langs.map((_,i)=>typeof names[i]==='string'&&names[i].trim()?names[i]:previous[i]||legacy);
  const aliases=[...new Set([...previous,...display])];
  labels.set(legacy,{display,aliases});
  search.set(legacy,{terms:[...aliases,key].filter(Boolean).map(norm),id:id?norm(id):''});
  if(id)officialIds.add(norm(id));
  if(!/[\u3400-\u9fff]/.test(legacy))ascii.push(legacy);
}
const hasLabel=s=>/[\u3400-\u9fff]/.test(s)||ascii.some(name=>s.includes(name));
const isText=(s,i)=>/[\p{L}\p{N}_]/u.test(s[i]||'');
// Only treat a name inside a sentence as a label at UI delimiters. This
// protects IDs, prose and single-character champions such as 關 in 關閉.
function labelAt(s,start,end){
  return (!isText(s,start-1)||/(?:選擇放置|穿戴|上方|下方|已移除|已卸下)$/.test(s.slice(0,start)))&&
    (!isText(s,end)||/^(?:首次施法|陣亡|分身|已加入|已回到|已移至|已移到|為四費)/.test(s.slice(end)));
}
const tree=new Map();
for(const key of new Set([...Object.keys(source),...labels.keys()])){
  const fragment=(key.trim().length>=2||key!==key.trim())&&/[\u3400-\u9fff]/.test(key);
  if(!fragment&&!labels.has(key))continue;
  let n=tree;
  for(const ch of key){
    if(!n.has(ch))n.set(ch,new Map());
    n=n.get(ch);
  }
  n.key=key;
  n.label=labels.get(key);
  n.value=fragment?exact(key):null;
  // A fragment such as " 格" (hexes) can steal the first character of
  // " 格鬥手套". Leave the space alone and resume matching at the label.
  // This also lets " 關閉" resolve as Close instead of starting with Gwen.
  if(key.startsWith(' ')&&key.length>1){
    const overlaps=[...labels.keys()].filter(name=>name.startsWith(key.slice(1)));
    if(overlaps.length)n.overlaps=overlaps;
  }
}
let active=0;
function translate(s,lang=langs[active]){
  const index=langs.indexOf(lang),i=index-1;
  if(index<0||typeof s!=='string'||!s||(!index&&!labels.size))return s;
  const trimmed=s.trim(),label=labels.get(trimmed);
  if(label)return s.replace(trimmed,()=>label.display[index]);
  // Preserve complete hand-written instructions and skill descriptions. A
  // short trait name inside them may have a different grammatical meaning.
  const whole=exact(s);
  if(whole)return index?whole[i]:s;
  const part=exact(trimmed);
  if(part)return index?s.replace(trimmed,()=>part[i]):s;
  if(!hasLabel(s))return s;
  let out='',j=0;
  // Longest match first, so compound names cannot be split by a shorter one.
  while(j<s.length){
    let n=tree,k=j,end=j,choice;
    while(k<s.length&&(n=n.get(s[k++]))){
      if(n.label){
        if(labelAt(s,j,k)){end=k;choice=n.label.display[index]}
      }else if(n.value&&!n.overlaps?.some(name=>s.startsWith(name,j+1))){
        end=k;choice=index?n.value[i]:n.key;
      }
    }
    if(!choice){out+=s[j++];continue}
    if(i===0&&/[a-zA-Z0-9]$/.test(out)&&/^[a-zA-Z0-9]/.test(choice))out+=' ';
    out+=choice;j=end;
    if(i===0&&/[a-zA-Z]$/.test(choice)&&/[a-zA-Z0-9]/.test(s[j]||''))out+=' ';
  }
  return i===0?out.replace(/，/g,', ').replace(/。/g,'. ').replace(/、/g,', ').replace(/（/g,' (').replace(/）/g,')'):out;
}
function matches(s,query,entities=[s]){
  if(!query)return true;
  const q=norm(query),byId=/^DA_[a-z0-9]/i.test(query.normalize('NFKC').trim());
  // A complete ID disambiguates a regular item from its radiant variant.
  if(byId&&officialIds.has(q)&&entities.some(name=>search.has(name)))
    return entities.some(name=>search.get(name)?.id===q);
  // Tray and workshop descriptions also include icon IDs. Do not let the
  // shared DA_ prefix match every entity when looking up e.g. "da".
  const plain=byId?s:s.replace(/\bDA_(?=[a-z0-9])/gi,'');
  return norm(plain).includes(q)||entities.some(name=>{
    const entry=search.get(name);
    return entry&&(entry.terms.some(v=>v.includes(q))||entry.id===q||(byId&&entry.id.startsWith(q)));
  })||langs.some(lang=>norm(translate(plain,lang)).includes(q));
}
const api={translate,matches,systemLanguage,aliases:name=>labels.get(name)?.aliases.slice()||exact(name)||[],languages:langs,language:()=>langs[active]};
if(typeof module==='object'){module.exports=api;return}
root.SiteLocale=api;
if(!root.MutationObserver||!document.documentElement)return;
const original=new WeakMap(),props=['title','placeholder','aria-label','label','alt'];
function assign(node,key,current){
  let memo=original.get(node);
  if(!memo){memo=Object.create(null);original.set(node,memo)}
  let entry=memo[key];
  if(!entry||entry.last!==current)entry=memo[key]={source:current};
  const value=translate(entry.source);
  entry.last=value;
  if(value!==current){
    if(key==='#')node.nodeValue=value;else node.setAttribute(key,value);
  }
}
function visit(node){
  if(node.nodeType===3){
    if(node.nodeValue.trim()&&(original.has(node)||hasLabel(node.nodeValue)||exact(node.nodeValue.trim())))
      assign(node,'#',node.nodeValue);
    return;
  }
  if(node.nodeType!==1||/^(SCRIPT|STYLE|SVG|NOSCRIPT)$/.test(node.tagName)||node.hasAttribute('data-keep-language'))return;
  // Option values must not change when the human-readable label changes.
  if(node.tagName==='OPTION'&&!node.hasAttribute('value'))node.setAttribute('value',node.value);
  for(const key of props)if(node.hasAttribute(key))assign(node,key,node.getAttribute(key));
  for(let child=node.firstChild;child;child=child.nextSibling)visit(child);
}
let observer;
function observe(){
  if(!active&&!labels.size)return;
  observer.observe(document.body,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:props});
}
function set(preference,remember=true){
  observer.disconnect();
  const control=document.getElementById('language');
  const automatic=!langs.includes(preference);
  const detected=systemLanguage(root.navigator);
  active=langs.indexOf(automatic?detected:preference);
  document.documentElement.lang=langs[active];
  control.value=automatic?'auto':preference;
  const auto=control.querySelector?.('option[value="auto"]');
  if(auto)auto.textContent=['自動','Auto','自动','自動','자동'][active]+' · '+
    ['繁體中文','English','简体中文','日本語','한국어'][langs.indexOf(detected)];
  document.title=translate('陣容編輯與戰鬥模擬 · S19');
  if(remember)try{
    if(automatic)localStorage.removeItem(preferenceKey);
    else localStorage.setItem(preferenceKey,preference);
  }catch{}
  if(typeof render==='function'&&typeof battle!=='undefined'&&battle)render();
  visit(document.body);observe();
}
function init(){
  const control=document.getElementById('language');
  if(!control)return;
  observer=new MutationObserver(records=>{
    observer.disconnect();
    const nodes=new Set();
    for(const m of records){
      if(!m.target.isConnected||m.target.parentElement?.closest('[data-keep-language],script,style'))continue;
      if(m.type==='childList'){for(const n of m.addedNodes)if(n.isConnected)nodes.add(n)}
      else nodes.add(m.target);
    }
    for(const n of nodes)visit(n);
    observe();
  });
  let lang;
  try{lang=localStorage.getItem(preferenceKey)}catch{}
  control.onchange=()=>set(control.value);
  set(lang,false);
  root.addEventListener('languagechange',()=>set(control.value,false));
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});
else init();
})(globalThis);
