import React, { useState, useEffect, useCallback } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import api from '../../services/api';
import { useLiveAlert } from '../../hooks/useLiveAlert';
import { imageUrl } from '../../utils/imageUrl';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { useSettings } from '../../context/SettingsContext';
import {
  Sparkles,
  PlusCircle,
  Calendar,
  Clock,
  DollarSign,
  Store,
  CheckCircle2,
  XCircle,
  Upload,
  AlertCircle,
  RefreshCw,
  Edit3,
  Lock,
  Wallet
} from 'lucide-react';
import { buttonTap, fadeUp } from '../../animations/motion';

const DAY = 24 * 60 * 60 * 1000;

/** The value a datetime-local field expects, in the user's own time zone. */
const toFieldValue = (value) => {
  const date = new Date(value);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
};

/** Returns the first problem of a request form in SRS wording, or an empty string. */
const findRequestProblem = ({ title, description, occasion, size, flavor, budget, requiredDate, biddingDeadline }) => {
  if (!title.trim()) return 'Please enter a title';
  if (!description.trim()) return 'Please describe your request';
  if (!occasion.trim() || !size.trim() || !flavor.trim()) return 'Please fill in occasion, size and flavor';
  if (String(budget ?? '').trim() && !(Number(budget) > 0)) return 'Budget must be a positive number';
  const required = new Date(requiredDate);
  const deadline = new Date(biddingDeadline);
  if (!(required > new Date())) return 'Required date must be a future date';
  if (!(deadline > new Date())) return 'Deadline must be a future date';
  if (deadline > required) return 'Bidding deadline must be before the required delivery date';
  return '';
};

