import React, { useState, useEffect } from 'react';
import { useParams, Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import api from '../../services/api';
import { dateAndTime } from '../../utils/dates';
import { useAuth } from '../../context/AuthContext';
import { ORDER_STATUS, ORDER_LIFECYCLE, paidWith, refundNote } from '../../config/orderConstants';
import PointsLines from '../../components/orders/PointsLines';
import {
  PackageCheck,
  CheckCircle2,
  ChefHat,
  PartyPopper,
  Store,
  MapPin,
  Phone,
  ShoppingBag,
  AlertTriangle,
  ArrowLeft,
  XCircle
} from 'lucide-react';
import { TIMING, EASING } from '../../animations/motion';

const STAGE_CONFIG = {
  [ORDER_STATUS.PLACED]: {
    label: 'Placed',
    desc: 'The baker has your order',
    icon: PackageCheck
  },
  [ORDER_STATUS.ACCEPTED]: {
    label: 'Accepted',
    desc: 'The baker said yes',
    icon: CheckCircle2
  },
  [ORDER_STATUS.PREPARING]: {
    label: 'Preparing',
    desc: 'Your order is being made',
    icon: ChefHat
  },
  [ORDER_STATUS.READY]: {
    label: 'Ready',
    desc: 'Packed and ready',
    icon: ShoppingBag
  },
  [ORDER_STATUS.COMPLETED]: {
    label: 'Completed',
    desc: 'Delivered to you',
    icon: PartyPopper
  }
};

const OrderTrackingPage = () => {
  const { id } = useParams();
  const { user } = useAuth();

  const [order, setOrder] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [unauthorized, setUnauthorized] = useState(false);

  useEffect(() => {
    let isActive = true;
    const fetchOrder = async (showLoading = false) => {
      try {
        if (showLoading) {
          setLoading(true);
          setError('');
          setUnauthorized(false);
        }
        const res = await api.get(`/orders/${id}`);
        if (isActive && res.data?.success && res.data.order) {
          setOrder(res.data.order);
        }
      } catch (err) {
        if (!isActive) return;
        if (!showLoading) {
          console.warn('Failed to refresh order status:', err.message);
          return;
        }
        if (err.response?.status === 403 || err.message?.includes('Unauthorized')) {
          setUnauthorized(true);
          setError('You can only see your own orders.');
        } else if (err.response?.status === 404) {
          setError('Order not found.');
        } else {
          setError(err.response?.data?.message || err.message || 'Failed to load order details.');
        }
      } finally {
        if (isActive && showLoading) setLoading(false);
      }
    };

    if (id) {
      fetchOrder(true);
    }
    const refreshTimer = window.setInterval(() => {
      if (id) fetchOrder();
    }, 5000);
    return () => {
      isActive = false;
      window.clearInterval(refreshTimer);
    };
  }, [id]);

  if (loading) {
    return (
      <div className="page-container py-16 flex flex-col items-center justify-center gap-3">
        <div className="w-10 h-10 border-4 border-amber-500/20 border-t-caramel rounded-full animate-spin" />
        <p className="text-sm font-medium text-bakery-700">Loading order...</p>
      </div>
    );
  }

  if (unauthorized || error || !order) {
    return (
      <div className="page-container py-16 text-center space-y-4 max-w-md mx-auto">
        <div className="w-16 h-16 rounded-full bg-red-50 text-red-600 mx-auto flex items-center justify-center font-bold text-2xl border border-red-200">
          <AlertTriangle className="w-8 h-8" />
        </div>
        <h2 className="text-2xl font-serif font-bold text-chocolate">
          {unauthorized ? 'Not your order' : 'Order Not Found'}
        </h2>
        <p className="text-xs text-bakery-600 leading-relaxed">
          {error || 'We could not find this order.'}
        </p>
        <Link to="/items" className="btn-primary inline-flex items-center gap-2 text-xs py-2.5 px-6 shadow-xs">
          <ArrowLeft className="w-4 h-4" />
          <span>Browse Items</span>
        </Link>
      </div>
    );
  }

  const isRejected = order.status === ORDER_STATUS.REJECTED;
  const currentStageIndex = ORDER_LIFECYCLE.indexOf(order.status);

  // Map statusHistory to quick lookup by status
  const historyMap = (order.statusHistory || []).reduce((acc, entry) => {
    acc[entry.status] = entry;
    return acc;
  }, {});

  return (
    <div className="page-container py-8 space-y-6">
      {/* Header with Navigation */}
      <div className="page-head">
        <div>
          <h1 className="page-title">
            Order #{order.orderNumber || order._id}
          </h1>
          <p className="text-sm text-bakery-600 mt-1">
            {order.seller?.bakeryName || order.seller?.name || 'Home baker'} · Placed {dateAndTime(order.createdAt)}
          </p>
        </div>

        <Link
          to="/items"
          className="btn-secondary self-start sm:self-auto"
        >
          <ShoppingBag className="w-3.5 h-3.5 text-caramel" />
          <span>Browse Items</span>
        </Link>
      </div>

      {/* Rejection Alert Banner (If order was rejected by seller) */}
      {isRejected && (
        <motion.div
          initial={{ opacity: 0, scale: 0.98 }}
          animate={{ opacity: 1, scale: 1 }}
          className="p-5 sm:p-6 rounded-2xl bg-red-50 border border-red-200 text-red-900 space-y-2"
        >
          <div className="flex items-center gap-2.5">
            <XCircle className="w-6 h-6 text-red-600 shrink-0" />
            <h3 className="font-serif font-bold text-lg text-red-900">
              The baker rejected this order
            </h3>
          </div>
          <p className="text-xs text-red-800 leading-relaxed pl-8">
            {refundNote(order)}
          </p>
          <div className="mt-3 pl-8">
            <div className="p-3.5 rounded-xl bg-white border border-red-200 text-xs">
              <span className="font-bold text-red-900 block mb-1">Reason</span>
              <p className="text-red-800">
                "{order.rejectionReason || 'No reason given'}"
              </p>
              {historyMap[ORDER_STATUS.REJECTED]?.timestamp && (
                <span className="text-[11px] text-bakery-500 block mt-2">
                  Rejected on {dateAndTime(historyMap[ORDER_STATUS.REJECTED].timestamp)}
                </span>
              )}
            </div>
          </div>
        </motion.div>
      )}

      {/* Status Timeline Card (Only for non-rejected orders or shows timeline up to rejection) */}
      {!isRejected && (
        <motion.div
          initial={{ opacity: 0, y: 15 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: TIMING.normal, ease: EASING.out }}
          className="card-bakery p-5 sm:p-6 space-y-6"
        >
          <div className="flex items-center justify-between border-b border-bakery-100 pb-4">
            <div>
              <h2 className="font-serif font-bold text-chocolate text-lg">
                Order status
              </h2>
              <p className="text-xs text-bakery-600 mt-0.5">
                Now: <strong className="text-caramel">{order.status}</strong>
              </p>
            </div>
            <div className="text-right">
              <span className="text-[11px] text-bakery-500 block">Payment</span>
              <span
                className={`text-xs font-semibold px-2 py-0.5 rounded-md border inline-block whitespace-nowrap ${
                  order.paymentStatus === 'Collected'
                    ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                    : order.paymentStatus === 'Refunded'
                    ? 'bg-sky-100 text-sky-800 border-sky-300'
                    : 'bg-amber-100 text-amber-800 border-amber-300'
                }`}
              >
                {paidWith(order)} · {order.paymentStatus}
              </span>
            </div>
          </div>

          {/* Stepper Timeline */}
          <div className="relative pt-4 pb-2">
            {/* Background line */}
            <div className="absolute top-[38px] left-[10%] right-[10%] h-1 bg-bakery-100 rounded-full z-0 hidden sm:block" />
            {/* Filling line */}
            <motion.div
              className="absolute top-[38px] left-[10%] h-1 bg-emerald-700 rounded-full z-0 hidden sm:block"
              initial={false}
              animate={{
                width: `${Math.max(0, (currentStageIndex / (ORDER_LIFECYCLE.length - 1)) * 80)}%`
              }}
              transition={{ duration: TIMING.normal, ease: EASING.out }}
            />

            <div className="relative z-10 grid grid-cols-1 sm:grid-cols-5 gap-6 sm:gap-2">
              {ORDER_LIFECYCLE.map((stageName, idx) => {
                const config = STAGE_CONFIG[stageName];
                const StageIcon = config.icon;
                const isPassed = idx < currentStageIndex;
                const isCurrent = idx === currentStageIndex;
                const historyEntry = historyMap[stageName];
                const stageTime = historyEntry?.timestamp ? dateAndTime(historyEntry.timestamp) : null;

                return (
                  <div key={stageName} className="flex sm:flex-col items-center sm:text-center gap-3 sm:gap-2">
                    {/* Circle Node */}
                    <div className="relative shrink-0">
                      <div
                        className={`w-12 h-12 rounded-full flex items-center justify-center font-bold text-sm shadow-xs transition-colors ${
                          isPassed
                            ? 'bg-emerald-700 text-white'
                            : isCurrent
                            ? 'bg-chocolate text-white'
                            : 'bg-white text-bakery-400 border-2 border-bakery-200'
                        }`}
                      >
                        {isPassed ? (
                          <CheckCircle2 className="w-5 h-5 text-white" />
                        ) : (
                          <StageIcon className="w-5 h-5" />
                        )}
                      </div>

                    </div>

                    {/* Step Text & Timestamp */}
                    <div className="min-w-0">
                      <h4
                        className={`text-sm font-semibold leading-tight ${
                          isCurrent
                            ? 'text-chocolate'
                            : isPassed
                            ? 'text-emerald-800'
                            : 'text-bakery-600'
                        }`}
                      >
                        {config.label}
                      </h4>
                      <p className="text-xs text-bakery-600 leading-snug hidden sm:block mt-1">
                        {config.desc}
                      </p>
                      {stageTime ? (
                        <span className="text-xs text-chocolate block mt-1">
                          {stageTime}
                        </span>
                      ) : (
                        <span className="text-xs text-bakery-600 block mt-1">Waiting</span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </motion.div>
      )}

      {/* Order Items & Order Summary Card */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Items List */}
        <div className="lg:col-span-8 card-bakery p-5 sm:p-6 space-y-4">
          <h3 className="font-serif font-bold text-chocolate text-base border-b border-bakery-100 pb-3 flex items-center gap-2">
            <ShoppingBag className="w-4 h-4 text-caramel" />
            <span>Items</span>
          </h3>

          <div className="space-y-3 divide-y divide-bakery-100">
            {order.items?.map((it, idx) => (
              <div key={idx} className={idx > 0 ? 'pt-3 flex justify-between gap-3' : 'flex justify-between gap-3'}>
                <div>
                  <h4 className="font-bold text-chocolate text-xs sm:text-sm">{it.name}</h4>
                  <div className="flex flex-wrap gap-1.5 pt-1 text-[11px] text-bakery-600">
                    <span className="font-semibold text-chocolate">Quantity: {it.quantity}</span>
                    {it.selectedSize && <span>· Size: {it.selectedSize}</span>}
                    {it.selectedFlavor && <span>· Flavor: {it.selectedFlavor}</span>}
                  </div>
                  {it.customizationNote && (
                    <p className="text-[11px] text-bakery-700 pt-1">
                      Note: "{it.customizationNote}"
                    </p>
                  )}
                  <p className="text-xs text-caramel font-semibold mt-1">
                    Rs. {it.price.toLocaleString()} each
                  </p>
                </div>
                <div className="text-right shrink-0">
                  <span className="text-xs sm:text-sm font-bold text-chocolate font-serif">
                    Rs. {(it.price * it.quantity).toLocaleString()}
                  </span>
                </div>
              </div>
            ))}
          </div>

          <div className="border-t border-bakery-200 pt-3 flex justify-between items-center text-sm font-bold text-chocolate">
            <span>Total</span>
            <span className="font-serif text-lg text-caramel">
              Rs. {order.totalAmount?.toLocaleString()}
            </span>
          </div>
          <PointsLines order={order} />
        </div>

        {/* Dispatch & Delivery Details */}
        <div className="lg:col-span-4 space-y-6">
          <div className="card-bakery p-5 sm:p-6 space-y-4">
            <h3 className="font-serif font-bold text-chocolate text-base border-b border-bakery-100 pb-3 flex items-center gap-2">
              <MapPin className="w-4 h-4 text-caramel" />
              <span>Delivery</span>
            </h3>

            <div className="space-y-3 text-xs text-bakery-700">
              <div>
                <span className="text-bakery-500 block text-[11px]">
                  Address
                </span>
                <strong className="text-chocolate font-medium block mt-0.5">
                  {order.deliveryAddress}
                </strong>
              </div>

              <div>
                <span className="text-bakery-500 block text-[11px]">
                  Phone
                </span>
                <strong className="text-chocolate font-medium block mt-0.5">
                  {order.contactNumber}
                </strong>
              </div>

              {order.note && (
                <div>
                  <span className="text-bakery-500 block text-[11px]">
                    Your note
                  </span>
                  <p className="text-bakery-700 mt-0.5">"{order.note}"</p>
                </div>
              )}
            </div>
          </div>

          {/* Baker Details Card */}
          <div className="card-bakery p-5 sm:p-6 space-y-4">
            <h3 className="font-serif font-bold text-chocolate text-base border-b border-bakery-100 pb-3 flex items-center gap-2">
              <Store className="w-4 h-4 text-caramel" />
              <span>Baker</span>
            </h3>

            <div className="space-y-1.5 text-xs text-bakery-700">
              <p className="font-bold text-chocolate text-sm">
                {order.seller?.bakeryName || order.seller?.name || 'Home Baker'}
              </p>
              {order.seller?.address && (
                <p className="text-bakery-600">Location: {order.seller.address}</p>
              )}
              {order.seller?.phone && (
                <p className="text-bakery-600 flex items-center gap-1.5">
                  <Phone className="w-3.5 h-3.5 text-caramel" />
                  <span>{order.seller.phone}</span>
                </p>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default OrderTrackingPage;
