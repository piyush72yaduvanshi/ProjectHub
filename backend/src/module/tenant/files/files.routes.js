/**
 * Tenant File & Attachment Management Routes (/api/v1/tenant/files/*)
 * Integrates with MinIO, validates MIME/size/path-traversal, enforces MAX_STORAGE_BYTES limit.
 */

import crypto from 'crypto';
import { loadPortalPolicy, portalProjectWhere, portalTaskWhere } from '../workspace/portal.js';
import { getWorkspaceAccess, isUuid } from '../workspace/access.js';
import path from 'path';
import { prisma } from '../../../config/prisma.js';
import { env } from '../../../config/env.js';
import { minioClient } from '../../../config/minio.js';
import { successResponse, errorResponse } from '../../../utils/response.js';
import { checkCompanyLimit } from '../../billing/subscriptionLimits.js';
import { createTenantAuditLog, requireTenantPermission } from '../shared/tenant.helpers.js';

const ALLOWED_MIME_TYPES = new Set([
  'application/pdf',
  'text/plain',
  'text/markdown',
  'text/csv',
  'application/json',
  'image/png',
  'image/jpeg',
  'image/webp',
  'application/zip',
]);

const MAX_FILE_BYTES = 10 * 1024 * 1024; // 10 MB

function handleErr(err, req, reply, fallback) {
  req.log.error({ err }, fallback);
  const status = err.statusCode || (['P2025','P2002','P2034'].includes(err.code)?409:500);
  return reply
    .code(status)
    .send(errorResponse(status===500?'INTERNAL_SERVER_ERROR':status===409?'CONFLICT':err.code||'REQUEST_FAILED', status===500?fallback:status===409&&!err.statusCode?'Record changed; refresh and retry':err.message||fallback));
}

// Files are private by default; sharing is authorized via actual relational attachments,
 // never through caller-controlled JSON metadata or guessed object keys.
