import React, { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import api from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { useSettings } from '../../context/SettingsContext';
import AnimatedCounter from '../../components/common/AnimatedCounter';
import {
  Wallet,
  ArrowUpRight,
  ArrowDownLeft,
  PlusCircle,
  CheckCircle2,
  XCircle,
  ShieldCheck,
  RefreshCw,
  Info,
  Receipt,
  AlertCircle
} from 'lucide-react';
import {
  fadeUp,
  buttonTap,
  staggerContainer,
  staggerItem
} from '../../animations/motion';

const TOPUP_METHODS = [
  { id: 'Demo Card', label: 'Demo Card' },
  { id: 'EasyPaisa (Demo)', label: 'EasyPaisa (Demo)' },
  { id: 'JazzCash (Demo)', label: 'JazzCash (Demo)' },
  { id: 'Bank Transfer (Demo)', label: 'Bank Transfer (Demo)' }
];

const QUICK_AMOUNTS = [500, 1000, 2000, 5000];

const WalletPage = () => {
  const { user } = useAuth();
  const toast = useToast();
  const { demoWalletMaxTopup } = useSettings();

  const [balance, setBalance] = useState(0);
  const [transactions, setTransactions] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  const [topUpAmount, setTopUpAmount] = useState('2000');
  const [selectedMethod, setSelectedMethod] = useState('Demo Card');
  const [isProcessing, setIsProcessing] = useState(false);
  const [formError, setFormError] = useState('');
  const [statusModal, setStatusModal] = useState(null); // { type: 'success'|'error', message: string } | null

  const isBuyer = user?.role === 'buyer';

  const fetchWallet = useCallback(async () => {
    try {
      setIsLoading(true);
      setLoadError('');
      const res = await api.get('/wallet');
      if (res.data?.success && res.data.wallet) {
        setBalance(res.data.wallet.balance ?? 0);
        setTransactions(res.data.wallet.transactions || []);
      } else {
        setLoadError('Unable to load wallet. Please try again later.');
      }
    } catch (err) {
      setLoadError(
        err.response?.data?.message || 'Unable to load wallet. Please try again later.'
      );
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchWallet();
  }, [fetchWallet]);

  const handleTopUp = async (e) => {
    e.preventDefault();
    setFormError('');

    const numericVal = Number(topUpAmount);
    if (!Number.isFinite(numericVal) || numericVal <= 0) {
      const msg = 'Please enter a valid amount';
      setFormError(msg);
      toast.error(msg);
      return;
    }

    if (numericVal > demoWalletMaxTopup) {
      const msg = `Maximum single demo top-up is Rs. ${demoWalletMaxTopup.toLocaleString()}`;
      setFormError(msg);
      toast.error(msg);
      return;
    }

    try {
      setIsProcessing(true);
      const res = await api.post('/wallet/topup', {
        amount: Math.round(numericVal),
        method: selectedMethod
      });

      if (res.data?.success && res.data.wallet) {
        setBalance(res.data.wallet.balance ?? 0);
        setTransactions(res.data.wallet.transactions || []);
        setStatusModal({
          type: 'success',
          message:
            res.data.message ||
            `Rs. ${Math.round(numericVal).toLocaleString()} added to your demo wallet.`
        });
        toast.success(res.data.message || 'Demo funds added!');
      } else {
        const msg = res.data?.message || 'Transaction failed. Please try again later.';
        setFormError(msg);
        setStatusModal({ type: 'error', message: msg });
      }
    } catch (err) {
      const msg =
        err.response?.data?.message || 'Transaction failed. Please try again later.';
      setFormError(msg);
      setStatusModal({ type: 'error', message: msg });
      toast.error(msg);
    } finally {
      setIsProcessing(false);
    }
  };

  const formatDate = (dateStr) => {
    if (!dateStr) return '—';
    return new Date(dateStr).toLocaleString('en-PK', {
      dateStyle: 'medium',
      timeStyle: 'short'
    });
  };

  return (
    <div className="page-container py-8 max-w-4xl mx-auto space-y-6">
      {/* Page Title */}
      <div className="border-b border-bakery-200 pb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-3xl font-serif font-bold text-chocolate flex items-center gap-2.5">
            <Wallet className="w-7 h-7 text-caramel" />
            <span>MeethaCart Demo Wallet</span>
          </h1>
          <p className="text-xs text-bakery-600 mt-0.5">
            {isBuyer
              ? 'Manage demo credits for instant checkout and automatic order refunds.'
              : 'Track your bakery earnings from Demo Wallet orders.'}
          </p>
        </div>

        <button
          type="button"
          onClick={fetchWallet}
          disabled={isLoading}
          className="btn-secondary text-xs py-2 px-3.5 inline-flex items-center gap-1.5 self-start sm:self-auto"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
        </button>
      </div>

      {/* Demo Only Notice (SRS 4.21 Req 7) */}
      <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs flex items-start gap-2.5">
        <Info className="w-4 h-4 text-caramel shrink-0 mt-0.5" />
        <div>
          <span className="font-bold">Demonstration Wallet Only:</span>{' '}
          This internal wallet is for academic demonstration only and does not process or store real money.
        </div>
      </div>

      {loadError && (
        <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs flex items-center gap-2.5">
          <AlertCircle className="w-4 h-4 text-red-500 shrink-0" />
          <span>{loadError}</span>
        </div>
      )}

      {/* Balance Card */}
      <motion.div
        variants={fadeUp}
        initial="hidden"
        animate="visible"
        className="rounded-3xl bg-gradient-to-br from-[#4A2C1A] via-[#5C3721] to-[#3B2112] text-white p-6 sm:p-8 shadow-warm relative overflow-hidden"
      >
        <div className="absolute -right-10 -top-10 w-44 h-44 rounded-full bg-amber-400/10 pointer-events-none" />
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-6 relative z-10">
          <div className="space-y-2">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-full bg-white/10 text-amber-200 border border-white/15">
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Demo Balance · {isBuyer ? 'Buyer' : 'Seller'}</span>
            </span>
            <div className="text-3xl sm:text-4xl font-serif font-bold text-white">
              Rs. {isLoading ? '...' : <AnimatedCounter value={balance} />}
            </div>
            <p className="text-xs text-amber-100/80">
              {isBuyer
                ? 'Use your wallet balance at checkout or receive instant refunds for rejected orders.'
                : 'Credited automatically when buyers complete orders paid via Demo Wallet.'}
            </p>
          </div>

          <div className="flex flex-wrap gap-2.5">
            <Link
              to={isBuyer ? '/items' : '/seller/orders'}
              className="px-4 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-chocolate font-bold text-xs transition-colors shadow-xs"
            >
              {isBuyer ? 'Browse Bakes' : 'View Orders'}
            </Link>
            {isBuyer && (
              <Link
                to="/cart"
                className="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white font-semibold text-xs border border-white/20 transition-colors"
              >
                Go to Cart
              </Link>
            )}
          </div>
        </div>
      </motion.div>

      <div className={`grid grid-cols-1 ${isBuyer ? 'lg:grid-cols-12' : ''} gap-6 items-start`}>
        {/* Add Demo Funds Form (Buyers) */}
        {isBuyer && (
          <div className="lg:col-span-5 bg-white rounded-2xl border border-bakery-200 p-6 shadow-warm space-y-4">
            <h2 className="font-serif font-bold text-chocolate text-base flex items-center gap-2 border-b border-bakery-100 pb-3">
              <PlusCircle className="w-5 h-5 text-caramel" />
              <span>Add Demo Funds</span>
            </h2>

            {formError && (
              <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{formError}</span>
              </div>
            )}

            <form onSubmit={handleTopUp} noValidate className="space-y-4">
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-bakery-700 mb-1.5">
                  Amount (PKR) <span className="text-red-500">*</span>
                </label>
                <input
                  type="number"
                  min="1"
                  max={demoWalletMaxTopup}
                  step="1"
                  value={topUpAmount}
                  onChange={(e) => {
                    setTopUpAmount(e.target.value);
                    setFormError('');
                  }}
                  placeholder="Enter amount (e.g. 2000)"
                  className="input-bakery text-sm font-semibold"
                  required
                />
                <div className="flex flex-wrap gap-1.5 mt-2">
                  {QUICK_AMOUNTS.map((amt) => (
                    <button
                      key={amt}
                      type="button"
                      onClick={() => {
                        setTopUpAmount(String(amt));
                        setFormError('');
                      }}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer ${
                        Number(topUpAmount) === amt
                          ? 'bg-caramel text-white border-caramel'
                          : 'bg-bakery-50 text-bakery-700 border-bakery-200 hover:bg-amber-50'
                      }`}
                    >
                      +Rs. {amt.toLocaleString()}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-bakery-700 mb-1.5">
                  Demo Funding Source
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {TOPUP_METHODS.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setSelectedMethod(m.id)}
                      className={`p-2.5 rounded-xl text-xs font-semibold border text-left transition-all cursor-pointer ${
                        selectedMethod === m.id
                          ? 'border-caramel bg-amber-50 text-chocolate ring-1 ring-caramel/30'
                          : 'border-bakery-200 bg-white text-bakery-600 hover:bg-bakery-50'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
              </div>

              <motion.button
                whileHover={{ scale: 1.01 }}
                whileTap={buttonTap}
                type="submit"
                disabled={isProcessing}
                className="btn-primary w-full py-3 px-4 text-xs font-bold flex items-center justify-center gap-2"
              >
                {isProcessing ? (
                  <>
                    <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    <span>Adding Demo Funds...</span>
                  </>
                ) : (
                  <>
                    <PlusCircle className="w-4 h-4" />
                    <span>Add Demo Funds</span>
                  </>
                )}
              </motion.button>
            </form>
          </div>
        )}

        {/* Transaction History */}
        <div
          className={`${
            isBuyer ? 'lg:col-span-7' : ''
          } bg-white rounded-2xl border border-bakery-200 p-6 shadow-warm space-y-4`}
        >
          <div className="flex items-center justify-between border-b border-bakery-100 pb-3">
            <h2 className="font-serif font-bold text-chocolate text-base flex items-center gap-2">
              <Receipt className="w-5 h-5 text-caramel" />
              <span>Transaction History</span>
            </h2>
            <span className="text-xs text-bakery-500">
              {transactions.length} record{transactions.length !== 1 ? 's' : ''}
            </span>
          </div>

          {isLoading ? (
            <div className="py-10 text-center text-xs text-bakery-500">
              Loading transactions...
            </div>
          ) : transactions.length === 0 ? (
            <div className="py-10 text-center space-y-2">
              <Wallet className="w-8 h-8 text-bakery-300 mx-auto" />
              <p className="text-sm font-semibold text-chocolate">No transactions yet</p>
              <p className="text-xs text-bakery-500">
                {isBuyer
                  ? 'Add demo funds or pay for an order using your wallet to see records here.'
                  : 'Wallet payouts from completed orders will appear here.'}
              </p>
            </div>
          ) : (
            <motion.div
              variants={staggerContainer}
              initial="hidden"
              animate="visible"
              className="space-y-2.5 max-h-[460px] overflow-y-auto pr-1"
            >
              {transactions.map((tx) => {
                const isCredit = tx.type === 'credit' || tx.type === 'refund';
                return (
                  <motion.div
                    key={tx._id || tx.transactionId}
                    variants={staggerItem}
                    className="flex items-center justify-between gap-3 p-3.5 rounded-xl bg-bakery-50/60 border border-bakery-200/80"
                  >
                    <div className="flex items-start gap-3 min-w-0">
                      <div
                        className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                          tx.type === 'refund'
                            ? 'bg-sky-100 text-sky-700'
                            : isCredit
                            ? 'bg-emerald-100 text-emerald-700'
                            : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {isCredit ? (
                          <ArrowDownLeft className="w-4 h-4" />
                        ) : (
                          <ArrowUpRight className="w-4 h-4" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-chocolate truncate">
                          {tx.description}
                        </p>
                        <p className="text-[11px] text-bakery-500 truncate">
                          {tx.transactionId} · {formatDate(tx.createdAt)}
                        </p>
                        <span
                          className={`inline-block mt-1 text-[10px] font-bold px-2 py-0.5 rounded-full uppercase ${
                            tx.status === 'success'
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-red-100 text-red-700'
                          }`}
                        >
                          {tx.status}
                        </span>
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <span
                        className={`text-sm font-bold ${
                          isCredit ? 'text-emerald-700' : 'text-chocolate'
                        }`}
                      >
                        {isCredit ? '+' : '-'}Rs. {tx.amount?.toLocaleString()}
                      </span>
                      <span className="block text-[10px] text-bakery-500 capitalize">
                        {tx.type}
                      </span>
                    </div>
                  </motion.div>
                );
              })}
            </motion.div>
          )}
        </div>
      </div>

      {/* Status Modal */}
      <AnimatePresence>
        {statusModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4"
            onClick={() => setStatusModal(null)}
          >
            <motion.div
              initial={{ scale: 0.94, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.94, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="bg-white rounded-2xl border border-bakery-200 p-6 max-w-sm w-full text-center space-y-4 shadow-warm"
            >
              {statusModal.type === 'success' ? (
                <CheckCircle2 className="w-12 h-12 text-emerald-600 mx-auto" />
              ) : (
                <XCircle className="w-12 h-12 text-red-600 mx-auto" />
              )}
              <h3 className="font-serif font-bold text-lg text-chocolate">
                {statusModal.type === 'success' ? 'Demo Funds Added' : 'Transaction Failed'}
              </h3>
              <p className="text-xs text-bakery-600">{statusModal.message}</p>
              <button
                type="button"
                onClick={() => setStatusModal(null)}
                className="btn-primary w-full py-2.5 text-xs font-bold"
              >
                Done
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default WalletPage;
