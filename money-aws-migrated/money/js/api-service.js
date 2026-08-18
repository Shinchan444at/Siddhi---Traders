/**
 * AWS REST data service.
 * Kept under the legacy module path so the existing UI/repository layer does
 * not need to change its public APIs. All persistence now goes through the
 * Node/Express AWS backend.
 */
import { API_BASE_URL } from './aws-config.js';

async function request(path, options = {}) {
  const token = localStorage.getItem('siddhi_access_token');
  const headers = new Headers(options.headers || {});
  headers.set('Accept', 'application/json');
  if (options.body && !(options.body instanceof FormData)) headers.set('Content-Type', 'application/json');
  if (token) headers.set('Authorization', `Bearer ${token}`);

  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...options, headers, credentials: 'same-origin',
    cache: options.cache || 'default',
  });
  if (!response.ok) {
    let message = `Request failed (${response.status})`;
    try { const body = await response.json(); message = body.message || message; } catch (_) {}
    const err = new Error(message); err.status = response.status; throw err;
  }
  if (response.status === 204) return null;
  return response.json();
}

export async function getAllDocs(collectionName) {
  const body = await request(`/api/${encodeURIComponent(collectionName)}`);
  return body.items || [];
}

export async function getDocById(collectionName, id) {
  try { return await request(`/api/${encodeURIComponent(collectionName)}/${encodeURIComponent(id)}`); }
  catch (err) { if (err.status === 404) return null; throw err; }
}

export async function queryByField(collectionName, field, value) {
  const qs = new URLSearchParams({ field, value: String(value) });
  const body = await request(`/api/${encodeURIComponent(collectionName)}?${qs}`);
  return body.items || [];
}

export async function addDocument(collectionName, data) {
  const body = await request(`/api/${encodeURIComponent(collectionName)}`, {
    method: 'POST', body: JSON.stringify(data),
  });
  return body.id;
}

export async function updateDocument(collectionName, id, data) {
  await request(`/api/${encodeURIComponent(collectionName)}/${encodeURIComponent(id)}`, {
    method: 'PATCH', body: JSON.stringify(data),
  });
}

export async function deleteDocument(collectionName, id) {
  await request(`/api/${encodeURIComponent(collectionName)}/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

export async function setDocument(collectionName, id, data, merge = true) {
  await request(`/api/${encodeURIComponent(collectionName)}/${encodeURIComponent(id)}`, {
    method: 'PUT', body: JSON.stringify({ ...data, _merge: merge }),
  });
}

export async function batchUpdateDocuments(collectionName, ids, data) {
  await request(`/api/${encodeURIComponent(collectionName)}/batch`, {
    method: 'PATCH', body: JSON.stringify({ ids, data }),
  });
}

/**
 * Lightweight polling subscription. This preserves the existing callback/
 * unsubscribe contract without opening a persistent browser connection.
 */
export function subscribeToCollection(collectionName, callback, options = {}) {
  let stopped = false;
  let lastSignature = '';
  const load = async () => {
    try {
      const qs = new URLSearchParams();
      if (options.orderByField) qs.set('orderBy', options.orderByField);
      if (options.direction) qs.set('direction', options.direction);
      if (options.limitCount) qs.set('limit', String(options.limitCount));
      const body = await request(`/api/${encodeURIComponent(collectionName)}?${qs}`);
      const docs = body.items || [];
      const signature = JSON.stringify(docs);
      if (signature !== lastSignature) { lastSignature = signature; callback(docs); }
    } catch (err) { console.error(`[Siddhi Traders] ${collectionName} subscription failed:`, err); }
    if (!stopped) window.setTimeout(load, 15000);
  };
  load();
  return () => { stopped = true; };
}

export function subscribeToDocument(collectionName, id, callback) {
  let stopped = false, lastSignature = '';
  const load = async () => {
    try {
      const doc = await getDocById(collectionName, id);
      const signature = JSON.stringify(doc);
      if (signature !== lastSignature) { lastSignature = signature; callback(doc); }
    } catch (err) { console.error(`[Siddhi Traders] ${collectionName}/${id} subscription failed:`, err); }
    if (!stopped) window.setTimeout(load, 15000);
  };
  load();
  return () => { stopped = true; };
}
