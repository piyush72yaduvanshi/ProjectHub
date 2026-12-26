import { prisma } from '../../../config/prisma.js';
import { errorResponse } from '../../../utils/response.js';
import { getWorkspaceAccess } from './access.js';

// Keep legacy routes on the same project ACL as board, QA and RAG.
export function scopedProject(permission, {param='projectId',full=true,write=false,ownerOnly=false,allowClosed=false}={}){
 return async (req,reply)=>{
  const access=await getWorkspaceAccess(prisma,req.user,req.params[param]);
  if(!access||!access.can(permission))return reply.code(404).send(errorResponse('NOT_FOUND','Project not found'));
  if((full&&access.scope!=='project')||(write&&(!access.editable||(!allowClosed&&!access.writable)))||(ownerOnly&&!access.admin&&!access.owner))
   return reply.code(403).send(errorResponse('FORBIDDEN','Project access does not permit this operation'));
  req.projectAccess=access;
 };
}
