/**
 * Operations Repository
 * Raw queries for health checks, database stats, and system monitoring
 */

import { prisma } from '../../../config/prisma.js';
import { redis } from '../../../config/redis.js';
import { minioClient } from '../../../config/minio.js';
import { env } from '../../../config/env.js';

/**
 * Check database health
 * @returns {Promise<Object>}
 */
export async function checkDatabaseHealth() {
  const startTime = Date.now();
  
  try {
    await prisma.$queryRaw`SELECT 1`;
    const latency = Date.now() - startTime;
    
    return {
      status: latency < 100 ? 'healthy' : latency < 500 ? 'degraded' : 'slow',
      latency,
      connected: true,
    };
  } catch (error) {
    return {
      status: 'down',
      latency: Date.now() - startTime,
      connected: false,
      error: error.message,
    };
  }
}

/**
 * Check Redis health
 * @returns {Promise<Object>}
 */
export async function checkRedisHealth() {
  const startTime = Date.now();
  
  try {
    if (redis.status !== 'ready') {
      return {
        status: 'down',
        latency: 0,
        connected: false,
        redisStatus: redis.status,
      };
    }
    
    await redis.ping();
    const latency = Date.now() - startTime;
    
    return {
      status: latency < 50 ? 'healthy' : latency < 200 ? 'degraded' : 'slow',
      latency,
      connected: true,
      redisStatus: redis.status,
    };
  } catch (error) {
    return {
      status: 'down',
      latency: Date.now() - startTime,
      connected: false,
      error: error.message,
      redisStatus: redis.status,
    };
  }
}

/**
 * Check MinIO storage health
 * @returns {Promise<Object>}
 */
export async function checkStorageHealth() {
  const startTime = Date.now();
  
  try {
    const docsBucket = env.MINIO_BUCKET_DOCS;
    const exists = await minioClient.bucketExists(docsBucket);
    const latency = Date.now() - startTime;
    
    return {
      status: exists ? 'healthy' : 'degraded',
      latency,
      connected: true,
      bucketsAccessible: exists,
    };
  } catch (error) {
    return {
      status: 'down',
      latency: Date.now() - startTime,
      connected: false,
      error: error.message,
    };
  }
}

/**
 * Get database statistics
 * @returns {Promise<Object>}
 */
export async function getDatabaseStatistics() {
  try {
    // Get database stats from PostgreSQL
    const stats = await prisma.$queryRaw`
      SELECT 
        numbackends as active_connections,
        xact_commit as transactions_committed,
        xact_rollback as transactions_rolled_back,
        blks_read as disk_blocks_read,
        blks_hit as cache_blocks_hit,
        tup_returned as rows_returned,
        tup_fetched as rows_fetched,
        tup_inserted as rows_inserted,
        tup_updated as rows_updated,
        tup_deleted as rows_deleted
      FROM pg_stat_database 
      WHERE datname = current_database()
    `;

    const dbStats = stats[0] || {};
    
    // Calculate cache hit ratio
    const totalBlocks = Number(dbStats.disk_blocks_read || 0) + Number(dbStats.cache_blocks_hit || 0);
    const cacheHitRatio = totalBlocks > 0 
      ? ((Number(dbStats.cache_blocks_hit || 0) / totalBlocks) * 100).toFixed(2)
      : 0;

    // Get table sizes
    const tableSizes = await prisma.$queryRaw`
      SELECT 
        schemaname,
        tablename,
        pg_size_pretty(pg_total_relation_size(schemaname||'.'||tablename)) AS size,
        pg_total_relation_size(schemaname||'.'||tablename) AS size_bytes
      FROM pg_tables
      WHERE schemaname = 'public'
      ORDER BY pg_total_relation_size(schemaname||'.'||tablename) DESC
      LIMIT 10
    `;

    return {
      activeConnections: Number(dbStats.active_connections || 0),
      transactions: {
        committed: Number(dbStats.transactions_committed || 0),
        rolledBack: Number(dbStats.transactions_rolled_back || 0),
      },
      diskIO: {
        blocksRead: Number(dbStats.disk_blocks_read || 0),
        cacheHits: Number(dbStats.cache_blocks_hit || 0),
        cacheHitRatio: `${cacheHitRatio}%`,
      },
      rows: {
        returned: Number(dbStats.rows_returned || 0),
        fetched: Number(dbStats.rows_fetched || 0),
        inserted: Number(dbStats.rows_inserted || 0),
        updated: Number(dbStats.rows_updated || 0),
        deleted: Number(dbStats.rows_deleted || 0),
      },
      topTables: tableSizes.map((table) => ({
        schema: table.schemaname,
        table: table.tablename,
        size: table.size,
        sizeBytes: Number(table.size_bytes),
      })),
    };
  } catch (error) {
    throw new Error(`Failed to get database statistics: ${error.message}`);
  }
}

