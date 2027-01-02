'use strict';
const {createPublicKey,verify,createHash}=require('node:crypto');
const fs=require('node:fs/promises'),path=require('node:path');
const MAX_MANIFEST=65536,MAX_ARTIFACT=500*1024*1024;
const strictKeys=(v,k)=>v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).sort().join(',')===k;
function trustedURL(value,origin){
 const u=new URL(value);
 if(u.protocol!=='https:'||u.username||u.password||u.hash||u.search||origin&&u.origin!==origin)throw Error('Untrusted update URL');
 return u;
}
function configFrom(raw){
 const cfg=JSON.parse(raw);
 if(strictKeys(cfg,'enabled')&&cfg.enabled===false)return null;
 if(!strictKeys(cfg,'enabled,manifestURL,publicKey')||cfg.enabled!==true)throw Error('Invalid update configuration');
 const url=trustedURL(cfg.manifestURL),key=createPublicKey(cfg.publicKey);
 if(key.asymmetricKeyType!=='ed25519')throw Error('Unsupported update signing key');
 return {manifestURL:url.href,origin:url.origin,key};
}
function version(v){if(typeof v!=='string'||!/^\d{1,6}\.\d{1,6}\.\d{1,6}$/.test(v))throw Error('Invalid update version');return v.split('.').map(Number)}
function newer(a,b){const x=version(a),y=version(b);for(let i=0;i<3;i++){if(x[i]!==y[i])return x[i]>y[i]}return false}
const b64=(v,max)=>{if(typeof v!=='string'||v.length>Math.ceil(max/3)*4||!/^[A-Za-z0-9+/]+={0,2}$/.test(v))throw Error('Invalid update envelope');return Buffer.from(v,'base64')};
function verifyManifest(raw,cfg,{currentVersion,platform,arch,now=Date.now()}){
 if(Buffer.byteLength(raw)>MAX_MANIFEST)throw Error('Update manifest exceeds limit');
 const envelope=JSON.parse(raw);
 if(!strictKeys(envelope,'manifest,signature'))throw Error('Invalid update envelope');
 const bytes=b64(envelope.manifest,MAX_MANIFEST),signature=b64(envelope.signature,64);
 if(signature.length!==64||!verify(null,bytes,cfg.key,signature))throw Error('Invalid update signature');
 const m=JSON.parse(bytes);
 if(!strictKeys(m,'artifacts,expiresAt,issuedAt,version')||!Array.isArray(m.artifacts)||m.artifacts.length<1||m.artifacts.length>12)throw Error('Invalid signed manifest');
 const issued=Date.parse(m.issuedAt),expires=Date.parse(m.expiresAt);
 if(!Number.isFinite(issued)||!Number.isFinite(expires)||issued>now+300000||expires<=now||expires<=issued||expires-issued>30*86400000)throw Error('Expired or invalid update manifest');
 const ext={win32:'.exe',darwin:'.zip',linux:'.AppImage'},seen=new Set();
 for(const a of m.artifacts){
  if(!strictKeys(a,'arch,filename,platform,sha256,size,url')||!Object.hasOwn(ext,a.platform)||!['x64','arm64'].includes(a.arch)||typeof a.filename!=='string'||!/^ProjectHub-[A-Za-z0-9.-]+$/.test(a.filename)||!a.filename.endsWith(ext[a.platform])||!Number.isSafeInteger(a.size)||a.size<1||a.size>MAX_ARTIFACT||typeof a.sha256!=='string'||!/^[0-9a-f]{64}$/.test(a.sha256))throw Error('Invalid update artifact');
  const u=trustedURL(a.url,cfg.origin);
  if(u.pathname.split('/').at(-1)!==a.filename||seen.has(a.platform+':'+a.arch))throw Error('Invalid artifact path or duplicate platform');
  seen.add(a.platform+':'+a.arch);
 }
 if(!newer(m.version,currentVersion))return null;
 const artifact=m.artifacts.find(a=>a.platform===platform&&a.arch===arch);
 return artifact?{version:m.version,artifact}:null;
}
async function *chunks(url,limit,fetcher=fetch,timeout=120000){
 const r=await fetcher(url,{redirect:'error',signal:AbortSignal.timeout(timeout),credentials:'omit',cache:'no-store'});
 if(!r.ok||!r.body)throw Error('Update download failed');
 const reader=r.body.getReader();let total=0;
 try{while(true){const {value,done}=await reader.read();if(done)break;total+=value.byteLength;if(total>limit)throw Error('Update size limit exceeded');yield Buffer.from(value)}}finally{await reader.cancel().catch(()=>{});reader.releaseLock()}
}
async function fetchManifest(cfg,opts,fetcher=fetch){
 const parts=[];for await(const b of chunks(cfg.manifestURL,MAX_MANIFEST,fetcher,15000))parts.push(b);
 return verifyManifest(Buffer.concat(parts),cfg,opts);
}
async function downloadVerified(artifact,cfg,directory,fetcher=fetch){
 trustedURL(artifact.url,cfg.origin);
 const dir=await fs.mkdtemp(path.join(directory,'projecthub-update-'));
 const filename=path.join(dir,artifact.filename);
 try{
  const f=await fs.open(filename,'wx',0o600),hash=createHash('sha256');let total=0;
  try{for await(const b of chunks(artifact.url,artifact.size,fetcher)){total+=b.length;hash.update(b);await f.writeFile(b)}}finally{await f.close()}
  if(total!==artifact.size||hash.digest('hex')!==artifact.sha256)throw Error('Update integrity check failed');
  return filename;
 }catch(e){await fs.rm(dir,{recursive:true,force:true});throw e}
}
module.exports={configFrom,verifyManifest,fetchManifest,downloadVerified};
