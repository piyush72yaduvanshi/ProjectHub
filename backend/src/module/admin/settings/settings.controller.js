/**
 * Platform Settings Controller
 * HTTP handlers for platform settings and feature flags
 */

import * as settingsService from './settings.service.js';
import { successResponse } from '../../../utils/response.js';
import { ZodError } from 'zod';

/**
 * View all platform settings (SUPER_ADMIN only)
 * GET /api/v1/admin/settings
 */
export async function viewPlatformSettingsHandler(req, reply) {
  try {
    const result = await settingsService.viewPlatformSettings();

    return reply.code(200).send(
      successResponse('Platform settings retrieved successfully', result)
    );
  } catch (error) {
    req.log.error(error);
    return reply.code(500).send({
      success: false,
      code: 'INTERNAL_ERROR',
      message: 'Failed to retrieve platform settings',
    });
  }
}

/**
 * Update platform setting (SUPER_ADMIN only)
 * PATCH /api/v1/admin/settings/:key
 */
export async function updatePlatformSettingHandler(req, reply) {
  try {
    const { key } = req.params;
    const context = {
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    };

    const result = await settingsService.updatePlatformSetting(
      req.admin.id,
      key,
      req.body,
      context
    );

    return reply.code(200).send(
      successResponse(`Platform setting '${key}' ${result.action} successfully`, result)
    );
  } catch (error) {
    if (error instanceof ZodError) {
      return reply.code(400).send({
        success: false,
        code: 'VALIDATION_ERROR',
        message: 'Validation failed',
        errors: error.errors,
      });
    }

    if (error.statusCode === 400) {
      return reply.code(400).send({
        success: false,
        code: 'BAD_REQUEST',
        message: error.message,
      });
    }

    req.log.error(error);
    return reply.code(500).send({
      success: false,
      code: 'INTERNAL_ERROR',
      message: 'Failed to update platform setting',
    });
  }
}

/**
 * List all feature flags
 * GET /api/v1/admin/settings/feature-flags
 */
export async function listFeatureFlagsHandler(req, reply) {
  try {
    const result = await settingsService.listFeatureFlags();

    return reply.code(200).send(
      successResponse('Feature flags retrieved successfully', result)
    );
  } catch (error) {
    req.log.error(error);
    return reply.code(500).send({
      success: false,
      code: 'INTERNAL_ERROR',
      message: 'Failed to retrieve feature flags',
    });
  }
}

/**
 * Toggle feature flag (SUPER_ADMIN only)
 * PATCH /api/v1/admin/settings/feature-flags/:key
 */
export async function toggleFeatureFlagHandler(req, reply) {
  try {
    const { key } = req.params;
    const context = {
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    };

    const result = await settingsService.toggleFeatureFlag(
      req.admin.id,
      key,
      req.body,
      context
    );

    return reply.code(200).send(
      successResponse(`Feature flag '${key}' ${result.status} successfully`, result)
    );
  } catch (error) {
    if (error instanceof ZodError) {
      return reply.code(400).send({
        success: false,
        code: 'VALIDATION_ERROR',
        message: 'Validation failed',
        errors: error.errors,
      });
    }

    if (error.statusCode === 404) {
      return reply.code(404).send({
        success: false,
        code: 'NOT_FOUND',
        message: error.message,
      });
    }

    req.log.error(error);
    return reply.code(500).send({
      success: false,
      code: 'INTERNAL_ERROR',
      message: 'Failed to toggle feature flag',
    });
  }
}
