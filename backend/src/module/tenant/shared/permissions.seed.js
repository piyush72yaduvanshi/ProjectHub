/**
 * Idempotent Phase 4 Permission Seeder
 * Ensures all granular tenant permissions exist in the `permissions` table.
 */

import { prisma } from '../../../config/prisma.js';

export const PHASE4_PERMISSIONS = [
  ['projects.read', 'projects', 'read', 'View projects and dashboards'],
  ['projects.create', 'projects', 'create', 'Create new projects'],
  ['projects.update', 'projects', 'update', 'Edit project details and members'],
  ['projects.archive', 'projects', 'archive', 'Archive and restore projects'],
  ['projects.transition', 'projects', 'transition', 'Transition project lifecycle stages'],
  ['projects.publish', 'projects', 'publish', 'Publish verified projects'],
  ['intake.read', 'intake', 'read', 'View intake requests and clients'],
  ['intake.manage', 'intake', 'manage', 'Create, review, and convert intake requests'],
  ['quotations.read', 'quotations', 'read', 'View quotations'],
  ['quotations.manage', 'quotations', 'manage', 'Create, edit, and submit quotations'],
  ['quotations.approve', 'quotations', 'approve', 'Approve or reject quotations'],
  ['study.manage', 'study', 'manage', 'Edit project study and requirement analysis'],
  ['study.approve', 'study', 'approve', 'Approve project study'],
  ['documents.read', 'documents', 'read', 'View project documents'],
  ['documents.manage', 'documents', 'manage', 'Create and version project documents'],
  ['documents.approve', 'documents', 'approve', 'Verify and approve document versions'],
  ['designs.read', 'designs', 'read', 'View project designs'],
  ['designs.manage', 'designs', 'manage', 'Create and upload design versions'],
  ['designs.approve', 'designs', 'approve', 'Approve or reject designs'],
  ['verification.review', 'verification', 'review', 'Perform verification reviews and approvals'],
  ['tasks.read', 'tasks', 'read', 'View execution tasks and milestones'],
  ['integrations.github.read','integrations','read','View authorized project GitHub activity'],
  ['capacity.manage','capacity','manage','View and manage explicit sprint capacity plans'],
  ['customers.share','customers','share','Explicitly publish and revoke customer-facing resources and meetings'],
  ['learning.review','learning','review','Assign learning goals and conduct independent mentor reviews'],
  ['worklogs.approve','worklogs','approve','Review and approve team work logs'],
  ['tasks.manage', 'tasks', 'manage', 'Create, assign, and update tasks'],
  ['qa.read', 'qa', 'read', 'View QA test cases, runs, and defects'],
  ['qa.manage', 'qa', 'manage', 'Manage QA test cases, runs, and defects'],
  ['qa.signoff', 'qa', 'signoff', 'Sign off QA stage for delivery'],
  ['delivery.manage', 'delivery', 'manage', 'Manage final project delivery and closure'],
  ['files.read', 'files', 'read', 'View and download project files'],
  ['files.upload', 'files', 'upload', 'Upload project files'],
  ['files.delete', 'files', 'delete', 'Delete project files'],
  ['chat.read', 'chat', 'read', 'View conversations and messages'],
  ['chat.send', 'chat', 'send', 'Create conversations and send messages'],
  ['support.read', 'support', 'read', 'View support tickets'],
  ['support.manage', 'support', 'manage', 'Create, assign, and resolve support tickets'],
  ['calendar.read', 'calendar', 'read', 'View calendar events'],
  ['calendar.manage', 'calendar', 'manage', 'Create and update calendar events'],
  ['finance.read','finance','read','View project invoice, receipt and expense ledger'],
  ['finance.manage','finance','manage','Record project invoices, receipts and expenses'],
  ['customers.manage', 'customers', 'manage', 'Invite and manage customer portal accounts'],
  ['apikeys.manage', 'apikeys', 'manage', 'Create, rotate, and revoke API keys'],
  ['webhooks.manage', 'webhooks', 'manage', 'Manage outgoing webhooks'],
  ['automation.manage', 'automation', 'manage', 'Manage workflow automation rules'],
];

export async function ensurePhase4Permissions() {
  for (const [code, module, action, description] of PHASE4_PERMISSIONS) {
    await prisma.permission.upsert({
      where: { code },
      update: {},
      create: { code, module, action, description },
    });
  }
}
