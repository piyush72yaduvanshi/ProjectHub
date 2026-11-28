/**
 * Build a standardized success response
 * @param {object} data - Response data
 * @param {string} message - Success message
 * @returns {object} Success response
 */
export const successResponse = (data, message = 'Success') => {
  return {
    success: true,
    message,
    data,
  };
};

/**
 * Build a standardized error response
 * @param {string} code - Error code
 * @param {string} message - Error message
 * @returns {object} Error response
 */
export const errorResponse = (code, message) => {
  return {
    success: false,
    code,
    message,
  };
};
