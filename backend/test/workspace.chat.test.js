import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import Fastify from 'fastify';
import jwt from 'jsonwebtoken';
import WebSocket from 'ws';
process.env.DATABASE_URL||='postgresql://fake:fake@localhost:5432/fake';
process.env.JWT_SECRET||='chat-test-only-signing-secret';
const {registerWsPlugin,decodeWsToken,activeWsSession,emitToUser,getConnectedSocketCount}=await import('../src/module/realtime/wsHub.js');
const {canUseConversationContext,conversationAccess,createChatRoutes}=await import('../src/module/tenant/chat/chat.routes.js');
const ids={userId:randomUUID(),companyId:randomUUID(),sessionId:randomUUID()};
const actor={id:ids.userId,companyId:ids.companyId};
const token=(claims={},expiresIn='5m')=>jwt.sign({...ids,type:'tenant',...claims},process.env.JWT_SECRET,{expiresIn});
const awaitEvent=(ws,event,ms=5000)=>new Promise((resolve,reject)=>{const timer=setTimeout(()=>{cleanup();reject(Error('Timed out waiting for '+event))},ms);function cleanup(){clearTimeout(timer);ws.off(event,handler);ws.off('error',error)}function handler(...args){cleanup();resolve(args)}function error(e){cleanup();reject(e)}ws.once(event,handler);ws.once('error',error)});
async function connect(app,opts={}){
 const ws=new WebSocket('ws://127.0.0.1:'+app.server.address().port+'/api/v1/ws',opts);
 await awaitEvent(ws,'open');return ws;
}
test('chat project and team context fail closed with explicit denial and restricted scope',async()=>{
 const projectId=randomUUID();const conv={companyId:actor.companyId,type:'PROJECT',projectId};
 assert.equal(await canUseConversationContext({},actor,conv,{workspaceAccess:async()=>null}),false);
 assert.equal(await canUseConversationContext({},actor,conv,{workspaceAccess:async()=>({scope:'assigned',can:()=>true,writable:true})}),false);
 assert.equal(await canUseConversationContext({},actor,conv,{workspaceAccess:async()=>({scope:'project',can:p=>p==='chat.read',writable:true}),write:true}),false);
 assert.equal(await canUseConversationContext({},actor,conv,{workspaceAccess:async()=>({scope:'project',can:()=>true,writable:true})}),true);
 assert.equal(await canUseConversationContext({},actor,{type:'PROJECT',companyId:actor.companyId}),false);
 assert.equal(await canUseConversationContext({team:{findFirst:async()=>null}},actor,{type:'TEAM',teamId:randomUUID(),companyId:actor.companyId}),false);
 await assert.rejects(()=>conversationAccess({conversationParticipant:{findFirst:async()=>null}},actor,randomUUID()),e=>e.statusCode===404);
});
test('session query is bound to current user, tenant and expiry; wrong token types denied',async()=>{
 assert.equal(decodeWsToken(token({type:'tenant_refresh'})),null);
 assert.equal(decodeWsToken(token({scope:'PLATFORM'})),null);
 assert.equal(decodeWsToken(token({},-1)),null);
 const p=decodeWsToken(token());assert.ok(p);
 assert.equal(await activeWsSession({session:{findFirst:async({where})=>{assert.equal(where.id,ids.sessionId);assert.equal(where.user.company.id,ids.companyId);assert.equal(where.revokedAt,null);assert.equal(where.user.status,'ACTIVE');return {id:ids.sessionId}}}},p),true);
 assert.equal(await activeWsSession({session:{findFirst:async()=>null}},p),false);
});
test('real loopback WS: authentication first, generic signal, revoked session closed, writes denied',async()=>{
 const app=Fastify();let active=true;const connections=[];
 try{
  await registerWsPlugin(app,{sessionCheck:async()=>active,subscribe:false,recheckMs:80});
  await app.listen({host:'127.0.0.1',port:0});
  const socket=await connect(app);connections.push(socket);
  let pending=awaitEvent(socket,'message');socket.send(JSON.stringify({event:'ws:authenticate',token:token()}));
  assert.equal(JSON.parse(String((await pending)[0])).event,'ws:connected');assert.equal(getConnectedSocketCount(),1);
  pending=awaitEvent(socket,'message');emitToUser(ids.companyId,ids.userId,'chat:message',{secret:'must never be delivered'});assert.deepEqual(JSON.parse(String((await pending)[0])),{event:'workspace:changed'});
  active=false;const [code]=await awaitEvent(socket,'close');assert.equal(code,4001);
  active=true;
  const next=new WebSocket('ws://127.0.0.1:'+app.server.address().port+'/api/v1/ws',{headers:{Authorization:'Bearer '+token()}});connections.push(next);
  assert.equal(JSON.parse(String((await awaitEvent(next,'message'))[0])).event,'ws:connected');
  pending=awaitEvent(next,'close');next.send(JSON.stringify({event:'chat:send',data:{body:'not a write API'}}));assert.equal((await pending)[0],1008);
 }finally{for(const ws of connections)ws.terminate();await app.close()}
});
test('disposable PostgreSQL: participant access, read-only role, project revocation, reply and pagination',{skip:process.env.PROJECTHUB_DB_TEST!=='true',timeout:90000},async()=>{
 const url=new URL(process.env.DATABASE_URL);assert.equal(process.env.NODE_ENV,'test');assert.equal(url.pathname,'/projecthub_db');assert.ok(['localhost','127.0.0.1'].includes(url.hostname));
 const {prisma:db}=await import('../src/config/prisma.js');const app=Fastify();const companies=[];const clients={};
 async function company(){const suffix=randomUUID(),c=await db.company.create({data:{name:'Chat fixture',slug:'chat-'+suffix,email:suffix+'@example.invalid',phone:'0000000000',status:'ACTIVE'}});companies.push(c.id);return c.id}
 const suffix=randomUUID();
 async function person(name,companyId,admin=false){
  const u=await db.user.create({data:{companyId,name,email:name+'-'+suffix+'@example.invalid',status:'ACTIVE'}});
  const role=await db.role.create({data:{companyId,name,slug:admin?'company-admin':name,isSystem:admin}});
  await db.userRole.create({data:{companyId,userId:u.id,roleId:role.id}});
  if(!admin)for(const code of ['chat.read','projects.read']){const p=await db.permission.upsert({where:{code},create:{code,module:code.split('.')[0],action:code.split('.')[1]},update:{}});await db.rolePermission.create({data:{roleId:role.id,permissionId:p.id}})}
  clients[name]={id:u.id,scope:'TENANT',companyId,name:u.name,email:u.email,roles:[{id:role.id,slug:role.slug,isSystem:role.isSystem}]};return clients[name];
 }
 try{
  const a=await company(),b=await company(),owner=await person('owner',a,true),reader=await person('reader',a),outsider=await person('outsider',a),foreign=await person('foreign',b,true);
  const project=await db.project.create({data:{companyId:a,ownerId:owner.id,createdById:owner.id,code:'CHAT-'+suffix,name:'Chat project',priority:1,stage:'EXECUTION'}});
  await db.projectMember.create({data:{companyId:a,projectId:project.id,userId:reader.id,access:'VIEW'}});
  app.decorate('authenticate',async(req,reply)=>{req.user=clients[req.headers.authorization];if(!req.user)return reply.code(401).send({})});
  await app.register(createChatRoutes({notify:()=>{}}),{prefix:'/chat'});
  const send=(method,path,payload,who='owner')=>app.inject({method,url:'/chat'+path,headers:{authorization:who},...(payload?{payload}:{})});
  const directory=await send('GET','/directory');assert.equal(directory.statusCode,200,directory.body);assert.ok(directory.json().data.users.some(x=>x.id===reader.id));assert.ok(!directory.json().data.users.some(x=>x.id===foreign.id));
  assert.equal((await send('POST','/conversations',{type:'PROJECT',projectId:project.id,participantIds:[foreign.id]})).statusCode,400);
  assert.equal((await send('POST','/conversations',{type:'PROJECT',projectId:project.id,participantIds:[outsider.id]})).statusCode,400);
  const c=await send('POST','/conversations',{type:'PROJECT',projectId:project.id,participantIds:[reader.id],name:'Project discussion'});assert.equal(c.statusCode,201,c.body);const id=c.json().data.conversation.id,path='/conversations/'+id+'/messages';
  const other=await send('POST','/conversations',{name:'Private',participantIds:[outsider.id]});assert.equal(other.statusCode,201,other.body);
  const otherMsg=await send('POST','/conversations/'+other.json().data.conversation.id+'/messages',{body:'private'});assert.equal(otherMsg.statusCode,201,otherMsg.body);
  assert.equal((await send('POST',path,{body:'Wrong reply',replyToId:otherMsg.json().data.message.id})).statusCode,400);
  assert.equal((await send('POST',path,{body:'Wrong mention',mentions:[foreign.id]})).statusCode,400);
  for(let i=0;i<4;i++){const r=await send('POST',path,{body:'Message '+i,mentions:i===0?[reader.id]:[]});assert.equal(r.statusCode,201,r.body)}
  const first=await send('GET',path+'?limit=2',undefined,'reader');assert.equal(first.statusCode,200,first.body);
  const d=first.json().data;assert.deepEqual(d.messages.map(m=>m.body),['Message 2','Message 3']);assert.ok(d.nextBefore);
  const older=await send('GET',path+'?limit=2&before='+d.nextBefore,undefined,'reader');assert.equal(older.statusCode,200,older.body);assert.deepEqual(older.json().data.messages.map(m=>m.body),['Message 0','Message 1']);
  assert.equal((await send('GET',path,undefined,'outsider')).statusCode,404);assert.equal((await send('GET',path,undefined,'foreign')).statusCode,404);
  assert.equal((await send('POST',path,{body:'Not allowed'},'reader')).statusCode,403);
  assert.equal((await send('POST','/messages/'+d.messages[0].id+'/reactions',{emoji:'👍'},'outsider')).statusCode,404);
  assert.equal((await send('POST','/conversations/'+id+'/archive',undefined,'outsider')).statusCode,403);
  await db.projectMember.updateMany({where:{companyId:a,projectId:project.id,userId:reader.id},data:{isActive:false}});
  assert.equal((await send('GET',path,undefined,'reader')).statusCode,404);
  assert.equal((await send('GET','/conversations',undefined,'reader')).json().data.conversations.length,0);
  const session=await db.session.create({data:{userId:owner.id,refreshTokenHash:randomUUID(),expiresAt:new Date(Date.now()+60000)}}),p={userId:owner.id,companyId:a,sessionId:session.id,expiresAt:Date.now()+60000};
  assert.equal(await activeWsSession(db,p),true);await db.session.update({where:{id:session.id},data:{revokedAt:new Date()}});assert.equal(await activeWsSession(db,p),false);
 }finally{await app.close();if(companies.length){const where={companyId:{in:companies}};await db.conversation.deleteMany({where});await db.notificationDelivery.deleteMany({where});await db.notification.deleteMany({where});await db.project.deleteMany({where});await db.userRole.deleteMany({where});await db.role.deleteMany({where});await db.session.deleteMany({where:{user:{companyId:{in:companies}}}});await db.user.deleteMany({where});await db.company.deleteMany({where:{id:{in:companies}}})}await db.$disconnect()}
});
