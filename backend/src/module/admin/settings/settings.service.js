/**
 * Platform Settings Service
 * Business logic for platform-wide settings and feature flags
 */

import * as settingsRepository from './settings.repository.js';
import { createAuditLog } from '../auth/auth.repository.js';
import {
  updateSettingSchema,
  toggleFeatureFlagSchema,
} from '../../../validators/admin.validator.js';

/**
 * View all platform settings grouped by category
 * @returns {Promise<Object>}
 */
export async function viewPlatformSettings() {
  const settings = await settingsRepository.findAllSettings();

  // Group settings by category
  const grouped = settings.reduce((acc, setting) => {
    const category = setting.category || 'General';
    
    if (!acc[category]) {
      acc[category] = [];
    }
    
    acc[category].push({
      id: setting.id,
      key: setting.key,
      value: setting.value,
      description: setting.description,
      isActive: setting.isActive,
      createdAt: setting.createdAt,
      updatedAt: setting.updatedAt,
    });
    
    return acc;
  }, {});

  return {
    categories: Object.keys(grouped).sort(),
    settings: grouped,
    total: settings.length,
  };
}

/**
 * Update platform setting
 * @param {string} adminId - Admin performing the action
 * @param {string} key - Setting key
 * @param {Object} body - Setting data
 * @param {Object} context - Request context (IP, user agent)
 * @returns {Promise<Object>}
 */
export async function updatePlatformSetting(adminId, key, body, context) {
  // Validate request body
  const validated = updateSettingSchema.parse(body);

  // Get old setting value for audit
  const oldSetting = await settingsRepository.findSettingByKey(key);

  // Validate key format (alphanumeric, underscore, hyphen, dot)
  const keyRegex = /^[a-zA-Z0-9_.-]+$/;
  if (!keyRegex.test(key)) {
    const error = new Error('Invalid setting key format. Only alphanumeric, underscore, hyphen, and dot allowed');
    error.statusCode = 400;
    throw error;
  }

  // Update setting
  const updated = await settingsRepository.updateSetting(
    key,
    validated.value,
    validated.description,
    validated.category
  );

  // Create audit log
  await createAuditLog({
    adminId,
    action: oldSetting ? 'UPDATE_PLATFORM_SETTING' : 'CREATE_PLATFORM_SETTING',
    entityType: 'PlatformSettings',
    entityId: updated.id,
    oldValues: oldSetting ? {
      value: oldSetting.value,
      description: oldSetting.description,
      category: oldSetting.category,
    } : null,
    newValues: {
      value: updated.value,
      description: updated.description,
      category: updated.category,
    },
    metadata: {
      key,
      settingType: typeof updated.value,
    },
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  });

  return {
    id: updated.id,
    key: updated.key,
    value: updated.value,
    description: updated.description,
    category: updated.category,
    isActive: updated.isActive,
    updatedAt: updated.updatedAt,
    action: oldSetting ? 'updated' : 'created',
  };
}

/**
 * List all feature flags
 * @returns {Promise<Object>}
 */
export async function listFeatureFlags() {
  const flags = await settingsRepository.listFeatureFlags();

  return {
    flags: flags.map((flag) => ({
      id: flag.id,
      key: flag.key,
      value: flag.value,
      description: flag.description,
      isActive: flag.isActive,
      createdAt: flag.createdAt,
      updatedAt: flag.updatedAt,
    })),
    total: flags.length,
    enabled: flags.filter((f) => f.isActive).length,
    disabled: flags.filter((f) => !f.isActive).length,
  };
}

/**
 * Toggle feature flag
 * @param {string} adminId - Admin performing the action
 * @param {string} key - Feature flag key
 * @param {Object} body - Toggle data
 * @param {Object} context - Request context (IP, user agent)
 * @returns {Promise<Object>}
 */
export async function toggleFeatureFlag(adminId, key, body, context) {
  // Validate request body
  const validated = toggleFeatureFlagSchema.parse(body);

  // Check if feature flag exists
  const exists = await settingsRepository.settingExists(key);
  if (!exists) {
    const error = new Error('Feature flag not found');
    error.statusCode = 404;
    throw error;
  }

  // Get old flag value for audit
  const oldFlag = await settingsRepository.findSettingByKey(key);

  // Toggle feature flag
  const updated = await settingsRepository.toggleFeatureFlag(key, validated.isActive);

  // Create audit log
  await createAuditLog({
    adminId,
    action: 'TOGGLE_FEATURE_FLAG',
    entityType: 'PlatformSettings',
    entityId: updated.id,
    oldValues: {
      isActive: oldFlag.isActive,
    },
    newValues: {
      isActive: updated.isActive,
    },
    metadata: {
      key,
      status: validated.isActive ? 'enabled' : 'disabled',
    },
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  });

  return {
    id: updated.id,
    key: updated.key,
    value: updated.value,
    description: updated.description,
    isActive: updated.isActive,
    updatedAt: updated.updatedAt,
    status: validated.isActive ? 'enabled' : 'disabled',
  };
}
