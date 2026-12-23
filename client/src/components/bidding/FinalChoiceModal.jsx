import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import api from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { useWallet } from '../../hooks/useWallet';
import { PAYMENT_METHOD, splitPayment } from '../../config/orderConstants';
import PaymentChoice from '../orders/PaymentChoice';

/** The last step of bidding: delivery and payment for the baker the buyer picked. */
const FinalChoiceModal = ({ request, bid, onClose }) => {
  const { user } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const wallet = useWallet();

  const [deliveryAddress, setDeliveryAddress] = useState(user?.address || '');
  const [contactNumber, setContactNumber] = useState(user?.phone || '');
  const [paymentMethod, setPaymentMethod] = useState(PAYMENT_METHOD.COD);
  const [usePoints, setUsePoints] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  const { pointsUsed, rest } = splitPayment({ total: bid.price, points: wallet?.points, usePoints });

  const placeOrder = async (e) => {
    e.preventDefault();
    if (!deliveryAddress.trim() || !contactNumber.trim()) {
      toast.error('Please enter your address and phone number');
      return;
    }
    if (paymentMethod === PAYMENT_METHOD.WALLET && wallet && wallet.balance < rest) {
      toast.error('Insufficient wallet balance');
      return;
    }
    try {
      setIsSaving(true);
      const res = await api.post(`/custom-requests/${request._id}/bids/${bid._id}/accept`, {
        deliveryAddress: deliveryAddress.trim(),
        contactNumber: contactNumber.trim(),
        paymentMethod,
        pointsToUse: pointsUsed
      });
      toast.success('Your order is placed');
      navigate(`/orders/${res.data.order._id}`);
    } catch (err) {
      toast.error(err.message);
      setIsSaving(false);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4"
      onClick={onClose}
    >
      <motion.form
        role="dialog"
        aria-label="Confirm your final choice"
        initial={{ scale: 0.95, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        exit={{ scale: 0.95, opacity: 0 }}
        onClick={(e) => e.stopPropagation()}
        onSubmit={placeOrder}
        noValidate
        className="bg-white rounded-2xl border border-bakery-200 p-6 max-w-md w-full max-h-[90vh] overflow-y-auto space-y-4 shadow-warm"
      >
        <div className="space-y-1">
          <h3 className="font-serif font-bold text-lg text-chocolate">Confirm your final choice</h3>
          <p className="text-sm text-bakery-600">
            {bid.seller?.bakeryName || bid.seller?.name} makes &ldquo;{request.title}&rdquo; for{' '}
            <strong className="text-caramel whitespace-nowrap">Rs. {bid.price?.toLocaleString()}</strong>. The other
            bakers will be told they were not chosen.
          </p>
        </div>

        <div>
          <label htmlFor="final-address" className="block text-xs font-semibold text-bakery-700 mb-1">
            Delivery Address <span className="text-red-500">*</span>
          </label>
          <textarea
            id="final-address"
            rows={2}
            value={deliveryAddress}
            onChange={(e) => setDeliveryAddress(e.target.value)}
            className="input-bakery"
          />
        </div>

        <div>
          <label htmlFor="final-phone" className="block text-xs font-semibold text-bakery-700 mb-1">
            Phone Number <span className="text-red-500">*</span>
          </label>
          <input
            id="final-phone"
            type="tel"
            value={contactNumber}
            onChange={(e) => setContactNumber(e.target.value)}
            className="input-bakery"
          />
        </div>

        <div>
          <span className="block text-xs font-semibold text-bakery-700 mb-1">Payment</span>
          <PaymentChoice
            total={bid.price}
            wallet={wallet}
            method={paymentMethod}
            onMethod={setPaymentMethod}
            usePoints={usePoints}
            onUsePoints={setUsePoints}
          />
        </div>

        <div className="flex flex-wrap justify-end gap-2 pt-2">
          <button type="button" onClick={onClose} className="btn-secondary">
            Cancel
          </button>
          <button type="submit" disabled={isSaving} className="btn-primary">
            {isSaving ? 'Placing order...' : 'Place Order'}
          </button>
        </div>
      </motion.form>
    </motion.div>
  );
};

export default FinalChoiceModal;
