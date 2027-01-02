'use strict';
// Run on an offline release workstation. The key stays outside the repository.
const fs=require('node:fs'),{createPrivateKey,sign}=require('node:crypto');
const [manifestPath,keyPath,outputPath]=process.argv.slice(2);
if(!manifestPath||!keyPath||!outputPath)throw Error('Usage: node sign-update-manifest.cjs manifest.json private-key.pem signed-manifest.json');
const original=fs.readFileSync(manifestPath),key=createPrivateKey(fs.readFileSync(keyPath));
if(key.asymmetricKeyType!=='ed25519'||original.length>45000)throw Error('Invalid key or manifest too large');
JSON.parse(original);
fs.writeFileSync(outputPath,JSON.stringify({manifest:original.toString('base64'),signature:sign(null,original,key).toString('base64')}),{flag:'wx',mode:0o644});
