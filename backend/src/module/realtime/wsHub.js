// Realtime is an invalidation transport, never an alternative authorization or write API.
import jwt from 'jsonwebtoken';
import fastifyWebsocket from '@fastify/websocket';
import { randomUUID } from 'node:crypto';
import { prisma } from '../../config/prisma.js';
import { redis } from '../../config/redis.js';
import { env } from '../../config/env.js';

const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const CHANNEL='projecthub:realtime:invalidate:v2';
const instance=randomUUID();
const userSockets=new Map();
const signal=JSON.stringify({event:'workspace:changed'});
const socketCap=8;
const checkInterval=60000;
const origins=env.CORS_ORIGIN.split(',').map(x=>x.trim());
export function getConnectedSocketCount(){return [...userSockets.values()].reduce((n,s)=>n+s.size,0)}
export function decodeWsToken(token,secret=env.JWT_SECRET){
 try{
  const p=jwt.verify(token,secret,{algorithms:['HS256']});
  if(p.type!=='tenant'||p.scope==='PLATFORM'||![p.userId,p.companyId,p.sessionId].every(v=>typeof v==='string'&&UUID.test(v))||!Number.isFinite(p.exp)||p.exp*1000<=Date.now())return null;
  return {userId:p.userId,companyId:p.companyId,sessionId:p.sessionId,expiresAt:p.exp*1000};
 }catch{return null}
}
export async function activeWsSession(db,p,now=new Date()){
 if(!p||p.expiresAt<=now.getTime())return false;
 return Boolean(await db.session.findFirst({where:{id:p.sessionId,userId:p.userId,revokedAt:null,expiresAt:{gt:now},user:{id:p.userId,companyId:p.companyId,status:'ACTIVE',deletedAt:null,scope:{not:'PLATFORM'},company:{id:p.companyId,deletedAt:null,status:{in:['ACTIVE','TRIAL','PENDING']}}}},select:{id:true}}));
}
const close=(s,code=4001,reason='Unauthorized')=>{if(s.readyState===1)s.close(code,reason)};
function notifyConnection(conn){
 if(conn.checking||conn.socket.readyState!==1||Date.now()-conn.lastSignal<750)return;
 conn.checking=true;
 void (async()=>{
  try{
   if(!await conn.isActive()){close(conn.socket);return}
   if(conn.socket.readyState===1&&conn.socket.bufferedAmount<65536){conn.socket.send(signal);conn.lastSignal=Date.now()}
  }catch{close(conn.socket,1011,'Session unavailable')}
  finally{conn.checking=false}
 })();
}
function localSignal(companyId,userId){
 const conns=userSockets.get(userId);
 if(conns)for(const conn of conns)if(conn.companyId===companyId)notifyConnection(conn);
}
// Only UUID routing metadata crosses Redis. No message text, entity IDs or credentials.
export function emitToUser(companyId,userId){
 if(!UUID.test(companyId||'')||!UUID.test(userId||''))return;
 localSignal(companyId,userId);
 if(redis.status==='ready')void redis.publish(CHANNEL,JSON.stringify({instance,companyId,userId})).catch(()=>{});
}
export function emitToUsers(companyId,userIds){for(const id of new Set(userIds))emitToUser(companyId,id)}

export async function registerWsPlugin(fastify,{db=prisma,sessionCheck=activeWsSession,subscribe=env.NODE_ENV==='production',recheckMs=checkInterval}={}){
 await fastify.register(fastifyWebsocket,{options:{maxPayload:4096,perMessageDeflate:false}});
 let subscriber;
 // Separate nonblocking subscriber; REST polling is the fallback when pub/sub is unavailable.
 if(subscribe){
  fastify.addHook('onReady',async()=>{
   try{
    subscriber=redis.duplicate();subscriber.on('error',()=>{});
    subscriber.on('message',(channel,raw)=>{if(channel!==CHANNEL||raw.length>512)return;try{const p=JSON.parse(raw);if(p.instance!==instance&&UUID.test(p.companyId||'')&&UUID.test(p.userId||''))localSignal(p.companyId,p.userId)}catch{}});
    await subscriber.connect();await subscriber.subscribe(CHANNEL);
   }catch{fastify.log.warn('Realtime subscriber unavailable; authenticated REST refresh remains available')}
  });
  fastify.addHook('onClose',async()=>subscriber?.disconnect());
 }
 fastify.get('/api/v1/ws',{websocket:true,preValidation:async(req,reply)=>{
  // Avoid URL credentials and cross-origin browser connections. Non-browser clients use Authorization.
  const origin=req.headers.origin;
  if(req.url.includes('?')||(origin&&!origins.includes(origin)&&!(env.NODE_ENV!=='production'&&/^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(origin))))return reply.code(403).send({success:false,message:'Invalid WebSocket request'});
 }},(socket,req)=>{
  let conn,authenticating=false,closed=false,expiryTimer,periodic;
  const authTimer=setTimeout(()=>close(socket,4001,'Authentication required'),5000);
  const cleanup=()=>{closed=true;clearTimeout(authTimer);clearTimeout(expiryTimer);clearTimeout(periodic);if(conn){const s=userSockets.get(conn.userId);s?.delete(conn);if(s?.size===0)userSockets.delete(conn.userId)}};
  socket.once('close',cleanup);socket.on('error',()=>{cleanup();socket.terminate()});
  const authenticate=async token=>{
   if(authenticating||conn||closed){close(socket,1008,'Unexpected frame');return}
   authenticating=true;
   try{
    const p=decodeWsToken(token);
    if(!p||!await sessionCheck(db,p)){close(socket);return}
    if(closed||socket.readyState!==1)return;
    let set=userSockets.get(p.userId);
    if(set?.size>=socketCap){close(socket,1008,'Connection limit');return}
    if(!set){set=new Set();userSockets.set(p.userId,set)}
    conn={...p,socket,isActive:()=>sessionCheck(db,p),checking:false,lastSignal:0};
    set.add(conn);clearTimeout(authTimer);
    expiryTimer=setTimeout(()=>close(socket),Math.max(0,p.expiresAt-Date.now()));
    const check=async()=>{try{if(!await conn.isActive()){close(socket);return}}catch{close(socket,1011,'Session unavailable');return}
     if(!closed&&socket.readyState===1)periodic=setTimeout(check,recheckMs+Math.floor(Math.random()*Math.min(recheckMs,10000)));};
    periodic=setTimeout(check,recheckMs+Math.floor(Math.random()*Math.min(recheckMs,10000)));
    socket.send(JSON.stringify({event:'ws:connected'}));
   }catch{close(socket,1011,'Session unavailable')}
  };
  // Install listeners synchronously so the first authentication frame cannot be lost.
  socket.on('message',raw=>{
   if(conn||authenticating){close(socket,1008,'Read-only notification channel');return}
   try{const m=JSON.parse(String(raw));if(m.event!=='ws:authenticate'||typeof m.token!=='string'){close(socket,1008,'Authentication required');return}void authenticate(m.token)}
   catch{close(socket,1008,'Invalid frame')}
  });
  const header=req.headers.authorization;
  if(header?.startsWith('Bearer '))void authenticate(header.slice(7));
 });
}
