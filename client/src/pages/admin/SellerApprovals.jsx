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
  Search,
  CheckCircle2,
  XCircle,
  Clock,
  ExternalLink,
  Store,
  RefreshCw,
  AlertCircle,
  Eye
} from 'lucide-react';
import { buttonTap, TIMING, EASING } from '../../animations/motion';

const SellerApprovals = () => {
  const [sellers, setSellers] = useState([]);
  const [statusFilter, setStatusFilter] = useState('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [selectedSellerId, setSelectedSellerId] = useState(null);

  // Reject Modal State
  const [rejectModalSeller, setRejectModalSeller] = useState(null);
  const [rejectReason, setRejectReason] = useState('');
  const [rejectError, setRejectError] = useState('');
  const [isSubmittingReject, setIsSubmittingReject] = useState(false);

  const toast = useToast();

  const fetchSellers = async () => {
    try {
      setIsLoading(true);
      setError('');

      let url = '/admin/sellers';
      const params = new URLSearchParams();

      if (statusFilter !== 'all') {
        params.append('status', statusFilter);
      }
      if (searchTerm.trim()) {
        params.append('search', searchTerm.trim());
      }

      if (params.toString()) {
        url += `?${params.toString()}`;
      }

      const res = await api.get(url);
      if (res.data?.success) {
        setSellers(res.data.sellers || []);
      }
    } catch (err) {
      console.error('Failed to load sellers:', err);
      setError(err.response?.data?.message || err.message || 'Failed to retrieve sellers list.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchSellers();
  }, [statusFilter]);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    fetchSellers();
  };

  const { askBlock, askUnblock, blockingDialog } = useSellerBlocking((sellerId, newStatus) =>
    setSellers((prev) => prev.map((s) => (s._id === sellerId ? { ...s, sellerStatus: newStatus } : s)))
  );

  const handleApprove = async (sellerId) => {
    try {
      const res = await api.patch(`/admin/sellers/${sellerId}/status`, {
        status: 'approved'
      });

      if (res.data?.success) {
        toast.success('Seller approved.');
        setSellers((prev) =>
          prev.map((s) => (s._id === sellerId ? { ...s, sellerStatus: 'approved', approvedAt: new Date() } : s))
        );
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Server error. Account was not approved.');
    }
  };

  const handleOpenRejectModal = (seller) => {
    setRejectModalSeller(seller);
    setRejectReason('');
    setRejectError('');
  };

  const handleConfirmReject = async (e) => {
    e.preventDefault();
    if (!rejectReason.trim()) {
      setRejectError('Please enter a reason for rejection');
      return;
    }

    try {
      setIsSubmittingReject(true);
      setRejectError('');
      const res = await api.patch(`/admin/sellers/${rejectModalSeller._id}/status`, {
        status: 'rejected',
        reason: rejectReason.trim()
      });

      if (res.data?.success) {
        toast.success('Seller request rejected.');
        setSellers((prev) =>
          prev.map((s) =>
            s._id === rejectModalSeller._id
              ? { ...s, sellerStatus: 'rejected', rejectionReason: rejectReason.trim() }
              : s
          )
        );
        setRejectModalSeller(null);
      }
    } catch (err) {
      setRejectError(err.response?.data?.message || 'Server error. Request was not rejected.');
    } finally {
      setIsSubmittingReject(false);
    }
  };

  return (
    <div className="flex-1 flex flex-col md:flex-row">
      <AdminSidebar />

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
              Sellers
            </h1>
          </div>

          <motion.button
            whileTap={buttonTap}
            onClick={fetchSellers}
            disabled={isLoading}
            className="btn-secondary text-xs font-semibold py-2 px-3 self-start sm:self-auto flex items-center gap-1.5 shadow-xs"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </motion.button>
        </motion.div>

        {error && (
          <div className="alert-error">
            <AlertCircle className="w-5 h-5 text-rose-500 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* Filter Toolbar */}
        <div className="card-bakery p-4 space-y-3 lg:space-y-0 lg:flex lg:items-center lg:justify-between gap-4">
          {/* Status Tabs with animated highlight */}
          <div className="flex items-center gap-1.5 p-1 bg-bakery-100 rounded-xl border border-bakery-200 overflow-x-auto lg:w-auto w-fit max-w-full">
            {['all', 'pending', 'approved', 'rejected', 'blocked'].map((st) => (
              <button
                key={st}
                onClick={() => setStatusFilter(st)}
                className={`relative px-3.5 py-1.5 rounded-lg text-xs font-bold capitalize transition-colors whitespace-nowrap ${
                  statusFilter === st
                    ? 'text-chocolate'
                    : 'text-bakery-600 hover:text-chocolate'
                }`}
              >
                {statusFilter === st && (
                  <motion.div
                    layoutId="seller-status-tab"
                    className="absolute inset-0 bg-white rounded-lg shadow-xs border border-bakery-200/80"
                    transition={{ type: 'spring', stiffness: 450, damping: 32 }}
                  />
                )}
                <span className="relative z-10">{st}</span>
              </button>
            ))}
          </div>

          {/* Search Bar */}
          <form onSubmit={handleSearchSubmit} className="relative flex-1 lg:max-w-xs">
            <Search className="w-4 h-4 text-bakery-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search sellers"
              className="input-bakery pl-9 text-xs py-2 transition-colors focus:ring-2 focus:ring-caramel/20"
            />
          </form>
        </div>

        {/* Sellers Table with Animated Entrance */}
        <div className="card-bakery p-0 overflow-hidden shadow-warm">
          {isLoading ? (
            <div className="p-12 text-center text-sm text-bakery-600 flex items-center justify-center gap-2">
              <RefreshCw className="w-5 h-5 animate-spin text-amber-600" />
              <span>Loading sellers...</span>
            </div>
          ) : sellers.length === 0 ? (
            <motion.div
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              className="p-12 text-center text-bakery-600 space-y-2"
            >
              <Store className="w-10 h-10 text-bakery-300 mx-auto" />
              <h3 className="font-serif font-bold text-chocolate text-base">No Sellers Found</h3>
              <p className="text-xs max-w-sm mx-auto">
                No sellers match these filters.
              </p>
            </motion.div>
          ) : (
            <div className="overflow-x-auto">
              <table className="table-stack w-full text-left text-xs sm:text-sm">
                <thead>
                  <tr className="bg-bakery-100/70 border-b border-bakery-200 text-bakery-600 text-[11px] font-bold">
                    <th className="py-3 px-3 whitespace-nowrap">Bakery</th>
                    <th className="py-3 px-3 whitespace-nowrap">Contact</th>
                    <th className="py-3 px-3 whitespace-nowrap">Status</th>
                    <th className="py-3 px-3 whitespace-nowrap">Sales</th>
                    <th className="py-3 px-3 whitespace-nowrap">Joined</th>
                    <th className="py-3 px-3 whitespace-nowrap text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-bakery-200/70">
                  <AnimatePresence>
                    {sellers.map((seller) => (
                      <motion.tr
                        key={seller._id}
                        layout
                        initial={{ opacity: 0, y: 8 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, x: -16, transition: { duration: 0.2 } }}
                        className="hover:bg-amber-50/40 transition-colors"
                      >
                        <td className="py-3 px-3">
                          <div className="font-bold text-chocolate text-sm truncate max-w-[190px]" title={seller.bakeryName || seller.name}>
                            {seller.bakeryName || `${seller.name}'s Bakery`}
                          </div>
                          <div className="text-xs text-bakery-600 flex items-center gap-1.5 mt-0.5 whitespace-nowrap">
                            <span>By {seller.name}</span>
                            <span>•</span>
                            <Link
                              to={`/seller/${seller._id}`}
                              target="_blank"
                              className="text-amber-700 hover:text-amber-800 font-semibold inline-flex items-center gap-0.5 text-[11px] hover:underline"
                            >
                              <span>View store</span>
                              <ExternalLink className="w-3 h-3" />
                            </Link>
                          </div>
                        </td>

                        <td className="py-3 px-3 text-xs">
                          <div className="text-bakery-900 font-medium truncate max-w-[180px]" title={seller.email}>{seller.email}</div>
                          <div className="text-bakery-500 mt-0.5">{seller.phone || 'No phone'}</div>
                        </td>

                        <td className="py-3 px-3">
                          <AnimatePresence mode="wait">
                            {seller.sellerStatus === 'approved' && (
                              <motion.span
                                key="approved"
                                initial={{ opacity: 0, scale: 0.9 }}
                                animate={{ opacity: 1, scale: 1 }}
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md whitespace-nowrap bg-emerald-50 text-emerald-700 border border-emerald-200 font-bold text-xs"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                <span>Approved</span>
                              </motion.span>
                            )}
                            {seller.sellerStatus === 'pending' && (
                              <motion.span
                                key="pending"
                                initial={{ opacity: 0, scale: 0.9 }}
                                animate={{ opacity: 1, scale: 1 }}
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md whitespace-nowrap bg-amber-50 text-amber-800 border border-amber-300 font-bold text-xs"
                              >
                                <Clock className="w-3.5 h-3.5" />
                                <span>Pending Review</span>
                              </motion.span>
                            )}
                            {seller.sellerStatus === 'rejected' && (
                              <motion.div
                                key="rejected"
                                initial={{ opacity: 0, scale: 0.9 }}
                                animate={{ opacity: 1, scale: 1 }}
                              >
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md whitespace-nowrap bg-rose-50 text-rose-700 border border-rose-200 font-bold text-xs">
                                  <XCircle className="w-3.5 h-3.5" />
                                  <span>Rejected</span>
                                </span>
                                {seller.rejectionReason && (
                                  <p className="text-[11px] text-rose-600 mt-0.5 max-w-[150px] truncate" title={seller.rejectionReason}>
                                    Reason: {seller.rejectionReason}
                                  </p>
                                )}
                              </motion.div>
                            )}
                            {seller.sellerStatus === 'blocked' && (
                              <motion.span
                                key="blocked"
                                initial={{ opacity: 0, scale: 0.9 }}
                                animate={{ opacity: 1, scale: 1 }}
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md whitespace-nowrap bg-rose-50 text-rose-700 border border-rose-200 font-bold text-xs"
                              >
                                <XCircle className="w-3.5 h-3.5" />
                                <span>Blocked</span>
                              </motion.span>
                            )}
                          </AnimatePresence>
                        </td>

                        <td className="py-3 px-3 text-xs">
                          <div className="font-bold text-chocolate whitespace-nowrap">
                            Rs. {(seller.totalSales || 0).toLocaleString()}
                          </div>
                          <div className="text-bakery-600 whitespace-nowrap mt-0.5">
                            {seller.totalOrders || 0} {seller.totalOrders === 1 ? 'order' : 'orders'} · {seller.itemCount || 0} {seller.itemCount === 1 ? 'item' : 'items'}
                          </div>
                        </td>

                        <td data-label="Joined" className="py-3 px-3 text-xs text-bakery-600 whitespace-nowrap">
                          {shortDate(seller.createdAt)}
                        </td>

                        <td className="py-3 px-3 text-right space-x-1.5 whitespace-nowrap">
                          {/* View Details Button */}
                          <motion.button
                            whileTap={buttonTap}
                            onClick={() => setSelectedSellerId(seller._id)}
                            className="btn-row"
                            title="View seller details and listings"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>View</span>
                          </motion.button>

                          {seller.sellerStatus === 'pending' && (
                            <>
                              <motion.button
                                whileTap={buttonTap}
                                onClick={() => handleApprove(seller._id)}
                                className="btn-row-ok"
                              >
                                Approve
                              </motion.button>
                              <motion.button
                                whileTap={buttonTap}
                                onClick={() => handleOpenRejectModal(seller)}
                                className="btn-row-stop"
                              >
                                Reject
                              </motion.button>
                            </>
                          )}

                          {seller.sellerStatus === 'approved' && (
                            <motion.button
                              whileTap={buttonTap}
                              onClick={() => askBlock(seller)}
                              className="btn-row-stop"
                            >
                              Block
                            </motion.button>
                          )}

                          {seller.sellerStatus === 'blocked' && (
                            <motion.button
                              whileTap={buttonTap}
                              onClick={() => askUnblock(seller)}
                              className="btn-row-ok"
                            >
                              Unblock
                            </motion.button>
                          )}
                        </td>
                      </motion.tr>
                    ))}
                  </AnimatePresence>
                </tbody>
              </table>
            </div>
          )}
        </div>
      </main>

      {/* Reject Modal */}
      <AnimatePresence>
        {rejectModalSeller && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl space-y-4"
            >
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-red-100 text-red-700 flex items-center justify-center">
                  <AlertCircle className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-serif font-bold text-chocolate text-base">
                    Reject Seller Request
                  </h3>
                  <p className="text-xs text-bakery-600">
                    {rejectModalSeller.bakeryName || rejectModalSeller.name} ({rejectModalSeller.email})
                  </p>
                </div>
              </div>

              {rejectError && (
                <div className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs">
                  {rejectError}
                </div>
              )}

              <form onSubmit={handleConfirmReject} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-bakery-800 mb-1">
                    Reason for rejection <span className="text-red-500">*</span>
                  </label>
                  <textarea
                    rows={3}
                    value={rejectReason}
                    onChange={(e) => setRejectReason(e.target.value)}
                    placeholder="Please enter a reason for rejection"
                    required
                    className="input-bakery text-xs"
                  />
                </div>

                <div className="flex items-center justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setRejectModalSeller(null)}
                    className="btn-outline text-xs py-2 px-4"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSubmittingReject}
                    className="btn-primary bg-red-600 hover:bg-red-700 text-white text-xs py-2 px-4"
                  >
                    {isSubmittingReject ? 'Rejecting...' : 'Reject'}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {blockingDialog}

      {/* Seller Details Modal */}
      <SellerDetailModal
        isOpen={!!selectedSellerId}
        sellerId={selectedSellerId}
        onClose={() => setSelectedSellerId(null)}
        onStatusChange={(id, newStatus) => {
          setSellers((prev) =>
            prev.map((s) => (s._id === id ? { ...s, sellerStatus: newStatus } : s))
          );
        }}
      />
    </div>
  );
};

export default SellerApprovals;
