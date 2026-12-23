import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import api from '../../services/api';
import { dateAndTime } from '../../utils/dates';
import { useLiveAlert } from '../../hooks/useLiveAlert';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import {
  ORDER_STATUS,
  NEXT_ORDER_STATUS,
  PAYMENT_STATUS,
  cashDue,
  paidWith
} from '../../config/orderConstants';
import {
  Package,
  ShoppingBag,
  CheckCircle2,
  ChefHat,
  PartyPopper,
  XCircle,
  MapPin,
  Phone,
  User,
  FileText,
  AlertCircle
} from 'lucide-react';
import { buttonTap, TIMING } from '../../animations/motion';

const NEXT_STEP_LABELS = {
  [ORDER_STATUS.ACCEPTED]: { label: 'Start Preparing', icon: ChefHat },
  [ORDER_STATUS.PREPARING]: { label: 'Mark as Ready', icon: ShoppingBag },
  [ORDER_STATUS.READY]: { label: 'Mark as Completed', icon: PartyPopper }
};

const SellerOrders = () => {
  const { user } = useAuth();
  const toast = useToast();

  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filterStatus, setFilterStatus] = useState('all');
  const [actionError, setActionError] = useState('');
  const [processingOrderId, setProcessingOrderId] = useState(null);

  // Reject Modal State
  const [rejectModalOrder, setRejectModalOrder] = useState(null);
  const [rejectionReason, setRejectionReason] = useState('');
  const [rejectError, setRejectError] = useState('');

  const fetchOrders = async ({ quiet = false } = {}) => {
    try {
      if (!quiet) {
        setLoading(true);
        setActionError('');
      }
      const res = await api.get('/orders/seller/my-orders');
      if (res.data?.success) {
        setOrders(res.data.orders || []);
      }
    } catch (err) {
      if (!quiet) setActionError(err.response?.data?.message || err.message || 'Failed to load seller orders.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchOrders();
  }, []);

  useLiveAlert(() => fetchOrders({ quiet: true }));

  const handleAcceptOrder = async (orderId) => {
    setActionError('');
    try {
      setProcessingOrderId(orderId);
      const res = await api.patch(`/orders/${orderId}/accept`);
      if (res.data?.success) {
        toast.success(res.data.message || 'Order accepted.');
        setOrders((prev) =>
          prev.map((o) => (o._id === orderId ? res.data.order : o))
        );
      }
    } catch (err) {
      setActionError(err.response?.data?.message || 'Server error. Status was not updated.');
    } finally {
      setProcessingOrderId(null);
    }
  };

  const handleOpenRejectModal = (order) => {
    setRejectModalOrder(order);
    setRejectionReason('');
    setRejectError('');
  };

  const handleConfirmReject = async () => {
    if (!rejectionReason.trim()) {
      setRejectError('Please enter a reason for rejection');
      return;
    }

    try {
      setProcessingOrderId(rejectModalOrder._id);
      const res = await api.patch(`/orders/${rejectModalOrder._id}/reject`, {
        reason: rejectionReason.trim()
      });

      if (res.data?.success) {
        toast.info('Order rejected.');
        setOrders((prev) =>
          prev.map((o) => (o._id === rejectModalOrder._id ? res.data.order : o))
        );
        setRejectModalOrder(null);
      }
    } catch (err) {
      setRejectError(err.response?.data?.message || 'Server error. Status was not updated.');
    } finally {
      setProcessingOrderId(null);
    }
  };

  const handleUpdateStatus = async (orderId, currentStatus) => {
    setActionError('');
    const nextStatus = NEXT_ORDER_STATUS[currentStatus];
    if (!nextStatus) return;

    try {
      setProcessingOrderId(orderId);
      const res = await api.patch(`/orders/${orderId}/status`, { nextStatus });
      if (res.data?.success) {
        toast.success(`Order status updated to ${nextStatus}`);
        setOrders((prev) =>
          prev.map((o) => (o._id === orderId ? res.data.order : o))
        );
      }
    } catch (err) {
      setActionError(err.response?.data?.message || 'Server error. Status was not updated.');
    } finally {
      setProcessingOrderId(null);
    }
  };

  const filteredOrders = orders.filter((o) => {
    if (filterStatus === 'all') return true;
    if (filterStatus === 'active') {
      return [ORDER_STATUS.PLACED, ORDER_STATUS.ACCEPTED, ORDER_STATUS.PREPARING, ORDER_STATUS.READY].includes(o.status);
    }
    return o.status === filterStatus;
  });

  return (
    <div className="page-container py-8 space-y-6">
      {/* Title Header */}
      <div className="page-head">
        <div>
          <h1 className="page-title flex flex-wrap items-center gap-3">
            <span>Orders</span>
          </h1>
          <p className="text-sm text-bakery-600 mt-1">
            Accept new orders and update each step
          </p>
        </div>

        <Link
          to="/seller/dashboard"
          className="btn-secondary self-start sm:self-auto"
        >
          <span>My Bakery</span>
        </Link>
      </div>

      {/* Global Action Error Alert */}
      {actionError && (
        <motion.div
          initial={{ opacity: 0, y: -6 }}
          animate={{ opacity: 1, y: 0 }}
          className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs flex items-center gap-2 shadow-xs"
        >
          <AlertCircle className="w-4 h-4 text-red-500 shrink-0" />
          <span className="font-medium">{actionError}</span>
        </motion.div>
      )}

      {/* Filter Tabs */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          onClick={() => setFilterStatus('all')}
          className={`h-9 px-3 rounded-lg text-sm font-semibold border transition-colors ${
            filterStatus === 'all'
              ? 'bg-[#1C2B5E] text-white border-[#1C2B5E]'
              : 'bg-white text-chocolate border-bakery-200 hover:bg-bakery-100'
          }`}
        >
          All ({orders.length})
        </button>
        <button
          onClick={() => setFilterStatus('active')}
          className={`h-9 px-3 rounded-lg text-sm font-semibold border transition-colors ${
            filterStatus === 'active'
              ? 'bg-[#1C2B5E] text-white border-[#1C2B5E]'
              : 'bg-white text-chocolate border-bakery-200 hover:bg-bakery-100'
          }`}
        >
          Active (
          {
            orders.filter((o) =>
              [ORDER_STATUS.PLACED, ORDER_STATUS.ACCEPTED, ORDER_STATUS.PREPARING, ORDER_STATUS.READY].includes(o.status)
            ).length
          }
          )
        </button>
        <button
          onClick={() => setFilterStatus(ORDER_STATUS.PLACED)}
          className={`h-9 px-3 rounded-lg text-sm font-semibold border transition-colors ${
            filterStatus === ORDER_STATUS.PLACED
              ? 'bg-[#1C2B5E] text-white border-[#1C2B5E]'
              : 'bg-white text-chocolate border-bakery-200 hover:bg-bakery-100'
          }`}
        >
          Placed ({orders.filter((o) => o.status === ORDER_STATUS.PLACED).length})
        </button>
        <button
          onClick={() => setFilterStatus(ORDER_STATUS.COMPLETED)}
          className={`h-9 px-3 rounded-lg text-sm font-semibold border transition-colors ${
            filterStatus === ORDER_STATUS.COMPLETED
              ? 'bg-[#1C2B5E] text-white border-[#1C2B5E]'
              : 'bg-white text-chocolate border-bakery-200 hover:bg-bakery-100'
          }`}
        >
          Completed ({orders.filter((o) => o.status === ORDER_STATUS.COMPLETED).length})
        </button>
        <button
          onClick={() => setFilterStatus(ORDER_STATUS.REJECTED)}
          className={`h-9 px-3 rounded-lg text-sm font-semibold border transition-colors ${
            filterStatus === ORDER_STATUS.REJECTED
              ? 'bg-[#1C2B5E] text-white border-[#1C2B5E]'
              : 'bg-white text-chocolate border-bakery-200 hover:bg-bakery-100'
          }`}
        >
          Rejected ({orders.filter((o) => o.status === ORDER_STATUS.REJECTED).length})
        </button>
      </div>

      {/* Orders List Content */}
      {loading ? (
        <div className="py-16 text-center space-y-3">
          <div className="w-10 h-10 border-4 border-amber-500/20 border-t-caramel rounded-full animate-spin mx-auto" />
          <p className="text-xs text-bakery-600 font-medium">Loading orders...</p>
        </div>
      ) : filteredOrders.length === 0 ? (
        <div className="card-bakery p-10 text-center space-y-3">
          <div className="w-16 h-16 rounded-2xl bg-[#EEF0F6] text-chocolate mx-auto flex items-center justify-center">
            <Package className="w-8 h-8" />
          </div>
          <h2 className="text-xl font-serif font-bold text-chocolate">No orders here</h2>
          <p className="text-xs text-bakery-600">
            {filterStatus === 'all'
              ? 'Orders from buyers will show here.'
              : `There are currently no orders with status '${filterStatus}'.`}
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {filteredOrders.map((order) => {
            const isProcessing = processingOrderId === order._id;
            const nextStepInfo = NEXT_STEP_LABELS[order.status];
            const NextStepIcon = nextStepInfo?.icon;

            return (
              <motion.div
                key={order._id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: TIMING.normal }}
                className="card-bakery overflow-hidden divide-y divide-bakery-200"
              >
                {/* Order Header Row */}
                <div className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-serif font-bold text-chocolate text-base">
                        Order #{order.orderNumber || order._id}
                      </span>
                      <span
                        className={`text-xs font-semibold px-2 py-0.5 rounded-md border ${
                          order.status === ORDER_STATUS.COMPLETED
                            ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
                            : order.status === ORDER_STATUS.REJECTED
                            ? 'bg-red-50 text-red-800 border-red-300'
                            : order.status === ORDER_STATUS.PLACED
                            ? 'bg-amber-100 text-amber-900 border-amber-300'
                            : 'bg-blue-50 text-blue-800 border-blue-200'
                        }`}
                      >
                        {order.status}
                      </span>
                      <span
                        className={`text-xs font-semibold px-2 py-0.5 rounded-md border ${
                          order.paymentStatus === PAYMENT_STATUS.COLLECTED
                            ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                            : 'bg-amber-50 text-amber-800 border-amber-200'
                        }`}
                      >
                        {paidWith(order)}: {order.paymentStatus}
                      </span>
                    </div>
                    <p className="text-xs text-bakery-600">
                      Placed on: {dateAndTime(order.createdAt)}
                    </p>
                  </div>

                  <div className="flex sm:flex-col items-baseline sm:items-end justify-between sm:justify-center">
                    <span className="text-[11px] text-bakery-500 hidden sm:block">
                      Total
                    </span>
                    <strong className="font-serif font-bold text-caramel text-base sm:text-lg">
                      Rs. {order.totalAmount?.toLocaleString()}
                    </strong>
                  </div>
                </div>

                {/* Body: Items & Details */}
                <div className="p-5 space-y-4">
                  {/* Ordered Items List */}
                  <div className="space-y-2">
                    <span className="text-[11px] font-bold text-bakery-500 block">
                      Items
                    </span>
                    <div className="space-y-1.5">
                      {order.items?.map((it, i) => (
                        <div
                          key={i}
                          className="flex items-start justify-between gap-4 text-sm"
                        >
                          <div>
                            <span className="font-semibold text-chocolate">{it.name}</span>
                            <span className="text-bakery-500 ml-1.5 font-bold">× {it.quantity}</span>
                            {it.selectedSize && <span className="text-bakery-600 text-[11px]"> · Size: {it.selectedSize}</span>}
                            {it.selectedFlavor && <span className="text-bakery-600 text-[11px]"> · Flavor: {it.selectedFlavor}</span>}
                            {it.customizationNote && (
                              <p className="text-[11px] text-amber-900 font-medium mt-0.5">
                                Note: "{it.customizationNote}"
                              </p>
                            )}
                          </div>
                          <span className="font-bold text-chocolate shrink-0">
                            Rs. {(it.price * it.quantity).toLocaleString()}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Buyer & Delivery Details */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-6 text-sm pt-4 border-t border-bakery-200">
                    <div className="space-y-1">
                      <div className="flex items-center gap-1.5 font-semibold text-chocolate">
                        <User className="w-3.5 h-3.5 text-caramel" />
                        <span>Customer: {order.buyer?.name || 'Customer'}</span>
                      </div>
                      <div className="flex items-center gap-1.5 text-bakery-600">
                        <Phone className="w-3.5 h-3.5 text-caramel" />
                        <span>{order.contactNumber || order.buyer?.phone || 'No phone'}</span>
                      </div>
                    </div>

                    <div className="space-y-1">
                      <div className="flex items-start gap-1.5 text-bakery-700">
                        <MapPin className="w-3.5 h-3.5 text-caramel shrink-0 mt-0.5" />
                        <span>
                          <strong>Delivery Address:</strong> {order.deliveryAddress}
                        </span>
                      </div>
                      {order.note && (
                        <div className="flex items-start gap-1.5 text-bakery-700">
                          <FileText className="w-3.5 h-3.5 text-caramel shrink-0 mt-0.5" />
                          <span>
                            <strong>Buyer Note:</strong> "{order.note}"
                          </span>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Rejection notice if already rejected */}
                  {order.status === ORDER_STATUS.REJECTED && (
                    <div className="p-3 bg-red-50 rounded-xl border border-red-200 text-xs text-red-800 space-y-0.5">
                      <strong className="block font-bold">Reason</strong>
                      <p className="break-words">"{order.rejectionReason}"</p>
                    </div>
                  )}

                  {/* Actions Bar */}
                  <div className="pt-4 flex flex-wrap items-center justify-between gap-3 border-t border-bakery-200">
                    <div className="text-sm text-bakery-600">
                      Payment: <strong className="text-chocolate">{paidWith(order)}</strong>
                      {order.pointsUsed > 0 && cashDue(order) > 0 && (
                        <>
                          {' '}· Cash to collect:{' '}
                          <strong className="text-chocolate whitespace-nowrap">Rs. {cashDue(order).toLocaleString()}</strong>
                        </>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      {/* Placed State: Can Accept or Reject */}
                      {order.status === ORDER_STATUS.PLACED && (
                        <>
                          <button
                            type="button"
                            onClick={() => handleOpenRejectModal(order)}
                            disabled={isProcessing}
                            className="px-5 py-2.5 rounded-lg border border-red-300 text-red-700 hover:bg-red-50 text-sm font-semibold transition-colors inline-flex items-center gap-2"
                          >
                            <XCircle className="w-3.5 h-3.5 text-red-600" />
                            <span>Reject</span>
                          </button>
                          <motion.button
                            whileTap={buttonTap}
                            type="button"
                            onClick={() => handleAcceptOrder(order._id)}
                            disabled={isProcessing}
                            className="btn-primary whitespace-nowrap"
                          >
                            <CheckCircle2 className="w-4 h-4" />
                            <span>{isProcessing ? 'Accepting...' : 'Accept'}</span>
                          </motion.button>
                        </>
                      )}

                      {/* In-Progress Steps: Move to next step only */}
                      {[ORDER_STATUS.ACCEPTED, ORDER_STATUS.PREPARING, ORDER_STATUS.READY].includes(order.status) && (
                        <motion.button
                          whileTap={buttonTap}
                          type="button"
                          onClick={() => handleUpdateStatus(order._id, order.status)}
                          disabled={isProcessing}
                          className="btn-primary whitespace-nowrap"
                        >
                          {NextStepIcon && <NextStepIcon className="w-4 h-4" />}
                          <span>{isProcessing ? 'Updating...' : `Update Status (${NEXT_ORDER_STATUS[order.status]})`}</span>
                        </motion.button>
                      )}

                      {/* Completed State */}
                      {order.status === ORDER_STATUS.COMPLETED && (
                        <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-emerald-700">
                          <CheckCircle2 className="w-4 h-4" />
                          <span>Completed and paid</span>
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              </motion.div>
            );
          })}
        </div>
      )}

      {/* Rejection Modal (Reason Required) */}
      <AnimatePresence>
        {rejectModalOrder && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              transition={{ duration: TIMING.micro }}
              className="bg-white rounded-2xl border border-bakery-200 p-6 max-w-md w-full shadow-2xl space-y-4"
            >
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-red-100 text-red-600 flex items-center justify-center shrink-0">
                  <XCircle className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-serif font-bold text-chocolate text-base">
                    Reject Order #{rejectModalOrder.orderNumber || rejectModalOrder._id}
                  </h3>
                  <p className="text-xs text-bakery-600">
                    Tell the buyer why. They will see this reason.
                  </p>
                </div>
              </div>

              {rejectError && (
                <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{rejectError}</span>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-bakery-700 mb-1.5">
                  Reason <span className="text-red-500">*</span>
                </label>
                <textarea
                  rows={3}
                  value={rejectionReason}
                  onChange={(e) => setRejectionReason(e.target.value)}
                  placeholder="e.g. Fully booked today"
                  className="input-bakery text-xs"
                  required
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-bakery-100">
                <button
                  type="button"
                  onClick={() => setRejectModalOrder(null)}
                  className="btn-secondary py-2 px-4 text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleConfirmReject}
                  disabled={processingOrderId === rejectModalOrder._id}
                  className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold transition-colors shadow-xs"
                >
                  {processingOrderId === rejectModalOrder._id ? 'Rejecting...' : 'Reject Order'}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default SellerOrders;
