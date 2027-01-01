'use strict';
const test=require('node:test'),a=require('node:assert/strict'),vm=require('node:vm');
const fs=require('node:fs'),path=require('node:path');
const riot=require('./riot-data'),art=require('./riot-art');
const {inspect}=require('../scripts/riot-icons.cjs');
const read=file=>fs.readFileSync(path.join(__dirname,file),'utf8');
test('Only whitelisted, non-bundled PNGs are requested, with bounded concurrency and local fallback',async()=>{
  const rows=riot.labels(),name=r=>r.group==='trait'?'trait_'+r.key:r.group==='item'?r.legacy:r.key;
  const cache=Object.fromEntries(rows.map(r=>[name(r),'local']));
  const remote=rows.filter(r=>r.url&&!r.bundled),failure=remote[0],seen=[],shown=[];
  let pending=0,peak=0;
  await art.load([...rows,{...failure,url:'https://example.org/icon.png'},{...failure,url:failure.url+'?secret=1'}],
    cache,()=>({
      set src(url){
        a.equal(this.crossOrigin,'anonymous');a.equal(this.referrerPolicy,'no-referrer');
        seen.push(url);peak=Math.max(peak,++pending);
        queueMicrotask(()=>{pending--;
          if(url===failure.url)this.onerror();
          else {this.naturalWidth=this.naturalHeight=32;this.onload()}
        });
      }
    }),key=>shown.push(key));
  a.ok(peak<=6);
  a.deepEqual(seen.sort(),remote.map(r=>r.url).sort());
  a.equal(shown.length,remote.length-1);
  for(const row of rows){
    const k=name(row);
    if(!row.url||row.bundled||row===failure){a.equal(cache[k],'local');a.equal(art.picture(k),'')}
    else {a.ok(art.picture(k).includes(row.url));a.ok(art.picture(k).includes('crossorigin="anonymous"'))}
  }
});
test('File opens and offline browsers do not start network requests',()=>{
  for(const [protocol,onLine] of [['file:',true],['https:',false]]){
    const env={location:{protocol},navigator:{onLine},RiotData:{labels(){a.fail('offline request')}}};
    vm.runInNewContext(read('riot-art.js'),env);
    a.equal(env.RiotArt.picture('Jhin'),'');
  }
});
test('Icon maintenance uses headers only and refuses unsafe URLs, wrong media or missing CORS',async()=>{
  const ahri=riot.get('champion','Ahri');
  const request=async(url,options)=>{
    a.equal(url,ahri.url);a.equal(options.method,'HEAD');a.equal(options.redirect,'error');
    return new Response(null,{headers:{'Content-Type':'image/png','Access-Control-Allow-Origin':'*'}});
  };
  a.deepEqual(await inspect([ahri],request),{});
  await a.rejects(inspect([{...ahri,url:'https://example.org/icon.png'}],request),/Invalid URL/);
  await a.rejects(inspect([ahri],async()=>new Response(null)),/MIME/);
});
test('Generated site admits Riot images but no remote script or network data endpoint',()=>{
  const csp=read('../public/_headers');
  a.match(csp,/img-src 'self' data: blob: https:\/\/ddragon\.leagueoflegends\.com;/);
  a.match(csp,/default-src 'none'/);
  a.doesNotMatch(csp,/connect-src|script-src[^;\n]*https:|unsafe-eval/);
  const html=read('../public/index.html');
  const scripts=[...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)].filter(m=>!m[1].includes('src='));
  const permitted=[...csp.matchAll(/'sha256-([^']+)'/g)].map(m=>m[1]);
  a.deepEqual(permitted,scripts.map(m=>require('node:crypto').createHash('sha256')
    .update(m[2].replace(/\r\n?/g,'\n')).digest('base64')));
  const core=html.match(/<script id="logic">([\s\S]*?)<\/script>/)[1];
  a.ok(core.includes('RIOT_IDS'));
  a.doesNotMatch(core,/RIOT_DIRECTORY|ddragon\.leagueoflegends\.com|LANGUAGE_DATA/);
  a.ok(html.includes('Riot Data Dragon · '+riot.cdnVersion));
  a.ok(html.includes(read('riot-art.js')));
});
