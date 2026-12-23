import crypto from 'crypto';
import jwt from 'jsonwebtoken';

const ONBOARDING = 'onboarding';
let temporarySecret;

/**
 * The signing secret always comes from server/.env. Without one, production refuses to run and
 * development uses a random secret that lasts until the server restarts.
 */
export const getJwtSecret = () => {
  if (process.env.JWT_SECRET) return process.env.JWT_SECRET;
  if (process.env.NODE_ENV === 'production') {
    throw new Error('JWT_SECRET is missing. Set it in server/.env before starting the server.');
  }
  if (!temporarySecret) {
    temporarySecret = crypto.randomBytes(32).toString('hex');
    console.warn('[Auth] JWT_SECRET is not set in server/.env. Everyone is signed out when the server restarts.');
  }
  return temporarySecret;
};

/** Full session, issued only when an account may use the platform. */
export const signSessionToken = (user) =>
  jwt.sign({ id: user._id, role: user.role }, getJwtSecret(), {
    expiresIn: process.env.JWT_EXPIRE || '7d'
  });

/** Short pass that only opens the profile completion / store information step after sign-up. */
export const signOnboardingToken = (user) =>
  jwt.sign({ id: user._id, purpose: ONBOARDING }, getJwtSecret(), { expiresIn: '1h' });

export const readSessionToken = (token) => {
  const decoded = jwt.verify(token, getJwtSecret());
  if (decoded.purpose) throw new Error('Not a session token');
  return decoded;
};

export const readOnboardingToken = (token) => {
  const decoded = jwt.verify(token, getJwtSecret());
  if (decoded.purpose !== ONBOARDING) throw new Error('Not an onboarding token');
  return decoded;
};
