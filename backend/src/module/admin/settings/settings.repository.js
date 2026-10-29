import { prisma } from '../../../config/prisma.js';

/**
 * Find all platform settings
 * @returns {Promise<Array>}
 */
export async function findAllSettings() {
  const settings = await prisma.platformSettings.findMany({
    orderBy: [
      { category: 'asc' },
      { key: 'asc' },
    ],
  });

  return settings;
}

/**
 * Find setting by key
 * @param {string} key - Setting key
 * @returns {Promise<Object|null>}
 */
export async function findSettingByKey(key) {
  const setting = await prisma.platformSettings.findUnique({
    where: { key },
  });

  return setting;
}

/**
 * Update or create setting
 * @param {string} key - Setting key
 * @param {any} value - Setting value (JSON)
 * @param {string} description - Optional description
 * @param {string} category - Optional category
 * @returns {Promise<Object>}
 */
export async function updateSetting(key, value, description, category) {
  const setting = await prisma.platformSettings.upsert({
    where: { key },
    update: {
      value,
      description,
      category,
      updatedAt: new Date(),
    },
    create: {
      key,
      value,
      description,
      category,
    },
  });

  return setting;
}

/**
 * List feature flags (settings with key starting with 'feature_')
 * @returns {Promise<Array>}
 */
export async function listFeatureFlags() {
  const flags = await prisma.platformSettings.findMany({
    where: {
      key: {
        startsWith: 'feature_',
      },
    },
    orderBy: {
      key: 'asc',
    },
  });

  return flags;
}

/**
 * Toggle feature flag active status
 * @param {string} key - Feature flag key
 * @param {boolean} isActive - Active status
 * @returns {Promise<Object>}
 */
export async function toggleFeatureFlag(key, isActive) {
  const flag = await prisma.platformSettings.update({
    where: { key },
    data: {
      isActive,
      updatedAt: new Date(),
    },
  });

  return flag;
}

/**
 * Check if setting exists
 * @param {string} key - Setting key
 * @returns {Promise<boolean>}
 */
export async function settingExists(key) {
  const count = await prisma.platformSettings.count({
    where: { key },
  });

  return count > 0;
}
