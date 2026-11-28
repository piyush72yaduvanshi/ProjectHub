import { z } from 'zod';

/**
 * Admin login validation schema
 */
export const adminLoginSchema = z.object({
  email: z
    .string({ required_error: 'Email is required' })
    .email('Invalid email format'),
  password: z
    .string({ required_error: 'Password is required' })
    .min(8, 'Password must be at least 8 characters'),
});

/**
 * Refresh token validation schema
 */
export const refreshTokenSchema = z.object({
  refreshToken: z
    .string({ required_error: 'Refresh token is required' }),
});

/**
 * Helper to treat empty/whitespace-only strings as undefined for optional fields
 */
const emptyToUndefined = (val) => {
  if (typeof val === 'string' && val.trim() === '') {
    return undefined;
  }
  return typeof val === 'string' ? val.trim() : val;
};

/**
 * Create company validation schema
 */
export const createCompanySchema = z.object({
  name: z
    .string({ required_error: 'Company name is required' })
    .trim()
    .min(2, 'Company name must be at least 2 characters')
    .max(100, 'Company name must not exceed 100 characters'),
  legalName: z.preprocess(
    emptyToUndefined,
    z
      .string()
      .min(2, 'Legal name must be at least 2 characters')
      .max(200, 'Legal name must not exceed 200 characters')
      .optional()
  ),
  email: z
    .string({ required_error: 'Email is required' })
    .trim()
    .toLowerCase()
    .email('Invalid email format'),
  phone: z
    .string({ required_error: 'Phone is required' })
    .trim()
    .min(10, 'Phone number must be at least 10 characters')
    .max(20, 'Phone number must not exceed 20 characters')
    .regex(/^[+]?[\d\s\-()]{10,20}$/, 'Invalid phone number format'),
  website: z.preprocess(
    emptyToUndefined,
    z
      .string()
      .url('Invalid website URL')
      .optional()
  ),
  address: z.preprocess(emptyToUndefined, z.string().max(500, 'Address must not exceed 500 characters').optional()),
  city: z.preprocess(emptyToUndefined, z.string().max(100, 'City must not exceed 100 characters').optional()),
  state: z.preprocess(emptyToUndefined, z.string().max(100, 'State must not exceed 100 characters').optional()),
  country: z.preprocess(emptyToUndefined, z.string().max(100, 'Country must not exceed 100 characters').optional()),
  pincode: z.preprocess(emptyToUndefined, z.string().max(20, 'Pincode must not exceed 20 characters').optional()),
  timezone: z.preprocess(emptyToUndefined, z.string().max(100).optional()).default('Asia/Kolkata'),
  currency: z.preprocess(emptyToUndefined, z.string().min(3).max(10).optional()).default('INR'),
});

/**
 * Helper to treat empty/whitespace-only strings as null for nullable optional fields on update
 */
const emptyToNull = (val) => {
  if (val === undefined) return undefined;
  if (val === null) return null;
  if (typeof val === 'string' && val.trim() === '') {
    return null;
  }
  return typeof val === 'string' ? val.trim() : val;
};

/**
 * Update company validation schema (partial fields)
 */
export const updateCompanySchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, 'Company name must be at least 2 characters')
    .max(100, 'Company name must not exceed 100 characters')
    .optional(),
  legalName: z.preprocess(
    emptyToNull,
    z
      .string()
      .min(2, 'Legal name must be at least 2 characters')
      .max(200, 'Legal name must not exceed 200 characters')
      .nullable()
      .optional()
  ),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .email('Invalid email format')
    .optional(),
  phone: z
    .string()
    .trim()
    .min(10, 'Phone number must be at least 10 characters')
    .max(20, 'Phone number must not exceed 20 characters')
    .regex(/^[+]?[\d\s\-()]{10,20}$/, 'Invalid phone number format')
    .optional(),
  website: z.preprocess(
    emptyToNull,
    z
      .string()
      .url('Invalid website URL')
      .nullable()
      .optional()
  ),
  address: z.preprocess(emptyToNull, z.string().max(500, 'Address must not exceed 500 characters').nullable().optional()),
  city: z.preprocess(emptyToNull, z.string().max(100, 'City must not exceed 100 characters').nullable().optional()),
  state: z.preprocess(emptyToNull, z.string().max(100, 'State must not exceed 100 characters').nullable().optional()),
  country: z.preprocess(emptyToNull, z.string().max(100, 'Country must not exceed 100 characters').nullable().optional()),
  pincode: z.preprocess(emptyToNull, z.string().max(20, 'Pincode must not exceed 20 characters').nullable().optional()),
  timezone: z.string().trim().min(1, 'Timezone cannot be empty').max(100).optional(),
  currency: z.string().trim().min(3, 'Currency must be at least 3 characters').max(10).optional(),
});

