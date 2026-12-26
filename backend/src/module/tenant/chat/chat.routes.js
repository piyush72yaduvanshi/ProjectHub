// All conversation access and mutations are scoped to the current participant and context.
import {prisma} from '../../../config/prisma.js';
import {successResponse,errorResponse} from '../../../utils/response.js';
import {createTenantNotification,requireTenantPermission} from '../shared/tenant.helpers.js';
import {emitToUsers} from '../../realtime/wsHub.js';
import {getWorkspaceAccess,isUuid} from '../workspace/access.js';
import {serializableTransaction} from '../workspace/board.js';

const problem=(statusCode,message)=>Object.assign(Error(message),{statusCode});
const deny=()=>problem(404,'Conversation or message unavailable');
const invalid=message=>problem(400,message);
const messageText=value=>{if(typeof value!=='string'||!value.trim()||value.trim().length>8000)throw invalid('Message must contain 1–8000 characters');return value.trim()};
const optionalText=(value,max)=>{if(value==null)return null;if(typeof value!=='string'||value.length>max)throw invalid('Invalid text field');return value.trim()||null};
const idList=(list,max=50)=>{if(!Array.isArray(list)||list.length>max||!list.every(isUuid))throw invalid('Invalid participant IDs');return [...new Set(list)]};
const types=['DIRECT','GROUP','TEAM','PROJECT','CHANNEL'];
const reactionsAllowed=new Set(['👍','❤️','🎉','✅','👀','🙌','🙂']);
const actorFilter=user=>({companyId:user.companyId,userId:user.id,leftAt:null});
const isActiveUser=(db,user)=>db.user.findFirst({where:{id:user.id,companyId:user.companyId,status:'ACTIVE',deletedAt:null,scope:{not:'PLATFORM'}},select:{id:true}});
async function hasChatPermission(db,user,code){
 const roles=await db.userRole.findMany({where:{userId:user.id,companyId:user.companyId,role:{companyId:user.companyId,isActive:true}},select:{role:{select:{id:true,isSystem:true,slug:true}}}});
 if(roles.some(({role:r})=>r.isSystem&&['company-admin','admin'].includes(r.slug)))return true;
 return Boolean(await db.rolePermission.findFirst({where:{roleId:{in:roles.map(x=>x.role.id)},role:{companyId:user.companyId,isActive:true},permission:{code}},select:{roleId:true}}));
}
export async function canUseConversationContext(db,user,conv,{write=false,workspaceAccess=getWorkspaceAccess}={}){
 if(!user?.companyId||user.scope==='PLATFORM'||conv.companyId!==user.companyId||!types.includes(conv.type))return false;
 if(conv.type==='PROJECT'&&!conv.projectId||conv.type==='TEAM'&&!conv.teamId||conv.projectId&&conv.teamId)return false;
 // Existing linked group/channel conversations retain their context restriction.
 if(conv.projectId){
  const a=await workspaceAccess(db,user,conv.projectId);
  if(!a||a.scope!=='project'||!a.can('chat.read')||write&&(!a.can('chat.send')||!a.writable))return false;
 }
 if(conv.teamId){
  const team=await db.team.findFirst({where:{id:conv.teamId,companyId:user.companyId,isActive:true,deletedAt:null,OR:[{teamLeadId:user.id},{members:{some:{companyId:user.companyId,userId:user.id,isActive:true,leftAt:null}}}]},select:{id:true}});
  if(!team)return false;
 }
 return true;
}
export async function conversationAccess(db,user,id,{write=false,allowArchived=false,owner=false,workspaceAccess=getWorkspaceAccess}={}){
 if(!isUuid(id)||!user?.companyId||user.scope==='PLATFORM')throw deny();
 const member=await db.conversationParticipant.findFirst({where:{...actorFilter(user),conversationId:id,conversation:{companyId:user.companyId}},include:{conversation:true}});
 if(!member||(!allowArchived&&member.conversation.isArchived)||owner&&(member.role!=='OWNER'||member.conversation.createdById!==user.id)||!await canUseConversationContext(db,user,member.conversation,{write,workspaceAccess}))throw deny();
 return member;
}
async function findMessage(db,user,id,options={}){
 if(!isUuid(id))throw deny();
 const msg=await db.conversationMessage.findFirst({where:{id,companyId:user.companyId,deletedAt:null}});
 if(!msg)throw deny();
 const member=await conversationAccess(db,user,msg.conversationId,options);
 return {msg,member};
}
async function members(db,user,conv){
 const rows=await db.conversationParticipant.findMany({where:{companyId:user.companyId,conversationId:conv.id,leftAt:null},take:51,orderBy:{userId:'asc'},select:{userId:true,role:true,lastReadAt:true}});
 if(rows.length>50)throw problem(409,'Conversation membership exceeds supported limit; contact an administrator');
 const people=await db.user.findMany({where:{companyId:user.companyId,id:{in:rows.map(r=>r.userId)},status:'ACTIVE',deletedAt:null,scope:{not:'PLATFORM'}},select:{id:true,name:true,email:true}});
 const byId=new Map(people.map(p=>[p.id,p])),result=[];
 for(const r of rows){const person=byId.get(r.userId);if(person&&await canUseConversationContext(db,{id:person.id,companyId:user.companyId},conv)&&await hasChatPermission(db,{id:person.id,companyId:user.companyId},'chat.read'))result.push({...r,user:person})}
 return result;
}
function handleErr(err,req,reply){
 const status=err.statusCode||500;
 if(status>=500)req.log.error({code:err.code},'Chat request failed');
 return reply.code(status).send(errorResponse(status===404?'NOT_FOUND':status===400?'VALIDATION_ERROR':status===409?'CONFLICT':'INTERNAL_SERVER_ERROR',status>=500?'Chat request failed':err.message));
}
export function createChatRoutes({db=prisma,permission=requireTenantPermission,notify=emitToUsers,notifyMention=createTenantNotification}={}){
 return async function chatRoutes(fastify){
  const read=[fastify.authenticate,permission('chat.read')],write=[...read,permission('chat.send')];
  const route=(method,url,preHandler,fn)=>fastify.route({method,url,preHandler,handler:async(req,reply)=>{try{return await fn(req,reply)}catch(e){return handleErr(e,req,reply)}}});
  const transaction=fn=>serializableTransaction(db,fn);
  route('GET','/conversations',read,async(req,reply)=>{
   const user=req.user,archived=req.query?.archived==='true',search=optionalText(req.query?.search,120)?.toLowerCase()||'';
   const rows=await db.conversationParticipant.findMany({where:{...actorFilter(user),conversation:{companyId:user.companyId,isArchived:archived}},include:{conversation:true},orderBy:[{conversation:{updatedAt:'desc'}},{id:'desc'}],take:201});
   // Don't pretend this is a complete list when the bounded workspace is over the limit.
   if(rows.length>200)throw problem(409,'Too many conversations; archive unused channels or contact an administrator');
   const result=[];
   for(const row of rows){const c=row.conversation;if(!await canUseConversationContext(db,user,c))continue;
    const participants=await members(db,user,c);
    const displayName=c.name||participants.filter(m=>m.userId!==user.id).map(m=>m.user.name).join(', ')||'Direct Chat';
    if(search&&!displayName.toLowerCase().includes(search))continue;
    const where={companyId:user.companyId,conversationId:c.id,deletedAt:null};
    const [lastMessage,unreadCount]=await Promise.all([db.conversationMessage.findFirst({where,orderBy:[{createdAt:'desc'},{id:'desc'}]}),db.conversationMessage.count({where:{...where,senderId:{not:user.id},...(row.lastReadAt?{createdAt:{gt:row.lastReadAt}}:{})}})]);
    result.push({...c,displayName,participants,lastMessage,unreadCount});
   }
   return reply.send(successResponse({conversations:result},'Conversations retrieved'));
  });
  route('GET','/directory',write,async(req,reply)=>{
   const user=req.user,search=optionalText(req.query?.search,120)||'',after=req.query?.after;
   if(after&&!isUuid(after))throw invalid('Invalid directory cursor');
   const rows=await db.user.findMany({where:{companyId:user.companyId,status:'ACTIVE',deletedAt:null,scope:{not:'PLATFORM'},id:{not:user.id,...(after?{gt:after}:{})},...(search?{name:{contains:search,mode:'insensitive'}}:{}),memberships:{some:{companyId:user.companyId,role:{companyId:user.companyId,isActive:true,OR:[{isSystem:true,slug:{in:['company-admin','admin']}},{permissions:{some:{permission:{code:'chat.read'}}}}]}}}},orderBy:{id:'asc'},take:51,select:{id:true,name:true}});
   return reply.send(successResponse({users:rows.slice(0,50),nextAfter:rows.length>50?rows[49].id:null},'Chat directory retrieved'));
  });
  route('POST','/conversations',write,async(req,reply)=>{
   const user=req.user,{type='GROUP',name=null,description=null,projectId=null,teamId=null,participantIds=[]}=req.body||{};
   if(!types.includes(type)||projectId!==null&&!isUuid(projectId)||teamId!==null&&!isUuid(teamId)||type==='PROJECT'&&!projectId||type==='TEAM'&&!teamId||projectId&&teamId||type==='DIRECT'&&(projectId||teamId))throw invalid('Invalid conversation context');
   const ids=[...new Set([user.id,...idList(participantIds,49)])];
   if(type==='DIRECT'&&ids.length!==2)throw invalid('Direct conversation requires exactly two participants');
   const cleanName=optionalText(name,160),cleanDescription=optionalText(description,2000);
   const conv=await transaction(async tx=>{
    const context={type,companyId:user.companyId,projectId,teamId};
    if(!await canUseConversationContext(tx,user,context,{write:true}))throw deny();
    for(const id of ids){const person={id,companyId:user.companyId};if(!await isActiveUser(tx,person)||!await hasChatPermission(tx,person,'chat.read')||!await canUseConversationContext(tx,person,context))throw invalid('Each participant must have current access to this conversation context')}
    return tx.conversation.create({data:{...context,name:cleanName,description:cleanDescription,createdById:user.id,participants:{create:ids.map(uid=>({companyId:user.companyId,userId:uid,role:uid===user.id?'OWNER':'MEMBER',lastReadAt:uid===user.id?new Date():null}))}},include:{participants:true}});
   });
   notify(user.companyId,ids);
   return reply.code(201).send(successResponse({conversation:conv},'Conversation created'));
  });
  route('GET','/conversations/:id/messages',read,async(req,reply)=>{
   const user=req.user,id=req.params.id,search=optionalText(req.query?.search,120);
   const limit=Number(req.query?.limit??50),before=req.query?.before;
   if(!Number.isInteger(limit)||limit<1||limit>100||before&&!isUuid(before))throw invalid('Invalid pagination');
   const data=await transaction(async tx=>{
    const member=await conversationAccess(tx,user,id,{allowArchived:true});
    const where={conversationId:id,companyId:user.companyId,deletedAt:null};
    let cursor;
    if(before){cursor=await tx.conversationMessage.findFirst({where:{...where,id:before},select:{id:true,createdAt:true}});if(!cursor)throw deny()}
    const rows=await tx.conversationMessage.findMany({where:{...where,...(search?{body:{contains:search,mode:'insensitive'}}:{}),...(cursor?{OR:[{createdAt:{lt:cursor.createdAt}},{createdAt:cursor.createdAt,id:{lt:cursor.id}}]}:{})},orderBy:[{createdAt:'desc'},{id:'desc'}],take:limit+1});
    const hasMore=rows.length>limit,selected=rows.slice(0,limit);
    const senders=await tx.user.findMany({where:{companyId:user.companyId,id:{in:[...new Set(selected.map(m=>m.senderId))]}},select:{id:true,name:true,email:true}});
    const byId=new Map(senders.map(s=>[s.id,s]));
    // Mark as read through the latest returned timestamp only, never on older/search pages.
    if(!before&&!search&&selected[0])await tx.conversationParticipant.updateMany({where:{id:member.id,OR:[{lastReadAt:null},{lastReadAt:{lt:selected[0].createdAt}}]},data:{lastReadAt:selected[0].createdAt}});
    return {messages:selected.reverse().map(m=>({...m,sender:byId.get(m.senderId)||null})),nextBefore:hasMore?selected[0].id:null};
   });
   return reply.send(successResponse(data,'Messages retrieved'));
  });
  route('POST','/conversations/:id/messages',write,async(req,reply)=>{
   const user=req.user,id=req.params.id,{body,replyToId=null,mentions=[],attachments=null}=req.body||{};
   const text=messageText(body),mentionIds=idList(mentions);
   if(replyToId!==null&&!isUuid(replyToId))throw invalid('Invalid reply');
   // Raw attachment metadata cannot grant storage access; use the authorized file library.
   if(attachments!==null)throw invalid('Use the authorized file library to share files');
   const result=await transaction(async tx=>{
    const membership=await conversationAccess(tx,user,id,{write:true});
    if(replyToId&&!await tx.conversationMessage.findFirst({where:{id:replyToId,companyId:user.companyId,conversationId:id,deletedAt:null},select:{id:true}}))throw invalid('Reply must reference a message in this conversation');
    const recipients=await members(tx,user,membership.conversation),recipientIds=recipients.map(m=>m.userId);
    if(mentionIds.some(uid=>!recipientIds.includes(uid)))throw invalid('Mention must reference an authorized conversation member');
    const msg=await tx.conversationMessage.create({data:{companyId:user.companyId,conversationId:id,senderId:user.id,body:text,replyToId,mentions:mentionIds.length?mentionIds:undefined}});
    await tx.conversation.update({where:{id},data:{lastMessageAt:msg.createdAt}});
    await tx.conversationParticipant.update({where:{id:membership.id},data:{lastReadAt:msg.createdAt}});
    for(const uid of mentionIds)if(uid!==user.id)await notifyMention({companyId:user.companyId,recipientId:uid,type:'CHAT_MENTION',title:'You were mentioned in a conversation',message:'Open Team Chat to view authorized messages.',entityType:'Conversation',entityId:id},tx);
    return {message:{...msg,sender:{id:user.id,name:user.name,email:user.email}},recipientIds};
   });
   notify(user.companyId,result.recipientIds);
   return reply.code(201).send(successResponse({message:result.message},'Message sent'));
  });
  for(const [method,path,operation] of [['PATCH','/messages/:messageId','edit'],['DELETE','/messages/:messageId','delete'],['POST','/messages/:messageId/reactions','reaction']]){
   route(method,path,operation==='reaction'?read:write,async(req,reply)=>{
    const user=req.user;
    const result=await transaction(async tx=>{
     const {msg,member}=await findMessage(tx,user,req.params.messageId,{write:true});
     let data;
     if(operation==='reaction'){const emoji=req.body?.emoji??'👍';if(!reactionsAllowed.has(emoji))throw invalid('Unsupported reaction');const reactions={...(msg.reactions||{})};const list=Array.isArray(reactions[emoji])?reactions[emoji].filter(isUuid):[];reactions[emoji]=list.includes(user.id)?list.filter(id=>id!==user.id):[...list,user.id];if(!reactions[emoji].length)delete reactions[emoji];data={reactions}}
     else {if(msg.senderId!==user.id)throw deny();data=operation==='edit'?{body:messageText(req.body?.body),editedAt:new Date()}:{deletedAt:new Date()}}
     const updated=await tx.conversationMessage.update({where:{id:msg.id},data});
     const recipientIds=(await members(tx,user,member.conversation)).map(m=>m.userId);
     return {updated,recipientIds};
    });
    notify(user.companyId,result.recipientIds);
    return reply.send(successResponse(operation==='delete'?{deleted:true}:{message:result.updated},'Message updated'));
   });
  }
  route('POST','/conversations/:id/archive',write,async(req,reply)=>{
   const user=req.user,archived=req.body?.archived??true;
   if(typeof archived!=='boolean')throw invalid('Invalid archive state');
   const result=await transaction(async tx=>{
    const member=await conversationAccess(tx,user,req.params.id,{write:true,allowArchived:true,owner:true});
    const c=await tx.conversation.update({where:{id:member.conversationId},data:{isArchived:archived}});
    return {c,recipientIds:(await members(tx,user,c)).map(m=>m.userId)};
   });
   notify(user.companyId,result.recipientIds);
   return reply.send(successResponse({conversation:result.c},'Conversation updated'));
  });
 };
}
export default createChatRoutes();
