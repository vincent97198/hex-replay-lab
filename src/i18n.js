// Translate only presentation strings. Canonical unit/item keys and form
// values stay identical for every locale, including workers and exports.
(function(root){
'use strict';
const langs=['zh-Hant','en','zh-Hans','ja','ko'];
const source=typeof module==='object'?require('./locale-data.cjs')():LANGUAGE_DATA;
const keys=Object.keys(source);
const tree=new Map();
for(const key of keys){
  if(key.trim().length<2&&key===key.trim()||!/[\u3400-\u9fff]/.test(key))continue;
  let n=tree;
  for(const ch of key){
    if(!n.has(ch))n.set(ch,new Map());
    n=n.get(ch);
  }
  n.value=source[key];
}
const exact=key=>Object.hasOwn(source,key)?source[key]:null;
let active=0;
function translate(s,lang=langs[active]){
  const i=langs.indexOf(lang)-1;
  if(i<0||typeof s!=='string'||!s)return s;
  const whole=exact(s);
  if(whole)return whole[i];
  const trimmed=s.trim(),part=exact(trimmed);
  if(part)return s.replace(trimmed,()=>part[i]);
  if(!/[\u3400-\u9fff]/.test(s))return s;
  let out='',j=0;
  // Longest match first, so compound names cannot be split by a shorter one.
  while(j<s.length){
    let n=tree,k=j,end=j,choice;
    while(k<s.length&&(n=n.get(s[k++]))){
      if(n.value){end=k;choice=n.value[i]}
    }
    if(!choice){out+=s[j++];continue}
    if(i===0&&/[a-zA-Z0-9]$/.test(out)&&/^[a-zA-Z0-9]/.test(choice))out+=' ';
    out+=choice;j=end;
    if(i===0&&/[a-zA-Z]$/.test(choice)&&/[a-zA-Z0-9]/.test(s[j]||''))out+=' ';
  }
  return i===0?out.replace(/，/g,', ').replace(/。/g,'. ').replace(/、/g,', ').replace(/（/g,' (').replace(/）/g,')'):out;
}
function matches(s,query){
  if(!query)return true;
  const norm=v=>v.normalize('NFKC').toLowerCase().replace(/[\s’'\-·.]/g,'');
  const q=norm(query);
  return norm(s).includes(q)||langs.slice(1).some(lang=>norm(translate(s,lang)).includes(q));
}
const api={translate,matches,aliases:name=>exact(name)||[],languages:langs,language:()=>langs[active]};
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
    if(node.nodeValue.trim()&&(original.has(node)||/[\u3400-\u9fff]/.test(node.nodeValue)||exact(node.nodeValue.trim())))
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
  if(!active)return;
  observer.observe(document.body,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:props});
}
function set(lang,remember=true){
  observer.disconnect();
  active=Math.max(0,langs.indexOf(lang));
  document.documentElement.lang=langs[active];document.getElementById('language').value=langs[active];
  document.title=translate('陣容編輯與戰鬥模擬 · S19');
  if(remember)try{localStorage.setItem('hex-replay-locale',langs[active])}catch{}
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
  try{lang=localStorage.getItem('hex-replay-locale')}catch{}
  control.onchange=()=>set(control.value);
  set(lang||langs[0],false);
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});
else init();
})(globalThis);
