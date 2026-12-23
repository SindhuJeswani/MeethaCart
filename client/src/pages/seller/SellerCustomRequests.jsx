import React, { useState, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import api from '../../services/api';
import { useLiveAlert } from '../../hooks/useLiveAlert';
import { imageUrl } from '../../utils/imageUrl';
import { useToast } from '../../context/ToastContext';
import {
  Sparkles,
  Calendar,
  Clock,
  RefreshCw,
  Upload,
  Trash2,
  Send,
  AlertCircle
} from 'lucide-react';
import { fadeUp } from '../../animations/motion';


const SellerCustomRequests = () => {
  const toast = useToast();

  const [requests, setRequests] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');

  // Place Bid modal state
  const [bidModalReq, setBidModalReq] = useState(null);
  const [price, setPrice] = useState('');
  const [deliveryTime, setDeliveryTime] = useState('');
  const [note, setNote] = useState('');
  const [images, setImages] = useState([]);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const fetchOpenRequests = useCallback(async ({ quiet = false } = {}) => {
    try {
      if (!quiet) setIsLoading(true);
      setError('');
      const res = await api.get('/custom-requests/open');
      if (res.data?.success) {
        setRequests(res.data.requests || []);
      }
    } catch (err) {
      if (!quiet) setError(err.response?.data?.message || 'Unable to load open custom requests.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchOpenRequests();
  }, [fetchOpenRequests]);

  useLiveAlert(() => fetchOpenRequests({ quiet: true }));

  const handlePlaceBid = async (e) => {
    e.preventDefault();
    if (!bidModalReq) return;

    const numPrice = Number(price);
    if (!Number.isFinite(numPrice) || numPrice <= 0) {
      toast.error('Price must be a positive number.');
      return;
    }
    if (!deliveryTime.trim() || !note.trim()) {
      toast.error('Delivery time and a note are required.');
      return;
    }

    try {
      setIsSubmitting(true);
      const fd = new FormData();
      fd.append('price', String(Math.round(numPrice)));
      fd.append('deliveryTime', deliveryTime.trim());
      fd.append('note', note.trim());
      images.forEach((f) => fd.append('images', f));

      const res = await api.post(`/custom-requests/${bidModalReq._id}/bids`, fd, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });

      if (res.data?.success) {
        toast.success('Bid submitted successfully!');
        setBidModalReq(null);
        setPrice('');
        setDeliveryTime('');
        setNote('');
        setImages([]);
        fetchOpenRequests();
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Server error. Bid was not submitted.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleWithdrawBid = async (requestId, bidId) => {
    try {
      const res = await api.delete(`/custom-requests/${requestId}/bids/${bidId}`);
      if (res.data?.success) {
        toast.success('Bid withdrawn.');
        fetchOpenRequests();
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Unable to withdraw bid.');
    }
  };

  return (
    <div className="page-container py-8 max-w-5xl mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-bakery-200 pb-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-serif font-bold text-chocolate flex items-center gap-2.5">
            <Sparkles className="w-7 h-7 text-caramel" />
            <span>Open Custom Requests</span>
          </h1>
          <p className="text-xs text-bakery-600 mt-0.5">
            Submit competitive bids on custom cake and dessert requests from buyers.
          </p>
        </div>

        <button
          type="button"
          onClick={fetchOpenRequests}
          className="btn-secondary text-xs py-2 px-3 inline-flex items-center gap-1.5 self-start sm:self-auto"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
        </button>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {isLoading ? (
        <div className="py-14 text-center text-xs text-bakery-500">Loading open requests...</div>
      ) : requests.length === 0 ? (
        <div className="bg-white rounded-2xl border border-bakery-200 py-14 px-4 text-center space-y-2 shadow-xs">
          <Sparkles className="w-8 h-8 text-bakery-300 mx-auto" />
          <h3 className="text-base font-serif font-bold text-chocolate">No open custom requests right now</h3>
          <p className="text-xs text-bakery-500">Check back soon for new custom bakery requests.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {requests.map((req) => (
            <motion.div
              key={req._id}
              variants={fadeUp}
              initial="hidden"
              animate="visible"
              className="bg-white rounded-2xl border border-bakery-200 p-5 shadow-warm flex flex-col justify-between gap-4"
            >
              <div className="space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <h3 className="font-serif font-bold text-lg text-chocolate">{req.title}</h3>
                  <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-amber-100 text-chocolate shrink-0">
                    {req.budget ? `Budget: Rs. ${req.budget.toLocaleString()}` : 'Open budget'}
                  </span>
                </div>

                <p className="text-xs text-bakery-700">{req.description}</p>

                <div className="flex flex-wrap gap-2 text-[11px] text-bakery-600">
                  <span className="px-2 py-0.5 rounded bg-bakery-50 border border-bakery-200">
                    Occasion: {req.occasion}
                  </span>
                  <span className="px-2 py-0.5 rounded bg-bakery-50 border border-bakery-200">
                    Size: {req.size}
                  </span>
                  <span className="px-2 py-0.5 rounded bg-bakery-50 border border-bakery-200">
                    Flavor: {req.flavor}
                  </span>
                </div>

                <div className="text-[11px] text-bakery-500 space-y-0.5">
                  <div className="flex items-center gap-1">
                    <Calendar className="w-3 h-3" />
                    <span>Required: {new Date(req.requiredDate).toLocaleDateString('en-PK', { dateStyle: 'medium' })}</span>
                  </div>
                  <div className="flex items-center gap-1">
                    <Clock className="w-3 h-3" />
                    <span>Deadline: {new Date(req.biddingDeadline).toLocaleString('en-PK', { dateStyle: 'medium', timeStyle: 'short' })}</span>
                  </div>
                </div>

                {req.referenceImages?.length > 0 && (
                  <div className="flex flex-wrap gap-2 pt-1">
                    {req.referenceImages.map((img, i) => (
                      <img
                        key={i}
                        src={imageUrl(img)}
                        alt={`Ref ${i + 1}`}
                        className="w-16 h-16 object-cover rounded-lg border border-bakery-200"
                      />
                    ))}
                  </div>
                )}
              </div>

              <div className="pt-3 border-t border-bakery-100">
                {req.myActiveBid ? (
                  <div className="flex items-center justify-between gap-2 bg-emerald-50 border border-emerald-200 rounded-xl p-3">
                    <div className="text-xs">
                      <span className="font-bold text-emerald-900 block">
                        Your Active Bid: Rs. {req.myActiveBid.price?.toLocaleString()}
                      </span>
                      <span className="text-[11px] text-emerald-700">
                        Delivery: {req.myActiveBid.deliveryTime}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleWithdrawBid(req._id, req.myActiveBid._id)}
                      className="text-xs font-bold text-red-600 hover:text-red-700 inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Withdraw</span>
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setBidModalReq(req);
                      setPrice(String(req.budget || ''));
                    }}
                    className="btn-primary w-full py-2.5 text-xs font-bold inline-flex items-center justify-center gap-1.5"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>Place Bid ({req.bidCount || 0} bids)</span>
                  </button>
                )}
              </div>
            </motion.div>
          ))}
        </div>
      )}

      {/* Place Bid Modal */}
      <AnimatePresence>
        {bidModalReq && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4"
            onClick={() => setBidModalReq(null)}
          >
            <motion.form
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              onSubmit={handlePlaceBid}
              className="bg-white rounded-2xl border border-bakery-200 p-6 max-w-md w-full space-y-4 shadow-warm"
            >
              <h3 className="font-serif font-bold text-lg text-chocolate">
                Place Bid on &ldquo;{bidModalReq.title}&rdquo;
              </h3>

              <div>
                <label className="block text-xs font-semibold text-bakery-700 mb-1">
                  Your Bid Price (PKR) <span className="text-red-500">*</span>
                </label>
                <input
                  type="number"
                  min="1"
                  value={price}
                  onChange={(e) => setPrice(e.target.value)}
                  className="input-bakery text-xs"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-bakery-700 mb-1">
                  Estimated Delivery Time <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  value={deliveryTime}
                  onChange={(e) => setDeliveryTime(e.target.value)}
                  placeholder="e.g. 2 days / By Friday 4 PM"
                  className="input-bakery text-xs"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-bakery-700 mb-1">
                  Baker Note <span className="text-red-500">*</span>
                </label>
                <textarea
                  rows={3}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Describe ingredients, customization details, or packaging..."
                  className="input-bakery text-xs"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-bakery-700 mb-1">
                  Optional Sample Pictures
                </label>
                <label className="flex items-center gap-2 px-3 py-2 rounded-xl border border-dashed border-bakery-300 bg-bakery-50/50 text-xs text-bakery-600 cursor-pointer">
                  <Upload className="w-4 h-4 text-caramel" />
                  <span>{images.length > 0 ? `${images.length} file(s) selected` : 'Upload sample photos'}</span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    multiple
                    onChange={(e) => setImages(Array.from(e.target.files || []).slice(0, 5))}
                    className="hidden"
                  />
                </label>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setBidModalReq(null)}
                  className="btn-secondary text-xs py-2 px-4"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="btn-primary text-xs py-2 px-5 font-bold"
                >
                  {isSubmitting ? 'Submitting...' : 'Submit Bid'}
                </button>
              </div>
            </motion.form>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default SellerCustomRequests;