/**
 * Change company status validation schema
 */
export const changeCompanyStatusSchema = z.object({
  status: z.enum(['PENDING', 'ACTIVE', 'SUSPENDED', 'TRIAL', 'ARCHIVED', 'CANCELLED'], {
    required_error: 'Status is required',
    invalid_type_error: 'Invalid status value',
  }),
  reason: z.preprocess(
    emptyToUndefined,
    z.string().max(500, 'Reason must not exceed 500 characters').optional()
  ),
});

/**
 * Archive / Restore company validation schema
 */
export const companyLifecycleReasonSchema = z.object({
  reason: z.preprocess(
    emptyToUndefined,
    z.string().max(500, 'Reason must not exceed 500 characters').optional()
  ),
});

/**
 * Change company user account status validation schema
 */
export const changeCompanyUserStatusSchema = z.object({
  status: z.enum(['INVITED', 'ACTIVE', 'SUSPENDED', 'INACTIVE', 'DELETED'], {
    required_error: 'Status is required',
    invalid_type_error: 'Invalid user status value',
  }),
  reason: z.preprocess(
    emptyToUndefined,
    z.string().max(500, 'Reason must not exceed 500 characters').optional()
  ),
});

/**
 * Assign / update company user roles validation schema
 */
export const assignCompanyUserRolesSchema = z.object({
  roleIds: z
    .array(z.string().uuid('Invalid role ID format'), {
      required_error: 'roleIds is required',
    })
    .min(1, 'At least one role must be selected'),
  reason: z.preprocess(
    emptyToUndefined,
    z.string().max(500, 'Reason must not exceed 500 characters').optional()
  ),
});

/**
 * Pagination validation schema
 */
export const paginationSchema = z.object({
  page: z
    .string()
    .optional()
    .transform((val) => (val ? parseInt(val, 10) : 1))
    .pipe(z.number().int().min(1)),
  limit: z
    .string()
    .optional()
    .transform((val) => (val ? parseInt(val, 10) : 10))
    .pipe(z.number().int().min(1).max(100)),
});

/**
 * Platform Admin Role enum
 */
const PlatformAdminRole = z.enum(['SUPER_ADMIN', 'SUPPORT_ADMIN', 'BILLING_ADMIN', 'OPERATIONS_ADMIN']);

/**
 * Create admin validation schema
 */
export const createAdminSchema = z.object({
  name: z
    .string({ required_error: 'Name is required' })
    .min(2, 'Name must be at least 2 characters')
    .max(100, 'Name must not exceed 100 characters'),
  email: z
    .string({ required_error: 'Email is required' })
    .email('Invalid email format'),
  password: z
    .string({ required_error: 'Password is required' })
    .min(8, 'Password must be at least 8 characters'),
  role: PlatformAdminRole,
});

/**
 * Update admin validation schema
 */
export const updateAdminSchema = z.object({
  name: z
    .string()
    .min(2, 'Name must be at least 2 characters')
    .max(100, 'Name must not exceed 100 characters')
    .optional(),
  email: z
    .string()
    .email('Invalid email format')
    .optional(),
});

/**
 * Update admin status validation schema
 */
export const updateAdminStatusSchema = z.object({
  isActive: z.boolean({ required_error: 'isActive is required' }),
});

/**
 * Update admin role validation schema
 */
export const updateAdminRoleSchema = z.object({
  role: PlatformAdminRole,
});

/**
 * Change admin password validation schema
 */
export const changeAdminPasswordSchema = z.object({
  oldPassword: z
    .string({ required_error: 'Old password is required' })
    .min(1, 'Old password is required'),
  newPassword: z
    .string({ required_error: 'New password is required' })
    .min(8, 'New password must be at least 8 characters'),
  confirmPassword: z
    .string({ required_error: 'Confirm password is required' }),
}).refine((data) => data.newPassword === data.confirmPassword, {
  message: 'Passwords do not match',
  path: ['confirmPassword'],
});

/**
 * List admins query validation schema
 */
export const listAdminsQuerySchema = z.object({
  page: z
    .string()
    .optional()
    .transform((val) => (val ? parseInt(val, 10) : 1))
    .pipe(z.number().int().min(1)),
  limit: z
    .string()
    .optional()
    .transform((val) => (val ? parseInt(val, 10) : 10))
    .pipe(z.number().int().min(1).max(100)),
  role: PlatformAdminRole.optional(),
  search: z.string().optional(),
  status: z
    .string()
    .optional()
    .transform((val) => {
      if (val === 'true') return true;
      if (val === 'false') return false;
      return undefined;
    })
    .pipe(z.boolean().optional()),
  sortBy: z
    .enum(['createdAt', 'name', 'email', 'role'])
    .optional()
    .default('createdAt'),
  sortOrder: z
    .enum(['asc', 'desc'])
    .optional()
    .default('desc'),
});

