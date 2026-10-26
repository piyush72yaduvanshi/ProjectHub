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
