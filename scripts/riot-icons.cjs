// Optional maintenance check. Only request headers, never write image data.
// A matching CDN ETag is a cache hint, not a security or authenticity check.
'use strict';
const fs=require('node:fs'),path=require('node:path'),{createHash}=require('node:crypto');
const riot=require('../src/riot-data');
const file=path.join(__dirname,'../src/riot/bundled.json');
const art=JSON.parse(fs.readFileSync(path.join(__dirname,'../public/art.js'),'utf8').trim().slice(10,-1));
async function inspect(rows,request=fetch){
  const pending=rows.filter(r=>r.url),matched={},failed=[];
  async function check(){
    while(pending.length){
      const {group,key,legacy,id,url}=pending.shift();
      if(!/^https:\/\/ddragon\.leagueoflegends\.com\/cdn\/\d+\.\d+\.\d+\/img\/tft-(champion|item|trait)\/[\w-]+\.png$/.test(url))throw Error('Invalid URL for '+id);
      const label=group==='item'?legacy:group==='trait'?'trait_'+key:key;
      try{
        const res=await request(url,{method:'HEAD',redirect:'error',signal:AbortSignal.timeout(12000)});
        if(res.status!==200||res.headers.get('content-type')!=='image/png'||res.headers.get('access-control-allow-origin')!=='*')
          throw Error('HTTP '+res.status+' or unexpected MIME/CORS');
        const data=Buffer.from(art[label].split(',')[1],'base64');
        const tag='"'+createHash('md5').update(data).digest('hex')+'"';
        if(res.headers.get('etag')===tag)matched[id]=url.split('/').pop();
      }catch(e){failed.push(id+' '+e.message)}
    }
  }
  await Promise.all(Array.from({length:5},check));
  if(failed.length)throw Error(failed.sort().join('\n'));
  return Object.fromEntries(Object.entries(matched).sort(([a],[b])=>a<b?-1:a>b?1:0));
}
async function run(args){
  if(args.length>1||args.length&&args[0]!=='--write')throw Error('Usage: node scripts/riot-icons.cjs [--write]');
  const rows=riot.labels(),icons=await inspect(rows);
  console.log(rows.filter(r=>r.url).length+' PNGs available, '+Object.keys(icons).length+' already bundled.');
  if(args[0]==='--write')fs.writeFileSync(file,JSON.stringify({cdnVersion:riot.cdnVersion,icons},null,2)+'\n');
}
module.exports={inspect};
if(require.main===module)run(process.argv.slice(2)).catch(e=>{console.error(e.message);process.exitCode=1});