/**
 * UUID validation schema
 */
export const uuidSchema = z.string().uuid('Invalid UUID format');

/**
 * List users query validation schema (BLOCKER-2 fix)
 */
export const listUsersQuerySchema = z.object({
  companyId: z
    .string({ required_error: 'companyId is required' })
    .uuid('Invalid companyId format'),
  page: z
    .string()
    .optional()
    .transform((val) => (val ? parseInt(val, 10) : 1))
    .pipe(z.number().int().min(1).max(10000)),
  limit: z
    .string()
    .optional()
    .transform((val) => (val ? parseInt(val, 10) : 10))
    .pipe(z.number().int().min(1).max(100)),
  search: z.string().optional(),
  status: z
    .enum(['INVITED', 'ACTIVE', 'SUSPENDED', 'INACTIVE', 'DELETED'])
    .optional(),
  role: z.string().optional(),
  sortBy: z
    .enum(['createdAt', 'name', 'email', 'status', 'lastLoginAt'])
    .optional()
    .default('createdAt'),
  sortOrder: z
    .enum(['asc', 'desc'])
    .optional()
    .default('desc'),
});

/**
 * Update user status validation schema (BLOCKER-2 fix)
 */
export const updateUserStatusSchema = z.object({
  status: z.enum(['INVITED', 'ACTIVE', 'SUSPENDED', 'INACTIVE', 'DELETED'], {
    required_error: 'status is required',
    invalid_type_error: 'Invalid status value',
  }),
  companyId: z
    .string({ required_error: 'companyId is required' })
    .uuid('Invalid companyId format'),
});

/**
 * Get user activity query validation schema (BLOCKER-2 fix)
 */
export const getUserActivityQuerySchema = z.object({
  companyId: z
    .string({ required_error: 'companyId is required' })
    .uuid('Invalid companyId format'),
  page: z
    .string()
    .optional()
    .transform((val) => (val ? parseInt(val, 10) : 1))
    .pipe(z.number().int().min(1).max(10000)),
  limit: z
    .string()
    .optional()
    .transform((val) => (val ? parseInt(val, 10) : 10))
    .pipe(z.number().int().min(1).max(100)),
  actionType: z.string().optional(),
});

/**
 * Create plan validation schema
 */
export const createPlanSchema = z.object({
  name: z
    .string({ required_error: 'Plan name is required' })
    .min(2, 'Plan name must be at least 2 characters')
    .max(100, 'Plan name must not exceed 100 characters'),
  code: z
    .string({ required_error: 'Plan code is required' })
    .min(2, 'Plan code must be at least 2 characters')
    .max(50, 'Plan code must not exceed 50 characters')
    .transform((val) => val.toUpperCase()),
  description: z.string().max(500, 'Description must not exceed 500 characters').optional(),
  priceMonthly: z
    .number({ required_error: 'Monthly price is required' })
    .min(0, 'Price must be non-negative'),
  priceYearly: z
    .number({ required_error: 'Yearly price is required' })
    .min(0, 'Price must be non-negative'),
  currency: z.string().default('INR'),
  trialDays: z.number().int().min(0, 'Trial days must be non-negative').default(0),
  isPublic: z.boolean().default(true),
});

/**
 * Update plan validation schema
 */
export const updatePlanSchema = z.object({
  name: z
    .string()
    .min(2, 'Plan name must be at least 2 characters')
    .max(100, 'Plan name must not exceed 100 characters')
    .optional(),
  code: z
    .string()
    .min(2, 'Plan code must be at least 2 characters')
    .max(50, 'Plan code must not exceed 50 characters')
    .transform((val) => val.toUpperCase())
    .optional(),
  description: z.string().max(500, 'Description must not exceed 500 characters').optional(),
  priceMonthly: z.number().min(0, 'Price must be non-negative').optional(),
  priceYearly: z.number().min(0, 'Price must be non-negative').optional(),
  currency: z.string().optional(),
  trialDays: z.number().int().min(0, 'Trial days must be non-negative').optional(),
  isPublic: z.boolean().optional(),
});

/**
 * Change plan status validation schema
 */
export const changePlanStatusSchema = z.object({
  status: z.enum(['DRAFT', 'ACTIVE', 'ARCHIVED'], {
    required_error: 'Status is required',
    invalid_type_error: 'Invalid status value',
  }),
});

/**
 * List plans query validation schema
 */
