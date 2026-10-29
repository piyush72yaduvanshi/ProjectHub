/**
 * Operations Routes
 * Routes for system health monitoring and operational tasks
 */

import * as operationsController from './operations.controller.js';

export default async function operationsRoutes(fastify, options) {
  // ============================================================================
  // GET /health - Service health checks
  // ============================================================================
  fastify.get(
    '/health',
    {
      preHandler: [fastify.requireAdmin],
      schema: {
        description: 'Get service health checks (database, Redis, storage)',
        tags: ['Admin - Operations'],
        querystring: {
          type: 'object',
          properties: {
            checkType: {
              type: 'string',
              enum: ['all', 'database', 'redis', 'storage'],
              default: 'all',
              description: 'Type of health check to perform',
            },
            includeDetails: {
              type: 'string',
              enum: ['true', 'false'],
              default: 'false',
              description: 'Include detailed error information',
            },
          },
        },
        response: {
          200: {
            type: 'object',
            properties: {
              success: { type: 'boolean' },
              message: { type: 'string' },
              data: {
                type: 'object',
                properties: {
                  overall: {
                    type: 'string',
                    enum: ['healthy', 'degraded', 'down'],
                  },
                  timestamp: { type: 'string' },
                  checks: {
                    type: 'object',
                    additionalProperties: true,
                  },
                },
              },
            },
          },
        },
      },
    },
    operationsController.getServiceHealthChecksHandler
  );

  // ============================================================================
  // GET /database/stats - Database statistics
  // ============================================================================
  fastify.get(
    '/database/stats',
    {
      preHandler: [fastify.requireAdmin],
      schema: {
        description: 'Get database statistics (connections, transactions, cache hit ratio)',
        tags: ['Admin - Operations'],
        response: {
          200: {
            type: 'object',
            properties: {
              success: { type: 'boolean' },
              message: { type: 'string' },
              data: {
                type: 'object',
                properties: {
                  database: {
                    type: 'object',
                    properties: {
                      connections: {
                        type: 'object',
                        properties: {
                          active: { type: 'number' },
                          maxConnections: { type: 'number' },
                          utilization: { type: 'string' },
                        },
                      },
                      transactions: {
                        type: 'object',
                        properties: {
                          committed: { type: 'number' },
                          rolledBack: { type: 'number' },
                        },
                      },
                      diskIO: {
                        type: 'object',
                        properties: {
                          blocksRead: { type: 'number' },
                          cacheHits: { type: 'number' },
                          cacheHitRatio: { type: 'string' },
                        },
                      },
                      rows: {
                        type: 'object',
                        properties: {
                          returned: { type: 'number' },
                          fetched: { type: 'number' },
                          inserted: { type: 'number' },
                          updated: { type: 'number' },
                          deleted: { type: 'number' },
                        },
                      },
                      topTables: {
                        type: 'array',
                        items: {
                          type: 'object',
                          properties: {
                            schema: { type: 'string' },
                            table: { type: 'string' },
                            size: { type: 'string' },
                            sizeBytes: { type: 'number' },
                          },
                        },
                      },
                    },
                  },
                  retrievedAt: { type: 'string' },
                },
              },
            },
          },
        },
      },
    },
    operationsController.getDatabaseStatisticsHandler
  );

  // ============================================================================
  // GET /storage/usage - Storage usage report
  // ============================================================================
  fastify.get(
    '/storage/usage',
    {
      preHandler: [fastify.requireAdmin],
      schema: {
        description: 'Get storage usage report by company',
        tags: ['Admin - Operations'],
        response: {
          200: {
            type: 'object',
            properties: {
              success: { type: 'boolean' },
              message: { type: 'string' },
              data: {
                type: 'object',
                properties: {
                  topCompanies: {
                    type: 'array',
                    items: {
                      type: 'object',
                      properties: {
                        companyId: { type: 'string' },
                        companyName: { type: 'string' },
                        planName: { type: 'string' },
                        fileCount: { type: 'number' },
                        totalBytes: { type: 'number' },
                        totalMB: { type: 'string' },
                        totalGB: { type: 'string' },
                        storageLimitBytes: { type: ['number', 'null'] },
                        storageLimitGB: { type: ['string', 'null'] },
                        percentageUsed: { type: 'string' },
                        isNearLimit: { type: 'boolean' },
                        isOverLimit: { type: 'boolean' },
                      },
                    },
                  },
                  summary: {
                    type: 'object',
                    properties: {
                      totalCompanies: { type: 'number' },
                      totalFiles: { type: 'number' },
                      totalBytes: { type: 'number' },
                      totalGB: { type: 'string' },
                      companiesNearLimit: { type: 'number' },
                      companiesOverLimit: { type: 'number' },
                    },
                  },
                  alerts: {
                    type: 'object',
                    properties: {
                      nearLimit: { type: 'array', items: { type: 'object' } },
                      overLimit: { type: 'array', items: { type: 'object' } },
                    },
                  },
                  retrievedAt: { type: 'string' },
                },
              },
            },
          },
        },
      },
    },
    operationsController.getStorageUsageReportHandler
  );

  // ============================================================================
  // GET /jobs/status - Background job status
  // ============================================================================
  fastify.get(
    '/jobs/status',
    {
      preHandler: [fastify.requireAdmin],
      schema: {
        description: 'Get background job queue status',
        tags: ['Admin - Operations'],
        response: {
          200: {
            type: 'object',
            properties: {
              success: { type: 'boolean' },
              message: { type: 'string' },
              data: {
                type: 'object',
                properties: {
                  jobs: {
                    type: 'object',
                    properties: {
                      pending: { type: 'number' },
                      running: { type: 'number' },
                      completed: { type: 'number' },
                      failed: { type: 'number' },
                      total: { type: 'number' },
                      lastProcessedAt: { type: ['string', 'null'] },
                      note: { type: 'string' },
                    },
                  },
                  health: {
                    type: 'object',
                    properties: {
                      failureRate: { type: 'string' },
                      isHealthy: { type: 'boolean' },
                      status: { type: 'string' },
                    },
                  },
                  lastProcessedAt: { type: ['string', 'null'] },
                  note: { type: 'string' },
                  retrievedAt: { type: 'string' },
                },
              },
            },
          },
        },
      },
    },
    operationsController.getBackgroundJobStatusHandler
  );

  // ============================================================================
  // POST /jobs/:jobId/retry - Retry background job
  // ============================================================================
  fastify.post(
    '/jobs/:jobId/retry',
    {
      preHandler: [fastify.requireSuperAdmin],
      schema: {
        description: 'Retry a failed background job (SUPER_ADMIN only)',
        tags: ['Admin - Operations'],
        params: {
          type: 'object',
          required: ['jobId'],
          properties: {
            jobId: {
              type: 'string',
              format: 'uuid',
              description: 'Job UUID',
            },
          },
        },
        body: {
          type: 'object',
          properties: {
            retryCount: {
              type: 'number',
              minimum: 1,
              maximum: 5,
              default: 1,
              description: 'Number of retry attempts',
            },
          },
        },
        response: {
          200: {
            type: 'object',
            properties: {
              success: { type: 'boolean' },
              message: { type: 'string' },
              data: {
                type: 'object',
                properties: {
                  jobId: { type: 'string' },
                  status: { type: 'string' },
                  message: { type: 'string' },
                  note: { type: 'string' },
                  retriedAt: { type: 'string' },
                },
              },
            },
          },
        },
      },
    },
    operationsController.retryBackgroundJobHandler
  );
}
