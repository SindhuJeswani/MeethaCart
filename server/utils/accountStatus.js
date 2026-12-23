export const ACCOUNT_BLOCKED = 'ACCOUNT_BLOCKED';
export const SELLER_PENDING = 'SELLER_PENDING';
export const SELLER_REJECTED = 'SELLER_REJECTED';

export const BLOCKED_MESSAGE = 'Your account has been blocked. Please contact the admin';

export const isBlocked = (user) => Boolean(user.isBlocked || user.sellerStatus === 'blocked');

/** Why this account may not use the platform (SRS 4.3), or null when it may. */
export const getAccountProblem = (user) => {
  if (user.role === 'admin') return null;
  if (isBlocked(user)) return { code: ACCOUNT_BLOCKED, message: BLOCKED_MESSAGE };
  if (user.role !== 'seller') return null;
  if (user.sellerStatus === 'pending') {
    return { code: SELLER_PENDING, message: 'Your seller account is awaiting admin approval' };
  }
  if (user.sellerStatus === 'rejected') {
    return { code: SELLER_REJECTED, message: 'Your seller registration was rejected' };
  }
  return null;
};
