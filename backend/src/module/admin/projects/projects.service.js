/**
 * Projects Service
 * Business logic for project oversight and analytics
 */

import * as projectsRepository from './projects.repository.js';
import {
  listProjectsQuerySchema,
  projectDistributionQuerySchema,
  uuidSchema,
} from '../../../validators/admin.validator.js';

/**
 * List projects with filters and pagination
 * @param {Object} query - Query parameters
 * @returns {Promise<Object>}
 */
export async function listProjects(query) {
  const validated = listProjectsQuerySchema.parse(query);

  // Convert date strings to Date objects if provided
  const params = { ...validated };
  if (validated.dateFrom) {
    params.dateFrom = new Date(validated.dateFrom);
  }
  if (validated.dateTo) {
    params.dateTo = new Date(validated.dateTo);
  }

  const result = await projectsRepository.findProjects(params);

  // Calculate project health scores for each project
  const projectsWithHealth = result.projects.map((project) => {
    const healthScore = calculateProjectHealth(project);
    return {
      ...project,
      healthScore,
      memberCount: project._count.members,
      taskCount: project._count.tasks,
      documentCount: project._count.documents,
    };
  });

  return {
    success: true,
    data: {
      projects: projectsWithHealth,
      pagination: {
        page: result.page,
        limit: result.limit,
        total: result.total,
        totalPages: result.totalPages,
      },
    },
  };
}

/**
 * Get project details by ID
 * @param {string} projectId - Project UUID
 * @returns {Promise<Object>}
 */
export async function getProjectDetails(projectId) {
  const validatedId = uuidSchema.parse(projectId);

  const project = await projectsRepository.findProjectById(validatedId);

  if (!project) {
    throw {
      statusCode: 404,
      code: 'PROJECT_NOT_FOUND',
      message: 'Project not found',
    };
  }

  // Calculate progress percentage based on stage
  const progressPercentage = calculateProgressPercentage(project.stage);

  // Calculate health score
  const healthScore = calculateProjectHealth(project);

  return {
    success: true,
    data: {
      ...project,
      progressPercentage,
      healthScore,
      stats: {
        memberCount: project._count.members,
        assignmentCount: project._count.assignments,
        documentCount: project._count.documents,
        taskCount: project._count.tasks,
        designCount: project._count.designs,
        testCaseCount: project._count.testCases,
        queryCount: project._count.queries,
        conflictCount: project._count.conflicts,
      },
    },
  };
}

/**
 * Get project stage distribution
 * @param {Object} query - Query parameters
 * @returns {Promise<Object>}
 */
export async function getProjectStageDistribution(query) {
  const validated = projectDistributionQuerySchema.parse(query);

  // Convert date strings to Date objects if provided
  const params = {};
  if (validated.companyId) {
    params.companyId = validated.companyId;
  }
  if (validated.dateFrom) {
    params.dateFrom = new Date(validated.dateFrom);
  }
  if (validated.dateTo) {
    params.dateTo = new Date(validated.dateTo);
  }

  const distribution = await projectsRepository.getProjectStageDistribution(params);

  // Calculate total and percentages
  const total = distribution.reduce((sum, item) => sum + item.count, 0);
  const distributionWithPercentage = distribution.map((item) => ({
    ...item,
    percentage: total > 0 ? ((item.count / total) * 100).toFixed(2) : '0.00',
  }));

  return {
    success: true,
    data: {
      distribution: distributionWithPercentage,
      total,
    },
  };
}

/**
 * Get project status distribution
 * @param {Object} query - Query parameters
 * @returns {Promise<Object>}
 */
export async function getProjectStatusDistribution(query) {
  const validated = projectDistributionQuerySchema.parse(query);

  // Convert date strings to Date objects if provided
  const params = {};
  if (validated.companyId) {
    params.companyId = validated.companyId;
  }
  if (validated.dateFrom) {
    params.dateFrom = new Date(validated.dateFrom);
  }
  if (validated.dateTo) {
    params.dateTo = new Date(validated.dateTo);
  }

  const distribution = await projectsRepository.getProjectStatusDistribution(params);

  // Calculate total and percentages
  const total = distribution.reduce((sum, item) => sum + item.count, 0);
  const distributionWithPercentage = distribution.map((item) => ({
    ...item,
    percentage: total > 0 ? ((item.count / total) * 100).toFixed(2) : '0.00',
  }));

  return {
    success: true,
    data: {
      distribution: distributionWithPercentage,
      total,
    },
  };
}

/**
 * Calculate project health score (0-100)
 * Based on various project metrics
 * @param {Object} project - Project object
 * @returns {number}
 */
function calculateProjectHealth(project) {
  let score = 100;

  // Status penalties
  if (project.status === 'ON_HOLD') {
    score -= 20;
  } else if (project.status === 'CANCELLED') {
    score -= 50;
  } else if (project.status === 'ARCHIVED') {
    score -= 30;
  }

  // Check for overdue projects (if target end date is past)
  if (project.targetEndDate && project.status === 'ACTIVE') {
    const now = new Date();
    if (now > project.targetEndDate) {
      const daysOverdue = Math.floor((now - project.targetEndDate) / (1000 * 60 * 60 * 24));
      score -= Math.min(daysOverdue * 2, 30); // Max 30 point penalty
    }
  }

  // Low member count penalty
  if (project._count && project._count.members < 2) {
    score -= 10;
  }

  // Stage-based adjustments
  if (project.stage === 'DELIVERED') {
    score = Math.max(score, 90); // Delivered projects should be healthy
  } else if (project.stage === 'INTAKE') {
    score = Math.max(score, 70); // New projects are reasonably healthy
  }

  return Math.max(0, Math.min(100, score));
}

/**
 * Calculate progress percentage based on stage
 * @param {string} stage - Project stage
 * @returns {number}
 */
function calculateProgressPercentage(stage) {
  const stageProgress = {
    INTAKE: 5,
    QUOTATION: 10,
    STUDY: 20,
    DOCUMENTATION: 35,
    DESIGN: 50,
    VERIFICATION: 60,
    PUBLISHED: 70,
    EXECUTION: 85,
    QA: 95,
    DELIVERED: 100,
  };

  return stageProgress[stage] || 0;
}
