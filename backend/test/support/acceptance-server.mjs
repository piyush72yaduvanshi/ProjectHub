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
const {minioClient}=await import('../../src/config/minio.js');
const {env}=await import('../../src/config/env.js');
if(env.MINIO_ENDPOINT!=='127.0.0.1'||env.MINIO_PORT!==18333)throw Error('Acceptance requires dedicated loopback S3 fixture');
let storageReady=false;for(let i=0;i<45;i++){try{await minioClient.listBuckets();storageReady=true;break}catch{await new Promise(r=>setTimeout(r,1000))}}
if(!storageReady)throw Error('Acceptance object storage unavailable');
if(!await minioClient.bucketExists(env.MINIO_BUCKET_DOCS))await minioClient.makeBucket(env.MINIO_BUCKET_DOCS,'us-east-1');
const {default:authPlugin}=await import('../../src/plugins/auth.js');
const {default:corsPlugin}=await import('../../src/plugins/cors.js');
const {default:authRoutes}=await import('../../src/module/tenant/auth/auth.routes.js');
const {default:deliveryRoutes}=await import('../../src/module/tenant/workspace/delivery.routes.js');
const {default:designRoutes}=await import('../../src/module/tenant/design/design.routes.js');
const {default:qaRoutes}=await import('../../src/module/tenant/qa/qa.routes.js');
const {default:taskRuleRoutes}=await import('../../src/module/tenant/workspace/task-rules.js');
const {default:leaveRoutes}=await import('../../src/module/tenant/workspace/leave.routes.js');
const {default:capacityRoutes}=await import('../../src/module/tenant/workspace/capacity.routes.js');
const {default:clientDeliveryRoutes}=await import('../../src/module/tenant/workspace/client-delivery.routes.js');
const {default:qualityLearningRoutes}=await import('../../src/module/tenant/workspace/quality-learning.routes.js');
const {default:advancedRoutes}=await import('../../src/module/tenant/workspace/advanced.routes.js');
const {createDesignReceiver,createDesignActivity}=await import('../../src/module/tenant/integrations/design-feed.routes.js');
const {createQaRunnerReceiver}=await import('../../src/module/tenant/integrations/qa-runner.routes.js');
const {createGitHubReceiver,createGitHubActivity}=await import('../../src/module/tenant/integrations/github.routes.js');
const {default:workLogRoutes}=await import('../../src/module/tenant/workspace/worklogs.routes.js');
const {default:workspaceRoutes}=await import('../../src/module/tenant/workspace/workspace.routes.js');
const {tenantIntakeRoutes,tenantClientRoutes}=await import('../../src/module/tenant/intake/intake.routes.js');
const {default:financeRoutes}=await import('../../src/module/tenant/finance/finance.routes.js');
const {default:customerRoutes}=await import('../../src/module/customer/customer.routes.js');
const {default:ragRoutes}=await import('../../src/module/tenant/ai/rag.routes.js');
const {tenantNotificationRoutes}=await import('../../src/module/tenant/sessions/sessions.routes.js');
const {registerWsPlugin}=await import('../../src/module/realtime/wsHub.js');
const {default:chatRoutes}=await import('../../src/module/tenant/chat/chat.routes.js');
const {loginTenantUser}=await import('../../src/module/tenant/auth/auth.service.js');
const suffix=randomUUID(),password=randomBytes(24).toString('base64url'),passwordHash=await bcrypt.hash(password,8);
const allowed=['projects.read','tasks.read','documents.read','qa.read','intake.read','intake.manage','quotations.read','finance.read','finance.manage'];
const permissions=await Promise.all(allowed.map(code=>db.permission.upsert({where:{code},update:{},create:{code,module:code.split('.')[0],action:code.split('.')[1]}})));
const companies=[],admins=[],viewers=[],loadActors=[],bdes=[],customers=[],accounts=[],reviewers=[];
async function seedTenant(label,users=5){
 const c=await db.company.create({data:{name:'Acceptance '+label,slug:'acceptance-'+label+'-'+suffix,email:label+'-'+suffix+'@example.invalid',phone:'0000000000',status:'ACTIVE'}});
 companies.push(c.id);
 const adminRole=await db.role.create({data:{companyId:c.id,name:'Test Admin',slug:'company-admin',isSystem:true}});
 const viewerRole=await db.role.create({data:{companyId:c.id,name:'Test Viewer',slug:'viewer',isSystem:false}});
 await db.rolePermission.createMany({data:permissions.filter(p=>['projects.read','tasks.read','documents.read','qa.read'].includes(p.code)).map(p=>({roleId:viewerRole.id,permissionId:p.id}))});
 const createUser=async(i,role)=>{
   const email=label+'-'+i+'-'+suffix+'@example.invalid';
   const u=await db.user.create({data:{companyId:c.id,email,name:'Acceptance '+label+' '+i,passwordHash,status:'ACTIVE'}});
   await db.userRole.create({data:{companyId:c.id,userId:u.id,roleId:role.id}});
   return u;
 };
 const owner=await createUser('owner',adminRole),viewer=await createUser('viewer',viewerRole),reviewer=await createUser('reviewer',adminRole);
 reviewers.push({email:reviewer.email,password});
 const bdeRole=await db.role.create({data:{companyId:c.id,name:'Business Development Executive',slug:'business-development-executive',isSystem:false}});
 await db.rolePermission.createMany({data:permissions.filter(p=>['intake.read','intake.manage'].includes(p.code)).map(p=>({roleId:bdeRole.id,permissionId:p.id}))});
 const bde=await createUser('bde',bdeRole);
 const accountRole=await db.role.create({data:{companyId:c.id,name:'Accounts Finance',slug:'accounts-finance',isSystem:false}});
 await db.rolePermission.createMany({data:permissions.filter(p=>['finance.read','finance.manage','quotations.read'].includes(p.code)).map(p=>({roleId:accountRole.id,permissionId:p.id}))});
 const accountant=await createUser('accountant',accountRole);
 const client=await db.client.create({data:{companyId:c.id,name:'Acceptance client '+label,createdById:owner.id}});
 const customerEmail='customer-'+label+'-'+suffix+'@example.invalid';
 await db.customerAccount.create({data:{companyId:c.id,clientId:client.id,name:'Acceptance client '+label,email:customerEmail,passwordHash,status:'ACTIVE'}});
 const lead=await db.lead.create({data:{companyId:c.id,title:'Acceptance prospect '+label,clientId:client.id,createdById:bde.id,assignedToId:bde.id}});
 const quote=await db.quotation.create({data:{companyId:c.id,clientId:client.id,quotationNo:'QUOTE-'+label+'-'+suffix,title:'Acceptance proposal '+label,status:'SUBMITTED',subtotal:100,tax:0,total:100,preparedById:owner.id,validUntil:new Date(Date.now()+86400000)}});
 const project=await db.project.create({data:{companyId:c.id,clientId:client.id,name:'Acceptance Project '+label,code:'ACCEPT-'+label+'-'+suffix,description:'Synthetic acceptance project',ownerId:owner.id,createdById:owner.id,priority:1,stage:'EXECUTION'}});
 await db.projectMember.create({data:{companyId:c.id,projectId:project.id,userId:viewer.id,access:'VIEW'}});
 const fixtureFile=await db.fileAsset.create({data:{companyId:c.id,uploadedById:owner.id,originalName:'acceptance-shared.txt',storageKey:c.id+'/acceptance-shared-'+suffix,mimeType:'text/plain',kind:'DOCUMENT',sizeBytes:18n}});
 await minioClient.putObject(env.MINIO_BUCKET_DOCS,fixtureFile.storageKey,Buffer.from('synthetic resource'),18,{'Content-Type':'text/plain'});
 const marker='RAG-evidence-'+label+'-'+suffix;
 const task=await db.task.create({data:{companyId:c.id,projectId:project.id,title:'Login regression '+label,description:marker,createdById:owner.id,assignedToId:owner.id,priority:'HIGH'}});
 // Build distinct load identities and tasks; no production user or document is involved.
 for(let i=0;i<users;i++){
   const actor=await createUser('load-'+i,adminRole);
   const writeTask=await db.task.create({data:{companyId:c.id,projectId:project.id,title:'Load fixture '+i,description:'Synthetic disposable task',createdById:actor.id,assignedToId:actor.id,priority:'MEDIUM'}});
   const {accessToken,refreshToken}=await loginTenantUser(actor.email,password);
   loadActors.push({accessToken,refreshToken,accessExpiresAt:new Date(Date.now()+14*60_000).toISOString(),projectId:project.id,taskId:writeTask.id,tenant:label});
 }
 admins.push({email:owner.email,password,projectId:project.id,projectName:project.name,taskId:task.id,marker,userId:owner.id,fileId:fixtureFile.id});
 viewers.push({email:viewer.email,password,projectId:project.id});
 bdes.push({email:bde.email,password,leadId:lead.id,leadTitle:lead.title});
 customers.push({email:customerEmail,password,projectId:project.id,projectName:project.name,quoteId:quote.id});
 accounts.push({email:accountant.email,password,projectId:project.id});
}
await seedTenant('a');await seedTenant('b');
const hook={hookId:randomBytes(24).toString('base64url'),companyId:companies[0],projectId:admins[0].projectId,repositoryId:'424242',secret:randomBytes(32).toString('hex')};
const runnerEnv=await db.projectQaEnvironment.create({data:{companyId:companies[0],projectId:admins[0].projectId,name:'Signed runner staging',kind:'STAGING',createdById:admins[0].userId}});
const qaRunner={hookId:randomBytes(24).toString('base64url'),secret:randomBytes(32).toString('hex'),companyId:companies[0],projectId:admins[0].projectId,environmentId:runnerEnv.id,actorId:admins[0].userId};
const designHook={hookId:randomBytes(24).toString('base64url'),secret:randomBytes(32).toString('hex'),companyId:companies[0],projectId:admins[0].projectId,actorId:admins[0].userId,fileKey:'synthetic_acceptance_design'};
for(const actor of loadActors)actor.deniedProjectId=admins[actor.tenant==='a'?1:0].projectId;
const app=Fastify({logger:false});
await app.register(corsPlugin);await app.register(authPlugin);await registerWsPlugin(app);
await app.register(authRoutes,{prefix:'/api/v1/auth'});
await app.register(tenantNotificationRoutes,{prefix:'/api/v1/tenant/notifications'});
await app.register(chatRoutes,{prefix:'/api/v1/tenant/chat'});
await app.register(designRoutes,{prefix:'/api/v1/tenant'});
await app.register(qaRoutes,{prefix:'/api/v1/tenant'});
await app.register(deliveryRoutes,{prefix:'/api/v1/tenant/workspaces'});
await app.register(workspaceRoutes,{prefix:'/api/v1/tenant/workspaces'});
await app.register(workLogRoutes,{prefix:'/api/v1/tenant/workspaces'});
await app.register(leaveRoutes,{prefix:'/api/v1/tenant/workspaces'});
await app.register(capacityRoutes,{prefix:'/api/v1/tenant/workspaces'});
await app.register(taskRuleRoutes,{prefix:'/api/v1/tenant/workspaces'});
await app.register(clientDeliveryRoutes,{prefix:'/api/v1/tenant/workspaces'});
await app.register(qualityLearningRoutes,{prefix:'/api/v1/tenant/workspaces'});
await app.register(advancedRoutes,{prefix:'/api/v1/tenant/workspaces'});
await app.register(createGitHubActivity({hooks:()=>[hook]}),{prefix:'/api/v1/tenant/workspaces'});
await app.register(createGitHubReceiver({hooks:()=>[hook]}),{prefix:'/api/v1/webhooks/github'});
await app.register(createDesignActivity({hooks:()=>[designHook]}),{prefix:'/api/v1/tenant/workspaces'});
await app.register(createDesignReceiver({hooks:()=>[designHook]}),{prefix:'/api/v1/webhooks/design'});
await app.register(createQaRunnerReceiver({hooks:()=>[qaRunner]}),{prefix:'/api/v1/webhooks/qa-runner'});
await app.register(ragRoutes,{prefix:'/api/v1/tenant/workspaces'});
await app.register(tenantIntakeRoutes,{prefix:'/api/v1/tenant/intake'});
await app.register(tenantClientRoutes,{prefix:'/api/v1/tenant/clients'});
await app.register(customerRoutes,{prefix:'/api/v1/customer'});
await app.register(financeRoutes,{prefix:'/api/v1/tenant/finance'});
app.get('/acceptance-health',async()=>({ok:true}));
await app.listen({host:'127.0.0.1',port:5000});
await writeFile(process.env.ACCEPTANCE_FIXTURE,JSON.stringify({admins,viewers,bdes,customers,accounts,reviewers,hook,qaRunner,designHook}),{mode:0o600});
await writeFile(process.env.ACCEPTANCE_LOAD_FIXTURE,JSON.stringify({schemaVersion:1,baseUrl:'http://127.0.0.1:5000',expiresAt:new Date(Date.now()+12*60_000).toISOString(),accounts:loadActors}),{mode:0o600});
console.log('Acceptance server ready with two synthetic tenants and ten distinct load accounts.');
async function stop(){
 await app.close();redis.disconnect();await db.$disconnect();
 process.exit(0);
}
process.once('SIGTERM',stop);process.once('SIGINT',stop);
// Database is a disposable CI service; no persistent environment cleanup is needed.
