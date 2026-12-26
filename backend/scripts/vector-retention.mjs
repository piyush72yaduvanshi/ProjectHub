import {pathToFileURL} from 'node:url';
import {PrismaClient} from '@prisma/client';
export async function purgeExpired(db,{maxBatches=20,batchSize=1000}={}){
 if(!Number.isInteger(maxBatches)||maxBatches<1||maxBatches>20||!Number.isInteger(batchSize)||batchSize<1||batchSize>1000)throw Error('Invalid retention bounds');
 let deleted=0;
 for(let i=0;i<maxBatches;i++){
  const rows=await db.$queryRaw`SELECT projecthub_vector.purge_expired_embeddings(${batchSize}::integer) AS removed`;
  const n=rows[0]?.removed;
  if(!Number.isInteger(n)||n<0||n>batchSize)throw Error('Invalid retention result');
  deleted+=n;
  if(n<batchSize)return {deleted,budgetExhausted:false};
 }
 return {deleted,budgetExhausted:true};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 if(process.env.PROJECTHUB_VECTOR_RETENTION_ACK!=='APPROVED_RETENTION_JOB'||!process.env.VECTOR_RETENTION_DATABASE_URL){console.error('Explicit dedicated retention database configuration required');process.exitCode=1}
 else{
  const db=new PrismaClient({datasourceUrl:process.env.VECTOR_RETENTION_DATABASE_URL});
  try{const result=await purgeExpired(db);console.log(JSON.stringify({job:'vector-retention',...result}));if(result.budgetExhausted)process.exitCode=2}
  catch{console.error('Vector retention failed');process.exitCode=1}finally{await db.$disconnect()}
 }
}
