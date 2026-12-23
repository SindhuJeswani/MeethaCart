import React, { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import api from '../../services/api';
import { dateAndTime } from '../../utils/dates';
import { useLiveAlert } from '../../hooks/useLiveAlert';
import { useLiveChat } from '../../hooks/useLiveChat';
import { imageUrl } from '../../utils/imageUrl';
import { useToast } from '../../context/ToastContext';
import { useSettings } from '../../context/SettingsContext';
import FinalChoiceModal from '../../components/bidding/FinalChoiceModal';
import InterestedBakers from '../../components/bidding/InterestedBakers';
import {
  Gavel,
  PlusCircle,
  Calendar,
  Clock,
  CheckCircle2,
  Upload,
  AlertCircle,
  RefreshCw,
  Edit3,
  Lock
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
  const { defaultBiddingDays } = useSettings();
  const toast = useToast();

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

  // The baker the buyer is about to choose
  const [finalChoice, setFinalChoice] = useState(null); // { request, bid }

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
  useLiveChat({ onMessage: () => fetchRequests({ quiet: true }) });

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
        toast.success('Request posted.');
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

  return (
    <div className="page-container py-8 space-y-6">
      {/* Header */}
      <div className="page-head">
        <div>
          <h1 className="page-title flex flex-wrap items-center gap-3">
            <span>Bidding</span>
          </h1>
          <p className="text-sm text-bakery-600 mt-1">
            Post what you need, see which bakers are interested and choose the final one
          </p>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto shrink-0">
          <button
            type="button"
            onClick={() => fetchRequests()}
            className="btn-secondary"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
          <motion.button
            whileTap={buttonTap}
            type="button"
            onClick={toggleCreateForm}
            className="btn-primary"
          >
            <PlusCircle className="w-4 h-4" />
            <span>{showCreateForm ? 'Close Form' : 'Custom Request'}</span>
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
            className="card-bakery p-5 sm:p-6 space-y-4"
          >
            <h2 className="font-serif font-bold text-lg text-chocolate border-b border-bakery-200 pb-3">
              New request
            </h2>

            {formError && (
              <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{formError}</span>
              </div>
            )}

            <div>
              <label htmlFor="request-title" className="block text-xs font-semibold text-bakery-700 mb-1">
                Product title <span className="text-red-500">*</span>
              </label>
              <input
                id="request-title"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. 2-tier floral Nikkah cake"
                className="input-bakery"
              />
            </div>

            <div>
              <label htmlFor="request-description" className="block text-xs font-semibold text-bakery-700 mb-1">
                Product requirements <span className="text-red-500">*</span>
              </label>
              <textarea
                id="request-description"
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Colours, message on the cake, eggless or not"
                className="input-bakery"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <span className="block text-xs font-semibold text-bakery-700 mb-1">
                  Reference pictures <span className="text-bakery-600 font-normal">(optional, up to 5)</span>
                </span>
                <label className="flex items-center gap-2 px-4 h-[42px] rounded-xl border border-dashed border-bakery-300 bg-bakery-50/50 text-sm text-bakery-600 cursor-pointer hover:bg-amber-50/50">
                  <Upload className="w-4 h-4 text-caramel" />
                  <span>{images.length > 0 ? `${images.length} file(s) selected` : 'Add pictures'}</span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    multiple
                    onChange={(e) => setImages(Array.from(e.target.files || []).slice(0, 5))}
                    className="hidden"
                  />
                </label>
              </div>

              <div>
                <label htmlFor="request-budget" className="block text-xs font-semibold text-bakery-700 mb-1">
                  Budget (Rs.) <span className="text-bakery-600 font-normal">(optional)</span>
                </label>
                <input
                  id="request-budget"
                  type="number"
                  min="1"
                  value={budget}
                  onChange={(e) => setBudget(e.target.value)}
                  placeholder="e.g. 5000"
                  className="input-bakery"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label htmlFor="request-occasion" className="block text-xs font-semibold text-bakery-700 mb-1">
                  Occasion <span className="text-red-500">*</span>
                </label>
                <input
                  id="request-occasion"
                  type="text"
                  value={occasion}
                  onChange={(e) => setOccasion(e.target.value)}
                  placeholder="e.g. Birthday, Eid"
                  className="input-bakery"
                />
              </div>

              <div>
                <label htmlFor="request-size" className="block text-xs font-semibold text-bakery-700 mb-1">
                  Size or servings <span className="text-red-500">*</span>
                </label>
                <input
                  id="request-size"
                  type="text"
                  value={size}
                  onChange={(e) => setSize(e.target.value)}
                  placeholder="e.g. 3 lbs"
                  className="input-bakery"
                />
              </div>

              <div>
                <label htmlFor="request-flavor" className="block text-xs font-semibold text-bakery-700 mb-1">
                  Flavor <span className="text-red-500">*</span>
                </label>
                <input
                  id="request-flavor"
                  type="text"
                  value={flavor}
                  onChange={(e) => setFlavor(e.target.value)}
                  placeholder="e.g. Chocolate"
                  className="input-bakery"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="request-needed" className="block text-xs font-semibold text-bakery-700 mb-1">
                  Needed by <span className="text-red-500">*</span>
                </label>
                <input
                  id="request-needed"
                  type="datetime-local"
                  value={requiredDate}
                  onChange={(e) => setRequiredDate(e.target.value)}
                  className="input-bakery"
                />
              </div>

              <div>
                <label htmlFor="request-deadline" className="block text-xs font-semibold text-bakery-700 mb-1">
                  Bidding deadline <span className="text-red-500">*</span>
                </label>
                <input
                  id="request-deadline"
                  type="datetime-local"
                  value={biddingDeadline}
                  onChange={(e) => setBiddingDeadline(e.target.value)}
                  className="input-bakery"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowCreateForm(false)}
                className="btn-secondary"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                className="btn-primary"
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
        <div className="card-bakery py-14 px-4 text-center space-y-3">
          <Gavel className="w-9 h-9 text-bakery-300 mx-auto" />
          <h3 className="text-base font-serif font-bold text-chocolate">No custom requests yet</h3>
          <p className="text-xs text-bakery-500 max-w-md mx-auto">
            Click Custom Request above to tell bakers what you need.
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
              className="card-bakery p-5 sm:p-6 space-y-4"
            >
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 border-b border-bakery-100 pb-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="text-lg font-serif font-bold text-chocolate">{req.title}</h3>
                    <span
                      className={`text-xs font-semibold px-2 py-0.5 rounded-md ${
                        req.status === 'Open'
                          ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                          : 'bg-bakery-100 text-bakery-700 border border-bakery-200'
                      }`}
                    >
                      {req.status}
                    </span>
                  </div>
                  <p className="text-sm text-bakery-700">{req.description}</p>
                  <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-bakery-600 pt-1">
                    <span><strong>Occasion:</strong> {req.occasion}</span>
                    <span><strong>Size:</strong> {req.size}</span>
                    <span><strong>Flavor:</strong> {req.flavor}</span>
                    <span><strong>Budget:</strong> {req.budget ? `Rs. ${req.budget.toLocaleString()}` : 'Open'}</span>
                  </div>
                  <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-bakery-600">
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="w-3 h-3" /> Needed by {dateAndTime(req.requiredDate)}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Clock className="w-3 h-3" /> Bids close {dateAndTime(req.biddingDeadline)}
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
                        className="btn-row"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        <span>Edit</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleCloseRequest(req._id)}
                        className="btn-row btn-row-stop"
                      >
                        <Lock className="w-3.5 h-3.5" />
                        <span>Close</span>
                      </button>
                    </>
                  )}
                  {req.convertedOrder && (
                    <Link
                      to={`/orders/${req.convertedOrder._id || req.convertedOrder}`}
                      className="btn-primary whitespace-nowrap"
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

              <InterestedBakers request={req} onChoose={(bid) => setFinalChoice({ request: req, bid })} />
            </motion.div>
          ))}
        </div>
      )}

      {/* Final choice */}
      <AnimatePresence>
        {finalChoice && <FinalChoiceModal {...finalChoice} onClose={() => setFinalChoice(null)} />}
      </AnimatePresence>

      {/* Edit Request Modal */}
      <AnimatePresence>
        {editModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4"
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
              <h3 className="font-serif font-bold text-lg text-chocolate">Edit Request</h3>
                <div>
                  <label htmlFor="edit-title" className="block text-xs font-semibold text-bakery-700 mb-1">Product title</label>
                  <input
                    id="edit-title"
                    value={editModal.title}
                    onChange={(e) => setEditModal({ ...editModal, title: e.target.value })}
                    className="input-bakery text-xs"
                    type="text"
                  />
                </div>
              <div>
                <label htmlFor="edit-description" className="block text-xs font-semibold text-bakery-700 mb-1">Product requirements</label>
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
                  <label htmlFor="edit-size" className="block text-xs font-semibold text-bakery-700 mb-1">Size or servings</label>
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
                  <label htmlFor="edit-budget" className="block text-xs font-semibold text-bakery-700 mb-1">Budget (Rs., optional)</label>
                  <input
                    id="edit-budget"
                    value={editModal.budget}
                    onChange={(e) => setEditModal({ ...editModal, budget: e.target.value })}
                    className="input-bakery text-xs"
                    type="number" min="1"
                  />
                </div>
                <div>
                  <label htmlFor="edit-required-date" className="block text-xs font-semibold text-bakery-700 mb-1">Needed by</label>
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
