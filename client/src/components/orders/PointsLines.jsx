import React from 'react';
import { PAYMENT_METHOD, cashDue, pointsReturned } from '../../config/orderConstants';

const Line = ({ label, value }) => (
  <div className="flex justify-between gap-3 text-sm text-bakery-700">
    <span>{label}</span>
    <span className="font-semibold text-chocolate whitespace-nowrap">{value}</span>
  </div>
);

/** Under an order total: what the points paid, what is left to pay, and any points given back. */
const PointsLines = ({ order }) => {
  const used = order.pointsUsed || 0;
  const fromWallet = order.paymentMethod === PAYMENT_METHOD.WALLET ? order.totalAmount - used : 0;
  const cash = cashDue(order);
  const returned = pointsReturned(order);
  if (!used && !returned) return null;

  return (
    <div className="space-y-1.5">
      {used > 0 && <Line label="Paid with points" value={`${used.toLocaleString()} points`} />}
      {used > 0 && fromWallet > 0 && <Line label="Paid from Wallet" value={`Rs. ${fromWallet.toLocaleString()}`} />}
      {used > 0 && cash > 0 && <Line label="Cash to pay on delivery" value={`Rs. ${cash.toLocaleString()}`} />}
      {returned > 0 && <Line label="Given back" value={`${returned.toLocaleString()} points`} />}
    </div>
  );
};

export default PointsLines;
