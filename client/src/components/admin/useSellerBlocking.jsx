import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { Ban, Unlock } from 'lucide-react';
import api from '../../services/api';
import { useToast } from '../../context/ToastContext';

/**
 * Block and unblock a seller from any admin screen. Blocking asks for a reason, unblocking for a
 * confirmation. Place `blockingDialog` in the page; `onDone(sellerId, newStatus)` runs afterwards.
 */
const useSellerBlocking = (onDone) => {
  const toast = useToast();
  const [request, setRequest] = useState(null); // { seller, action: 'block' | 'unblock' }
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  const ask = (seller, action) => {
    setRequest({ seller, action });
    setReason('');
    setError('');
  };

  const handleConfirm = async (e) => {
    e.preventDefault();
    const { seller, action } = request;
    if (action === 'block' && !reason.trim()) {
      setError('Please enter a reason for blocking');
      return;
    }
    try {
      setIsSaving(true);
      const res = await api.patch(`/admin/users/${seller._id}/${action}`, { reason: reason.trim() });
      toast.success(res.data.message);
      setRequest(null);
      onDone?.(seller._id, res.data.user.sellerStatus);
    } catch (err) {
      setError(err.message);
    } finally {
      setIsSaving(false);
    }
  };

  const isBlocking = request?.action === 'block';
  const Icon = isBlocking ? Ban : Unlock;

  const blockingDialog =
    request &&
    createPortal(
      <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/40">
        <form
          onSubmit={handleConfirm}
          noValidate
          role="dialog"
          aria-modal="true"
          aria-labelledby="seller-blocking-title"
          className="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl space-y-4"
        >
          <div>
            <h3 id="seller-blocking-title" className="font-serif font-bold text-chocolate text-lg">
              {isBlocking ? 'Block seller' : 'Unblock seller'}
            </h3>
            <p className="text-xs text-bakery-600">{request.seller.bakeryName || request.seller.name}</p>
          </div>

          <p className="text-xs text-bakery-700 leading-relaxed">
            {isBlocking
              ? 'The seller is signed out at once and cannot sign in. Their items are hidden from buyers.'
              : 'The seller can sign in again and their approved items become visible to buyers.'}
          </p>

          {isBlocking ? (
            <div>
              <label htmlFor="seller-block-reason" className="block text-xs font-semibold text-bakery-800 mb-1">
                Reason for blocking <span className="text-red-500">*</span>
              </label>
              <textarea
                id="seller-block-reason"
                rows={3}
                autoFocus
                value={reason}
                onChange={(e) => {
                  setReason(e.target.value);
                  setError('');
                }}
                className="input-bakery text-xs"
              />
            </div>
          ) : (
            request.seller.blockReason && (
              <p className="p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 text-xs">
                <strong>Blocked because:</strong> {request.seller.blockReason}
              </p>
            )
          )}

          {error && (
            <p role="alert" className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs">
              {error}
            </p>
          )}

          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setRequest(null)} className="btn-secondary text-xs py-2 px-4">
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className={`btn-primary text-xs py-2 px-4 inline-flex items-center gap-1.5 text-white ${
                isBlocking ? 'bg-red-600 hover:bg-red-700' : 'bg-emerald-600 hover:bg-emerald-700'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{isBlocking ? 'Block' : 'Unblock'}</span>
            </button>
          </div>
        </form>
      </div>,
      document.body
    );

  return {
    askBlock: (seller) => ask(seller, 'block'),
    askUnblock: (seller) => ask(seller, 'unblock'),
    blockingDialog
  };
};

export default useSellerBlocking;
