/**
 * Input validation for Smartsheet IDs and row payloads.
 * Pure functions — no I/O, no dependencies.
 */

/** Maximum rows allowed in a single updateRows call. */
export const MAX_ROWS = 500;

/**
 * Assert that a value is a valid Smartsheet ID (numeric string).
 * Throws if invalid. Returns the validated ID.
 * @param {unknown} id
 * @param {string} [label] - Name used in error messages.
 * @returns {string}
 */
export function assertSmartsheetId(id, label = 'ID') {
  if (typeof id !== 'string' || !/^\d+$/.test(id)) {
    throw new Error(`${label} must be a numeric string, got: ${typeof id === 'string' ? `"${id}"` : String(id)}`);
  }
  return id;
}

/**
 * Validate an array of row objects before sending to Smartsheet.
 * Checks shape and enforces MAX_ROWS cap.
 * @param {unknown[]} rows
 * @returns {object[]} The validated rows (same reference).
 */
export function validateRows(rows) {
  if (!Array.isArray(rows)) {
    throw new Error('rows must be an array');
  }
  if (rows.length === 0) {
    throw new Error('rows must not be empty');
  }
  if (rows.length > MAX_ROWS) {
    throw new Error(`rows exceeds maximum of ${MAX_ROWS} (got ${rows.length})`);
  }
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    if (row == null || typeof row !== 'object') {
      throw new Error(`rows[${i}] must be an object`);
    }
    if (!('cells' in row)) {
      throw new Error(`rows[${i}] missing required "cells" property`);
    }
    if (!Array.isArray(row.cells)) {
      throw new Error(`rows[${i}].cells must be an array`);
    }
  }
  return rows;
}