import React, { useState, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import api from '../../services/api';
import { useToast } from '../../context/ToastContext';
import AdminSidebar from '../../components/admin/AdminSidebar';
import { ShieldAlert, Search, Trash2, RefreshCw } from 'lucide-react';

const AdminModeration = () => {
  const toast = useToast();
  const [tab, setTab] = useState('requests'); // 'requests' | 'bids'
  const [search, setSearch] = useState('');
  const [requests, setRequests] = useState([]);
  const [bids, setBids] = useState([]);
  const [isLoading, setIsLoading] = useState(true);

  const [removeTarget, setRemoveTarget] = useState(null); // { kind: 'requests'|'bids', id, label }
  const [reason, setReason] = useState('');
  const [isRemoving, setIsRemoving] = useState(false);

  const fetchContent = useCallback(async () => {
    try {
      setIsLoading(true);
      const res = await api.get(`/admin/moderation?search=${encodeURIComponent(search.trim())}`);
      if (res.data?.success) {
        setRequests(res.data.requests || []);
        setBids(res.data.bids || []);
      }
    } catch {
      toast.error('Unable to load moderation content.');
    } finally {
      setIsLoading(false);
    }
  }, [search, toast]);

  useEffect(() => {
    fetchContent();
  }, [fetchContent]);

  const handleConfirmRemove = async (e) => {
    e.preventDefault();
    if (!removeTarget) return;
    if (!reason.trim()) {
      toast.error('Please enter a reason for removal');
      return;
    }

    try {
      setIsRemoving(true);
      const res = await api.patch(
        `/admin/moderation/${removeTarget.kind}/${removeTarget.id}/remove`,
        { reason: reason.trim() }
      );
      if (res.data?.success) {
        toast.success('Content removed and owner notified.');
        setRemoveTarget(null);
        setReason('');
        fetchContent();
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Server error. Content was not removed.');
    } finally {
      setIsRemoving(false);
    }
  };

  return (
    <div className="flex flex-col md:flex-row min-h-[calc(100vh-80px)]">
      <AdminSidebar />

      <main className="flex-1 p-6 sm:p-8 space-y-6 bg-bakery-50/50 overflow-y-auto">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl sm:text-3xl font-serif font-bold text-chocolate flex items-center gap-2.5">
              <ShieldAlert className="w-7 h-7 text-amber-600" />
              <span>Content Moderation</span>
            </h1>
            <p className="text-xs sm:text-sm text-bakery-600 mt-1">
              Review and remove inappropriate or fake custom requests and bids.
            </p>
          </div>
          <button
            type="button"
            onClick={fetchContent}
            className="btn-secondary text-xs py-2 px-3.5 inline-flex items-center gap-1.5 self-start sm:self-auto"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setTab('requests')}
              className={`px-4 py-2 rounded-xl text-xs font-bold cursor-pointer ${
                tab === 'requests' ? 'bg-chocolate text-white' : 'bg-white border border-bakery-200 text-bakery-700'
              }`}
            >
              Custom Requests ({requests.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('bids')}
              className={`px-4 py-2 rounded-xl text-xs font-bold cursor-pointer ${
                tab === 'bids' ? 'bg-chocolate text-white' : 'bg-white border border-bakery-200 text-bakery-700'
              }`}
            >
              Bids ({bids.length})
            </button>
          </div>

          <div className="relative min-w-[220px]">
            <Search className="w-4 h-4 text-bakery-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search content..."
              className="input-bakery pl-9 text-xs"
            />
          </div>
        </div>

        {isLoading ? (
          <div className="py-12 text-center text-xs text-bakery-500">Loading...</div>
        ) : tab === 'requests' ? (
          requests.length === 0 ? (
            <div className="bg-white rounded-2xl border border-bakery-200 p-10 text-center text-xs text-bakery-500">
              No custom requests found.
            </div>
          ) : (
            <div className="space-y-3">
              {requests.map((r) => (
                <div
                  key={r._id}
                  className="bg-white rounded-2xl border border-bakery-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="space-y-1">
                    <h3 className="font-bold text-sm text-chocolate">{r.title}</h3>
                    <p className="text-xs text-bakery-600">{r.description}</p>
                    <p className="text-[11px] text-bakery-500">
                      Buyer: {r.buyer?.name} ({r.buyer?.email}) · Budget: {r.budget ? `Rs. ${r.budget.toLocaleString()}` : 'Open'} · Status: {r.status}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setRemoveTarget({ kind: 'requests', id: r._id, label: r.title })}
                    className="btn-secondary text-xs py-1.5 px-3 text-red-600 border-red-200 hover:bg-red-50 inline-flex items-center gap-1 shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Remove</span>
                  </button>
                </div>
              ))}
            </div>
          )
        ) : bids.length === 0 ? (
          <div className="bg-white rounded-2xl border border-bakery-200 p-10 text-center text-xs text-bakery-500">
            No bids found.
          </div>
        ) : (
          <div className="space-y-3">
            {bids.map((b) => (
              <div
                key={b._id}
                className="bg-white rounded-2xl border border-bakery-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="space-y-1">
                  <h3 className="font-bold text-sm text-chocolate">
                    Bid Rs. {b.price?.toLocaleString()} on &ldquo;{b.request?.title || 'Request'}&rdquo;
                  </h3>
                  <p className="text-xs text-bakery-600">&ldquo;{b.note}&rdquo;</p>
                  <p className="text-[11px] text-bakery-500">
                    Baker: {b.seller?.bakeryName || b.seller?.name} ({b.seller?.email}) · Status: {b.status}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setRemoveTarget({ kind: 'bids', id: b._id, label: `Bid Rs. ${b.price}` })
                  }
                  className="btn-secondary text-xs py-1.5 px-3 text-red-600 border-red-200 hover:bg-red-50 inline-flex items-center gap-1 shrink-0"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Remove</span>
                </button>
              </div>
            ))}
          </div>
        )}

        <AnimatePresence>
          {removeTarget && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4"
              onClick={() => setRemoveTarget(null)}
            >
              <motion.form
                initial={{ scale: 0.95, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0.95, opacity: 0 }}
                onClick={(e) => e.stopPropagation()}
                onSubmit={handleConfirmRemove}
                className="bg-white rounded-2xl border border-bakery-200 p-6 max-w-md w-full space-y-4 shadow-warm"
              >
                <h3 className="font-serif font-bold text-lg text-chocolate">
                  Remove &ldquo;{removeTarget.label}&rdquo;
                </h3>
                <div>
                  <label className="block text-xs font-semibold text-bakery-700 mb-1">
                    Reason for Removal <span className="text-red-500">*</span>
                  </label>
                  <textarea
                    rows={3}
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    placeholder="Enter a clear reason (this will be sent to the owner)..."
                    className="input-bakery text-xs"
                    required
                  />
                </div>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setRemoveTarget(null)}
                    className="btn-secondary text-xs py-2 px-4"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isRemoving}
                    className="btn-primary text-xs py-2 px-4 bg-red-600 hover:bg-red-700 font-bold"
                  >
                    {isRemoving ? 'Removing...' : 'Confirm Remove'}
                  </button>
                </div>
              </motion.form>
            </motion.div>
          )}
        </AnimatePresence>
      </main>
    </div>
  );
};

export default AdminModeration;