export function fileReadWhere(policy,{deleteOnly=false}={}){
 if(!policy?.has(deleteOnly?'files.delete':'files.read'))return null;
 const base={companyId:policy.companyId,deletedAt:null};
 if(policy.admin)return base;
 const own={uploadedById:policy.userId};
 if(deleteOnly)return {...base,...own};
 const design=portalProjectWhere(policy,'designs.read',{fullOnly:true});
 const task=portalTaskWhere(policy);
 return {...base,OR:[own,...(design?[{designVersions:{some:{companyId:policy.companyId,design:{companyId:policy.companyId,project:design}}}}]:[]),...(task?[{taskAttachments:{some:{companyId:policy.companyId,task}}}]:[])]};
}
const safeFile=({storageKey,checksum,metadata,...f})=>({...f,sizeBytes:Number(f.sizeBytes)});
export default async function tenantFileRoutes(fastify) {
  // List company files
  fastify.get(
    '/',
    { preHandler: [fastify.authenticate, requireTenantPermission('files.read')] },
    async (req, reply) => {
      try {
        const where=fileReadWhere(await loadPortalPolicy(prisma,req.user));
        if(!where)return reply.code(403).send(errorResponse('FORBIDDEN','File access required'));
        const files = await prisma.fileAsset.findMany({
          where,
          orderBy: { createdAt: 'desc' },
          take: 100,
          include: { uploadedBy: { select: { id: true, name: true, email: true } } },
        });
        return reply.code(200).send(
          successResponse(
            {
              files: files.map(safeFile),
            },
            'Files retrieved'
          )
        );
      } catch (err) {
        return handleErr(err, req, reply, 'Failed to list files');
      }
    }
  );

  // Upload file (base64 JSON payload -> MinIO + FileAsset + FileVersion)
  fastify.post(
    '/upload',
    { preHandler: [fastify.authenticate, requireTenantPermission('files.upload')] },
    async (req, reply) => {
      try {
        const companyId = req.user.companyId;
        const { fileName, mimeType = 'application/octet-stream', contentBase64, kind = 'DOCUMENT', projectId = null } =
          req.body || {};

        if(projectId){
          const a=await getWorkspaceAccess(prisma,req.user,projectId);
          if(!a?.editable||!a.writable||!a.can('files.upload'))return reply.code(404).send(errorResponse('NOT_FOUND','Project not found'));
        }
        if (!fileName || !contentBase64) {
          return reply
            .code(400)
            .send(errorResponse('VALIDATION_ERROR', 'fileName and contentBase64 are required'));
        }

        if (!ALLOWED_MIME_TYPES.has(mimeType)) {
          return reply
            .code(400)
            .send(errorResponse('UNSUPPORTED_FILE_TYPE', `MIME type ${mimeType} is not allowed`));
        }

        const safeName = path.basename(String(fileName)).replace(/[^a-zA-Z0-9._-]/g, '_');
        const buffer = Buffer.from(String(contentBase64), 'base64');
        if (buffer.length === 0 || buffer.length > MAX_FILE_BYTES) {
          return reply
            .code(400)
            .send(errorResponse('INVALID_FILE_SIZE', 'File size must be between 1 byte and 10MB'));
        }

        const storageLimit = await checkCompanyLimit(companyId, 'MAX_STORAGE_BYTES', buffer.length);
        if (!storageLimit.allowed) {
          return reply
            .code(403)
            .send(errorResponse('PLAN_LIMIT_EXCEEDED', 'Storage quota exceeded for your current plan'));
        }

        const checksum = crypto.createHash('sha256').update(buffer).digest('hex');
        const storageKey = `${companyId}/${Date.now()}-${crypto.randomBytes(6).toString('hex')}-${safeName}`;

        await minioClient.putObject(env.MINIO_BUCKET_DOCS, storageKey, buffer, buffer.length, {
          'Content-Type': mimeType,
        });

        let asset;
        try { asset = await prisma.fileAsset.create({
          data: {
            companyId,
            uploadedById: req.user.id,
            originalName: safeName,
            storageKey,
            mimeType,
            kind,
            sizeBytes: BigInt(buffer.length),
            checksum,
            metadata: projectId ? { projectId } : undefined,
            versions: {
              create: {
                companyId,
                versionNumber: 1,
                storageKey,
                fileSize: BigInt(buffer.length),
                checksum,
                uploadedById: req.user.id,
              },
            },
          },
        });

        } catch(error){await minioClient.removeObject(env.MINIO_BUCKET_DOCS,storageKey).catch(()=>{});throw error;}
        await createTenantAuditLog({
          companyId,
          actorUserId: req.user.id,
          action: 'FILE_UPLOADED',
          entityType: 'FileAsset',
          entityId: asset.id,
          newValues: { originalName: safeName, sizeBytes: buffer.length },
        });

        return reply.code(201).send(
          successResponse(
            { file: safeFile(asset) },
            'File uploaded successfully'
          )
        );
      } catch (err) {
        return handleErr(err, req, reply, 'Failed to upload file');
      }
    }
  );

  // Authorized download from MinIO (strictly scoped to req.user.companyId)
  fastify.get(
    '/:fileId/download',
    { preHandler: [fastify.authenticate, requireTenantPermission('files.read')] },
    async (req, reply) => {
      try {
        const where=fileReadWhere(await loadPortalPolicy(prisma,req.user));
        if(!where||!isUuid(req.params.fileId))return reply.code(404).send(errorResponse('NOT_FOUND','File not found'));
        const asset = await prisma.fileAsset.findFirst({where:{...where,id:req.params.fileId}});
        if (!asset) {
          return reply.code(404).send(errorResponse('NOT_FOUND', 'File not found'));
        }

        const stream = await minioClient.getObject(env.MINIO_BUCKET_DOCS, asset.storageKey);
        return reply
          .header('Cache-Control','private, no-store')
          .header('X-Content-Type-Options','nosniff')
          .header('Content-Type', asset.mimeType)
          .header('Content-Disposition', `attachment; filename="${asset.originalName.replace(/[^a-zA-Z0-9._-]/g,"_")}"`)
          .code(200)
          .send(stream);
      } catch (err) {
        return handleErr(err, req, reply, 'Failed to download file');
      }
    }
  );

  // Soft delete file
  fastify.delete(
    '/:fileId',
    { preHandler: [fastify.authenticate, requireTenantPermission('files.delete')] },
    async (req, reply) => {
      try {
        const where=fileReadWhere(await loadPortalPolicy(prisma,req.user),{deleteOnly:true});
        if(!where||!isUuid(req.params.fileId))return reply.code(404).send(errorResponse('NOT_FOUND','File not found'));
        const asset = await prisma.fileAsset.findFirst({where:{...where,id:req.params.fileId}});
        if (!asset) return reply.code(404).send(errorResponse('NOT_FOUND', 'File not found'));

        await prisma.fileAsset.update({
          where: { id: asset.id,companyId:req.user.companyId,deletedAt:null },
          data: { deletedAt: new Date() },
        });

        await createTenantAuditLog({companyId:req.user.companyId,actorUserId:req.user.id,action:'FILE_DELETED',entityType:'FileAsset',entityId:asset.id});
        return reply.code(200).send(successResponse({ deleted: true }, 'File deleted'));
      } catch (err) {
        return handleErr(err, req, reply, 'Failed to delete file');
      }
    }
  );
}