export const listPlansQuerySchema = z.object({
  page: z
    .string()
    .optional()
    .transform((val) => (val ? parseInt(val, 10) : 1))
    .pipe(z.number().int().min(1)),
  limit: z
    .string()
    .optional()
    .transform((val) => (val ? parseInt(val, 10) : 10))
    .pipe(z.number().int().min(1).max(100)),
  search: z.string().optional(),
  status: z.enum(['DRAFT', 'ACTIVE', 'ARCHIVED']).optional(),
  sortBy: z
    .enum(['createdAt', 'name', 'status', 'priceMonthly'])
    .optional()
    .default('createdAt'),
  sortOrder: z
    .enum(['asc', 'desc'])
    .optional()
    .default('desc'),
});

/**
 * Add plan feature validation schema
 */
export const addPlanFeatureSchema = z.object({
  featureId: z
    .string({ required_error: 'Feature ID is required' })
    .uuid('Invalid feature ID format'),
  value: z.record(z.any()).default({}),
});

/**
 * Create plan limit validation schema
 */
export const createPlanLimitSchema = z.object({
  code: z
    .string({ required_error: 'Limit code is required' })
    .min(2, 'Limit code must be at least 2 characters')
    .max(50, 'Limit code must not exceed 50 characters'),
  name: z
    .string({ required_error: 'Limit name is required' })
    .min(2, 'Limit name must be at least 2 characters')
    .max(100, 'Limit name must not exceed 100 characters'),
  type: z.enum(['COUNT', 'STORAGE_BYTES', 'TOKENS', 'CREDITS', 'REQUESTS'], {
    required_error: 'Limit type is required',
    invalid_type_error: 'Invalid limit type',
  }),
  limitValue: z
    .string({ required_error: 'Limit value is required' })
    .refine((val) => !isNaN(BigInt(val)), 'Limit value must be a valid number')
    .transform((val) => BigInt(val))
    .refine((val) => val > 0n, 'Limit value must be positive'),
  resetPeriod: z.string().max(50, 'Reset period must not exceed 50 characters').optional(),
});

/**
 * Update plan limit validation schema
 */
export const updatePlanLimitSchema = z.object({
  code: z
    .string()
    .min(2, 'Limit code must be at least 2 characters')
    .max(50, 'Limit code must not exceed 50 characters')
    .optional(),
  name: z
    .string()
    .min(2, 'Limit name must be at least 2 characters')
    .max(100, 'Limit name must not exceed 100 characters')
    .optional(),
  type: z.enum(['COUNT', 'STORAGE_BYTES', 'TOKENS', 'CREDITS', 'REQUESTS']).optional(),
  limitValue: z
    .string()
    .refine((val) => !isNaN(BigInt(val)), 'Limit value must be a valid number')
    .transform((val) => BigInt(val))
    .refine((val) => val > 0n, 'Limit value must be positive')
    .optional(),
  resetPeriod: z.string().max(50, 'Reset period must not exceed 50 characters').optional(),
});

/**
 * Create subscription validation schema
 */
export const createSubscriptionSchema = z.object({
  companyId: z
    .string({ required_error: 'Company ID is required' })
    .uuid('Invalid company ID format'),
  planId: z
    .string({ required_error: 'Plan ID is required' })
    .uuid('Invalid plan ID format'),
  billingInterval: z.enum(['MONTHLY', 'ANNUAL'], {
    required_error: 'Billing interval is required',
    invalid_type_error: 'Invalid billing interval',
  }),
  provider: z.string().max(50, 'Provider must not exceed 50 characters').optional(),
  providerCustomerId: z.string().max(255, 'Provider customer ID must not exceed 255 characters').optional(),
  providerSubscriptionId: z.string().max(255, 'Provider subscription ID must not exceed 255 characters').optional(),
});

/**
 * Update subscription validation schema
 */
export const updateSubscriptionSchema = z.object({
  provider: z.string().max(50, 'Provider must not exceed 50 characters').optional(),
  providerCustomerId: z.string().max(255, 'Provider customer ID must not exceed 255 characters').optional(),
  providerSubscriptionId: z.string().max(255, 'Provider subscription ID must not exceed 255 characters').optional(),
  trialStart: z.string().datetime('Invalid date format').transform((val) => new Date(val)).optional(),
  trialEnd: z.string().datetime('Invalid date format').transform((val) => new Date(val)).optional(),
  currentPeriodStart: z.string().datetime('Invalid date format').transform((val) => new Date(val)).optional(),
  currentPeriodEnd: z.string().datetime('Invalid date format').transform((val) => new Date(val)).optional(),
  cancelAtPeriodEnd: z.boolean().optional(),
});

/**
 * Change subscription plan validation schema
 */
export const changeSubscriptionPlanSchema = z.object({
  newPlanId: z
    .string({ required_error: 'New plan ID is required' })
    .uuid('Invalid plan ID format'),
});

