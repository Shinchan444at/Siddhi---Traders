/**
 * ==========================================================================
 * SIDDHI TRADERS ADMIN — utils/csv-export.js
 * Converts an array of row objects to a downloadable CSV file. Used by
 * the Products feature's "Export Selected" bulk action; kept generic so
 * any future feature (Categories, Brands, Orders...) can reuse it.
 * ==========================================================================
 */

/**
 * @param {string} value
 * @returns {string}
 */
function escapeCsvValue(value) {
  const str = String(value ?? '');
  if (/[",\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/**
 * Build a CSV string from rows + an ordered list of columns.
 * @param {Array<Object>} rows
 * @param {Array<{key: string, label: string}>} columns
 * @returns {string}
 */
export function buildCsv(rows, columns) {
  const header = columns.map((col) => escapeCsvValue(col.label)).join(',');
  const lines = rows.map((row) => columns.map((col) => escapeCsvValue(row[col.key])).join(','));
  return [header, ...lines].join('\n');
}

/**
 * Trigger a browser download of a CSV file.
 * @param {Array<Object>} rows
 * @param {Array<{key: string, label: string}>} columns
 * @param {string} [filename='export.csv']
 */
export function downloadCsv(rows, columns, filename = 'export.csv') {
  const csv = buildCsv(rows, columns);
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);

  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
