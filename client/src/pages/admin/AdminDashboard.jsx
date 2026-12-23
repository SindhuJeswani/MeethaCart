import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import api from '../../services/api';
import { shortDate } from '../../utils/dates';
import AdminSidebar from '../../components/admin/AdminSidebar';
import useSellerBlocking from '../../components/admin/useSellerBlocking';
import SellerDetailModal from '../../components/admin/SellerDetailModal';
import { useToast } from '../../context/ToastContext';
import {
  Users,
  Store,
  Clock,
  FolderTree,
  Cake,
  ArrowRight,
  CheckCircle2,
  RefreshCw,
  Eye
} from 'lucide-react';
import {
  fadeUp,
  staggerContainer,
  staggerItem,
  buttonTap,
  TIMING,
  EASING
} from '../../animations/motion';

// Animated Counter for KPI metrics
const AnimatedCounter = ({ value }) => {
  const [displayValue, setDisplayValue] = useState(0);

  useEffect(() => {
    let start = 0;
    const end = parseInt(value, 10) || 0;
    if (start === end) {
      setDisplayValue(end);
      return;
    }
    const duration = 600;
    const stepTime = Math.abs(Math.floor(duration / (end || 1)));
    const timer = setInterval(() => {
      start += 1;
      setDisplayValue(start);
      if (start >= end) {
        clearInterval(timer);
        setDisplayValue(end);
      }
    }, Math.max(stepTime, 20));

    return () => clearInterval(timer);
  }, [value]);

  return <span>{displayValue.toLocaleString()}</span>;
};

