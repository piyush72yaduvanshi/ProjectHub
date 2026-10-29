/**
 * Platform Settings Routes
 * Route definitions for platform settings and feature flags
 */

import * as settingsController from './settings.controller.js';

export default async function settingsRoutes(fastify, options) {
  /**
   * View all platform settings (SUPER_ADMIN only)
   * GET /
   */
  fastify.get(
    '/',
    {
      preHandler: [fastify.requireSuperAdmin],
      schema: {
        tags: ['Admin - Platform Settings'],
        summary: 'View all platform settings (SUPER_ADMIN only)',
        description: 'Retrieve all platform settings grouped by category',
        response: {
          200: {
            type: 'object',
            properties: {
              success: { type: 'boolean', example: true },
              message: { type: 'string' },
              data: {
                type: 'object',
                properties: {
                  categories: {
                    type: 'array',
                    items: { type: 'string' },
                    description: 'List of setting categories',
                  },
                  settings: {
                    type: 'object',
                    description: 'Settings grouped by category',
                    additionalProperties: {
                      type: 'array',
                      items: {
                        type: 'object',
                        properties: {
                          id: { type: 'string', format: 'uuid' },
                          key: { type: 'string' },
                          value: { 
                            description: 'Setting value (JSON)',
                          },
                          description: { type: 'string', nullable: true },
                          isActive: { type: 'boolean' },
                          createdAt: { type: 'string', format: 'date-time' },
                          updatedAt: { type: 'string', format: 'date-time' },
                        },
                      },
                    },
                  },
                  total: { type: 'number' },
                },
              },
            },
          },
        },
      },
    },
    settingsController.viewPlatformSettingsHandler
  );

  /**
   * Update platform setting (SUPER_ADMIN only)
   * PATCH /:key
   */
  fastify.patch(
    '/:key',
    {
      preHandler: [fastify.requireSuperAdmin],
      schema: {
        tags: ['Admin - Platform Settings'],
        summary: 'Update platform setting (SUPER_ADMIN only)',
        description: 'Update or create a platform setting by key',
        params: {
          type: 'object',
          required: ['key'],
          properties: {
            key: { 
              type: 'string', 
              description: 'Setting key (alphanumeric, underscore, hyphen, dot)',
              pattern: '^[a-zA-Z0-9_.-]+$',
            },
          },
        },
        body: {
          type: 'object',
          required: ['value'],
          properties: {
            value: { 
              description: 'Setting value (can be any JSON type)',
            },
            description: { 
              type: 'string', 
              maxLength: 500,
              description: 'Optional description of the setting',
            },
            category: { 
              type: 'string', 
              maxLength: 100,
              description: 'Optional category for grouping',
            },
          },
        },
        response: {
          200: {
            type: 'object',
            properties: {
              success: { type: 'boolean', example: true },
              message: { type: 'string' },
              data: {
                type: 'object',
                properties: {
                  id: { type: 'string', format: 'uuid' },
                  key: { type: 'string' },
                  value: { description: 'Setting value' },
                  description: { type: 'string', nullable: true },
                  category: { type: 'string', nullable: true },
                  isActive: { type: 'boolean' },
                  updatedAt: { type: 'string', format: 'date-time' },
                  action: { type: 'string', enum: ['created', 'updated'] },
                },
              },
            },
          },
        },
      },
    },
    settingsController.updatePlatformSettingHandler
  );

  /**
   * List all feature flags
   * GET /feature-flags
   */
  fastify.get(
    '/feature-flags',
    {
      preHandler: [fastify.requireAdmin],
      schema: {
        tags: ['Admin - Platform Settings'],
        summary: 'List all feature flags',
        description: 'Retrieve all feature flags (settings with key starting with "feature_")',
        response: {
          200: {
            type: 'object',
            properties: {
              success: { type: 'boolean', example: true },
              message: { type: 'string' },
              data: {
                type: 'object',
                properties: {
                  flags: {
                    type: 'array',
                    items: {
                      type: 'object',
                      properties: {
                        id: { type: 'string', format: 'uuid' },
                        key: { type: 'string' },
                        value: { description: 'Feature flag value' },
                        description: { type: 'string', nullable: true },
                        isActive: { type: 'boolean' },
                        createdAt: { type: 'string', format: 'date-time' },
                        updatedAt: { type: 'string', format: 'date-time' },
                      },
                    },
                  },
                  total: { type: 'number' },
                  enabled: { type: 'number', description: 'Number of enabled flags' },
                  disabled: { type: 'number', description: 'Number of disabled flags' },
                },
              },
            },
          },
        },
      },
    },
    settingsController.listFeatureFlagsHandler
  );

  /**
   * Toggle feature flag (SUPER_ADMIN only)
   * PATCH /feature-flags/:key
   */
  fastify.patch(
    '/feature-flags/:key',
    {
      preHandler: [fastify.requireSuperAdmin],
      schema: {
        tags: ['Admin - Platform Settings'],
        summary: 'Toggle feature flag (SUPER_ADMIN only)',
        description: 'Enable or disable a feature flag',
        params: {
          type: 'object',
          required: ['key'],
          properties: {
            key: { 
              type: 'string', 
              description: 'Feature flag key',
            },
          },
        },
        body: {
          type: 'object',
          required: ['isActive'],
          properties: {
            isActive: { 
              type: 'boolean',
              description: 'Feature flag status: true for enabled, false for disabled',
            },
          },
        },
        response: {
          200: {
            type: 'object',
            properties: {
              success: { type: 'boolean', example: true },
              message: { type: 'string' },
              data: {
                type: 'object',
                properties: {
                  id: { type: 'string', format: 'uuid' },
                  key: { type: 'string' },
                  value: { description: 'Feature flag value' },
                  description: { type: 'string', nullable: true },
                  isActive: { type: 'boolean' },
                  updatedAt: { type: 'string', format: 'date-time' },
                  status: { type: 'string', enum: ['enabled', 'disabled'] },
                },
              },
            },
          },
        },
      },
    },
    settingsController.toggleFeatureFlagHandler
  );
}
