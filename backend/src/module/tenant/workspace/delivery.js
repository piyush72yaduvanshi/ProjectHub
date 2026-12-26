// Delivery graph and release gates. All write callers run inside serializable transactions.
import {assertQaReady} from '../qa/qa.routes.js';
export const problem=(statusCode,message)=>Object.assign(new Error(message),{statusCode});
export function wouldCycle(edges, dependentId, prerequisiteId){
 if(dependentId===prerequisiteId)return true;
 const adjacency=new Map();
 for(const e of edges){if(!adjacency.has(e.dependentId))adjacency.set(e.dependentId,[]);adjacency.get(e.dependentId).push(e.prerequisiteId)}
 const stack=[prerequisiteId],visited=new Set();
 while(stack.length){const node=stack.pop();if(node===dependentId)return true;if(visited.has(node))continue;visited.add(node);for(const next of adjacency.get(node)||[])stack.push(next)}
 return false;
}
export const started=['IN_PROGRESS','IN_REVIEW','COMPLETED'];
export async function assertTaskDependencyTransition(db,scope,taskId,from,to){
 if(!to||from===to)return;
 if(started.includes(to)&&await db.deliveryDependency.findFirst({where:{...scope,dependentId:taskId,prerequisite:{OR:[{status:{not:'COMPLETED'}},{deletedAt:{not:null}}]}},select:{prerequisiteId:true}}))throw problem(409,'Complete prerequisite work before moving this task forward');
 if(from==='COMPLETED'&&await db.deliveryDependency.findFirst({where:{...scope,prerequisiteId:taskId,dependent:{deletedAt:null,status:{in:started}}},select:{dependentId:true}}))throw problem(409,'Return dependent work to backlog before reopening this prerequisite');
}
export async function assertReleaseReady(db,scope,release){
 if(!release.qaRunId)throw problem(409,'Select a QA run for this release');
 const items=await db.deliveryReleaseTask.findMany({where:{...scope,releaseId:release.id},take:101,select:{taskId:true,task:{select:{status:true,deletedAt:true}}}});
 if(!items.length||items.length>100||items.some(i=>i.task.deletedAt||i.task.status!=='COMPLETED'))throw problem(409,'All release work items must be completed');
 const ids=items.map(i=>i.taskId);
 if(await db.deliveryDependency.findFirst({where:{...scope,dependentId:{in:ids},prerequisite:{OR:[{status:{not:'COMPLETED'}},{deletedAt:{not:null}}]}},select:{prerequisiteId:true}}))throw problem(409,'Release has unfinished prerequisite work');
 const reviews=await db.deliveryReview.findMany({where:{...scope,taskId:{in:ids}},take:501,select:{taskId:true,status:true,kind:true,designVersion:{select:{status:true,companyId:true,design:{select:{projectId:true,companyId:true}}}}}});
 if(reviews.length>500||reviews.some(r=>r.status!=='APPROVED'||(r.kind==='DESIGN'&&(!r.designVersion||r.designVersion.status!=='APPROVED'||r.designVersion.companyId!==scope.companyId||r.designVersion.design.companyId!==scope.companyId||r.designVersion.design.projectId!==scope.projectId)))||ids.some(id=>!reviews.some(r=>r.taskId===id)))throw problem(409,'Every release work item needs approved review evidence; resolve all pending reviews');
 await assertQaReady(db,scope,release.qaRunId);
 const signoff=await db.qASignoff.findFirst({where:{...scope,testRunId:release.qaRunId},orderBy:[{createdAt:'desc'},{id:'desc'}],select:{status:true,signedAt:true}});
 if(signoff?.status!=='APPROVED'||!signoff.signedAt)throw problem(409,'QA signoff for the selected run is required');
}
