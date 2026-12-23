import { User } from '../models/User.js';
import { readOnboardingToken, readSessionToken } from '../services/tokenService.js';
import { getSettings } from '../services/settingsService.js';
import { getAccountProblem, isBlocked, BLOCKED_MESSAGE, ACCOUNT_BLOCKED } from '../utils/accountStatus.js';

class AuthError extends Error {
  constructor(status, message, code) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

const bearerToken = (req) => {
  const header = req.headers.authorization || '';
  return header.startsWith('Bearer ') ? header.slice(7).trim() : '';
};

const findAccount = async (token, readToken) => {
  if (!token) throw new AuthError(401, 'Access denied. No authorization token provided.');
  let decoded;
  try {
    decoded = readToken(token);
  } catch {
    throw new AuthError(401, 'Invalid or expired authorization token.');
  }
  const user = await User.findById(decoded.id).select('-password');
  if (!user) {
    throw new AuthError(401, 'The account associated with this token no longer exists.');
  }
  return user;
};

/** Finds the signed-in user behind a session token, or throws when it may not be used (any more). */
export const authenticateSession = async (token) => {
  const user = await findAccount(token, readSessionToken);
  if (!user.isVerified && user.role !== 'admin') {
    throw new AuthError(403, 'Account not verified. Please verify your account via OTP first.');
  }
  const problem = getAccountProblem(user);
  if (problem) throw new AuthError(403, problem.message, problem.code);
  return user;
};

const guard = (findUser) => async (req, res, next) => {
  try {
    req.user = await findUser(req);
  } catch (error) {
    if (error instanceof AuthError) {
      return res
        .status(error.status)
        .json({ success: false, message: error.message, ...(error.code && { code: error.code }) });
    }
    console.error('[Auth Error]:', error);
    return res.status(500).json({ success: false, message: 'Server error. Please try again later.' });
  }
  return next();
};

/** Requires a valid session. Blocked and unapproved accounts are refused on every request. */
export const protect = guard((req) => authenticateSession(bearerToken(req)));

/** Requires the short pass issued after email verification; opens only the profile completion step. */
export const protectOnboarding = guard(async (req) => {
  const user = await findAccount(bearerToken(req), readOnboardingToken);
  if (isBlocked(user)) throw new AuthError(403, BLOCKED_MESSAGE, ACCOUNT_BLOCKED);
  return user;
});

/** Public pages: open to guests unless the admin has switched guest browsing off (SRS 4.34). */
export const allowGuests = guard(async (req) => {
  const { allowGuestBrowsing } = await getSettings();
  if (allowGuestBrowsing) return undefined;
  if (!bearerToken(req)) throw new AuthError(401, 'Please sign in to browse MeethaCart', 'SIGN_IN_REQUIRED');
  return authenticateSession(bearerToken(req));
});
