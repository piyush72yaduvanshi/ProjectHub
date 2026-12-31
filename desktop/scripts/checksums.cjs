'use strict';
const fs=require('node:fs');
const path=require('node:path');
const crypto=require('node:crypto');
const dir=path.join(__dirname,'../dist');
const ext={linux:'.AppImage',win32:'.exe',darwin:'.zip'}[process.platform];
if(!ext)throw Error('Unsupported packaging host');
const products=fs.readdirSync(dir).filter(n=>n.startsWith('ProjectHub-')&&n.endsWith(ext));
if(products.length!==1)throw Error('Expected exactly one packaged desktop artifact');
for(const name of products){
  const file=path.join(dir,name);
  const hash=crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
  fs.writeFileSync(file+'.sha256',hash+'  '+name+'\n');
  console.log(name+' '+hash);
}