/**
 * Change subscription status validation schema
 */
export const changeSubscriptionStatusSchema = z.object({
  status: z.enum(['TRIALING', 'PAST_DUE', 'PAUSED', 'ACTIVE', 'CANCELLED', 'EXPIRED'], {
    required_error: 'Status is required',
    invalid_type_error: 'Invalid status value',
  }),
});

/**
 * MODULE 6: Billing & Payments Validators
 */

/**
 * List invoices query validation schema
 */
export const listInvoicesQuerySchema = z.object({
  page: z
    .string()
    .optional()
    .transform((val) => (val ? parseInt(val, 10) : 1))
    .pipe(z.number().int().min(1)),
  limit: z
    .string()
    .optional()
    .transform((val) => (val ? parseInt(val, 10) : 10))
    .pipe(z.number().int().min(1).max(100)),
  companyId: z
    .string()
    .uuid('Invalid companyId format')
    .optional(),
  subscriptionId: z
    .string()
    .uuid('Invalid subscriptionId format')
    .optional(),
  status: z
    .enum(['DRAFT', 'OPEN', 'PAID', 'VOID', 'UNCOLLECTIBLE', 'FAILED'])
    .optional(),
  dateFrom: z
    .string()
    .datetime('Invalid dateFrom format')
    .optional(),
  dateTo: z
    .string()
    .datetime('Invalid dateTo format')
    .optional(),
  sortBy: z
    .enum(['createdAt', 'amount', 'status', 'issuedAt', 'dueAt'])
    .optional()
    .default('createdAt'),
  sortOrder: z
    .enum(['asc', 'desc'])
    .optional()
    .default('desc'),
});

/**
 * Invoice status update validation schema
 */
export const invoiceStatusSchema = z.object({
  status: z.enum(['DRAFT', 'OPEN', 'PAID', 'VOID', 'UNCOLLECTIBLE', 'FAILED'], {
    required_error: 'Status is required',
    invalid_type_error: 'Invalid status value',
  }),
});

/**
 * List payments query validation schema
 */
export const listPaymentsQuerySchema = z.object({
  page: z
    .string()
    .optional()
    .transform((val) => (val ? parseInt(val, 10) : 1))
    .pipe(z.number().int().min(1)),
  limit: z
    .string()
    .optional()
    .transform((val) => (val ? parseInt(val, 10) : 10))
    .pipe(z.number().int().min(1).max(100)),
  companyId: z
    .string()
    .uuid('Invalid companyId format')
    .optional(),
  invoiceId: z
    .string()
    .uuid('Invalid invoiceId format')
    .optional(),
  status: z
    .enum(['PENDING', 'SUCCESS', 'FAILED', 'REFUNDED', 'PARTIALLY_REFUNDED'])
    .optional(),
  dateFrom: z
    .string()
    .datetime('Invalid dateFrom format')
    .optional(),
  dateTo: z
    .string()
    .datetime('Invalid dateTo format')
    .optional(),
  sortBy: z
    .enum(['createdAt', 'amount', 'status', 'paidAt'])
    .optional()
    .default('createdAt'),
  sortOrder: z
    .enum(['asc', 'desc'])
    .optional()
    .default('desc'),
});

/**
 * Refund payment validation schema
 */
export const refundPaymentSchema = z.object({
  amount: z
    .number({ required_error: 'Refund amount is required' })
    .min(0.01, 'Refund amount must be greater than 0'),
  reason: z
    .string({ required_error: 'Refund reason is required' })
    .min(5, 'Reason must be at least 5 characters')
    .max(500, 'Reason must not exceed 500 characters'),
  metadata: z.record(z.any()).optional(),
});

/**
 * Revenue analytics query validation schema
 */
export const revenueAnalyticsQuerySchema = z.object({
  dateFrom: z
    .string({ required_error: 'dateFrom is required' })
    .datetime('Invalid dateFrom format'),
  dateTo: z
    .string({ required_error: 'dateTo is required' })
    .datetime('Invalid dateTo format'),
  groupBy: z
    .enum(['day', 'week', 'month'], {
      required_error: 'groupBy is required',
      invalid_type_error: 'Invalid groupBy value',
    })
    .default('day'),
});

/**
 * Failed payments report query validation schema
 */
export const failedPaymentsReportQuerySchema = z.object({
  dateFrom: z
    .string()
    .datetime('Invalid dateFrom format')
    .optional(),
  dateTo: z
    .string()
    .datetime('Invalid dateTo format')
    .optional(),
  companyId: z
    .string()
    .uuid('Invalid companyId format')
    .optional(),
});

/**
 * Outstanding invoices query validation schema
 */
