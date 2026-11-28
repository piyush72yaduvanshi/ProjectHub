import bcrypt from 'bcryptjs';

/**
 * Hash a plain-text password using bcrypt
 * @param {string} password - Plain-text password
 * @returns {Promise<string>} Hashed password
 */
export const hashPassword = async (password) => {
  const saltRounds = 10;
  return await bcrypt.hash(password, saltRounds);
};

/**
 * Compare a plain-text password with a bcrypt hash
 * @param {string} password - Plain-text password
 * @param {string} passwordHash - Bcrypt hash
 * @returns {Promise<boolean>} True if password matches
 */
export const comparePassword = async (password, passwordHash) => {
  return await bcrypt.compare(password, passwordHash);
};
