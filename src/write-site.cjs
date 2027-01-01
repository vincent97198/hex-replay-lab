'use strict';
const fs=require('node:fs');
const path=require('node:path');
const {createHash}=require('node:crypto');
const output=path.join(__dirname,'../public');
module.exports=html=>{
  // Browsers normalize line endings before checking inline script hashes.
  html=html.replace(/\r\n?/g,'\n');
  const art=fs.readFileSync(path.join(output,'art.js'),'utf8').trim();
  if(!art.startsWith('const ART=')||!art.endsWith(';'))throw Error('Unexpected art bundle');
  const icons=JSON.parse(art.slice(10,-1));
  const required=[...Object.keys(require('./champs.json')),'SeraphineRisingStar','SeraphineSuperstar',
    ...Object.keys(require('./equipment').catalog),...Object.keys(require('./traits-ui.json')).map(k=>'trait_'+k)];
  for(const k of required)if(!/^data:image\/(png|svg\+xml);base64,[a-zA-Z0-9+/]+=*$/.test(icons[k]))throw Error('Missing thumbnail '+k);
  const inline=[...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)]
    .filter(m=>!m[1].includes('src=')).map(m=>"'sha256-"+createHash('sha256').update(m[2]).digest('base64')+"'");
  if(!inline.length||!html.includes('<script src="./art.js"></script>'))throw Error('Missing page scripts');
  const csp=["default-src 'none'","base-uri 'none'","form-action 'none'","frame-ancestors 'none'",
    "img-src 'self' data: blob: https://ddragon.leagueoflegends.com","worker-src 'self' blob:","style-src 'unsafe-inline'",
    "script-src 'self' "+inline.join(' ')].join('; ');
  const headers=['/*',
    '  Content-Security-Policy: '+csp,
    '  X-Frame-Options: DENY',
    '  X-Content-Type-Options: nosniff',
    '  Referrer-Policy: no-referrer',
    '  Permissions-Policy: camera=(), microphone=(), geolocation=()',
    '  X-Robots-Tag: noindex, nofollow',
    '  Cache-Control: public, max-age=0, must-revalidate',''];
  if(headers.some(line=>line.length>2000))throw Error('Pages header too long');
  for(const asset of [art,html])if(Buffer.byteLength(asset)>25*1024*1024)throw Error('Pages asset exceeds 25 MiB');
  fs.writeFileSync(path.join(output,'_headers'),headers.join('\n'));
  fs.writeFileSync(path.join(output,'index.html'),html);
  console.log('Built public/index.html and public/_headers with '+inline.length+' script hashes and '+required.length+' icons.');
};
