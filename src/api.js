/**
 * Thin fetch wrappers for the Smartsheet REST API v2.0.
 * All IDs are validated via assertSmartsheetId before URL interpolation.
 * Tokens are never logged or returned in errors.
 */

import { assertSmartsheetId, validateRows } from './validation.js';

const BASE_URL = 'https://api.smartsheet.com/2.0';
const FETCH_TIMEOUT_MS = 30_000; // 30 seconds

/**
 * Execute a fetch request with an AbortController timeout.
 * @param {string} url
 * @param {object} opts - Fetch options.
 * @returns {Promise<Response>}
 */
async function fetchWithTimeout(url, opts) {
 const controller = new AbortController();
 const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
 try {
 return await fetch(url, { ...opts, signal: controller.signal });
 } finally {
 clearTimeout(timer);
 }
}

/**
 * Make an authenticated request to the Smartsheet API.
 * @param {string} accessToken
 * @param {string} path - API path (e.g., '/sheets/123').
 * @param {object} [opts] - Additional fetch options.
 * @returns {Promise<object>}
 */
async function request(accessToken, path, opts = {}) {
 const url = `${BASE_URL}${path}`;
 const response = await fetchWithTimeout(url, {
 ...opts,
 headers: {
 Authorization: `Bearer ${accessToken}`,
 'Content-Type': 'application/json',
 ...opts.headers,
 },
 });

 if (!response.ok) {
 throw new Error(`Smartsheet API error: ${response.status} ${response.statusText}`);
 }

 const contentType = response.headers.get('content-type') || '';
 if (!contentType.includes('application/json')) {
 throw new Error(`Smartsheet API returned non-JSON response: ${contentType || 'unknown'}`);
 }

 return response.json();
}

/**
 * Get a sheet by ID.
 * @param {string} accessToken
 * @param {string} sheetId - Numeric Smartsheet sheet ID.
 * @returns {Promise<object>} Sheet object.
 */
export async function getSheet(accessToken, sheetId) {
 assertSmartsheetId(sheetId, 'sheetId');
 return request(accessToken, `/sheets/${sheetId}`);
}

/**
 * Update rows in a sheet. Validates payload shape and caps at MAX_ROWS.
 * @param {string} accessToken
 * @param {string} sheetId - Numeric Smartsheet sheet ID.
 * @param {object[]} rows - Array of row objects with cells.
 * @returns {Promise<object>} API response.
 */
export async function updateRows(accessToken, sheetId, rows) {
 assertSmartsheetId(sheetId, 'sheetId');
 validateRows(rows);
 return request(accessToken, `/sheets/${sheetId}/rows`, {
 method: 'PUT',
 body: JSON.stringify(rows),
 });
}

/**
 * List items from a Smartsheet endpoint (workspaces, folders, sheets).
 * @param {string} accessToken
 * @param {'workspaces'|'folders'|'sheets'} resource - Resource type.
 * @param {object} [params] - Query parameters.
 * @returns {Promise<object[]>} Array of items.
 */
export async function listItems(accessToken, resource, params = {}) {
 const validResources = ['workspaces', 'folders', 'sheets'];
 if (!validResources.includes(resource)) {
 throw new Error(`Invalid resource type: ${resource}. Must be one of: ${validResources.join(', ')}`);
 }

 const qs = new URLSearchParams(params).toString();
 const path = qs ? `/${resource}?${qs}` : `/${resource}`;
 const data = await request(accessToken, path);
 return data.data || data;
}