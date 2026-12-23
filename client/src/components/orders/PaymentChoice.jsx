import React from 'react';
import { Link } from 'react-router-dom';
import { Banknote, Coins, Wallet } from 'lucide-react';
import { PAYMENT_METHOD, splitPayment } from '../../config/orderConstants';

const box = (chosen) =>
  `w-full text-left p-4 rounded-xl border transition-colors flex items-start justify-between gap-3 cursor-pointer ${
    chosen ? 'border-[#1C2B5E] bg-[#EEF0F6]' : 'border-bakery-200 bg-white hover:bg-bakery-50/60'
  }`;

const Option = ({ icon: Icon, title, text, chosen, onChoose, children }) => (
  <div className="relative">
    <button type="button" role="radio" aria-checked={chosen} onClick={onChoose} className={box(chosen)}>
      <span className="space-y-1">
        <span className="flex items-center gap-2 font-bold text-chocolate text-sm">
          <Icon className="w-4 h-4 shrink-0" />
          {title}
        </span>
        <span className="block text-xs text-bakery-700 leading-relaxed">{text}</span>
      </span>
      <span
        className={`w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 mt-0.5 ${
          chosen ? 'border-[#1C2B5E] bg-caramel' : 'border-bakery-300 bg-white'
        }`}
      >
        {chosen && <span className="w-2 h-2 rounded-full bg-white" />}
      </span>
    </button>
    {children}
  </div>
);

/** Lets a buyer use points first and choose cash or wallet money for the rest. */
const PaymentChoice = ({ total, wallet, method, onMethod, usePoints, onUsePoints }) => {
  const points = wallet?.points || 0;
  const { rest } = splitPayment({ total, points, usePoints });
  const isShort = wallet && wallet.balance < rest;

  return (
    <div className="space-y-3">
      {points > 0 && (
        <label className={box(usePoints)}>
          <span className="space-y-1">
            <span className="flex items-center gap-2 font-bold text-chocolate text-sm">
              <Coins className="w-4 h-4 shrink-0" />
              Use my points
            </span>
            <span className="block text-xs text-bakery-700 leading-relaxed">
              You have {points.toLocaleString()} points, worth Rs. {points.toLocaleString()}
            </span>
          </span>
          <input
            type="checkbox"
            checked={usePoints}
            onChange={(e) => onUsePoints(e.target.checked)}
            className="w-5 h-5 mt-0.5 shrink-0 accent-[#1C2B5E]"
          />
        </label>
      )}

      {rest === 0 ? (
        <p className="text-sm text-bakery-700">Your points pay for the whole order.</p>
      ) : (
        <div role="radiogroup" aria-label="Payment method" className="space-y-3">
          <Option
            icon={Banknote}
            title="Cash on Delivery"
            text={`Pay Rs. ${rest.toLocaleString()} in cash when your order arrives`}
            chosen={method === PAYMENT_METHOD.COD}
            onChoose={() => onMethod(PAYMENT_METHOD.COD)}
          />
          <Option
            icon={Wallet}
            title="Wallet"
            text={`Balance: Rs. ${wallet ? wallet.balance.toLocaleString() : '...'}`}
            chosen={method === PAYMENT_METHOD.WALLET}
            onChoose={() => onMethod(PAYMENT_METHOD.WALLET)}
          >
            {isShort && (
              <Link to="/wallet" className="absolute right-12 bottom-4 text-xs font-bold text-caramel hover:underline">
                Add money
              </Link>
            )}
          </Option>
        </div>
      )}
      <p className="text-xs text-bakery-600">
        If the baker rejects your order, whatever you already paid comes back as points. 1 point is worth Rs. 1.
      </p>
    </div>
  );
};

export default PaymentChoice;