const AdminDashboard = () => {
  const [metrics, setMetrics] = useState(null);
  const [pendingSellers, setPendingSellers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selectedSellerId, setSelectedSellerId] = useState(null);
  const toast = useToast();

  const fetchData = async () => {
    try {
      setLoading(true);
      setError('');

      const [metricsRes, sellersRes] = await Promise.all([
        api.get('/admin/metrics'),
        api.get('/admin/sellers?status=pending')
      ]);

      if (metricsRes.data?.success) {
        setMetrics(metricsRes.data.metrics);
      }

      if (sellersRes.data?.success) {
        setPendingSellers(sellersRes.data.sellers || []);
      }
    } catch (err) {
      setError(err.message || 'Failed to load dashboard metrics.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const { askBlock, blockingDialog } = useSellerBlocking((sellerId) => {
    setPendingSellers((prev) => prev.filter((s) => s._id !== sellerId));
    fetchData();
  });

  const handleApprove = async (sellerId) => {
    try {
      const res = await api.patch(`/admin/sellers/${sellerId}/status`, {
        status: 'approved'
      });

      if (res.data?.success) {
        toast.success('Seller approved.');
        // Instant optimistic update
        setPendingSellers((prev) => prev.filter((s) => s._id !== sellerId));
        fetchData();
      }
    } catch (err) {
      toast.error(err.message || 'Failed to update seller status.');
    }
  };

  return (
    <div className="flex-1 flex flex-col md:flex-row">
      <AdminSidebar pendingCount={pendingSellers.length} />

      <main className="admin-main">
        {/* Header */}
        <motion.div
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: TIMING.normal, ease: EASING.out }}
          className="page-head"
        >
          <div>
            <h1 className="page-title">
              Overview
            </h1>
            <p className="text-sm text-bakery-600 mt-1">
              Users, sellers and items at a glance
            </p>
          </div>

          <motion.button
            whileTap={buttonTap}
            onClick={fetchData}
            disabled={loading}
            className="btn-secondary self-start sm:self-auto text-xs py-2 px-3.5 flex items-center gap-2 shadow-xs"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </motion.button>
        </motion.div>

        {error && (
          <div className="alert-error">
            <span>{error}</span>
          </div>
        )}

        {/* Platform KPI Grid */}
        <motion.div
          variants={staggerContainer(0.06)}
          initial="hidden"
          animate="visible"
          className="grid grid-cols-2 lg:grid-cols-5 gap-3 xl:gap-4 [&>*:last-child]:col-span-2 lg:[&>*:last-child]:col-span-1"
        >
          {/* 1. Total Registered Members */}
          <motion.div
            variants={staggerItem}
            className="card-bakery p-4 flex items-center gap-3"
          >
            <div className="w-10 h-10 rounded-xl bg-[#EEF0F6] text-chocolate flex items-center justify-center shrink-0">
              <Users className="w-5 h-5" />
            </div>
            <div>
              <span className="block text-xs text-bakery-600">
                Users
              </span>
              <p className="text-2xl font-serif font-bold text-chocolate leading-tight">
                {loading ? (
                  <span className="inline-block w-12 h-6 rounded skeleton skeleton-shimmer" />
                ) : (
                  <AnimatedCounter value={metrics?.totalUsers || 0} />
                )}
              </p>
            </div>
          </motion.div>

          {/* 2. Active Approved Bakers */}
          <motion.div
            variants={staggerItem}
            className="card-bakery p-4 flex items-center gap-3"
          >
            <div className="w-10 h-10 rounded-xl bg-[#EEF0F6] text-chocolate flex items-center justify-center shrink-0">
              <Store className="w-5 h-5" />
            </div>
            <div>
              <span className="block text-xs text-bakery-600">
                Active Sellers
              </span>
              <p className="text-2xl font-serif font-bold text-chocolate leading-tight">
                {loading ? (
                  <span className="inline-block w-12 h-6 rounded skeleton skeleton-shimmer" />
                ) : (
                  <AnimatedCounter value={metrics?.approvedSellers || 0} />
                )}
              </p>
            </div>
          </motion.div>

          {/* 3. Pending Approvals */}
          <motion.div
            variants={staggerItem}
            className="card-bakery p-4 flex items-center gap-3"
          >
            <div className="w-10 h-10 rounded-xl bg-[#EEF0F6] text-chocolate flex items-center justify-center shrink-0">
              <Clock className="w-5 h-5" />
            </div>
            <div>
              <span className="block text-xs text-bakery-600">
                Pending
              </span>
              <p className="text-2xl font-serif font-bold text-chocolate leading-tight">
                {loading ? (
                  <span className="inline-block w-12 h-6 rounded skeleton skeleton-shimmer" />
                ) : (
                  <AnimatedCounter value={metrics?.pendingSellers || 0} />
                )}
              </p>
            </div>
          </motion.div>

          {/* 4. Total Bakery Items Listed */}
          <motion.div
            variants={staggerItem}
            className="card-bakery p-4 flex items-center gap-3"
          >
            <div className="w-10 h-10 rounded-xl bg-[#EEF0F6] text-chocolate flex items-center justify-center shrink-0">
              <Cake className="w-5 h-5" />
            </div>
            <div>
              <span className="block text-xs text-bakery-600">
                Items
              </span>
              <p className="text-2xl font-serif font-bold text-chocolate leading-tight">
                {loading ? (
                  <span className="inline-block w-12 h-6 rounded skeleton skeleton-shimmer" />
                ) : (
                  <AnimatedCounter value={metrics?.totalItems || 0} />
                )}
              </p>
            </div>
          </motion.div>

          {/* 5. Categories */}
          <motion.div
            variants={staggerItem}
            className="card-bakery p-4 flex items-center gap-3"
          >
            <div className="w-10 h-10 rounded-xl bg-[#EEF0F6] text-chocolate flex items-center justify-center shrink-0">
              <FolderTree className="w-5 h-5" />
            </div>
            <div>
              <span className="block text-xs text-bakery-600">
                Categories
              </span>
              <p className="text-2xl font-serif font-bold text-chocolate leading-tight">
                {loading ? (
                  <span className="inline-block w-12 h-6 rounded skeleton skeleton-shimmer" />
                ) : (
                  <AnimatedCounter value={metrics?.totalCategories || 0} />
                )}
              </p>
            </div>
          </motion.div>
        </motion.div>

        {/* Pending Seller Approvals Queue */}
        <motion.div
          variants={fadeUp}
          initial="hidden"
          animate="visible"
          className="card-bakery p-4 sm:p-6"
        >
          <div className="flex items-start justify-between gap-4 mb-4">
            <div>
              <h2 className="font-serif font-bold text-chocolate text-lg flex items-center gap-2">
                <Clock className="w-5 h-5 text-amber-600" />
                <span>New sellers to approve</span>
              </h2>
              <p className="text-xs text-bakery-600 mt-0.5">
                A seller can add items after you approve them
              </p>
            </div>
            <Link
              to="/admin/sellers"
              className="text-xs font-bold text-amber-700 hover:text-amber-800 flex items-center gap-1 group"
            >
              <span>View all sellers</span>
              <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-1 transition-transform" />
            </Link>
          </div>

          {loading ? (
            <div className="space-y-3 p-4">
              {[1, 2].map((i) => (
                <div key={i} className="h-12 w-full skeleton skeleton-shimmer rounded-lg" />
              ))}
            </div>
          ) : pendingSellers.length === 0 ? (
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              className="text-center py-12 px-4 bg-bakery-50/70 rounded-xl border border-bakery-200"
            >
              <CheckCircle2 className="w-10 h-10 text-emerald-500 mx-auto mb-2" />
              <h3 className="font-serif font-bold text-chocolate text-base">No new sellers</h3>
              <p className="text-xs text-bakery-600 mt-1 max-w-sm mx-auto">
                New sellers will show here when they sign up.
              </p>
            </motion.div>
          ) : (
            <div className="overflow-x-auto">
              <table className="table-stack w-full text-left text-xs sm:text-sm">
                <thead>
                  <tr className="border-b border-bakery-200 text-bakery-500 text-[11px] font-semibold">
                    <th className="py-3 px-3">Bakery</th>
                    <th className="py-3 px-3">Contact</th>
                    <th className="py-3 px-3">Applied</th>
                    <th className="py-3 px-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-bakery-200/60">
                  <AnimatePresence>
                    {pendingSellers.map((seller) => (
                      <motion.tr
                        key={seller._id}
                        layout
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, x: -20, height: 0, transition: { duration: 0.22 } }}
                        className="hover:bg-amber-50/40 transition-colors"
                      >
                        <td className="py-3.5 px-3">
                          <div className="font-bold text-chocolate truncate max-w-[180px] sm:max-w-[220px]" title={seller.bakeryName || seller.name}>
                            {seller.bakeryName || `${seller.name}'s Bakery`}
                          </div>
                          <div className="text-xs text-bakery-600">{seller.name}</div>
                        </td>
                        <td className="py-3.5 px-3">
                          <div className="text-bakery-800 truncate max-w-[160px] sm:max-w-[200px]" title={seller.email}>{seller.email}</div>
                          <div className="text-xs text-bakery-500">{seller.phone || 'No phone'}</div>
                        </td>
                        <td data-label="Applied" className="py-3.5 px-3 text-xs text-bakery-600">
                          {shortDate(seller.createdAt)}
                        </td>
                        <td className="py-3.5 px-3 text-right space-x-2 whitespace-nowrap">
                          <motion.button
                            whileTap={buttonTap}
                            onClick={() => setSelectedSellerId(seller._id)}
                            className="btn-row"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>View</span>
                          </motion.button>
                          <motion.button
                            whileTap={buttonTap}
                            onClick={() => handleApprove(seller._id)}
                            className="btn-row-ok"
                          >
                            Approve
                          </motion.button>
                          <motion.button
                            whileTap={buttonTap}
                            onClick={() => askBlock(seller)}
                            className="btn-row-stop"
                          >
                            Block
                          </motion.button>
                        </td>
                      </motion.tr>
                    ))}
                  </AnimatePresence>
                </tbody>
              </table>
            </div>
          )}
        </motion.div>
      </main>

      {blockingDialog}

      <SellerDetailModal
        isOpen={!!selectedSellerId}
        sellerId={selectedSellerId}
        onClose={() => setSelectedSellerId(null)}
        onStatusChange={(id, newStatus) => {
          setPendingSellers((prev) => prev.filter((s) => s._id !== id));
          fetchData();
        }}
      />
    </div>
  );
};

export default AdminDashboard;