/**
 * Get storage usage report
 * @returns {Promise<Object>}
 */
export async function getStorageUsageReport() {
  try {
    // Aggregate FileAsset storage by company
    const storageByCompany = await prisma.fileAsset.groupBy({
      by: ['companyId'],
      _sum: {
        fileSize: true,
      },
      _count: {
        id: true,
      },
    });

    // Get company details and plan limits
    const companyIds = storageByCompany.map((s) => s.companyId);
    const companies = await prisma.company.findMany({
      where: {
        id: { in: companyIds },
      },
      select: {
        id: true,
        name: true,
        subscriptions: {
          where: {
            status: 'ACTIVE',
          },
          select: {
            plan: {
              select: {
                id: true,
                name: true,
                limits: {
                  where: {
                    code: 'STORAGE',
                  },
                  select: {
                    value: true,
                  },
                },
              },
            },
          },
        },
      },
    });

    // Map storage data with company details
    const storageReport = storageByCompany.map((storage) => {
      const company = companies.find((c) => c.id === storage.companyId);
      const totalBytes = Number(storage._sum.fileSize || 0);
      const fileCount = storage._count.id;

      // Get storage limit from active subscription
      let storageLimit = null;
      let planName = null;
      
      if (company?.subscriptions?.[0]?.plan) {
        planName = company.subscriptions[0].plan.name;
        const limit = company.subscriptions[0].plan.limits?.[0];
        if (limit) {
          storageLimit = Number(limit.value);
        }
      }

      // Calculate percentage used
      let percentageUsed = 0;
      if (storageLimit && storageLimit > 0) {
        percentageUsed = ((totalBytes / storageLimit) * 100).toFixed(2);
      }

      return {
        companyId: storage.companyId,
        companyName: company?.name || 'Unknown',
        planName: planName || 'No active plan',
        fileCount,
        totalBytes,
        totalMB: (totalBytes / (1024 * 1024)).toFixed(2),
        totalGB: (totalBytes / (1024 * 1024 * 1024)).toFixed(2),
        storageLimitBytes: storageLimit,
        storageLimitGB: storageLimit ? (storageLimit / (1024 * 1024 * 1024)).toFixed(2) : null,
        percentageUsed: storageLimit ? `${percentageUsed}%` : 'N/A',
        isNearLimit: storageLimit && percentageUsed >= 80,
        isOverLimit: storageLimit && percentageUsed >= 100,
      };
    });

    // Sort by usage (highest first)
    storageReport.sort((a, b) => b.totalBytes - a.totalBytes);

    // Calculate totals
    const totalStorage = storageReport.reduce((sum, r) => sum + r.totalBytes, 0);
    const totalFiles = storageReport.reduce((sum, r) => sum + r.fileCount, 0);

    return {
      companies: storageReport.slice(0, 10), // Top 10
      summary: {
        totalCompanies: storageReport.length,
        totalFiles,
        totalBytes: totalStorage,
        totalGB: (totalStorage / (1024 * 1024 * 1024)).toFixed(2),
        companiesNearLimit: storageReport.filter((r) => r.isNearLimit).length,
        companiesOverLimit: storageReport.filter((r) => r.isOverLimit).length,
      },
    };
  } catch (error) {
    throw new Error(`Failed to get storage usage report: ${error.message}`);
  }
}

/**
 * Get background job status (mock implementation - no BackgroundJob model exists)
 * @returns {Promise<Object>}
 */
export async function getBackgroundJobStatus() {
  // Since BackgroundJob model doesn't exist, return mock data
  // In a real implementation, this would query a job queue (BullMQ, etc.)
  return {
    pending: 0,
    running: 0,
    completed: 0,
    failed: 0,
    total: 0,
    lastProcessedAt: null,
    note: 'Background job tracking not configured',
  };
}

/**
 * Retry background job (mock implementation - no BackgroundJob model exists)
 * @param {string} jobId - Job UUID
 * @returns {Promise<Object>}
 */
export async function retryBackgroundJob(jobId) {
  // Since BackgroundJob model doesn't exist, return mock response
  // In a real implementation, this would update job status and trigger retry
  return {
    jobId,
    status: 'NOT_AVAILABLE',
    message: 'Background job system not configured',
    note: 'To enable job retry functionality, implement a job queue system (e.g., BullMQ)',
  };
}
