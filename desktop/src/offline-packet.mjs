// Portable encrypted, bounded work packets. No tokens, passwords, descriptions,
// file contents, or privileged offline authorization. Only deliberate exports.
export const MAX_PACKET_BYTES=131072;
export const TRANSITIONS={TODO:['IN_PROGRESS','BLOCKED','CANCELLED'],IN_PROGRESS:['TODO','BLOCKED','IN_REVIEW','CANCELLED'],BLOCKED:['TODO','IN_PROGRESS','CANCELLED'],IN_REVIEW:['IN_PROGRESS','COMPLETED','BLOCKED','CANCELLED'],COMPLETED:['TODO'],CANCELLED:['TODO']};
const uuid=v=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
const keys=(v,allowed)=>v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).sort().join(',')===allowed;
const stamp=v=>typeof v==='string'&&Number.isFinite(+new Date(v))&&new Date(v).toISOString()===v;
const origin=v=>{try{const u=new URL(v);return u.origin===v&&(u.protocol==='https:'||u.protocol==='http:'&&['localhost','127.0.0.1'].includes(u.hostname))&&!u.username&&!u.password}catch{return false}};
const encode=new TextEncoder(),decode=new TextDecoder('utf-8',{fatal:true});
const b64=bytes=>{let s='';for(let i=0;i<bytes.length;i+=0x4000)s+=String.fromCharCode(...bytes.subarray(i,i+0x4000));return btoa(s)};
const unb64=(value,max)=>{if(typeof value!=='string'||value.length>Math.ceil(max/3)*4||! /^[a-zA-Z0-9+/]+={0,2}$/.test(value))throw Error('Invalid encrypted packet');return Uint8Array.from(atob(value),c=>c.charCodeAt(0))};
const passphrase=p=>{if(typeof p!=='string'||p.length<12||p.length>256)throw Error('Choose a separate passphrase of 12–256 characters')};
export function validatePacket(p,now=Date.now()){
 if(!keys(p,'actorId,companyId,createdAt,origin,projectId,tasks,version')||p.version!==1||!origin(p.origin)||![p.actorId,p.companyId,p.projectId].every(uuid)||!stamp(p.createdAt)||+new Date(p.createdAt)>now+300000||now-+new Date(p.createdAt)>7*86400000||!Array.isArray(p.tasks)||p.tasks.length<1||p.tasks.length>20)throw Error('Invalid or expired work packet (maximum seven days)');
 const ids=new Set();
 for(const t of p.tasks){
  if(!keys(t,'baseStatus,desiredStatus,id,title,updatedAt')||!uuid(t.id)||ids.has(t.id)||typeof t.title!=='string'||!t.title.length||t.title.length>200||!stamp(t.updatedAt)||!Object.hasOwn(TRANSITIONS,t.baseStatus)||!([t.baseStatus,...TRANSITIONS[t.baseStatus]].includes(t.desiredStatus)))throw Error('Invalid task in work packet');
  ids.add(t.id);
 }
 return p;
}
async function key(p,salt){
 passphrase(p);
 const raw=await crypto.subtle.importKey('raw',encode.encode(p),'PBKDF2',false,['deriveKey']);
 return crypto.subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',salt,iterations:600000},raw,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
}
const aad=encode.encode('ProjectHub encrypted offline work packet v1');
export async function encryptPacket(packet,password){
 validatePacket(packet);const salt=crypto.getRandomValues(new Uint8Array(16)),iv=crypto.getRandomValues(new Uint8Array(12));
 const cipher=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:aad},await key(password,salt),encode.encode(JSON.stringify(packet)));
 const json=JSON.stringify({format:'projecthub-offline-v1',salt:b64(salt),iv:b64(iv),ciphertext:b64(new Uint8Array(cipher))});
 if(encode.encode(json).length>MAX_PACKET_BYTES)throw Error('Encrypted packet too large');return json;
}
export async function decryptPacket(json,password){
 passphrase(password);
 if(typeof json!=='string'||encode.encode(json).length>MAX_PACKET_BYTES)throw Error('Encrypted packet too large');
 try{
  const data=JSON.parse(json);
  if(!keys(data,'ciphertext,format,iv,salt')||data.format!=='projecthub-offline-v1')throw Error();
  const salt=unb64(data.salt,16),iv=unb64(data.iv,12),cipher=unb64(data.ciphertext,MAX_PACKET_BYTES);
  if(salt.length!==16||iv.length!==12||cipher.length<17)throw Error();
  const plain=await crypto.subtle.decrypt({name:'AES-GCM',iv,additionalData:aad},await key(password,salt),cipher);
  return validatePacket(JSON.parse(decode.decode(plain)));
 }catch{throw Error('Cannot open packet: wrong passphrase, invalid file or expired work')}
}
export function assertContext(packet,ctx){
 validatePacket(packet);
 if(!ctx||packet.origin!==ctx.origin||packet.projectId!==ctx.projectId||packet.companyId!==ctx.companyId||packet.actorId!==ctx.actorId)throw Error('Packet belongs to a different server, project or account');
 return true;
}
export function syncDisposition(draft,live){
 if(!live)return 'UNAVAILABLE';
 if(live.status===draft.desiredStatus)return 'ALREADY_IN_TARGET';
 if(live.status!==draft.baseStatus||live.updatedAt!==draft.updatedAt)return 'CONFLICT';
 if(!TRANSITIONS[draft.baseStatus]?.includes(draft.desiredStatus))return 'NO_CHANGE';
 return 'READY';
}
