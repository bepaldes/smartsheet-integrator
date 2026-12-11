import { describe, it, expect } from 'vitest';
import { assertSmartsheetId, validateRows, MAX_ROWS } from '../src/validation.js';

describe('assertSmartsheetId', () => {
  it('accepts valid numeric strings', () => {
    expect(assertSmartsheetId('123456789')).toBe('123456789');
    expect(assertSmartsheetId('0')).toBe('0');
  });

  it('rejects non-numeric strings', () => {
    expect(() => assertSmartsheetId('abc')).toThrow(/must be a numeric string/);
    expect(() => assertSmartsheetId('123abc')).toThrow(/must be a numeric string/);
    expect(() => assertSmartsheetId('')).toThrow(/must be a numeric string/);
  });

  it('rejects non-string types', () => {
    expect(() => assertSmartsheetId(123)).toThrow(/must be a numeric string/);
    expect(() => assertSmartsheetId(null)).toThrow(/must be a numeric string/);
    expect(() => assertSmartsheetId(undefined)).toThrow(/must be a numeric string/);
  });

  it('uses custom label in error message', () => {
    expect(() => assertSmartsheetId('bad', 'sheetId')).toThrow(/sheetId must be a numeric string/);
  });
});

describe('validateRows', () => {
  const validRow = { cells: [{ columnId: '1', value: 'x' }] };

  it('accepts a valid single row', () => {
    expect(validateRows([validRow])).toEqual([validRow]);
  });

  it('accepts multiple valid rows up to MAX_ROWS', () => {
    const rows = Array.from({ length: MAX_ROWS }, () => validRow);
    expect(validateRows(rows)).toHaveLength(MAX_ROWS);
  });

  it('rejects non-array input', () => {
    expect(() => validateRows('not array')).toThrow(/must be an array/);
    expect(() => validateRows(null)).toThrow(/must be an array/);
  });

  it('rejects empty array', () => {
    expect(() => validateRows([])).toThrow(/must not be empty/);
  });

  it('rejects arrays exceeding MAX_ROWS', () => {
    const rows = Array.from({ length: MAX_ROWS + 1 }, () => validRow);
    expect(() => validateRows(rows)).toThrow(new RegExp(`exceeds maximum of ${MAX_ROWS}`));
  });

  it('rejects rows missing cells property', () => {
    expect(() => validateRows([{ notCells: [] }])).toThrow(/missing required "cells"/);
  });

  it('rejects rows where cells is not an array', () => {
    expect(() => validateRows([{ cells: 'bad' }])).toThrow(/cells must be an array/);
  });

  it('rejects non-object row entries', () => {
    expect(() => validateRows([null])).toThrow(/must be an object/);
    expect(() => validateRows(['string'])).toThrow(/must be an object/);
  });
});

describe('MAX_ROWS', () => {
  it('is 500', () => {
    expect(MAX_ROWS).toBe(500);
  });
});