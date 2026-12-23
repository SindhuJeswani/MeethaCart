import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import api from '../../services/api';
import { dateAndTime } from '../../utils/dates';
import { useToast } from '../../context/ToastContext';
import {
  Bell,
  Clock,
  Cake,
  Sparkles,
  CheckCheck,
  ShoppingBag,
  AlertCircle,
  RefreshCw,
  ShieldCheck,
  Wallet
} from 'lucide-react';
import {
  staggerContainer,
  staggerItem,
  buttonTap
} from '../../animations/motion';

const getNotificationIcon = (type) => {
  switch (type) {
    case 'order_update':
      return Cake;
    case 'new_bid':
    case 'bid_accepted':
    case 'bid_not_selected':
    case 'new_request':
      return Sparkles;
    case 'followed_seller_item':
      return ShoppingBag;
    case 'wallet':
      return Wallet;
    case 'account_status':
    case 'moderation':
      return ShieldCheck;
    default:
      return Bell;
  }
};

const NotificationsPage = () => {
  const toast = useToast();
  const navigate = useNavigate();

  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchNotifications = useCallback(async () => {
    try {
      setIsLoading(true);
      setError('');
      const res = await api.get('/notifications');
      if (res.data?.success) {
        setNotifications(res.data.notifications || []);
        setUnreadCount(res.data.unreadCount || 0);
      } else {
        setError('Unable to load notifications.');
      }
    } catch {
      setError('Unable to load notifications.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchNotifications();
  }, [fetchNotifications]);

  // Add notifications that arrive while the page is open
  useEffect(() => {
    const addNew = ({ detail }) => {
      setNotifications((prev) => (prev.some((n) => n._id === detail._id) ? prev : [detail, ...prev]));
      setUnreadCount((count) => count + 1);
    };
    window.addEventListener('notifications:new', addNew);
    return () => window.removeEventListener('notifications:new', addNew);
  }, []);

  const markAllRead = async () => {
    try {
      const res = await api.patch('/notifications/read-all');
      if (res.data?.success) {
        setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
        setUnreadCount(0);
        window.dispatchEvent(new Event('notifications:updated'));
        toast.success('All marked as read.');
      }
    } catch {
      toast.error('Unable to mark notifications as read.');
    }
  };

  const handleOpenNotification = async (notif) => {
    if (!notif.isRead) {
      try {
        await api.patch(`/notifications/${notif._id}/read`);
        setNotifications((prev) =>
          prev.map((n) => (n._id === notif._id ? { ...n, isRead: true } : n))
        );
        setUnreadCount((c) => Math.max(0, c - 1));
        window.dispatchEvent(new Event('notifications:updated'));
      } catch {
        // non-blocking
      }
    }
    if (notif.link) {
      navigate(notif.link);
    }
  };

  return (
    <div className="page-container py-8 space-y-6">
      <div className="page-head">
        <div>
          <h1 className="page-title flex flex-wrap items-center gap-3">
            <span>Notifications</span>
            {unreadCount > 0 && (
              <span className="text-xs px-2.5 py-0.5 rounded-full bg-rose-500 text-white font-sans font-bold">
                {unreadCount} unread
              </span>
            )}
          </h1>
          <p className="text-sm text-bakery-600 mt-1">
            Updates about your orders, bids and account
          </p>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          <button
            type="button"
            onClick={fetchNotifications}
            disabled={isLoading}
            className="btn-secondary text-xs py-2 px-3.5 inline-flex items-center gap-1.5"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>

          {unreadCount > 0 && (
            <motion.button
              whileTap={buttonTap}
              type="button"
              onClick={markAllRead}
              className="btn-primary text-xs py-2 px-3.5 inline-flex items-center gap-1.5 shadow-xs"
            >
              <CheckCheck className="w-3.5 h-3.5" />
              <span>Mark All Read</span>
            </motion.button>
          )}
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs flex items-center gap-2.5">
          <AlertCircle className="w-4 h-4 text-red-500 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {isLoading ? (
        <div className="py-16 text-center text-xs text-bakery-500">
          Loading notifications...
        </div>
      ) : notifications.length === 0 ? (
        <div className="bg-white rounded-2xl border border-bakery-200 py-16 px-4 text-center space-y-2 shadow-xs">
          <Bell className="w-9 h-9 text-bakery-300 mx-auto" />
          <h3 className="text-base font-serif font-bold text-chocolate">
            You have no notifications
          </h3>
          <p className="text-xs text-bakery-500">
            Updates will show here.
          </p>
        </div>
      ) : (
        <motion.div
          variants={staggerContainer(0.04)}
          initial="hidden"
          animate="visible"
          className="space-y-2.5"
        >
          {notifications.map((notif) => {
            const Icon = getNotificationIcon(notif.type);
            return (
              <motion.button
                key={notif._id}
                variants={staggerItem}
                type="button"
                onClick={() => handleOpenNotification(notif)}
                className={`w-full text-left p-4 rounded-2xl border border-bakery-200 transition-colors flex items-start gap-3 cursor-pointer ${
                  !notif.isRead
                    ? 'bg-white hover:bg-[#FAFAFC]'
                    : 'bg-white/60 hover:bg-white'
                }`}
              >
                <div
                  className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                    !notif.isRead
                      ? 'bg-[#EEF0F6] text-chocolate'
                      : 'bg-bakery-100 text-bakery-600'
                  }`}
                >
                  <Icon className="w-5 h-5" />
                </div>

                <div className="flex-1 min-w-0 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-bold text-chocolate truncate">
                      {notif.title}
                    </h3>
                    {!notif.isRead && (
                      <span className="w-2.5 h-2.5 rounded-full bg-rose-500 shrink-0" />
                    )}
                  </div>
                  <p className="text-xs text-bakery-700 leading-relaxed">
                    {notif.message}
                  </p>
                  <p className="text-[11px] text-bakery-400 flex items-center gap-1 pt-0.5">
                    <Clock className="w-3 h-3" />
                    <span>{dateAndTime(notif.createdAt)}</span>
                  </p>
                </div>
              </motion.button>
            );
          })}
        </motion.div>
      )}
    </div>
  );
};

export default NotificationsPage;
