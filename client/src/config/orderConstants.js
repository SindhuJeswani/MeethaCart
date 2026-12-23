/**
 * MeethaCart Order Lifecycle & Status Constants (Client)
 * Placed -> Accepted -> Preparing -> Ready -> Completed
 */

export const ORDER_STATUS = {
  PLACED: 'Placed',
  ACCEPTED: 'Accepted',
  PREPARING: 'Preparing',
  READY: 'Ready',
  COMPLETED: 'Completed',
  REJECTED: 'Rejected'
};

export const ORDER_LIFECYCLE = [
  ORDER_STATUS.PLACED,
  ORDER_STATUS.ACCEPTED,
  ORDER_STATUS.PREPARING,
  ORDER_STATUS.READY,
  ORDER_STATUS.COMPLETED
];

export const NEXT_ORDER_STATUS = {
  [ORDER_STATUS.PLACED]: ORDER_STATUS.ACCEPTED,
  [ORDER_STATUS.ACCEPTED]: ORDER_STATUS.PREPARING,
  [ORDER_STATUS.PREPARING]: ORDER_STATUS.READY,
  [ORDER_STATUS.READY]: ORDER_STATUS.COMPLETED
};

export const PAYMENT_METHOD = {
  COD: 'COD',
  WALLET: 'Wallet'
};

export const PAYMENT_STATUS = {
  PENDING: 'Pending',
  COLLECTED: 'Collected',
  REFUNDED: 'Refunded'
};

export const paymentMethodLabel = (method) =>
  method === PAYMENT_METHOD.WALLET ? 'Wallet' : 'Cash on Delivery';

/** How a bill is split at checkout: points first (1 point = Rs. 1), then cash or wallet money. */
export const splitPayment = ({ total, points, usePoints }) => {
  const pointsUsed = usePoints ? Math.min(points || 0, total) : 0;
  return { pointsUsed, rest: total - pointsUsed };
};

/** How an order was paid, in words. */
export const paidWith = ({ paymentMethod, pointsUsed = 0, totalAmount }) => {
  if (!pointsUsed) return paymentMethodLabel(paymentMethod);
  return pointsUsed >= totalAmount ? 'Points' : `Points and ${paymentMethodLabel(paymentMethod)}`;
};

/** Cash the baker has to collect at the door. */
export const cashDue = ({ status, paymentMethod, pointsUsed = 0, totalAmount }) =>
  status === ORDER_STATUS.REJECTED || paymentMethod === PAYMENT_METHOD.WALLET ? 0 : totalAmount - pointsUsed;

/** Points the buyer got back for a rejected order. */
export const pointsReturned = ({ paymentMethod, paymentStatus, pointsUsed = 0, totalAmount }) => {
  if (paymentStatus !== PAYMENT_STATUS.REFUNDED) return 0;
  return paymentMethod === PAYMENT_METHOD.WALLET ? totalAmount : pointsUsed;
};

/** What a rejection means for the buyer's money, in words. */
export const refundNote = (order) => {
  const points = pointsReturned(order);
  return points > 0
    ? `${points.toLocaleString()} points are back in your wallet.`
    : 'You do not have to pay anything.';
};
