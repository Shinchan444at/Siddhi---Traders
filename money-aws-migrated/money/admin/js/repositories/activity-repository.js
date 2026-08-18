/**
 * ==========================================================================
 * SIDDHI TRADERS ADMIN — repositories/activity-repository.js
 * All database access for the "activity" collection. Every feature
 * module's create/update/delete calls logActivity() after a successful
 * write, so the dashboard's Recent Activity feed stays accurate without
 * each feature reimplementing this itself.
 *
 * (Previously named services/activity-service.js — relocated here since
 * it performs collection-specific database access, which belongs in the
 * repository layer. services/ is now reserved for raw Firebase SDK
 * wrappers only, per the established architecture.)
 * ==========================================================================
 */

import { COLLECTIONS } from '../../../js/aws-config.js';
import { addDocument, subscribeToCollection } from '../services/api-service.js';
import { RECENT_ACTIVITY_LIMIT } from '../constants.js';

/**
 * Record an activity entry.
 * @param {string} type - one of ACTIVITY_TYPES (see constants.js).
 * @param {string} message - short, human-readable description, e.g.
 *   'Added "Royale Emulsion 10L"'.
 * @param {Object} [meta] - optional extra context (e.g. { productId }).
 */
export async function logActivity(type, message, meta = {}) {
  try {
    await addDocument(COLLECTIONS.activity, { type, message, meta });
  } catch (err) {
    // Activity logging is a nice-to-have — never block the primary
    // CRUD operation it's describing if this write fails.
    // eslint-disable-next-line no-console
    console.error('[Siddhi Traders Admin] logActivity failed (non-fatal):', err);
  }
}

/**
 * Subscribe to the most recent activity entries, newest first.
 * @param {(entries: Array<Object>) => void} callback
 * @param {number} [count=RECENT_ACTIVITY_LIMIT]
 * @returns {Function} unsubscribe
 */
export function subscribeToRecentActivity(callback, count = RECENT_ACTIVITY_LIMIT) {
  return subscribeToCollection(COLLECTIONS.activity, callback, {
    orderByField: 'createdAt',
    direction: 'desc',
    limitCount: count,
  });
}
