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
 * Create company validation schema
 */
export const createCompanySchema = z.object({
  name: z
    .string({ required_error: 'Company name is required' })
    .min(2, 'Company name must be at least 2 characters')
    .max(100, 'Company name must not exceed 100 characters'),
  legalName: z
    .string()
    .min(2, 'Legal name must be at least 2 characters')
    .max(200, 'Legal name must not exceed 200 characters')
    .optional(),
  email: z
    .string({ required_error: 'Email is required' })
    .email('Invalid email format'),
  phone: z
    .string({ required_error: 'Phone is required' })
    .min(10, 'Phone number must be at least 10 characters'),
  website: z
    .string()
    .url('Invalid website URL')
    .optional()
    .or(z.literal('')),
  address: z.string().max(500).optional(),
  city: z.string().max(100).optional(),
  state: z.string().max(100).optional(),
  country: z.string().max(100).optional(),
  pincode: z.string().max(20).optional(),
  timezone: z.string().default('Asia/Kolkata'),
  currency: z.string().default('INR'),
});

/**
 * Update company validation schema (partial fields)
 */
export const updateCompanySchema = z.object({
  name: z
    .string()
    .min(2, 'Company name must be at least 2 characters')
    .max(100, 'Company name must not exceed 100 characters')
    .optional(),
  legalName: z
    .string()
    .min(2, 'Legal name must be at least 2 characters')
    .max(200, 'Legal name must not exceed 200 characters')
    .optional(),
  email: z
    .string()
    .email('Invalid email format')
    .optional(),
  phone: z
    .string()
    .min(10, 'Phone number must be at least 10 characters')
    .optional(),
  website: z
    .string()
    .url('Invalid website URL')
    .optional()
    .or(z.literal('')),
  address: z.string().max(500).optional(),
  city: z.string().max(100).optional(),
  state: z.string().max(100).optional(),
  country: z.string().max(100).optional(),
  pincode: z.string().max(20).optional(),
  timezone: z.string().optional(),
  currency: z.string().optional(),
});

/**
 * Change company status validation schema
 */
export const changeCompanyStatusSchema = z.object({
  status: z.enum(['PENDING', 'ACTIVE', 'SUSPENDED', 'TRIAL', 'ARCHIVED', 'CANCELLED'], {
    required_error: 'Status is required',
    invalid_type_error: 'Invalid status value',
  }),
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

