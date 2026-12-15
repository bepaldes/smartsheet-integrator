import { assertSmartsheetId, validateRows } from './validation.js';
import { fetchWithTimeout } from './http.js';

const BASE_URL = 'https://api.smartsheet.com/2.0';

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

export async function getSheet(accessToken, sheetId) {
  assertSmartsheetId(sheetId, 'sheetId');
  return request(accessToken, `/sheets/${sheetId}`);
}

export async function updateRows(accessToken, sheetId, rows) {
  assertSmartsheetId(sheetId, 'sheetId');
  validateRows(rows);
  return request(accessToken, `/sheets/${sheetId}/rows`, {
    method: 'PUT',
    body: JSON.stringify(rows),
  });
}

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
