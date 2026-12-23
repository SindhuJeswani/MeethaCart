import { PAYMENT_METHOD, PAYMENT_STATUS } from '../config/orderConstants.js';
import { creditWallet, debitWallet, getOrCreateWallet, undoDebit } from './walletService.js';
import { UserFacingError } from '../utils/allOrNothing.js';

const METHODS = { cod: PAYMENT_METHOD.COD, wallet: PAYMENT_METHOD.WALLET };

/** Reads the payment method a buyer chose. Cash on Delivery when nothing was sent. */
export const readPaymentMethod = (value) => {
  const method = METHODS[String(value || PAYMENT_METHOD.COD).trim().toLowerCase()];
  if (!method) throw new UserFacingError('Please choose Cash on Delivery or Wallet.');
  return method;
};

/** Reads how many points a buyer wants to use. None when nothing was sent. */
export const readPointsToUse = (value) => {
  if (value === undefined || value === null || value === '') return 0;
  const points = Number(value);
  if (!Number.isFinite(points) || points < 0) {
    throw new UserFacingError('Please enter a valid number of points');
  }
  return points;
};

/** Stops early when the wallet cannot pay, before anything is changed. */
export const checkWalletCanPay = async ({ buyerId, total, paymentMethod, pointsToUse }) => {
  const wallet = await getOrCreateWallet(buyerId);
  const pointsUsed = Math.min(pointsToUse, total);
  if (wallet.points < pointsUsed) throw new UserFacingError('You do not have enough points');
  if (paymentMethod === PAYMENT_METHOD.WALLET && wallet.balance < total - pointsUsed) {
    throw new UserFacingError('Insufficient wallet balance');
  }
};

/**
 * Pays one order: points first (1 point = Rs. 1), then wallet money or cash for the rest.
 * Every step registers its undo, so a later failure gives everything back.
 */
export const takePayment = async (
  { buyerId, amount, orderNumber, paymentMethod, pointsToUse = 0, description },
  onUndo
) => {
  const take = async (part, unit, shortMessage) => {
    if (part <= 0) return;
    const payment = await debitWallet({ userId: buyerId, amount: part, unit, description, orderNumber, method: 'Wallet' });
    if (!payment) throw new UserFacingError(shortMessage);
    onUndo(() => undoDebit({ userId: buyerId, transaction: payment.transaction }));
  };

  const pointsUsed = Math.min(pointsToUse, amount);
  const rest = amount - pointsUsed;
  await take(pointsUsed, 'points', 'You do not have enough points');
  if (paymentMethod === PAYMENT_METHOD.WALLET) await take(rest, 'money', 'Insufficient wallet balance');

  const cashDue = paymentMethod === PAYMENT_METHOD.COD && rest > 0;
  return {
    pointsUsed,
    paymentMethod: cashDue ? PAYMENT_METHOD.COD : PAYMENT_METHOD.WALLET,
    paymentStatus: cashDue ? PAYMENT_STATUS.PENDING : PAYMENT_STATUS.COLLECTED
  };
};

const paidFromWallet = (order) => order.paymentMethod === PAYMENT_METHOD.WALLET;

/** What the buyer has already paid for an order: everything from the wallet, or only the points of a cash order. */
export const amountPaid = (order) => {
  if (paidFromWallet(order)) return order.paymentStatus === PAYMENT_STATUS.COLLECTED ? order.totalAmount : 0;
  return order.pointsUsed || 0;
};

/** Gives back what the buyer paid for a rejected order as points, 1 point for each rupee. */
export const refundAsPoints = (order, amount) =>
  creditWallet({
    userId: order.buyer,
    amount,
    unit: 'points',
    type: 'refund',
    description: `Refund for order #${order.orderNumber}`,
    method: 'Order Refund',
    orderId: order._id,
    orderNumber: order.orderNumber
  });

/** Pays the baker for a completed order. Cash is collected at the door, so only the wallet part is paid here. */
export const payBaker = async (order) => {
  const amount = paidFromWallet(order) ? order.totalAmount : order.pointsUsed || 0;
  if (amount <= 0) return;
  await creditWallet({
    userId: order.seller,
    amount,
    type: 'credit',
    description: `Order Earnings #${order.orderNumber}`,
    method: 'Order Payout',
    orderId: order._id,
    orderNumber: order.orderNumber
  });
};
