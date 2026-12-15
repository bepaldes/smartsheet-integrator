export const MAX_ROWS = 500;

export function assertSmartsheetId(id, label = 'ID') {
  if (typeof id !== 'string' || !/^\d+$/.test(id)) {
    throw new Error(`${label} must be a numeric string, got: ${typeof id === 'string' ? `"${id}"` : String(id)}`);
  }
  return id;
}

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
