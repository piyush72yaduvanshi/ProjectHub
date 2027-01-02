// Use identical permission gates for both bounded and corpus retrieval paths.
// Exclude archived learning resources even where a particular learner can still
// open one from an existing goal. Never index learner evidence or mentor feedback.
export const canReadLearningLibrary=a=>!!a?.canReadTasks&&a.scope!=='overview';
export const automationReportSelect={id:true,source:true,suite:true,commitSha:true,result:true,passed:true,failed:true,skipped:true,coveredLines:true,totalLines:true,finishedAt:true,environment:{select:{name:true,kind:true}}};
export const learningResourceSelect={id:true,title:true,kind:true,content:true};
export function automationEvidence(r){
 return {type:'automation-report',id:r.id,title:r.suite,text:(r.source==='SIGNED_RUNNER'?'Authenticated runner-supplied':'Operator-recorded')+' automation report for '+r.environment.name+' ('+r.environment.kind+'), commit '+r.commitSha+'. Result '+r.result+'; passed '+r.passed+', failed '+r.failed+', skipped '+r.skipped+'; line coverage '+(r.totalLines==null?'not reported':r.coveredLines+' of '+r.totalLines+' ('+(r.coveredLines/r.totalLines*100).toFixed(1)+'%)')+'; completed '+new Date(r.finishedAt).toISOString()+'. This summary is not independently verified or a release approval.'};
}
export function learningEvidence(r){return {type:'learning-resource',id:r.id,title:r.title,text:'Published project '+r.kind.toLowerCase()+': '+r.content}}
