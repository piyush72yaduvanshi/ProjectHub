/**
 * Company Routes
 * Routes for admin company management
 */

import * as companyController from './company.controller.js';

export default async function companyRoutes(fastify, options) {
  /**
   * GET /api/v1/admin/companies
   * List companies with pagination, search, filter, and sorting
   * Requires Platform Admin authentication
   */
  fastify.get('/', {
    preHandler: [fastify.requireAdmin],
    schema: {
      tags: ['Admin Companies'],
      summary: 'List companies',
      description: 'Get paginated list of companies with search, filter, and sorting capabilities',
      querystring: {
        type: 'object',
        properties: {
          page: {
            type: 'integer',
            minimum: 1,
            default: 1,
            description: 'Page number',
          },
          limit: {
            type: 'integer',
            minimum: 1,
            maximum: 100,
            default: 10,
            description: 'Items per page',
          },
          search: {
            type: 'string',
            description: 'Search by name, email, or slug',
          },
          status: {
            type: 'string',
            enum: ['PENDING', 'ACTIVE', 'SUSPENDED', 'TRIAL', 'ARCHIVED', 'CANCELLED'],
            description: 'Filter by company status',
          },
          sortBy: {
            type: 'string',
            enum: ['createdAt', 'updatedAt', 'name', 'status'],
            default: 'createdAt',
            description: 'Sort by field',
          },
          sortOrder: {
            type: 'string',
            enum: ['asc', 'desc'],
            default: 'desc',
            description: 'Sort order',
          },
        },
      },
      response: {
        200: {
          description: 'Companies retrieved successfully',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: true },
            message: { type: 'string', example: 'Companies retrieved successfully' },
            data: {
              type: 'object',
              properties: {
                companies: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      id: { type: 'string' },
                      name: { type: 'string' },
                      slug: { type: 'string' },
                      email: { type: 'string' },
                      phone: { type: 'string' },
                      website: { type: 'string' },
                      status: { type: 'string' },
                      onboardingCompleted: { type: 'boolean' },
                      createdAt: { type: 'string', format: 'date-time' },
                      updatedAt: { type: 'string', format: 'date-time' },
                    },
                  },
                },
                pagination: {
                  type: 'object',
                  properties: {
                    page: { type: 'integer' },
                    limit: { type: 'integer' },
                    total: { type: 'integer' },
                    totalPages: { type: 'integer' },
                  },
                },
              },
            },
          },
        },
        400: {
          description: 'Bad Request - Invalid parameters',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: false },
            code: { type: 'string', example: 'INVALID_STATUS' },
            message: { type: 'string' },
          },
        },
        401: {
          description: 'Unauthorized - Invalid or missing admin token',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: false },
            code: { type: 'string', example: 'UNAUTHORIZED' },
            message: { type: 'string' },
          },
        },
        500: {
          description: 'Internal server error',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: false },
            code: { type: 'string', example: 'INTERNAL_SERVER_ERROR' },
            message: { type: 'string' },
          },
        },
      },
    },
  }, companyController.listCompaniesHandler);

  /**
   * GET /api/v1/admin/companies/:companyId
   * Get company details by ID
   * Requires Platform Admin authentication
   */
  fastify.get('/:companyId', {
    preHandler: [fastify.requireAdmin],
    schema: {
      tags: ['Admin Companies'],
      summary: 'Get company details',
      description: 'Get detailed information about a specific company',
      params: {
        type: 'object',
        required: ['companyId'],
        properties: {
          companyId: {
            type: 'string',
            format: 'uuid',
            description: 'Company ID',
          },
        },
      },
      response: {
        200: {
          description: 'Company details retrieved successfully',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: true },
            message: { type: 'string', example: 'Company details retrieved successfully' },
            data: {
              type: 'object',
              properties: {
                company: {
                  type: 'object',
                  properties: {
                    id: { type: 'string' },
                    name: { type: 'string' },
                    slug: { type: 'string' },
                    legalName: { type: 'string' },
                    email: { type: 'string' },
                    phone: { type: 'string' },
                    website: { type: 'string' },
                    address: { type: 'string' },
                    city: { type: 'string' },
                    state: { type: 'string' },
                    country: { type: 'string' },
                    pincode: { type: 'string' },
                    status: { type: 'string' },
                    timezone: { type: 'string' },
                    currency: { type: 'string' },
                    logoUrl: { type: 'string' },
                    onboardingCompleted: { type: 'boolean' },
                    createdAt: { type: 'string', format: 'date-time' },
                    updatedAt: { type: 'string', format: 'date-time' },
                    summary: {
                      type: 'object',
                      properties: {
                        totalUsers: { type: 'integer' },
                        totalProjects: { type: 'integer' },
                        totalSubscriptions: { type: 'integer' },
                      },
                    },
                  },
                },
              },
            },
          },
        },
        400: {
          description: 'Bad Request - Invalid company ID format',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: false },
            code: { type: 'string', example: 'INVALID_COMPANY_ID' },
            message: { type: 'string', example: 'Invalid company ID format' },
          },
        },
        404: {
          description: 'Not Found - Company does not exist',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: false },
            code: { type: 'string', example: 'COMPANY_NOT_FOUND' },
            message: { type: 'string', example: 'Company not found' },
          },
        },
        401: {
          description: 'Unauthorized - Invalid or missing admin token',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: false },
            code: { type: 'string', example: 'UNAUTHORIZED' },
            message: { type: 'string' },
          },
        },
        500: {
          description: 'Internal server error',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: false },
            code: { type: 'string', example: 'INTERNAL_SERVER_ERROR' },
            message: { type: 'string' },
          },
        },
      },
    },
  }, companyController.getCompanyDetailsHandler);

  /**
   * POST /api/v1/admin/companies
   * Create a new company
   * Requires Super Admin authentication and authorization
   */
  fastify.post('/', {
    preHandler: [fastify.requireSuperAdmin],
    schema: {
      tags: ['Admin Companies'],
      summary: 'Create company',
      description: 'Create a new company with pending status (Super Admin only)',
      body: {
        type: 'object',
        required: ['name', 'email', 'phone'],
        properties: {
          name: { type: 'string', minLength: 2, maxLength: 100, description: 'Company name' },
          legalName: { type: 'string', maxLength: 200, description: 'Legal name' },
          email: { type: 'string', format: 'email', description: 'Company email' },
          phone: { type: 'string', minLength: 10, maxLength: 20, description: 'Phone number' },
          website: { type: 'string', description: 'Website URL' },
          address: { type: 'string', maxLength: 500, description: 'Street address' },
          city: { type: 'string', maxLength: 100, description: 'City' },
          state: { type: 'string', maxLength: 100, description: 'State' },
          country: { type: 'string', maxLength: 100, description: 'Country' },
          pincode: { type: 'string', maxLength: 20, description: 'Postal code' },
          timezone: { type: 'string', default: 'Asia/Kolkata', description: 'Timezone' },
          currency: { type: 'string', default: 'INR', description: 'Currency code' },
        },
      },
      response: {
        201: {
          description: 'Company created successfully',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: true },
            message: { type: 'string', example: 'Company created successfully' },
            data: {
              type: 'object',
              properties: {
                company: {
                  type: 'object',
                  properties: {
                    id: { type: 'string' },
                    name: { type: 'string' },
                    slug: { type: 'string' },
                    legalName: { type: ['string', 'null'] },
                    email: { type: 'string' },
                    phone: { type: 'string' },
                    website: { type: ['string', 'null'] },
                    address: { type: ['string', 'null'] },
                    city: { type: ['string', 'null'] },
                    state: { type: ['string', 'null'] },
                    country: { type: ['string', 'null'] },
                    pincode: { type: ['string', 'null'] },
                    status: { type: 'string', example: 'PENDING' },
                    timezone: { type: 'string', example: 'Asia/Kolkata' },
                    currency: { type: 'string', example: 'INR' },
                    logoUrl: { type: ['string', 'null'] },
                    onboardingCompleted: { type: 'boolean', example: false },
                    createdAt: { type: 'string', format: 'date-time' },
                    updatedAt: { type: 'string', format: 'date-time' },
                  },
                },
              },
            },
          },
        },
        400: {
          description: 'Bad Request - Validation error',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: false },
            code: { type: 'string', example: 'VALIDATION_ERROR' },
            message: { type: 'string' },
          },
        },
        401: {
          description: 'Unauthorized - Invalid or missing admin token',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: false },
            code: { type: 'string', example: 'UNAUTHORIZED' },
            message: { type: 'string' },
          },
        },
        403: {
          description: 'Forbidden - Requires SUPER_ADMIN role',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: false },
            code: { type: 'string', example: 'FORBIDDEN' },
            message: { type: 'string', example: 'This action requires SUPER_ADMIN role' },
          },
        },
        409: {
          description: 'Conflict - Duplicate entry',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: false },
            code: { type: 'string', example: 'DUPLICATE_ENTRY' },
            message: { type: 'string' },
          },
        },
        500: {
          description: 'Internal server error',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: false },
            code: { type: 'string', example: 'INTERNAL_SERVER_ERROR' },
            message: { type: 'string' },
          },
        },
      },
    },
  }, companyController.createCompanyHandler);

  /**
   * PATCH /api/v1/admin/companies/:companyId
   * Update company details
   * Requires Super Admin authentication and authorization
   */
  fastify.patch('/:companyId', {
    preHandler: [fastify.requireSuperAdmin],
    schema: {
      tags: ['Admin Companies'],
      summary: 'Update company',
      description: 'Update editable company details (Super Admin only; protected/system fields cannot be modified)',
      params: {
        type: 'object',
        required: ['companyId'],
        properties: {
          companyId: { type: 'string', description: 'Company UUID' },
        },
      },
      body: {
        type: 'object',
        properties: {
          name: { type: 'string', minLength: 2, maxLength: 100 },
          legalName: { type: ['string', 'null'], maxLength: 200 },
          email: { type: 'string', format: 'email' },
          phone: { type: 'string', minLength: 10, maxLength: 20 },
          website: { type: ['string', 'null'] },
          address: { type: ['string', 'null'], maxLength: 500 },
          city: { type: ['string', 'null'], maxLength: 100 },
          state: { type: ['string', 'null'], maxLength: 100 },
          country: { type: ['string', 'null'], maxLength: 100 },
          pincode: { type: ['string', 'null'], maxLength: 20 },
          timezone: { type: 'string' },
          currency: { type: 'string' },
        },
      },
      response: {
        200: {
          description: 'Company updated successfully',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: true },
            message: { type: 'string', example: 'Company updated successfully' },
            data: {
              type: 'object',
              properties: {
                company: {
                  type: 'object',
                  properties: {
                    id: { type: 'string' },
                    name: { type: 'string' },
                    slug: { type: 'string' },
                    legalName: { type: ['string', 'null'] },
                    email: { type: 'string' },
                    phone: { type: 'string' },
                    website: { type: ['string', 'null'] },
                    address: { type: ['string', 'null'] },
                    city: { type: ['string', 'null'] },
                    state: { type: ['string', 'null'] },
                    country: { type: ['string', 'null'] },
                    pincode: { type: ['string', 'null'] },
                    status: { type: 'string' },
                    timezone: { type: 'string' },
                    currency: { type: 'string' },
                    logoUrl: { type: ['string', 'null'] },
                    onboardingCompleted: { type: 'boolean' },
                    createdAt: { type: 'string', format: 'date-time' },
                    updatedAt: { type: 'string', format: 'date-time' },
                  },
                },
              },
            },
          },
        },
        400: {
          description: 'Bad Request - Validation error or invalid company ID',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: false },
            code: { type: 'string', example: 'VALIDATION_ERROR' },
            message: { type: 'string' },
          },
        },
        401: {
          description: 'Unauthorized - Invalid or missing admin token',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: false },
            code: { type: 'string', example: 'UNAUTHORIZED' },
            message: { type: 'string' },
          },
        },
        403: {
          description: 'Forbidden - Requires SUPER_ADMIN role',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: false },
            code: { type: 'string', example: 'FORBIDDEN' },
            message: { type: 'string', example: 'This action requires SUPER_ADMIN role' },
          },
        },
        404: {
          description: 'Company not found',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: false },
            code: { type: 'string', example: 'COMPANY_NOT_FOUND' },
            message: { type: 'string' },
          },
        },
        409: {
          description: 'Conflict - Duplicate entry',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: false },
            code: { type: 'string', example: 'DUPLICATE_ENTRY' },
            message: { type: 'string' },
          },
        },
        500: {
          description: 'Internal server error',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: false },
            code: { type: 'string', example: 'INTERNAL_SERVER_ERROR' },
            message: { type: 'string' },
          },
        },
      },
    },
  }, companyController.updateCompanyHandler);

  /**
   * PATCH /api/v1/admin/companies/:companyId/status
   * Change company status
   * Requires Super Admin authentication and authorization
   */
  fastify.patch('/:companyId/status', {
    preHandler: [fastify.requireSuperAdmin],
    schema: {
      tags: ['Admin Companies'],
      summary: 'Change company status',
      description: 'Change company status with validation of allowed transitions (Super Admin only)',
      params: {
        type: 'object',
        required: ['companyId'],
        properties: {
          companyId: { type: 'string', description: 'Company UUID' },
        },
      },
      body: {
        type: 'object',
        required: ['status'],
        properties: {
          status: {
            type: 'string',
            enum: ['PENDING', 'ACTIVE', 'SUSPENDED', 'TRIAL', 'ARCHIVED', 'CANCELLED'],
            description: 'New status',
          },
          reason: {
            type: 'string',
            maxLength: 500,
            description: 'Optional reason for status change',
          },
        },
      },
      response: {
        200: {
          description: 'Status changed successfully',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: true },
            message: { type: 'string', example: 'Company status changed successfully' },
            data: {
              type: 'object',
              properties: {
                company: {
                  type: 'object',
                  properties: {
                    id: { type: 'string' },
                    name: { type: 'string' },
                    slug: { type: 'string' },
                    status: { type: 'string' },
                    createdAt: { type: 'string', format: 'date-time' },
                    updatedAt: { type: 'string', format: 'date-time' },
                  },
                },
              },
            },
          },
        },
        400: {
          description: 'Bad Request - Invalid transition, status, or UUID',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: false },
            code: { type: 'string', example: 'INVALID_STATUS_TRANSITION' },
            message: { type: 'string' },
          },
        },
        401: {
          description: 'Unauthorized - Invalid or missing admin token',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: false },
            code: { type: 'string', example: 'UNAUTHORIZED' },
            message: { type: 'string' },
          },
        },
        403: {
          description: 'Forbidden - Requires SUPER_ADMIN role',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: false },
            code: { type: 'string', example: 'FORBIDDEN' },
            message: { type: 'string', example: 'This action requires SUPER_ADMIN role' },
          },
        },
        404: {
          description: 'Company not found',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: false },
            code: { type: 'string', example: 'COMPANY_NOT_FOUND' },
            message: { type: 'string' },
          },
        },
        409: {
          description: 'Conflict - Duplicate status update or concurrent modification',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: false },
            code: { type: 'string', example: 'STATUS_CONFLICT' },
            message: { type: 'string' },
          },
        },
        500: {
          description: 'Internal server error',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: false },
            code: { type: 'string', example: 'INTERNAL_SERVER_ERROR' },
            message: { type: 'string' },
          },
        },
      },
    },
  }, companyController.changeCompanyStatusHandler);

  /**
   * POST /api/v1/admin/companies/:companyId/archive
   * Archive an eligible company
   * Requires Super Admin authentication and authorization
   */
  fastify.post('/:companyId/archive', {
    preHandler: [fastify.requireSuperAdmin],
    schema: {
      tags: ['Admin Companies'],
      summary: 'Archive company',
      description: 'Archive an ACTIVE company if it has no active subscriptions or ongoing projects (Super Admin only)',
      params: {
        type: 'object',
        required: ['companyId'],
        properties: {
          companyId: { type: 'string', description: 'Company UUID' },
        },
      },
      body: {
        type: 'object',
        properties: {
          reason: {
            type: 'string',
            maxLength: 500,
            description: 'Optional reason for archiving',
          },
        },
      },
      response: {
        200: {
          description: 'Company archived successfully',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: true },
            message: { type: 'string', example: 'Company archived successfully' },
            data: {
              type: 'object',
              properties: {
                company: {
                  type: 'object',
                  properties: {
                    id: { type: 'string' },
                    name: { type: 'string' },
                    slug: { type: 'string' },
                    status: { type: 'string', example: 'ARCHIVED' },
                    createdAt: { type: 'string', format: 'date-time' },
                    updatedAt: { type: 'string', format: 'date-time' },
                  },
                },
              },
            },
          },
        },
        400: {
          description: 'Bad Request - Invalid UUID, input, or ineligible status',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: false },
            code: { type: 'string', example: 'INVALID_STATUS_TRANSITION' },
            message: { type: 'string' },
          },
        },
        401: {
          description: 'Unauthorized - Invalid or missing admin token',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: false },
            code: { type: 'string', example: 'UNAUTHORIZED' },
            message: { type: 'string' },
          },
        },
        403: {
          description: 'Forbidden - Requires SUPER_ADMIN role',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: false },
            code: { type: 'string', example: 'FORBIDDEN' },
            message: { type: 'string', example: 'This action requires SUPER_ADMIN role' },
          },
        },
        404: {
          description: 'Company not found',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: false },
            code: { type: 'string', example: 'COMPANY_NOT_FOUND' },
            message: { type: 'string' },
          },
        },
        409: {
          description: 'Conflict - Already archived or active dependencies exist',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: false },
            code: { type: 'string', example: 'DEPENDENCY_CONFLICT' },
            message: { type: 'string' },
          },
        },
        500: {
          description: 'Internal server error',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: false },
            code: { type: 'string', example: 'INTERNAL_SERVER_ERROR' },
            message: { type: 'string' },
          },
        },
      },
    },
  }, companyController.archiveCompanyHandler);

  /**
   * POST /api/v1/admin/companies/:companyId/restore
   * Restore an archived company
   * Requires Super Admin authentication and authorization
   */
  fastify.post('/:companyId/restore', {
    preHandler: [fastify.requireSuperAdmin],
    schema: {
      tags: ['Admin Companies'],
      summary: 'Restore company',
      description: 'Restore an ARCHIVED company back to ACTIVE status without altering subscriptions or projects (Super Admin only)',
      params: {
        type: 'object',
        required: ['companyId'],
        properties: {
          companyId: { type: 'string', description: 'Company UUID' },
        },
      },
      body: {
        type: 'object',
        properties: {
          reason: {
            type: 'string',
            maxLength: 500,
            description: 'Optional reason for restoring',
          },
        },
      },
      response: {
        200: {
          description: 'Company restored successfully',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: true },
            message: { type: 'string', example: 'Company restored successfully' },
            data: {
              type: 'object',
              properties: {
                company: {
                  type: 'object',
                  properties: {
                    id: { type: 'string' },
                    name: { type: 'string' },
                    slug: { type: 'string' },
                    status: { type: 'string', example: 'ACTIVE' },
                    createdAt: { type: 'string', format: 'date-time' },
                    updatedAt: { type: 'string', format: 'date-time' },
                  },
                },
              },
            },
          },
        },
        400: {
          description: 'Bad Request - Invalid UUID or input',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: false },
            code: { type: 'string', example: 'INVALID_COMPANY_ID' },
            message: { type: 'string' },
          },
        },
        401: {
          description: 'Unauthorized - Invalid or missing admin token',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: false },
            code: { type: 'string', example: 'UNAUTHORIZED' },
            message: { type: 'string' },
          },
        },
        403: {
          description: 'Forbidden - Requires SUPER_ADMIN role',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: false },
            code: { type: 'string', example: 'FORBIDDEN' },
            message: { type: 'string', example: 'This action requires SUPER_ADMIN role' },
          },
        },
        404: {
          description: 'Company not found',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: false },
            code: { type: 'string', example: 'COMPANY_NOT_FOUND' },
            message: { type: 'string' },
          },
        },
        409: {
          description: 'Conflict - Company is not archived',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: false },
            code: { type: 'string', example: 'STATUS_CONFLICT' },
            message: { type: 'string' },
          },
        },
        500: {
          description: 'Internal server error',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: false },
            code: { type: 'string', example: 'INTERNAL_SERVER_ERROR' },
            message: { type: 'string' },
          },
        },
      },
    },
  }, companyController.restoreCompanyHandler);

  /**
   * GET /api/v1/admin/companies/:companyId/users
   * List company users with search, role/status filters, sorting, and pagination
   * Requires Super Admin authentication and authorization
   */
  fastify.get('/:companyId/users', {
    preHandler: [fastify.requireSuperAdmin],
    schema: {
      tags: ['Admin Companies'],
      summary: 'List company users',
      description: 'Get paginated read-only directory of users belonging to a company (Super Admin only)',
      params: {
        type: 'object',
        required: ['companyId'],
        properties: {
          companyId: { type: 'string', description: 'Company UUID' },
        },
      },
      querystring: {
        type: 'object',
        properties: {
          page: { type: 'integer', minimum: 1, default: 1, description: 'Page number' },
          limit: { type: 'integer', minimum: 1, maximum: 100, default: 10, description: 'Items per page' },
          search: { type: 'string', description: 'Search by user name or email' },
          role: { type: 'string', description: 'Filter by role slug or name' },
          status: {
            type: 'string',
            enum: ['INVITED', 'ACTIVE', 'SUSPENDED', 'INACTIVE', 'DELETED'],
            description: 'Filter by user account status',
          },
          sortBy: {
            type: 'string',
            enum: ['createdAt', 'name', 'email', 'status', 'lastLoginAt'],
            default: 'createdAt',
            description: 'Sort field',
          },
          sortOrder: {
            type: 'string',
            enum: ['asc', 'desc'],
            default: 'desc',
            description: 'Sort order',
          },
        },
      },
      response: {
        200: {
          description: 'Users retrieved successfully',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: true },
            message: { type: 'string', example: 'Company users retrieved successfully' },
            data: {
              type: 'object',
              properties: {
                company: {
                  type: 'object',
                  properties: {
                    id: { type: 'string' },
                    name: { type: 'string' },
                    slug: { type: 'string' },
                    status: { type: 'string' },
                  },
                },
                users: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      id: { type: 'string' },
                      name: { type: 'string' },
                      email: { type: 'string' },
                      phone: { type: ['string', 'null'] },
                      avatarUrl: { type: ['string', 'null'] },
                      status: { type: 'string' },
                      scope: { type: 'string' },
                      lastLoginAt: { type: ['string', 'null'], format: 'date-time' },
                      createdAt: { type: 'string', format: 'date-time' },
                      updatedAt: { type: 'string', format: 'date-time' },
                      roles: { type: 'array' },
                      teams: { type: 'array' },
                    },
                  },
                },
                roles: { type: 'array' },
                pagination: {
                  type: 'object',
                  properties: {
                    page: { type: 'integer' },
                    limit: { type: 'integer' },
                    total: { type: 'integer' },
                    totalPages: { type: 'integer' },
                  },
                },
              },
            },
          },
        },
        400: {
          description: 'Bad Request',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: false },
            code: { type: 'string' },
            message: { type: 'string' },
          },
        },
        401: {
          description: 'Unauthorized',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: false },
            code: { type: 'string' },
            message: { type: 'string' },
          },
        },
        403: {
          description: 'Forbidden - Requires SUPER_ADMIN role',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: false },
            code: { type: 'string' },
            message: { type: 'string' },
          },
        },
        404: {
          description: 'Company not found',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: false },
            code: { type: 'string' },
            message: { type: 'string' },
          },
        },
        500: {
          description: 'Internal server error',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: false },
            code: { type: 'string' },
            message: { type: 'string' },
          },
        },
      },
    },
  }, companyController.listCompanyUsersHandler);

  /**
   * GET /api/v1/admin/companies/:companyId/users/:userId
   * Get individual company user details
   * Requires Super Admin authentication and authorization
   */
  fastify.get('/:companyId/users/:userId', {
    preHandler: [fastify.requireSuperAdmin],
    schema: {
      tags: ['Admin Companies'],
      summary: 'Get company user details',
      description: 'Get safe read-only details for a specific user belonging to a company (Super Admin only)',
      params: {
        type: 'object',
        required: ['companyId', 'userId'],
        properties: {
          companyId: { type: 'string', description: 'Company UUID' },
          userId: { type: 'string', description: 'User UUID' },
        },
      },
      response: {
        200: {
          description: 'Company user details retrieved successfully',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: true },
            message: { type: 'string', example: 'Company user details retrieved successfully' },
            data: {
              type: 'object',
              properties: {
                user: { type: 'object', additionalProperties: true },
              },
            },
          },
        },
        400: {
          description: 'Bad Request - Invalid ID format',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: false },
            code: { type: 'string' },
            message: { type: 'string' },
          },
        },
        401: {
          description: 'Unauthorized',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: false },
            code: { type: 'string' },
            message: { type: 'string' },
          },
        },
        403: {
          description: 'Forbidden - Requires SUPER_ADMIN role',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: false },
            code: { type: 'string' },
            message: { type: 'string' },
          },
        },
        404: {
          description: 'Company or user not found',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: false },
            code: { type: 'string' },
            message: { type: 'string' },
          },
        },
        500: {
          description: 'Internal server error',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: false },
            code: { type: 'string' },
            message: { type: 'string' },
          },
        },
      },
    },
  }, companyController.getCompanyUserDetailsHandler);

  /**
   * PATCH /api/v1/admin/companies/:companyId/users/:userId/status
   * Change a company user's account status (Suspend, Deactivate, Reactivate)
   * Requires Super Admin authentication and authorization
   */
  fastify.patch('/:companyId/users/:userId/status', {
    preHandler: [fastify.requireSuperAdmin],
    schema: {
      tags: ['Admin Companies'],
      summary: 'Change company user status',
      description: 'Suspend, deactivate, or reactivate a company user account with session revocation and audit logging (Super Admin only)',
      params: {
        type: 'object',
        required: ['companyId', 'userId'],
        properties: {
          companyId: { type: 'string', description: 'Company UUID' },
          userId: { type: 'string', description: 'User UUID' },
        },
      },
      body: {
        type: 'object',
        required: ['status'],
        properties: {
          status: {
            type: 'string',
            enum: ['INVITED', 'ACTIVE', 'SUSPENDED', 'INACTIVE', 'DELETED'],
            description: 'Target user account status',
          },
          reason: {
            type: 'string',
            maxLength: 500,
            description: 'Optional reason for audit log',
          },
        },
      },
      response: {
        200: {
          description: 'Company user status updated successfully',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: true },
            message: { type: 'string', example: 'Company user status updated successfully' },
            data: {
              type: 'object',
              properties: {
                user: {
                  type: 'object',
                  properties: {
                    id: { type: 'string' },
                    companyId: { type: 'string' },
                    name: { type: 'string' },
                    email: { type: 'string' },
                    phone: { type: ['string', 'null'] },
                    avatarUrl: { type: ['string', 'null'] },
                    status: { type: 'string' },
                    scope: { type: 'string' },
                    lastLoginAt: { type: ['string', 'null'], format: 'date-time' },
                    createdAt: { type: 'string', format: 'date-time' },
                    updatedAt: { type: 'string', format: 'date-time' },
                  },
                },
              },
            },
          },
        },
        400: {
          description: 'Bad Request - Invalid ID, status, or transition',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: false },
            code: { type: 'string' },
            message: { type: 'string' },
          },
        },
        401: {
          description: 'Unauthorized',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: false },
            code: { type: 'string' },
            message: { type: 'string' },
          },
        },
        403: {
          description: 'Forbidden - Requires SUPER_ADMIN role',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: false },
            code: { type: 'string' },
            message: { type: 'string' },
          },
        },
        404: {
          description: 'Company or user not found',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: false },
            code: { type: 'string' },
            message: { type: 'string' },
          },
        },
        409: {
          description: 'Conflict - Already in requested status or concurrent modification',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: false },
            code: { type: 'string' },
            message: { type: 'string' },
          },
        },
        500: {
          description: 'Internal server error',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: false },
            code: { type: 'string' },
            message: { type: 'string' },
          },
        },
      },
    },
  }, companyController.changeCompanyUserStatusHandler);

  /**
   * PATCH /api/v1/admin/companies/:companyId/users/:userId/role
   * Assign / update tenant roles for a company user
   * Requires Super Admin authentication and authorization
   */
  fastify.patch('/:companyId/users/:userId/role', {
    preHandler: [fastify.requireSuperAdmin],
    schema: {
      tags: ['Admin Companies'],
      summary: 'Assign company user roles',
      description: 'Assign or update tenant-scoped roles for a company user with audit logging (Super Admin only)',
      params: {
        type: 'object',
        required: ['companyId', 'userId'],
        properties: {
          companyId: { type: 'string', description: 'Company UUID' },
          userId: { type: 'string', description: 'User UUID' },
        },
      },
      body: {
        type: 'object',
        required: ['roleIds'],
        properties: {
          roleIds: {
            type: 'array',
            items: { type: 'string' },
            minItems: 1,
            description: 'Array of tenant Role UUIDs belonging to the company',
          },
          reason: {
            type: 'string',
            maxLength: 500,
            description: 'Optional reason for audit log',
          },
        },
      },
      response: {
        200: {
          description: 'Company user roles updated successfully',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: true },
            message: { type: 'string', example: 'Company user roles updated successfully' },
            data: {
              type: 'object',
              properties: {
                user: { type: 'object', additionalProperties: true },
              },
            },
          },
        },
        400: {
          description: 'Bad Request - Invalid ID, role, or payload',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: false },
            code: { type: 'string' },
            message: { type: 'string' },
          },
        },
        401: {
          description: 'Unauthorized',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: false },
            code: { type: 'string' },
            message: { type: 'string' },
          },
        },
        403: {
          description: 'Forbidden - Requires SUPER_ADMIN role',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: false },
            code: { type: 'string' },
            message: { type: 'string' },
          },
        },
        404: {
          description: 'Company or user not found',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: false },
            code: { type: 'string' },
            message: { type: 'string' },
          },
        },
        409: {
          description: 'Conflict - User already has selected role(s)',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: false },
            code: { type: 'string' },
            message: { type: 'string' },
          },
        },
        500: {
          description: 'Internal server error',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: false },
            code: { type: 'string' },
            message: { type: 'string' },
          },
        },
      },
    },
  }, companyController.assignCompanyUserRolesHandler);

  /**
   * GET /api/v1/admin/companies/:companyId/projects
   * List company projects
   * Requires Platform Admin authentication
   */
  fastify.get('/:companyId/projects', {
    preHandler: [fastify.requireAdmin],
    schema: {
      tags: ['Admin Companies'],
      summary: 'List company projects',
      description: 'Get paginated list of projects belonging to a company',
      params: {
        type: 'object',
        required: ['companyId'],
        properties: {
          companyId: { type: 'string', format: 'uuid', description: 'Company ID' },
        },
      },
      querystring: {
        type: 'object',
        properties: {
          page: { type: 'integer', minimum: 1, default: 1, description: 'Page number' },
          limit: { type: 'integer', minimum: 1, maximum: 100, default: 10, description: 'Items per page' },
        },
      },
      response: {
        200: {
          description: 'Projects retrieved successfully',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: true },
            message: { type: 'string', example: 'Company projects retrieved successfully' },
            data: {
              type: 'object',
              properties: {
                projects: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      id: { type: 'string' },
                      name: { type: 'string' },
                      slug: { type: 'string' },
                      status: { type: 'string' },
                      stage: { type: 'string' },
                      createdAt: { type: 'string', format: 'date-time' },
                    },
                  },
                },
                pagination: {
                  type: 'object',
                  properties: {
                    page: { type: 'integer' },
                    limit: { type: 'integer' },
                    total: { type: 'integer' },
                    totalPages: { type: 'integer' },
                  },
                },
              },
            },
          },
        },
        400: { description: 'Bad Request', type: 'object' },
        404: { description: 'Company not found', type: 'object' },
        401: { description: 'Unauthorized', type: 'object' },
        500: { description: 'Internal server error', type: 'object' },
      },
    },
  }, companyController.listCompanyProjectsHandler);

  /**
   * GET /api/v1/admin/companies/:companyId/activity
   * Get company activity logs
   * Requires Platform Admin authentication
   */
  fastify.get('/:companyId/activity', {
    preHandler: [fastify.requireAdmin],
    schema: {
      tags: ['Admin Companies'],
      summary: 'Get company activity',
      description: 'Get paginated audit logs for a company',
      params: {
        type: 'object',
        required: ['companyId'],
        properties: {
          companyId: { type: 'string', format: 'uuid', description: 'Company ID' },
        },
      },
      querystring: {
        type: 'object',
        properties: {
          page: { type: 'integer', minimum: 1, default: 1, description: 'Page number' },
          limit: { type: 'integer', minimum: 1, maximum: 100, default: 10, description: 'Items per page' },
        },
      },
      response: {
        200: {
          description: 'Activity logs retrieved successfully',
          type: 'object',
          properties: {
            success: { type: 'boolean', example: true },
            message: { type: 'string', example: 'Company activity retrieved successfully' },
            data: {
              type: 'object',
              properties: {
                logs: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      id: { type: 'string' },
                      action: { type: 'string' },
                      entityType: { type: 'string' },
                      entityId: { type: 'string' },
                      oldValues: { type: 'object' },
                      newValues: { type: 'object' },
                      createdAt: { type: 'string', format: 'date-time' },
                      admin: {
                        type: 'object',
                        properties: {
                          id: { type: 'string' },
                          name: { type: 'string' },
                          email: { type: 'string' },
                        },
                      },
                    },
                  },
                },
                pagination: {
                  type: 'object',
                  properties: {
                    page: { type: 'integer' },
                    limit: { type: 'integer' },
                    total: { type: 'integer' },
                    totalPages: { type: 'integer' },
                  },
                },
              },
            },
          },
        },
        400: { description: 'Bad Request', type: 'object' },
        404: { description: 'Company not found', type: 'object' },
        401: { description: 'Unauthorized', type: 'object' },
        500: { description: 'Internal server error', type: 'object' },
      },
    },
  }, companyController.getCompanyActivityHandler);
}