export const outstandingInvoicesQuerySchema = z.object({
  companyId: z
    .string()
    .uuid('Invalid companyId format')
    .optional(),
  overdueOnly: z
    .string()
    .optional()
    .transform((val) => {
      if (val === 'true') return true;
      if (val === 'false') return false;
      return false;
    })
    .pipe(z.boolean()),
  page: z
    .string()
    .optional()
    .transform((val) => (val ? parseInt(val, 10) : 1))
    .pipe(z.number().int().min(1)),
  limit: z
    .string()
    .optional()
    .transform((val) => (val ? parseInt(val, 10) : 10))
    .pipe(z.number().int().min(1).max(100)),
});

/**
 * MODULE 7: Usage & Quotas Validators
 */

/**
 * Company usage overview query validation schema
 */
export const companyUsageQuerySchema = z.object({
  companyId: z
    .string({ required_error: 'companyId is required' })
    .uuid('Invalid companyId format'),
  periodStart: z
    .string()
    .datetime('Invalid periodStart format')
    .optional(),
});

/**
 * Usage history query validation schema
 */
export const usageHistoryQuerySchema = z.object({
  companyId: z
    .string({ required_error: 'companyId is required' })
    .uuid('Invalid companyId format'),
  metric: z.string().optional(),
  page: z
    .string()
    .optional()
    .transform((val) => (val ? parseInt(val, 10) : 1))
    .pipe(z.number().int().min(1)),
  limit: z
    .string()
    .optional()
    .transform((val) => (val ? parseInt(val, 10) : 10))
    .pipe(z.number().int().min(1).max(100)),
  dateFrom: z
    .string()
    .datetime('Invalid dateFrom format')
    .optional(),
  dateTo: z
    .string()
    .datetime('Invalid dateTo format')
    .optional(),
  sortBy: z
    .enum(['createdAt', 'quantity', 'metric'])
    .optional()
    .default('createdAt'),
  sortOrder: z
    .enum(['asc', 'desc'])
    .optional()
    .default('desc'),
});

/**
 * Detailed usage by metric query validation schema
 */
export const detailedUsageByMetricQuerySchema = z.object({
  companyId: z
    .string({ required_error: 'companyId is required' })
    .uuid('Invalid companyId format'),
  metric: z
    .string({ required_error: 'metric is required' })
    .min(1, 'Metric is required'),
  dateFrom: z
    .string()
    .datetime('Invalid dateFrom format')
    .optional(),
  dateTo: z
    .string()
    .datetime('Invalid dateTo format')
    .optional(),
  groupBy: z
    .enum(['hour', 'day', 'week', 'month'])
    .optional()
    .default('day'),
});

/**
 * Reset usage counter validation schema
 */
export const resetUsageCounterSchema = z.object({
  companyId: z
    .string({ required_error: 'companyId is required' })
    .uuid('Invalid companyId format'),
  metric: z
    .string({ required_error: 'metric is required' })
    .min(1, 'Metric is required'),
  resetToValue: z
    .string()
    .optional()
    .refine((val) => !val || !isNaN(BigInt(val)), 'resetToValue must be a valid number')
    .transform((val) => (val ? BigInt(val) : BigInt(0)))
    .refine((val) => val >= 0n, 'resetToValue must be non-negative')
    .default('0'),
});

/**
 * Usage alert query validation schema
 */
export const usageAlertQuerySchema = z.object({
  threshold: z
    .string()
    .optional()
    .transform((val) => (val ? parseFloat(val) : 0.8))
    .pipe(z.number().min(0).max(1)),
  page: z
    .string()
    .optional()
    .transform((val) => (val ? parseInt(val, 10) : 1))
    .pipe(z.number().int().min(1)),
  limit: z
    .string()
    .optional()
    .transform((val) => (val ? parseInt(val, 10) : 10))
    .pipe(z.number().int().min(1).max(100)),
});

/**
 * MODULE 8: Enhanced Dashboard Metrics Validators
 */

/**
 * Growth metrics query validation schema
 */
export const growthMetricsQuerySchema = z.object({
  period: z
    .enum(['7d', '30d', '90d', '1y'])
    .optional()
    .default('30d'),
  dateFrom: z
    .string()
    .datetime('Invalid dateFrom format')
    .optional(),
  dateTo: z
    .string()
    .datetime('Invalid dateTo format')
    .optional(),
  groupBy: z
    .enum(['day', 'week', 'month'])
    .optional()
    .default('day'),
});

/**
 * Revenue overview query validation schema
 */
