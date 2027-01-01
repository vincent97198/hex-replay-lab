'use strict';
const fs=require('node:fs'),test=require('node:test'),a=require('node:assert/strict'),vm=require('node:vm'),path=require('node:path');
const dictionary=require('./locale-data.cjs')(),i18n=require('./i18n'),code=require('./position-code');
const C=require('./champs.json'),T=require('./traits-ui.json'),E=require('./equipment').catalog;
const read=name=>fs.readFileSync(path.join(__dirname,name),'utf8');
test('Locales: static UI includes every label, tooltip and nonempty HTML text in all five languages',()=>{
 a.equal(i18n.languages.length,5);
 const file='../public/index.html';
 const src=read(file).replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,'')
   .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi,'')
   .replace(/<select id="language"[\s\S]*?<\/select>/,'');
 const strings=[...src.split(/<[^>]+>/g),...Array.from(src.matchAll(/(?:aria-label|placeholder|title)="([^"]+)"/g),m=>m[1])];
 for(const label of strings.filter(s=>/[\u3400-\u9fff]/.test(s))){
   a.doesNotMatch(i18n.translate(label,'en'),/[\u3400-\u9fff]/,file+' '+label.slice(0,56));
   for(const lang of i18n.languages)a.ok(i18n.translate(label,lang).trim());
 }
});
test('Locales: all skills, champion names, equipment, and traits have complete translation records',()=>{
 const env={CHAMPS:C};
 for(const mod of ['Special','Carries','Defenders','Legends','Festival','ExpansionTanks','ExpansionCasts'])
   env[mod]=require('./'+mod.replace('Expansion','expansion-').toLowerCase());
 const view=read('view.js'),skills=vm.runInNewContext(view.slice(view.indexOf('const skill='),view.indexOf('const traitNames='))+';skill',env);
 const strings=[...Object.values(C).flatMap(u=>[u.name,skills[u.id]]),...Object.entries(E).flatMap(([name,x])=>[name,x.desc]),
   ...Object.values(T).flatMap(t=>[t.name,t.brief,...t.limit?[t.limit]:[]])];
 for(const label of strings){
   a.ok(label&&dictionary[label],String(label));
   a.equal(dictionary[label].length,4);
   a.ok(dictionary[label].every(v=>v.trim()));
 }
});
test('Locales: each translated champion and item round-trips to canonical stats and a language-free code',()=>{
 for(const language of i18n.languages){
   for(const u of Object.values(C)){
     const name=i18n.translate(u.name,language);
     a.ok(i18n.matches(u.name,name));
     const {rows}=code.parse('A1 '+name+' 1');
     a.equal(rows[0].en,u.en,language+' '+name);
     a.equal(code.parse(code.encode(rows)).rows[0].en,u.en);
   }
   for(const name in E){
     const owner=Object.values(C).find(u=>!require('./loadout').reason(u.en,[name]));
     const {rows}=code.parse('B1 '+owner.en+' 1 '+i18n.translate(name,language));
     a.deepEqual(rows[0].items,[name]);
   }
 }
});
test('Public page uses only the local art script and has no embedded starting board or workspace path',()=>{
 const html=read('../public/index.html');
 const scripts=[...html.matchAll(/<script\b([^>]*)>/gi)].filter(m=>/\bsrc\s*=/i.test(m[1]));
 a.equal(scripts.length,1);
 a.match(scripts[0][1],/\bsrc\s*=\s*["']\.\/art\.js["']/i);
 a.doesNotMatch(scripts[0][1],/\b(?:async|defer)\b/i);
 a.ok(scripts[0].index<html.indexOf('TRAIT_INFO'));
 const art=read('../public/art.js');
 a.ok(/\bconst\s+ART\s*=/.test(art));
 for(const data of [html,art]){
   a.equal(/\b(?:LINEUP|ROSTER)\s*=|[A-Za-z]:[\\\/]Users[\\\/]/.test(data),false);
 }
 a.ok(html.includes('id="language"')&&html.includes('id="odds"'));
 for(const lang of i18n.languages)a.ok(html.includes('value="'+lang+'"'));
 for(const s of [read('i18n.js'),read('odds.js'),read('stars.js'),read('transfer.js')])a.ok(html.includes(s));
});
test('Preview and share: the README example parses, invalid oversized inputs are rejected',()=>{
 const sample=read('../README.md').match(/```text\r?\n([\s\S]*?)```/)[1];
 a.deepEqual(code.parse(sample).rows.map(u=>u.en),['Jhin','Kobuko','Evelynn']);
 a.throws(()=>code.parse('A1 Kobuko'.repeat(18000)));
 a.throws(()=>code.parse(JSON.stringify(new Array(57).fill({c:1,r:1,en:'Kobuko'}))));
});
