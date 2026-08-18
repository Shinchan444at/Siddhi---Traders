import { CognitoJwtVerifier } from 'aws-jwt-verify';
import { config } from './config.js';

const verifier = config.cognitoUserPoolId && config.cognitoClientId
  ? CognitoJwtVerifier.create({
      userPoolId: config.cognitoUserPoolId,
      tokenUse: 'access',
      clientId: config.cognitoClientId
    })
  : null;

export async function requireAuth(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : '';
  if (!token || !verifier) return res.status(401).json({ message: 'Authentication required.' });
  try {
    req.user = await verifier.verify(token);
    next();
  } catch {
    res.status(401).json({ message: 'Session expired. Please sign in again.' });
  }
}

export function optionalAuth(req, _res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : '';
  if (token && verifier) verifier.verify(token).then(p => { req.user=p; next(); }).catch(() => next());
  else next();
}