export const revenueOverviewQuerySchema = z.object({
  dateFrom: z
    .string()
    .datetime('Invalid dateFrom format')
    .optional(),
  dateTo: z
    .string()
    .datetime('Invalid dateTo format')
    .optional(),
  groupBy: z
    .enum(['day', 'week', 'month'])
    .optional()
    .default('month'),
  companyId: z
    .string()
    .uuid('Invalid companyId format')
    .optional(),
});

/**
 * Subscription chart query validation schema
 */
export const subscriptionChartQuerySchema = z.object({
  dateFrom: z
    .string()
    .datetime('Invalid dateFrom format')
    .optional(),
  dateTo: z
    .string()
    .datetime('Invalid dateTo format')
    .optional(),
  groupBy: z
    .enum(['day', 'week', 'month'])
    .optional()
    .default('day'),
});

/**
 * Activity feed query validation schema
 */
export const activityFeedQuerySchema = z.object({
  page: z
    .string()
    .optional()
    .transform((val) => (val ? parseInt(val, 10) : 1))
    .pipe(z.number().int().min(1)),
  limit: z
    .string()
    .optional()
    .transform((val) => (val ? parseInt(val, 10) : 20))
    .pipe(z.number().int().min(1).max(100)),
  entityType: z
    .enum(['COMPANY', 'USER', 'PROJECT', 'SUBSCRIPTION', 'PAYMENT'])
    .optional(),
  actionType: z.string().optional(),
});

/**
 * List projects query validation schema
 */
export const listProjectsQuerySchema = z.object({
  page: z
    .string()
    .optional()
    .transform((val) => (val ? parseInt(val, 10) : 1))
    .pipe(z.number().int().min(1)),
  limit: z
    .string()
    .optional()
    .transform((val) => (val ? parseInt(val, 10) : 20))
    .pipe(z.number().int().min(1).max(100)),
  companyId: z
    .string()
    .uuid('Invalid company ID format')
    .optional(),
  status: z
    .enum(['ACTIVE', 'ON_HOLD', 'COMPLETED', 'CANCELLED', 'ARCHIVED'])
    .optional(),
  stage: z
    .enum(['INTAKE', 'QUOTATION', 'STUDY', 'DOCUMENTATION', 'DESIGN', 'VERIFICATION', 'PUBLISHED', 'EXECUTION', 'QA', 'DELIVERED'])
    .optional(),
  ownerId: z
    .string()
    .uuid('Invalid owner ID format')
    .optional(),
  dateFrom: z
    .string()
    .datetime({ offset: true, message: 'Invalid dateFrom format' })
    .optional(),
  dateTo: z
    .string()
    .datetime({ offset: true, message: 'Invalid dateTo format' })
    .optional(),
  sortBy: z
    .enum(['createdAt', 'name', 'status', 'stage', 'priority'])
    .optional()
    .default('createdAt'),
  sortOrder: z
    .enum(['asc', 'desc'])
    .optional()
    .default('desc'),
});

/**
 * Project distribution query validation schema
 */
export const projectDistributionQuerySchema = z.object({
  companyId: z
    .string()
    .uuid('Invalid company ID format')
    .optional(),
  dateFrom: z
    .string()
    .datetime({ offset: true, message: 'Invalid dateFrom format' })
    .optional(),
  dateTo: z
    .string()
    .datetime({ offset: true, message: 'Invalid dateTo format' })
    .optional(),
});

/**
 * MODULE 10: Audit Logs & Reporting Validators
 */

/**
 * Audit log query validation schema
 */
export const auditLogQuerySchema = z.object({
  page: z
    .string()
    .optional()
    .transform((val) => (val ? parseInt(val, 10) : 1))
    .pipe(z.number().int().min(1)),
  limit: z
    .string()
    .optional()
    .transform((val) => (val ? parseInt(val, 10) : 20))
    .pipe(z.number().int().min(1).max(100)),
  adminId: z
    .string()
    .uuid('Invalid admin ID format')
    .optional(),
  companyId: z
    .string()
    .uuid('Invalid company ID format')
    .optional(),
  action: z.string().optional(),
  entityType: z.string().optional(),
  entityId: z
    .string()
    .uuid('Invalid entity ID format')
    .optional(),
  dateFrom: z
    .string()
    .datetime({ offset: true, message: 'Invalid dateFrom format' })
    .optional(),
  dateTo: z
    .string()
    .datetime({ offset: true, message: 'Invalid dateTo format' })
    .optional(),
  sortBy: z
    .enum(['createdAt', 'action', 'entityType'])
    .optional()
    .default('createdAt'),
  sortOrder: z
    .enum(['asc', 'desc'])
    .optional()
    .default('desc'),
});

/**
 * Export audit logs validation schema
 */
