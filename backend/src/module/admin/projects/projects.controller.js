/**
 * Projects Controller
 * HTTP handlers for project oversight endpoints
 */

import * as projectsService from './projects.service.js';
import { ZodError } from 'zod';

/**
 * List projects with filters and pagination
 * @route GET /api/v1/admin/projects
 */
export async function listProjectsHandler(req, reply) {
  try {
    const result = await projectsService.listProjects(req.query);
    return reply.code(200).send(result);
  } catch (error) {
    if (error instanceof ZodError) {
      return reply.code(400).send({
        success: false,
        code: 'VALIDATION_ERROR',
        message: 'Invalid query parameters',
        errors: error.errors,
      });
    }

    req.log.error(error, 'Error listing projects');
    return reply.code(500).send({
      success: false,
      code: 'INTERNAL_SERVER_ERROR',
      message: 'Failed to list projects',
    });
  }
}

/**
 * Get project details by ID
 * @route GET /api/v1/admin/projects/:id
 */
export async function getProjectDetailsHandler(req, reply) {
  try {
    const { id } = req.params;
    const result = await projectsService.getProjectDetails(id);
    return reply.code(200).send(result);
  } catch (error) {
    if (error instanceof ZodError) {
      return reply.code(400).send({
        success: false,
        code: 'VALIDATION_ERROR',
        message: 'Invalid project ID',
        errors: error.errors,
      });
    }

    if (error.statusCode === 404) {
      return reply.code(404).send({
        success: false,
        code: error.code,
        message: error.message,
      });
    }

    req.log.error(error, 'Error fetching project details');
    return reply.code(500).send({
      success: false,
      code: 'INTERNAL_SERVER_ERROR',
      message: 'Failed to fetch project details',
    });
  }
}

/**
 * Get project stage distribution
 * @route GET /api/v1/admin/projects/charts/stage-distribution
 */
export async function getProjectStageDistributionHandler(req, reply) {
  try {
    const result = await projectsService.getProjectStageDistribution(req.query);
    return reply.code(200).send(result);
  } catch (error) {
    if (error instanceof ZodError) {
      return reply.code(400).send({
        success: false,
        code: 'VALIDATION_ERROR',
        message: 'Invalid query parameters',
        errors: error.errors,
      });
    }

    req.log.error(error, 'Error fetching stage distribution');
    return reply.code(500).send({
      success: false,
      code: 'INTERNAL_SERVER_ERROR',
      message: 'Failed to fetch stage distribution',
    });
  }
}

/**
 * Get project status distribution
 * @route GET /api/v1/admin/projects/charts/status-distribution
 */
export async function getProjectStatusDistributionHandler(req, reply) {
  try {
    const result = await projectsService.getProjectStatusDistribution(req.query);
    return reply.code(200).send(result);
  } catch (error) {
    if (error instanceof ZodError) {
      return reply.code(400).send({
        success: false,
        code: 'VALIDATION_ERROR',
        message: 'Invalid query parameters',
        errors: error.errors,
      });
    }

    req.log.error(error, 'Error fetching status distribution');
    return reply.code(500).send({
      success: false,
      code: 'INTERNAL_SERVER_ERROR',
      message: 'Failed to fetch status distribution',
    });
  }
}
