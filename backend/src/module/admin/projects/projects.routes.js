/**
 * Projects Routes
 * Admin project oversight endpoints with OpenAPI documentation
 */

import {
  listProjectsHandler,
  getProjectDetailsHandler,
  getProjectStageDistributionHandler,
  getProjectStatusDistributionHandler,
} from './projects.controller.js';

export default async function projectsRoutes(fastify) {
  // List projects with filters
  fastify.get(
    '/',
    {
      preHandler: [fastify.requireAdmin],
      schema: {
        description: 'List all projects across companies with filters',
        tags: ['Admin - Projects'],
        security: [{ BearerAuth: [] }],
        querystring: {
          type: 'object',
          properties: {
            page: { type: 'integer', minimum: 1, default: 1 },
            limit: { type: 'integer', minimum: 1, maximum: 100, default: 20 },
            companyId: { type: 'string', format: 'uuid', description: 'Filter by company ID' },
            status: {
              type: 'string',
              enum: ['ACTIVE', 'ON_HOLD', 'COMPLETED', 'CANCELLED', 'ARCHIVED'],
              description: 'Filter by project status',
            },
            stage: {
              type: 'string',
              enum: ['INTAKE', 'QUOTATION', 'STUDY', 'DOCUMENTATION', 'DESIGN', 'VERIFICATION', 'PUBLISHED', 'EXECUTION', 'QA', 'DELIVERED'],
              description: 'Filter by project stage',
            },
            ownerId: { type: 'string', format: 'uuid', description: 'Filter by project owner' },
            dateFrom: { type: 'string', format: 'date-time', description: 'Filter from date' },
            dateTo: { type: 'string', format: 'date-time', description: 'Filter to date' },
            sortBy: {
              type: 'string',
              enum: ['createdAt', 'name', 'status', 'stage', 'priority'],
              default: 'createdAt',
            },
            sortOrder: { type: 'string', enum: ['asc', 'desc'], default: 'desc' },
          },
        },
        response: {
          200: {
            description: 'Projects list retrieved successfully',
            type: 'object',
            properties: {
              success: { type: 'boolean' },
              data: {
                type: 'object',
                properties: {
                  projects: {
                    type: 'array',
                    items: {
                      type: 'object',
                      properties: {
                        id: { type: 'string', format: 'uuid' },
                        companyId: { type: 'string', format: 'uuid' },
                        name: { type: 'string' },
                        code: { type: 'string' },
                        description: { type: 'string' },
                        stage: { type: 'string' },
                        status: { type: 'string' },
                        priority: { type: 'integer' },
                        healthScore: { type: 'number', description: 'Project health score (0-100)' },
                        memberCount: { type: 'integer' },
                        taskCount: { type: 'integer' },
                        documentCount: { type: 'integer' },
                        company: {
                          type: 'object',
                          properties: {
                            id: { type: 'string', format: 'uuid' },
                            name: { type: 'string' },
                            status: { type: 'string' },
                          },
                        },
                        owner: {
                          type: 'object',
                          properties: {
                            id: { type: 'string', format: 'uuid' },
                            name: { type: 'string' },
                            email: { type: 'string', format: 'email' },
                          },
                        },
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
        },
      },
    },
    listProjectsHandler
  );

  // Get project stage distribution
  fastify.get(
    '/charts/stage-distribution',
    {
      preHandler: [fastify.requireAdmin],
      schema: {
        description: 'Get distribution of projects by stage',
        tags: ['Admin - Projects'],
        security: [{ BearerAuth: [] }],
        querystring: {
          type: 'object',
          properties: {
            companyId: { type: 'string', format: 'uuid', description: 'Filter by company' },
            dateFrom: { type: 'string', format: 'date-time', description: 'Filter from date' },
            dateTo: { type: 'string', format: 'date-time', description: 'Filter to date' },
          },
        },
        response: {
          200: {
            description: 'Stage distribution retrieved successfully',
            type: 'object',
            properties: {
              success: { type: 'boolean' },
              data: {
                type: 'object',
                properties: {
                  distribution: {
                    type: 'array',
                    items: {
                      type: 'object',
                      properties: {
                        stage: { type: 'string' },
                        count: { type: 'integer' },
                        percentage: { type: 'string', description: 'Percentage of total' },
                      },
                    },
                  },
                  total: { type: 'integer', description: 'Total projects' },
                },
              },
            },
          },
        },
      },
    },
    getProjectStageDistributionHandler
  );

  // Get project status distribution
  fastify.get(
    '/charts/status-distribution',
    {
      preHandler: [fastify.requireAdmin],
      schema: {
        description: 'Get distribution of projects by status',
        tags: ['Admin - Projects'],
        security: [{ BearerAuth: [] }],
        querystring: {
          type: 'object',
          properties: {
            companyId: { type: 'string', format: 'uuid', description: 'Filter by company' },
            dateFrom: { type: 'string', format: 'date-time', description: 'Filter from date' },
            dateTo: { type: 'string', format: 'date-time', description: 'Filter to date' },
          },
        },
        response: {
          200: {
            description: 'Status distribution retrieved successfully',
            type: 'object',
            properties: {
              success: { type: 'boolean' },
              data: {
                type: 'object',
                properties: {
                  distribution: {
                    type: 'array',
                    items: {
                      type: 'object',
                      properties: {
                        status: { type: 'string' },
                        count: { type: 'integer' },
                        percentage: { type: 'string', description: 'Percentage of total' },
                      },
                    },
                  },
                  total: { type: 'integer', description: 'Total projects' },
                },
              },
            },
          },
        },
      },
    },
    getProjectStatusDistributionHandler
  );

  // Get project details
  fastify.get(
    '/:id',
    {
      preHandler: [fastify.requireAdmin],
      schema: {
        description: 'Get detailed project information by ID',
        tags: ['Admin - Projects'],
        security: [{ BearerAuth: [] }],
        params: {
          type: 'object',
          required: ['id'],
          properties: {
            id: { type: 'string', format: 'uuid', description: 'Project ID' },
          },
        },
        response: {
          200: {
            description: 'Project details retrieved successfully',
            type: 'object',
            properties: {
              success: { type: 'boolean' },
              data: {
                type: 'object',
                properties: {
                  id: { type: 'string', format: 'uuid' },
                  companyId: { type: 'string', format: 'uuid' },
                  name: { type: 'string' },
                  code: { type: 'string' },
                  description: { type: 'string' },
                  stage: { type: 'string' },
                  status: { type: 'string' },
                  priority: { type: 'integer' },
                  progressPercentage: { type: 'number' },
                  healthScore: { type: 'number' },
                  company: { type: 'object' },
                  owner: { type: 'object' },
                  members: { type: 'array' },
                  assignments: { type: 'array' },
                  stats: {
                    type: 'object',
                    properties: {
                      memberCount: { type: 'integer' },
                      assignmentCount: { type: 'integer' },
                      documentCount: { type: 'integer' },
                      taskCount: { type: 'integer' },
                      designCount: { type: 'integer' },
                      testCaseCount: { type: 'integer' },
                      queryCount: { type: 'integer' },
                      conflictCount: { type: 'integer' },
                    },
                  },
                  createdAt: { type: 'string', format: 'date-time' },
                  updatedAt: { type: 'string', format: 'date-time' },
                },
              },
            },
          },
          404: {
            description: 'Project not found',
            type: 'object',
            properties: {
              success: { type: 'boolean' },
              code: { type: 'string' },
              message: { type: 'string' },
            },
          },
        },
      },
    },
    getProjectDetailsHandler
  );
}