export const exportAuditLogsSchema = z.object({
  format: z.enum(['CSV', 'JSON'], {
    required_error: 'Export format is required',
    invalid_type_error: 'Invalid format value',
  }),
  filters: z.object({
    adminId: z.string().uuid('Invalid admin ID format').optional(),
    companyId: z.string().uuid('Invalid company ID format').optional(),
    action: z.string().optional(),
    entityType: z.string().optional(),
    entityId: z.string().uuid('Invalid entity ID format').optional(),
    dateFrom: z.string().datetime({ offset: true }).optional(),
    dateTo: z.string().datetime({ offset: true }).optional(),
  }).optional(),
  maxRecords: z
    .number()
    .int()
    .min(1)
    .max(10000)
    .default(10000)
    .optional(),
});

/**
 * Security events query validation schema
 */
export const securityEventsQuerySchema = z.object({
  page: z
    .string()
    .optional()
    .transform((val) => (val ? parseInt(val, 10) : 1))
    .pipe(z.number().int().min(1)),
  limit: z
    .string()
    .optional()
    .transform((val) => (val ? parseInt(val, 10) : 20))
    .pipe(z.number().int().min(1).max(100)),
  companyId: z
    .string()
    .uuid('Invalid company ID format')
    .optional(),
  userId: z
    .string()
    .uuid('Invalid user ID format')
    .optional(),
  type: z
    .enum([
      'LOGIN_SUCCESS',
      'LOGIN_FAILED',
      'LOGOUT',
      'PASSWORD_CHANGED',
      'PASSWORD_RESET',
      'MFA_ENABLED',
      'MFA_DISABLED',
      'SESSION_REVOKED',
      'ACCOUNT_LOCKED',
      'ACCOUNT_UNLOCKED',
      'INVITATION_CREATED',
      'INVITATION_ACCEPTED',
      'SUSPICIOUS_ACTIVITY',
    ])
    .optional(),
  dateFrom: z
    .string()
    .datetime({ offset: true, message: 'Invalid dateFrom format' })
    .optional(),
  dateTo: z
    .string()
    .datetime({ offset: true, message: 'Invalid dateTo format' })
    .optional(),
  sortBy: z
    .enum(['createdAt', 'type'])
    .optional()
    .default('createdAt'),
  sortOrder: z
    .enum(['asc', 'desc'])
    .optional()
    .default('desc'),
});

/**
 * Failed login attempts query validation schema
 */
export const failedLoginQuerySchema = z.object({
  page: z
    .string()
    .optional()
    .transform((val) => (val ? parseInt(val, 10) : 1))
    .pipe(z.number().int().min(1)),
  limit: z
    .string()
    .optional()
    .transform((val) => (val ? parseInt(val, 10) : 20))
    .pipe(z.number().int().min(1).max(100)),
  email: z.string().optional(),
  ipAddress: z.string().optional(),
  dateFrom: z
    .string()
    .datetime({ offset: true, message: 'Invalid dateFrom format' })
    .optional(),
  dateTo: z
    .string()
    .datetime({ offset: true, message: 'Invalid dateTo format' })
    .optional(),
  sortBy: z
    .enum(['createdAt', 'ipAddress'])
    .optional()
    .default('createdAt'),
  sortOrder: z
    .enum(['asc', 'desc'])
    .optional()
    .default('desc'),
});

// ============================================================================
// MODULE 11: PLATFORM SETTINGS VALIDATORS
// ============================================================================

/**
 * Update platform setting validation schema
 */
export const updateSettingSchema = z.object({
  value: z.any({ required_error: 'Value is required' }),
  description: z
    .string()
    .max(500, 'Description must not exceed 500 characters')
    .optional(),
  category: z
    .string()
    .max(100, 'Category must not exceed 100 characters')
    .optional(),
});

/**
 * Toggle feature flag validation schema
 */
export const toggleFeatureFlagSchema = z.object({
  isActive: z
    .boolean({ required_error: 'isActive is required' })
    .describe('Feature flag status: true for enabled, false for disabled'),
});

// ============================================================================
// MODULE 12: SUPPORT & OPERATIONS VALIDATORS
// ============================================================================

/**
 * Health check query validation schema
 */
export const healthCheckQuerySchema = z.object({
  checkType: z
    .enum(['all', 'database', 'redis', 'storage'], {
      invalid_type_error: 'Invalid check type',
    })
    .optional()
    .default('all'),
  includeDetails: z
    .string()
    .optional()
    .transform((val) => val === 'true')
    .pipe(z.boolean().optional())
    .default(false),
});

/**
 * Job retry validation schema
 */
export const jobRetrySchema = z.object({
  retryCount: z
    .number({ required_error: 'retryCount is required' })
    .int('retryCount must be an integer')
    .min(1, 'retryCount must be at least 1')
    .max(5, 'retryCount must not exceed 5')
    .default(1),
});
