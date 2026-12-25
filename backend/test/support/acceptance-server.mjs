// Test-only HTTP server using real authentication, Prisma and production workspace routes.
// Never expose it beyond loopback or point this fixture generator at a non-test database.
import {randomBytes,randomUUID} from 'node:crypto';
import {writeFile} from 'node:fs/promises';
import Fastify from 'fastify';
import bcrypt from 'bcryptjs';
const dbUrl=new URL(process.env.DATABASE_URL||'postgresql://invalid/invalid');
if(process.env.NODE_ENV!=='test'||process.env.PROJECTHUB_CI_ACCEPTANCE!=='true'||
   !['localhost','127.0.0.1'].includes(dbUrl.hostname)||dbUrl.pathname!=='/projecthub_acceptance'||
   !process.env.ACCEPTANCE_FIXTURE||!process.env.ACCEPTANCE_LOAD_FIXTURE){
 throw Error('Acceptance server requires explicit opt-in, disposable loopback projecthub_acceptance database and private fixture paths');
}
process.env.PROJECTHUB_AI_EXTERNAL='false';
process.env.PROJECTHUB_RAG_EXTERNAL='false';
const {prisma:db}=await import('../../src/config/prisma.js');
const {redis}=await import('../../src/config/redis.js');
const {default:authPlugin}=await import('../../src/plugins/auth.js');
const {default:corsPlugin}=await import('../../src/plugins/cors.js');
const {default:authRoutes}=await import('../../src/module/tenant/auth/auth.routes.js');
const {default:workspaceRoutes}=await import('../../src/module/tenant/workspace/workspace.routes.js');
const {default:ragRoutes}=await import('../../src/module/tenant/ai/rag.routes.js');
const {tenantNotificationRoutes}=await import('../../src/module/tenant/sessions/sessions.routes.js');
const {registerWsPlugin}=await import('../../src/module/realtime/wsHub.js');
const {loginTenantUser}=await import('../../src/module/tenant/auth/auth.service.js');
const suffix=randomUUID(),password=randomBytes(24).toString('base64url'),passwordHash=await bcrypt.hash(password,8);
const allowed=['projects.read','tasks.read','documents.read','qa.read'];
const permissions=await Promise.all(allowed.map(code=>db.permission.upsert({where:{code},update:{},create:{code,module:code.split('.')[0],action:code.split('.')[1]}})));
const companies=[],admins=[],viewers=[],loadActors=[];
async function seedTenant(label,users=5){
 const c=await db.company.create({data:{name:'Acceptance '+label,slug:'acceptance-'+label+'-'+suffix,email:label+'-'+suffix+'@example.invalid',phone:'0000000000',status:'ACTIVE'}});
 companies.push(c.id);
 const adminRole=await db.role.create({data:{companyId:c.id,name:'Test Admin',slug:'company-admin',isSystem:true}});
 const viewerRole=await db.role.create({data:{companyId:c.id,name:'Test Viewer',slug:'viewer',isSystem:false}});
 await db.rolePermission.createMany({data:permissions.map(p=>({roleId:viewerRole.id,permissionId:p.id}))});
 const createUser=async(i,role)=>{
   const email=label+'-'+i+'-'+suffix+'@example.invalid';
   const u=await db.user.create({data:{companyId:c.id,email,name:'Acceptance '+label+' '+i,passwordHash,status:'ACTIVE'}});
   await db.userRole.create({data:{companyId:c.id,userId:u.id,roleId:role.id}});
   return u;
 };
 const owner=await createUser('owner',adminRole),viewer=await createUser('viewer',viewerRole);
 const project=await db.project.create({data:{companyId:c.id,name:'Acceptance Project '+label,code:'ACCEPT-'+label+'-'+suffix,description:'Synthetic acceptance project',ownerId:owner.id,createdById:owner.id,priority:1,stage:'EXECUTION'}});
 await db.projectMember.create({data:{companyId:c.id,projectId:project.id,userId:viewer.id,access:'VIEW'}});
 const marker='RAG-evidence-'+label+'-'+suffix;
 const task=await db.task.create({data:{companyId:c.id,projectId:project.id,title:'Login regression '+label,description:marker,createdById:owner.id,assignedToId:owner.id,priority:'HIGH'}});
 // Build distinct load identities and tasks; no production user or document is involved.
 for(let i=0;i<users;i++){
   const actor=await createUser('load-'+i,adminRole);
   const writeTask=await db.task.create({data:{companyId:c.id,projectId:project.id,title:'Load fixture '+i,description:'Synthetic disposable task',createdById:actor.id,assignedToId:actor.id,priority:'MEDIUM'}});
   const {accessToken,refreshToken}=await loginTenantUser(actor.email,password);
   loadActors.push({accessToken,refreshToken,accessExpiresAt:new Date(Date.now()+14*60_000).toISOString(),projectId:project.id,taskId:writeTask.id,tenant:label});
 }
 admins.push({email:owner.email,password,projectId:project.id,projectName:project.name,taskId:task.id,marker});
 viewers.push({email:viewer.email,password,projectId:project.id});
}
await seedTenant('a');await seedTenant('b');
for(const actor of loadActors)actor.deniedProjectId=admins[actor.tenant==='a'?1:0].projectId;
const app=Fastify({logger:false});
await app.register(corsPlugin);await app.register(authPlugin);await registerWsPlugin(app);
await app.register(authRoutes,{prefix:'/api/v1/auth'});
await app.register(tenantNotificationRoutes,{prefix:'/api/v1/tenant/notifications'});
await app.register(workspaceRoutes,{prefix:'/api/v1/tenant/workspaces'});
await app.register(ragRoutes,{prefix:'/api/v1/tenant/workspaces'});
app.get('/acceptance-health',async()=>({ok:true}));
await app.listen({host:'127.0.0.1',port:5000});
await writeFile(process.env.ACCEPTANCE_FIXTURE,JSON.stringify({admins,viewers}),{mode:0o600});
await writeFile(process.env.ACCEPTANCE_LOAD_FIXTURE,JSON.stringify({schemaVersion:1,baseUrl:'http://127.0.0.1:5000',expiresAt:new Date(Date.now()+12*60_000).toISOString(),accounts:loadActors}),{mode:0o600});
console.log('Acceptance server ready with two synthetic tenants and ten distinct load accounts.');
async function stop(){
 await app.close();redis.disconnect();await db.$disconnect();
 process.exit(0);
}
process.once('SIGTERM',stop);process.once('SIGINT',stop);
// Database is a disposable CI service; no persistent environment cleanup is needed.
