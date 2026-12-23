import React, { useState, useEffect, useRef } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import api from '../../services/api';
import { useCart } from '../../context/CartContext';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { useWallet } from '../../hooks/useWallet';
import { splitPayment } from '../../config/orderConstants';
import PaymentChoice from '../../components/orders/PaymentChoice';
import {
  MapPin,
  Phone,
  FileText,
  Banknote,
  AlertCircle,
  ArrowLeft,
  Store
} from 'lucide-react';
import { buttonTap } from '../../animations/motion';

const CheckoutPage = () => {
  const { items, cartCount, totalPrice, loading, refreshCart } = useCart();
  const { user, isAuthenticated } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();

  const [deliveryAddress, setDeliveryAddress] = useState(user?.address || '');
  const [contactNumber, setContactNumber] = useState(user?.phone || '');
  const [note, setNote] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('COD');
  const [usePoints, setUsePoints] = useState(false);
  const wallet = useWallet(isAuthenticated && user?.role === 'buyer');
  const { pointsUsed, rest } = splitPayment({ total: totalPrice, points: wallet?.points, usePoints });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const orderPlaced = useRef(false);

  // Synchronize address and phone if user profile updates
  useEffect(() => {
    if (user?.address && !deliveryAddress) {
      setDeliveryAddress(user.address);
    }
    if (user?.phone && !contactNumber) {
      setContactNumber(user.phone);
    }
  }, [user]);

  // If cart is empty, redirect back to /cart
  useEffect(() => {
    if (!loading && items.length === 0 && !isSubmitting && !orderPlaced.current) {
      navigate('/cart');
    }
  }, [items.length, isSubmitting, loading, navigate]);

  // Group items by seller for order breakdown
  const itemsBySeller = items.reduce((acc, entry) => {
    const seller = entry.item?.seller || { name: 'Home Baker', bakeryName: 'Home Bakery' };
    const sellerId = seller._id ? seller._id.toString() : 'unknown';
    if (!acc[sellerId]) {
      acc[sellerId] = {
        seller,
        items: [],
        subtotal: 0
      };
    }
    acc[sellerId].items.push(entry);
    acc[sellerId].subtotal += entry.price * entry.quantity;
    return acc;
  }, {});

  const sellerGroups = Object.values(itemsBySeller);

  const handlePlaceOrder = async (e) => {
    e.preventDefault();
    setErrorMessage('');

    // Delivery details validation
    if (!deliveryAddress || !deliveryAddress.trim()) {
      setErrorMessage('Please enter a delivery address');
      return;
    }

    if (!contactNumber || !contactNumber.trim()) {
      setErrorMessage('Please enter a contact number');
      return;
    }

    // Check if any cart item is unavailable or not approved
    const unavailableItem = items.find(
      (entry) =>
        entry.isUnavailable ||
        !entry.item ||
        entry.item.isAvailable === false ||
        entry.item.approvalStatus !== 'Approved' ||
        entry.item.seller?.sellerStatus !== 'approved' ||
        entry.item.stock < entry.quantity
    );
    if (unavailableItem) {
      const itemName = unavailableItem.item?.title || unavailableItem.itemTitle || 'An item in your cart';
      setErrorMessage(`${itemName} is no longer available. Please remove it from your cart.`);
      return;
    }

    if (paymentMethod === 'Wallet' && wallet && wallet.balance < rest) {
      setErrorMessage('Insufficient wallet balance. Please add money or choose Cash on Delivery.');
      return;
    }

    try {
      setIsSubmitting(true);
      const res = await api.post('/orders', {
        deliveryAddress: deliveryAddress.trim(),
        contactNumber: contactNumber.trim(),
        note: note ? note.trim() : '',
        paymentMethod,
        pointsToUse: pointsUsed
      });

      if (res.data?.success && res.data.orders) {
        orderPlaced.current = true;
        await refreshCart();
        toast.success('Order placed');
        navigate('/orders/confirmation', {
          replace: true,
          state: { orders: res.data.orders }
        });
      } else {
        setErrorMessage(res.data?.message || 'Server error. Order was not placed.');
      }
    } catch (err) {
      const msg = err.response?.data?.message || err.message || 'Server error. Order was not placed.';
      setErrorMessage(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="page-container py-8 space-y-6">
      {/* Breadcrumb / Back button */}
      <div>
        <Link
          to="/cart"
          className="text-xs font-semibold text-bakery-600 hover:text-chocolate inline-flex items-center gap-1.5 transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to Cart</span>
        </Link>
      </div>

      {/* Page Title */}
      <div>
        <h1 className="page-title flex flex-wrap items-center gap-3">
          <span>Checkout</span>
        </h1>
        <p className="text-sm text-bakery-600 mt-1">
          Tell us where to deliver and how you want to pay
        </p>
      </div>

      {/* Error Alert */}
      {errorMessage && (
        <motion.div
          initial={{ opacity: 0, y: -6 }}
          animate={{ opacity: 1, y: 0 }}
          className="p-4 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs flex items-center gap-2.5 shadow-xs"
        >
          <AlertCircle className="w-5 h-5 text-red-500 shrink-0" />
          <span className="font-medium">{errorMessage}</span>
        </motion.div>
      )}

      <form onSubmit={handlePlaceOrder}>
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Column: Delivery Details & Payment */}
          <div className="lg:col-span-8 space-y-6">
            {/* Delivery Details Card */}
            <div className="card-bakery p-5 sm:p-6 space-y-4">
              <h2 className="font-serif font-bold text-chocolate text-base flex items-center gap-2 border-b border-bakery-100 pb-3">
                <MapPin className="w-5 h-5 text-chocolate" />
                <span>Delivery</span>
              </h2>

              <div className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-bakery-700 mb-1.5">
                    Delivery Address <span className="text-red-500">*</span>
                  </label>
                  <textarea
                    rows={3}
                    value={deliveryAddress}
                    onChange={(e) => setDeliveryAddress(e.target.value)}
                    placeholder="House, street, area and city"
                    className="input-bakery"
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-bakery-700 mb-1.5">
                    Phone Number <span className="text-red-500">*</span>
                  </label>
                  <div className="relative">
                    <Phone className="w-4 h-4 text-bakery-400 absolute left-3.5 top-3" />
                    <input
                      type="tel"
                      value={contactNumber}
                      onChange={(e) => setContactNumber(e.target.value)}
                      placeholder="0300 1234567"
                      className="input-bakery !pl-10"
                      required
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-bakery-700 mb-1.5">
                    Note for the baker <span className="text-xs text-bakery-400 font-normal lowercase">(optional)</span>
                  </label>
                  <div className="relative">
                    <FileText className="w-4 h-4 text-bakery-400 absolute left-3.5 top-3" />
                    <input
                      type="text"
                      value={note}
                      onChange={(e) => setNote(e.target.value)}
                      placeholder="e.g. Please call when you arrive"
                      className="input-bakery !pl-10"
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Payment Method Card: COD or Demo Wallet */}
            <div className="card-bakery p-5 sm:p-6 space-y-4">
              <h2 className="font-serif font-bold text-chocolate text-base flex items-center gap-2 border-b border-bakery-100 pb-3">
                <Banknote className="w-5 h-5 text-chocolate" />
                <span>Payment</span>
              </h2>

              <PaymentChoice
                total={totalPrice}
                wallet={wallet}
                method={paymentMethod}
                onMethod={setPaymentMethod}
                usePoints={usePoints}
                onUsePoints={setUsePoints}
              />
            </div>
          </div>

          {/* Right Column: Order Summary & Place Order */}
          <div className="lg:col-span-4">
            <div className="card-bakery p-5 sm:p-6 space-y-4 sticky top-24">
              <h2 className="font-serif font-bold text-chocolate text-base border-b border-bakery-100 pb-3 flex items-center justify-between">
                <span>Order Summary</span>
                <span className="text-xs font-normal text-bakery-500">
                  {cartCount} item{cartCount !== 1 ? 's' : ''}
                </span>
              </h2>

              {/* Notice if items from multiple sellers */}
              {sellerGroups.length > 1 && (
                <div className="p-3 rounded-xl bg-amber-50/90 border border-amber-200 text-xs text-amber-900 space-y-1">
                  <div className="font-bold flex items-center gap-1.5">
                    <Store className="w-3.5 h-3.5 text-caramel" />
                    <span>More than one bakery ({sellerGroups.length})</span>
                  </div>
                  <p className="text-[11px] text-amber-800 leading-snug">
                    Your items are from {sellerGroups.length} bakers, so you will get a separate order from each one.
                  </p>
                </div>
              )}

              {/* Grouped item listing */}
              <div className="space-y-4 divide-y divide-bakery-100 max-h-[360px] overflow-y-auto pr-1">
                {sellerGroups.map((group, gIdx) => (
                  <div key={gIdx} className={gIdx > 0 ? 'pt-3 space-y-2' : 'space-y-2'}>
                    <div className="flex items-center gap-1.5 text-xs font-bold text-chocolate">
                      <Store className="w-3.5 h-3.5 text-caramel" />
                      <span>{group.seller?.bakeryName || group.seller?.name || 'Home Baker'}</span>
                    </div>

                    <div className="space-y-2">
                      {group.items.map((entry) => (
                        <div
                          key={entry._id}
                          className="flex items-center justify-between gap-3 text-xs bg-bakery-50/60 p-2.5 rounded-lg border border-bakery-200/70"
                        >
                          <div className="min-w-0 flex-1">
                            <p className="font-semibold text-chocolate truncate">
                              {entry.item?.title || 'Item'}
                            </p>
                            <p className="text-[11px] text-bakery-500">
                              Qty: {entry.quantity}
                              {entry.selectedSize ? ` · ${entry.selectedSize}` : ''}
                              {entry.selectedFlavor ? ` · ${entry.selectedFlavor}` : ''}
                            </p>
                          </div>
                          <span className="font-bold text-chocolate shrink-0">
                            Rs. {(entry.price * entry.quantity).toLocaleString()}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>

              {/* Total Calculation */}
              <div className="border-t border-bakery-200 pt-3 space-y-3 text-sm">
                <div className="flex justify-between text-bakery-600">
                  <span>Items</span>
                  <span className="font-semibold text-chocolate">Rs. {totalPrice.toLocaleString()}</span>
                </div>
                {pointsUsed > 0 && (
                  <div className="flex justify-between text-bakery-600">
                    <span>Points used</span>
                    <span className="font-semibold text-chocolate">- Rs. {pointsUsed.toLocaleString()}</span>
                  </div>
                )}
                <div className="border-t border-bakery-200 pt-2 flex justify-between text-base font-bold text-chocolate">
                  <span>{pointsUsed > 0 ? 'Left to pay' : 'Total'}</span>
                  <span className="text-caramel font-serif text-xl">
                    Rs. {rest.toLocaleString()}
                  </span>
                </div>
              </div>

              {/* Place Order Button */}
              <motion.button
                whileTap={buttonTap}
                type="submit"
                disabled={isSubmitting}
                className="btn-primary w-full"
              >
                {isSubmitting ? (
                  <>
                    <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    <span>Placing order...</span>
                  </>
                ) : (
                  <>
                    <span>Place Order{rest > 0 ? ` (Rs. ${rest.toLocaleString()})` : ''}</span>
                  </>
                )}
              </motion.button>
            </div>
          </div>
        </div>
      </form>
    </div>
  );
};

export default CheckoutPage;
