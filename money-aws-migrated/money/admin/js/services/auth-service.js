import { auth } from '../../../js/aws-config.js';
export function getCurrentAdminEmail() {
  return auth.currentUser?.email || 'unknown';
}
