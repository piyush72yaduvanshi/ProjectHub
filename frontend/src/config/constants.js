// 12 Roles matching Backend Prisma Schema
export const ROLES = {
  OWNER: 'OWNER',
  MANAGER: 'MANAGER',
  TEAM_LEAD: 'TEAM_LEAD',
  BDE: 'BDE',
  ACCOUNTS: 'ACCOUNTS',
  DEV_HEAD: 'DEV_HEAD',
  FRONTEND_DEV: 'FRONTEND_DEV',
  BACKEND_DEV: 'BACKEND_DEV',
  DESIGNER: 'DESIGNER',
  QA: 'QA',
  JUNIOR_DEV: 'JUNIOR_DEV',
  CUSTOMER: 'CUSTOMER',
};

// 10 Project Stages matching Backend Lifecycle
export const STAGES = {
  INTAKE: 'INTAKE',
  QUOTATION: 'QUOTATION',
  TECH_STUDY: 'TECH_STUDY',
  DOCS: 'DOCS',
  DESIGN: 'DESIGN',
  VERIFICATION: 'VERIFICATION',
  PUBLISH_LOCKED: 'PUBLISH_LOCKED',
  EXECUTION: 'EXECUTION',
  QA: 'QA',
  DELIVERED: 'DELIVERED',
};

// Display Metadata for 10 Lifecycle Stages
export const STAGE_CONFIG = {
  INTAKE: { label: 'Lead Intake', step: 1, color: 'bg-blue-500/10 text-blue-400 border-blue-500/20' },
  QUOTATION: { label: 'Quotation', step: 2, color: 'bg-amber-500/10 text-amber-400 border-amber-500/20' },
  TECH_STUDY: { label: 'Tech Study', step: 3, color: 'bg-purple-500/10 text-purple-400 border-purple-500/20' },
  DOCS: { label: 'Documentation', step: 4, color: 'bg-cyan-500/10 text-cyan-400 border-cyan-500/20' },
  DESIGN: { label: 'Design System', step: 5, color: 'bg-pink-500/10 text-pink-400 border-pink-500/20' },
  VERIFICATION: { label: 'Verification', step: 6, color: 'bg-indigo-500/10 text-indigo-400 border-indigo-500/20' },
  PUBLISH_LOCKED: { label: 'Published (Locked)', step: 7, color: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20' },
  EXECUTION: { label: 'Execution', step: 8, color: 'bg-orange-500/10 text-orange-400 border-orange-500/20' },
  QA: { label: 'QA Testing', step: 9, color: 'bg-rose-500/10 text-rose-400 border-rose-500/20' },
  DELIVERED: { label: 'Delivered', step: 10, color: 'bg-green-500/10 text-green-400 border-green-500/20' },
};