const CustomRequestsPage = () => {
  const { user } = useAuth();
  const { defaultBiddingDays } = useSettings();
  const toast = useToast();
  const navigate = useNavigate();

  const [requests, setRequests] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [showCreateForm, setShowCreateForm] = useState(false);

  // Create form fields
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [occasion, setOccasion] = useState('');
  const [size, setSize] = useState('');
  const [flavor, setFlavor] = useState('');
  const [budget, setBudget] = useState('');
  const [requiredDate, setRequiredDate] = useState('');
  const [biddingDeadline, setBiddingDeadline] = useState('');
  const [images, setImages] = useState([]);
  const [formError, setFormError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Accept Bid Modal state
  const [acceptModal, setAcceptModal] = useState(null); // { request, bid }
  const [deliveryAddress, setDeliveryAddress] = useState(user?.address || '');
  const [contactNumber, setContactNumber] = useState(user?.phone || '');
  const [paymentMethod, setPaymentMethod] = useState('COD');
  const [walletBalance, setWalletBalance] = useState(null);
  const [isAccepting, setIsAccepting] = useState(false);

  // Edit Request Modal state
  const [editModal, setEditModal] = useState(null);
  const [editSaving, setEditSaving] = useState(false);

  const fetchRequests = useCallback(async ({ quiet = false } = {}) => {
    try {
      if (!quiet) setIsLoading(true);
      const res = await api.get('/custom-requests/my-requests');
      if (res.data?.success) {
        setRequests(res.data.requests || []);
      }
    } catch {
      if (!quiet) toast.error('Unable to load your custom requests.');
    } finally {
      setIsLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    fetchRequests();
  }, [fetchRequests]);

  useLiveAlert(() => fetchRequests({ quiet: true }));

  useEffect(() => {
    if (!acceptModal) return;
    api
      .get('/wallet')
      .then((res) => {
        if (res.data?.success) setWalletBalance(res.data.wallet?.balance ?? 0);
      })
      .catch(() => {});
  }, [acceptModal]);

  const handleCreateRequest = async (e) => {
    e.preventDefault();
    setFormError('');

    const problem = findRequestProblem({
      title,
      description,
      occasion,
      size,
      flavor,
      budget,
      requiredDate,
      biddingDeadline
    });
    if (problem) {
      setFormError(problem);
      return;
    }

    try {
      setIsSubmitting(true);
      const fd = new FormData();
      fd.append('title', title.trim());
      fd.append('description', description.trim());
      fd.append('occasion', occasion.trim());
      fd.append('size', size.trim());
      fd.append('flavor', flavor.trim());
      fd.append('budget', budget);
      fd.append('requiredDate', new Date(requiredDate).toISOString());
      fd.append('biddingDeadline', new Date(biddingDeadline).toISOString());
      images.forEach((file) => fd.append('images', file));

      const res = await api.post('/custom-requests', fd, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });

      if (res.data?.success) {
        toast.success('Custom request posted!');
        setTitle('');
        setDescription('');
        setOccasion('');
        setSize('');
        setFlavor('');
        setBudget('');
        setRequiredDate('');
        setBiddingDeadline('');
        setImages([]);
        setShowCreateForm(false);
        fetchRequests();
      }
    } catch (err) {
      setFormError(err.response?.data?.message || 'Server error. Request was not posted.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const toggleCreateForm = () => {
    if (!showCreateForm && !biddingDeadline) {
      setBiddingDeadline(toFieldValue(Date.now() + defaultBiddingDays * DAY));
    }
    setShowCreateForm(!showCreateForm);
  };

  const handleCloseRequest = async (id) => {
    try {
      const res = await api.patch(`/custom-requests/${id}/close`);
      if (res.data?.success) {
        toast.success('Request closed.');
        fetchRequests();
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Unable to close request.');
    }
  };

  const handleSaveEdit = async (e) => {
    e.preventDefault();
    if (!editModal) return;
    const problem = findRequestProblem(editModal);
    if (problem) {
      toast.error(problem);
      return;
    }
    try {
      setEditSaving(true);
      const res = await api.patch(`/custom-requests/${editModal._id}`, {
        title: editModal.title,
        description: editModal.description,
        occasion: editModal.occasion,
        size: editModal.size,
        flavor: editModal.flavor,
        budget: editModal.budget,
        requiredDate: new Date(editModal.requiredDate).toISOString(),
        biddingDeadline: new Date(editModal.biddingDeadline).toISOString()
      });
      if (res.data?.success) {
        toast.success('Request updated.');
        setEditModal(null);
        fetchRequests();
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Unable to update request.');
    } finally {
      setEditSaving(false);
    }
  };

  const handleAcceptBid = async (e) => {
    e.preventDefault();
    if (!acceptModal) return;
    if (!deliveryAddress.trim() || !contactNumber.trim()) {
      toast.error('Please enter delivery address and contact number.');
      return;
    }
    if (paymentMethod === 'Wallet' && walletBalance !== null && walletBalance < acceptModal.bid.price) {
      toast.error('Insufficient wallet balance.');
      return;
    }

    try {
      setIsAccepting(true);
      const res = await api.post(
        `/custom-requests/${acceptModal.request._id}/bids/${acceptModal.bid._id}/accept`,
        {
          deliveryAddress: deliveryAddress.trim(),
          contactNumber: contactNumber.trim(),
          paymentMethod
        }
      );
      if (res.data?.success && res.data.order) {
        toast.success('Bid accepted! Order created.');
        setAcceptModal(null);
        navigate(`/orders/${res.data.order._id}`);
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Server error. Bid was not accepted.');
    } finally {
      setIsAccepting(false);
    }
  };

  return (
    <div className="page-container py-8 max-w-5xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-bakery-200 pb-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-serif font-bold text-chocolate flex items-center gap-2.5">
            <Sparkles className="w-7 h-7 text-caramel" />
            <span>Custom Order Requests</span>
          </h1>
          <p className="text-xs text-bakery-600 mt-0.5">
            Describe your dream cake or custom dessert, compare baker bids side by side, and accept the best offer.
          </p>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          <button
            type="button"
            onClick={fetchRequests}
            className="btn-secondary text-xs py-2 px-3 inline-flex items-center gap-1.5"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
          <motion.button
            whileHover={{ scale: 1.02 }}
            whileTap={buttonTap}
            type="button"
            onClick={toggleCreateForm}
            className="btn-primary text-xs py-2 px-4 inline-flex items-center gap-1.5"
          >
            <PlusCircle className="w-4 h-4" />
            <span>{showCreateForm ? 'Hide Form' : 'Custom Request'}</span>
          </motion.button>
        </div>
      </div>

      {/* Create Request Form */}
      <AnimatePresence>
        {showCreateForm && (
          <motion.form
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            onSubmit={handleCreateRequest}
            noValidate
            className="bg-white rounded-2xl border border-bakery-200 p-6 shadow-warm space-y-4"
          >
            <h2 className="font-serif font-bold text-lg text-chocolate border-b border-bakery-100 pb-2">
              Post a New Custom Request
            </h2>

            {formError && (
              <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{formError}</span>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-bakery-700 mb-1">
                  Title <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. 2-Tier Floral Nikkah Cake"
                  className="input-bakery text-xs"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-bakery-700 mb-1">
                  Occasion <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  value={occasion}
                  onChange={(e) => setOccasion(e.target.value)}
                  placeholder="e.g. Birthday, Wedding, Eid"
                  className="input-bakery text-xs"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-bakery-700 mb-1">
                  Size / Servings <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  value={size}
                  onChange={(e) => setSize(e.target.value)}
                  placeholder="e.g. 3 lbs / 20 servings"
                  className="input-bakery text-xs"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-bakery-700 mb-1">
                  Flavor Preference <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  value={flavor}
                  onChange={(e) => setFlavor(e.target.value)}
                  placeholder="e.g. Belgian Chocolate & Hazelnut"
                  className="input-bakery text-xs"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-bakery-700 mb-1">
                  Target Budget (PKR) <span className="text-bakery-400 font-normal">(optional)</span>
                </label>
                <input
                  type="number"
                  min="1"
                  value={budget}
                  onChange={(e) => setBudget(e.target.value)}
                  placeholder="e.g. 5000"
                  className="input-bakery text-xs"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-bakery-700 mb-1">
                  Required Delivery Date <span className="text-red-500">*</span>
                </label>
                <input
                  type="datetime-local"
                  value={requiredDate}
                  onChange={(e) => setRequiredDate(e.target.value)}
                  className="input-bakery text-xs"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-bakery-700 mb-1">
                  Bidding Deadline <span className="text-red-500">*</span>
                </label>
                <input
                  type="datetime-local"
                  value={biddingDeadline}
                  onChange={(e) => setBiddingDeadline(e.target.value)}
                  className="input-bakery text-xs"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-bakery-700 mb-1">
                  Reference Pictures <span className="text-bakery-400 font-normal">(up to 5 images)</span>
                </label>
                <label className="flex items-center gap-2 px-3 py-2 rounded-xl border border-dashed border-bakery-300 bg-bakery-50/50 text-xs text-bakery-600 cursor-pointer hover:bg-amber-50/50">
                  <Upload className="w-4 h-4 text-caramel" />
                  <span>{images.length > 0 ? `${images.length} file(s) selected` : 'Upload reference images'}</span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    multiple
                    onChange={(e) => setImages(Array.from(e.target.files || []).slice(0, 5))}
                    className="hidden"
                  />
                </label>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-bakery-700 mb-1">
                Description & Special Instructions <span className="text-red-500">*</span>
              </label>
              <textarea
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe colors, message on cake, dietary preferences (e.g. eggless), etc."
                className="input-bakery text-xs"
                required
              />
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowCreateForm(false)}
                className="btn-secondary text-xs py-2 px-4"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                className="btn-primary text-xs py-2 px-5 font-bold"
              >
                {isSubmitting ? 'Posting...' : 'Post Request'}
              </button>
            </div>
          </motion.form>
        )}
      </AnimatePresence>

      {/* My Requests & Side-by-Side Bids */}
      {isLoading ? (
        <div className="py-14 text-center text-xs text-bakery-500">Loading your custom requests...</div>
      ) : requests.length === 0 ? (
        <div className="bg-white rounded-2xl border border-bakery-200 py-14 px-4 text-center space-y-3 shadow-xs">
          <Sparkles className="w-9 h-9 text-bakery-300 mx-auto" />
          <h3 className="text-base font-serif font-bold text-chocolate">No custom requests yet</h3>
          <p className="text-xs text-bakery-500 max-w-md mx-auto">
            Click &ldquo;Custom Request&rdquo; above to post your custom cake or dessert requirements and receive competitive bids from approved home bakers.
          </p>
        </div>
      ) : (
        <div className="space-y-6">
          {requests.map((req) => (
            <motion.div
              key={req._id}
              variants={fadeUp}
              initial="hidden"
              animate="visible"
              className="bg-white rounded-2xl border border-bakery-200 p-6 shadow-warm space-y-4"
            >
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 border-b border-bakery-100 pb-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="text-lg font-serif font-bold text-chocolate">{req.title}</h3>
                    <span
                      className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full uppercase ${
                        req.status === 'Open'
                          ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                          : 'bg-bakery-100 text-bakery-700 border border-bakery-200'
                      }`}
                    >
                      {req.status}
                    </span>
                  </div>
                  <p className="text-xs text-bakery-700">{req.description}</p>
                  <div className="flex flex-wrap gap-3 text-[11px] text-bakery-600 pt-1">
                    <span><strong>Occasion:</strong> {req.occasion}</span>
                    <span><strong>Size:</strong> {req.size}</span>
                    <span><strong>Flavor:</strong> {req.flavor}</span>
                    <span><strong>Budget:</strong> {req.budget ? `Rs. ${req.budget.toLocaleString()}` : 'Open'}</span>
                  </div>
                  <div className="flex flex-wrap gap-3 text-[11px] text-bakery-500">
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="w-3 h-3" /> Required: {new Date(req.requiredDate).toLocaleString('en-PK', { dateStyle: 'medium', timeStyle: 'short' })}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Clock className="w-3 h-3" /> Deadline: {new Date(req.biddingDeadline).toLocaleString('en-PK', { dateStyle: 'medium', timeStyle: 'short' })}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {req.status === 'Open' && (
                    <>
                      <button
                        type="button"
                        onClick={() =>
                          setEditModal({
                            ...req,
                            budget: req.budget ?? '',
                            requiredDate: toFieldValue(req.requiredDate),
                            biddingDeadline: toFieldValue(req.biddingDeadline)
                          })
                        }
                        className="btn-secondary text-xs py-1.5 px-3 inline-flex items-center gap-1"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        <span>Edit</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleCloseRequest(req._id)}
                        className="btn-secondary text-xs py-1.5 px-3 text-red-600 border-red-200 hover:bg-red-50 inline-flex items-center gap-1"
                      >
                        <Lock className="w-3.5 h-3.5" />
                        <span>Close</span>
                      </button>
                    </>
                  )}
                  {req.convertedOrder && (
                    <Link
                      to={`/orders/${req.convertedOrder._id || req.convertedOrder}`}
                      className="btn-primary text-xs py-1.5 px-3 inline-flex items-center gap-1"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Track Order #{req.convertedOrder.orderNumber || ''}</span>
                    </Link>
                  )}
                </div>
              </div>

              {/* Reference Images */}
              {req.referenceImages?.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {req.referenceImages.map((img, i) => (
                    <img
                      key={i}
                      src={imageUrl(img)}
                      alt={`Reference ${i + 1}`}
                      className="w-20 h-20 object-cover rounded-xl border border-bakery-200"
                    />
                  ))}
                </div>
              )}

              {/* Bids Comparison Grid (Side-by-Side) */}
              <div className="space-y-2.5">
                <h4 className="text-xs font-bold uppercase tracking-wider text-bakery-600">
                  Baker Bids ({req.bids?.length || 0})
                </h4>

                {!req.bids || req.bids.length === 0 ? (
                  <p className="text-xs text-bakery-500 italic">
                    No bids received yet. Approved bakers have been notified.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                    {req.bids.map((bid) => (
                      <div
                        key={bid._id}
                        className={`p-4 rounded-xl border flex flex-col justify-between gap-3 ${
                          bid.status === 'Accepted'
                            ? 'bg-emerald-50/70 border-emerald-300'
                            : 'bg-bakery-50/60 border-bakery-200'
                        }`}
                      >
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-bold text-chocolate flex items-center gap-1 truncate">
                              <Store className="w-3.5 h-3.5 text-caramel shrink-0" />
                              <span className="truncate">{bid.seller?.bakeryName || bid.seller?.name || 'Baker'}</span>
                            </span>
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-white border border-bakery-200 text-bakery-700">
                              {bid.status}
                            </span>
                          </div>
                          <div className="text-base font-serif font-bold text-caramel">
                            Rs. {bid.price?.toLocaleString()}
                          </div>
                          <p className="text-[11px] text-bakery-600">
                            <strong>Delivery:</strong> {bid.deliveryTime}
                          </p>
                          <p className="text-xs text-bakery-700 italic">&ldquo;{bid.note}&rdquo;</p>
                          {bid.images?.length > 0 && (
                            <div className="flex gap-1.5 pt-1">
                              {bid.images.map((img, idx) => (
                                <img
                                  key={idx}
                                  src={imageUrl(img)}
                                  alt="Bid sample"
                                  className="w-12 h-12 object-cover rounded-lg border border-bakery-200"
                                />
                              ))}
                            </div>
                          )}
                        </div>

                        {req.status === 'Open' && bid.status === 'Active' && (
                          <button
                            type="button"
                            onClick={() => setAcceptModal({ request: req, bid })}
                            className="btn-primary w-full py-2 text-xs font-bold"
                          >
                            Accept Bid
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </motion.div>
          ))}
        </div>
      )}

      {/* Accept Bid Modal */}
      <AnimatePresence>
        {acceptModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4"
            onClick={() => setAcceptModal(null)}
          >
            <motion.form
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              onSubmit={handleAcceptBid}
              className="bg-white rounded-2xl border border-bakery-200 p-6 max-w-md w-full space-y-4 shadow-warm"
            >
              <h3 className="font-serif font-bold text-lg text-chocolate">
                Confirm Bid &amp; Create Order
              </h3>
              <p className="text-xs text-bakery-600">
                Baker: <strong>{acceptModal.bid.seller?.bakeryName || acceptModal.bid.seller?.name}</strong> ·{' '}
                Agreed Price: <strong className="text-caramel">Rs. {acceptModal.bid.price?.toLocaleString()}</strong>
              </p>

              <div>
                <label className="block text-xs font-semibold text-bakery-700 mb-1">
                  Delivery Address <span className="text-red-500">*</span>
                </label>
                <textarea
                  rows={2}
                  value={deliveryAddress}
                  onChange={(e) => setDeliveryAddress(e.target.value)}
                  className="input-bakery text-xs"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-bakery-700 mb-1">
                  Contact Number <span className="text-red-500">*</span>
                </label>
                <input
                  type="tel"
                  value={contactNumber}
                  onChange={(e) => setContactNumber(e.target.value)}
                  className="input-bakery text-xs"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-bakery-700 mb-1.5">
                  Payment Method
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setPaymentMethod('COD')}
                    className={`p-2.5 rounded-xl border text-xs font-bold cursor-pointer ${
                      paymentMethod === 'COD'
                        ? 'border-caramel bg-amber-50 text-chocolate'
                        : 'border-bakery-200 text-bakery-600'
                    }`}
                  >
                    <DollarSign className="w-3.5 h-3.5 inline mr-1" />
                    Cash on Delivery
                  </button>
                  <button
                    type="button"
                    onClick={() => setPaymentMethod('Wallet')}
                    className={`p-2.5 rounded-xl border text-xs font-bold cursor-pointer ${
                      paymentMethod === 'Wallet'
                        ? 'border-caramel bg-amber-50 text-chocolate'
                        : 'border-bakery-200 text-bakery-600'
                    }`}
                  >
                    <Wallet className="w-3.5 h-3.5 inline mr-1" />
                    Demo Wallet ({walletBalance === null ? '...' : `Rs. ${walletBalance.toLocaleString()}`})
                  </button>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setAcceptModal(null)}
                  className="btn-secondary text-xs py-2 px-4"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isAccepting}
                  className="btn-primary text-xs py-2 px-5 font-bold"
                >
                  {isAccepting ? 'Creating Order...' : 'Confirm & Place Order'}
                </button>
              </div>
            </motion.form>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Edit Request Modal */}
      <AnimatePresence>
        {editModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4"
            onClick={() => setEditModal(null)}
          >
            <motion.form
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              onSubmit={handleSaveEdit}
              noValidate
              className="bg-white rounded-2xl border border-bakery-200 p-6 max-w-lg w-full max-h-[90vh] overflow-y-auto space-y-3 shadow-warm"
            >
              <h3 className="font-serif font-bold text-lg text-chocolate">Edit Open Request</h3>
                <div>
                  <label htmlFor="edit-title" className="block text-xs font-semibold text-bakery-700 mb-1">Title</label>
                  <input
                    id="edit-title"
                    value={editModal.title}
                    onChange={(e) => setEditModal({ ...editModal, title: e.target.value })}
                    className="input-bakery text-xs"
                    type="text"
                  />
                </div>
              <div>
                <label htmlFor="edit-description" className="block text-xs font-semibold text-bakery-700 mb-1">Description</label>
                <textarea
                  id="edit-description"
                  rows={3}
                  value={editModal.description}
                  onChange={(e) => setEditModal({ ...editModal, description: e.target.value })}
                  className="input-bakery text-xs"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="edit-occasion" className="block text-xs font-semibold text-bakery-700 mb-1">Occasion</label>
                  <input
                    id="edit-occasion"
                    value={editModal.occasion}
                    onChange={(e) => setEditModal({ ...editModal, occasion: e.target.value })}
                    className="input-bakery text-xs"
                    type="text"
                  />
                </div>
                <div>
                  <label htmlFor="edit-size" className="block text-xs font-semibold text-bakery-700 mb-1">Size / Servings</label>
                  <input
                    id="edit-size"
                    value={editModal.size}
                    onChange={(e) => setEditModal({ ...editModal, size: e.target.value })}
                    className="input-bakery text-xs"
                    type="text"
                  />
                </div>
                <div>
                  <label htmlFor="edit-flavor" className="block text-xs font-semibold text-bakery-700 mb-1">Flavor</label>
                  <input
                    id="edit-flavor"
                    value={editModal.flavor}
                    onChange={(e) => setEditModal({ ...editModal, flavor: e.target.value })}
                    className="input-bakery text-xs"
                    type="text"
                  />
                </div>
                <div>
                  <label htmlFor="edit-budget" className="block text-xs font-semibold text-bakery-700 mb-1">Budget (PKR, optional)</label>
                  <input
                    id="edit-budget"
                    value={editModal.budget}
                    onChange={(e) => setEditModal({ ...editModal, budget: e.target.value })}
                    className="input-bakery text-xs"
                    type="number" min="1"
                  />
                </div>
                <div>
                  <label htmlFor="edit-required-date" className="block text-xs font-semibold text-bakery-700 mb-1">Required delivery date</label>
                  <input
                    id="edit-required-date"
                    value={editModal.requiredDate}
                    onChange={(e) => setEditModal({ ...editModal, requiredDate: e.target.value })}
                    className="input-bakery text-xs"
                    type="datetime-local"
                  />
                </div>
                <div>
                  <label htmlFor="edit-deadline" className="block text-xs font-semibold text-bakery-700 mb-1">Bidding deadline</label>
                  <input
                    id="edit-deadline"
                    value={editModal.biddingDeadline}
                    onChange={(e) => setEditModal({ ...editModal, biddingDeadline: e.target.value })}
                    className="input-bakery text-xs"
                    type="datetime-local"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setEditModal(null)} className="btn-secondary text-xs py-2 px-4">
                  Cancel
                </button>
                <button type="submit" disabled={editSaving} className="btn-primary text-xs py-2 px-4 font-bold">
                  {editSaving ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </motion.form>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default CustomRequestsPage;
