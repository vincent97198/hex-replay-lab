'use strict';
const fs=require('node:fs'),path=require('node:path');
module.exports=function load(){
  const dictionary=Object.create(null);
  const files=fs.readdirSync(__dirname).filter(f=>/^locale-[a-z-]+\.json$/.test(f)).sort();
  for(const filename of files){
    const obj=JSON.parse(fs.readFileSync(path.join(__dirname,filename),'utf8'));
    for(const [key,row] of Object.entries(obj)){
      if(!key.trim()||!Array.isArray(row)||row.length!==4||row.some(v=>typeof v!=='string'||!v.trim()))throw Error(filename+' invalid translation '+key);
      dictionary[key]=row;
    }
  }
  return dictionary;
};
