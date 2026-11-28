/**
 * Dashboard Controller
 * HTTP handlers for dashboard metrics and analytics endpoints
 */

import * as dashboardService from './dashboard.service.js';
import { successResponse, errorResponse } from '../../../utils/response.js';
import { prisma } from '../../../config/prisma.js';

/**
 * Get dashboard summary (legacy endpoint from MODULE 5)
 * GET /api/v1/admin/dashboard/summary
 */
export async function getDashboardSummaryHandler(req, reply) {
  try {
    const [
      totalCompanies,
      activeCompanies,
      suspendedCompanies,
      pendingCompanies,
      totalUsers,
      totalProjects,
      activeSubscriptions,
    ] = await Promise.all([
      prisma.company.count({ where: { deletedAt: null } }),
      prisma.company.count({ where: { status: 'ACTIVE', deletedAt: null } }),
      prisma.company.count({ where: { status: 'SUSPENDED', deletedAt: null } }),
      prisma.company.count({ where: { status: 'PENDING', deletedAt: null } }),
      prisma.user.count({ where: { deletedAt: null } }),
      prisma.project.count(),
      prisma.subscription.count({ where: { status: 'ACTIVE' } }),
    ]);

    const statistics = {
      totalCompanies,
      activeCompanies,
      suspendedCompanies,
      pendingCompanies,
      totalUsers,
      totalProjects,
      activeSubscriptions,
    };

    return reply.code(200).send(
      successResponse(
        {
          statistics,
          timestamp: new Date().toISOString(),
        },
        'Dashboard summary retrieved successfully'
      )
    );
  } catch (error) {
    req.log.error(error, 'Error fetching dashboard summary');
    return reply.code(500).send(
      errorResponse('Failed to retrieve dashboard summary', error.message)
    );
  }
}

/**
 * Get company growth metrics
 * GET /api/v1/admin/dashboard/metrics/company-growth
 */
export async function getCompanyGrowthMetricsHandler(req, reply) {
  try {
    const metrics = await dashboardService.getCompanyGrowthMetrics(req.query);
    
    return reply.code(200).send(
      successResponse('Company growth metrics retrieved successfully', metrics)
    );
  } catch (error) {
    req.log.error(error, 'Error fetching company growth metrics');
    
    if (error.name === 'ZodError') {
      return reply.code(400).send(
        errorResponse('Validation error', error.errors)
      );
    }

    return reply.code(500).send(
      errorResponse('Failed to fetch company growth metrics', error.message)
    );
  }
}

/**
 * Get user growth metrics
 * GET /api/v1/admin/dashboard/metrics/user-growth
 */
export async function getUserGrowthMetricsHandler(req, reply) {
  try {
    const metrics = await dashboardService.getUserGrowthMetrics(req.query);
    
    return reply.code(200).send(
      successResponse('User growth metrics retrieved successfully', metrics)
    );
  } catch (error) {
    req.log.error(error, 'Error fetching user growth metrics');
    
    if (error.name === 'ZodError') {
      return reply.code(400).send(
        errorResponse('Validation error', error.errors)
      );
    }

    return reply.code(500).send(
      errorResponse('Failed to fetch user growth metrics', error.message)
    );
  }
}

/**
 * Get project growth metrics
 * GET /api/v1/admin/dashboard/metrics/project-growth
 */
export async function getProjectGrowthMetricsHandler(req, reply) {
  try {
    const metrics = await dashboardService.getProjectGrowthMetrics(req.query);
    
    return reply.code(200).send(
      successResponse('Project growth metrics retrieved successfully', metrics)
    );
  } catch (error) {
    req.log.error(error, 'Error fetching project growth metrics');
    
    if (error.name === 'ZodError') {
      return reply.code(400).send(
        errorResponse('Validation error', error.errors)
      );
    }

    return reply.code(500).send(
      errorResponse('Failed to fetch project growth metrics', error.message)
    );
  }
}

/**
 * Get revenue overview with MRR/ARR analytics
 * GET /api/v1/admin/dashboard/analytics/revenue
 */
export async function getRevenueOverviewHandler(req, reply) {
  try {
    const revenue = await dashboardService.getRevenueOverview(req.query);
    
    return reply.code(200).send(
      successResponse('Revenue overview retrieved successfully', revenue)
    );
  } catch (error) {
    req.log.error(error, 'Error fetching revenue overview');
    
    if (error.name === 'ZodError') {
      return reply.code(400).send(
        errorResponse('Validation error', error.errors)
      );
    }

    return reply.code(500).send(
      errorResponse('Failed to fetch revenue overview', error.message)
    );
  }
}

/**
 * Get subscription chart data
 * GET /api/v1/admin/dashboard/charts/subscriptions
 */
export async function getSubscriptionChartDataHandler(req, reply) {
  try {
    const chartData = await dashboardService.getSubscriptionChartData(req.query);
    
    return reply.code(200).send(
      successResponse('Subscription chart data retrieved successfully', chartData)
    );
  } catch (error) {
    req.log.error(error, 'Error fetching subscription chart data');
    
    if (error.name === 'ZodError') {
      return reply.code(400).send(
        errorResponse('Validation error', error.errors)
      );
    }

    return reply.code(500).send(
      errorResponse('Failed to fetch subscription chart data', error.message)
    );
  }
}

/**
 * Get recent activity feed
 * GET /api/v1/admin/dashboard/activity
 */
export async function getRecentActivityFeedHandler(req, reply) {
  try {
    const activityFeed = await dashboardService.getRecentActivityFeed(req.query);
    
    return reply.code(200).send(
      successResponse('Activity feed retrieved successfully', activityFeed)
    );
  } catch (error) {
    req.log.error(error, 'Error fetching activity feed');
    
    if (error.name === 'ZodError') {
      return reply.code(400).send(
        errorResponse('Validation error', error.errors)
      );
    }

    return reply.code(500).send(
      errorResponse('Failed to fetch activity feed', error.message)
    );
  }
}
