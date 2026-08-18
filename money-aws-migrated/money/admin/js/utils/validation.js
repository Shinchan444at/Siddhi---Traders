/**
 * ==========================================================================
 * SIDDHI TRADERS ADMIN — utils/validation.js
 * Small, dependency-free validation helpers shared by every feature's
 * form (Products today; Categories/Brands/Settings will reuse the same
 * primitives). Each validator returns an error string, or null if valid,
 * so callers can build a field -> error map without extra branching.
 * ==========================================================================
 */

/**
 * @param {*} value
 * @param {string} [label='This field']
 * @returns {string|null}
 */
export function required(value, label = 'This field') {
  if (value === null || value === undefined) return `${label} is required.`;
  if (typeof value === 'string' && value.trim() === '') return `${label} is required.`;
  return null;
}

/**
 * @param {*} value
 * @param {string} [label='This field']
 * @param {{min?: number, allowZero?: boolean}} [options]
 * @returns {string|null}
 */
export function numeric(value, label = 'This field', options = {}) {
  const { min, allowZero = true } = options;
  if (value === '' || value === null || value === undefined) return null; // pair with required() separately
  const num = Number(value);
  if (Number.isNaN(num)) return `${label} must be a number.`;
  if (!allowZero && num === 0) return `${label} must be greater than 0.`;
  if (min !== undefined && num < min) return `${label} must be at least ${min}.`;
  return null;
}

/**
 * Run a map of { fieldName: [validator, ...] } against a values object.
 * @param {Object} values
 * @param {Object<string, Array<(value: *) => string|null>>} rules
 * @returns {{isValid: boolean, errors: Object<string, string>}}
 */
export function validateForm(values, rules) {
  const errors = {};

  Object.entries(rules).forEach(([field, validators]) => {
    for (const validate of validators) {
      const error = validate(values[field]);
      if (error) {
        errors[field] = error;
        break; // first error per field is enough to show
      }
    }
  });

  return { isValid: Object.keys(errors).length === 0, errors };
}
