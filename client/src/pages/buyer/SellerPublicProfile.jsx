import React, { useState, useEffect } from 'react';
import { useParams, Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import api from '../../services/api';
import { imageUrl } from '../../utils/imageUrl';
import ItemCard from '../../components/items/ItemCard';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { FEATURES } from '../../config/features';
import { Store, Calendar, CheckCircle2, Copy, ShoppingBag, ArrowLeft, RefreshCw, UserPlus, UserCheck, Users } from 'lucide-react';
import { staggerContainer, buttonTap, TIMING, EASING } from '../../animations/motion';

const SellerPublicProfile = () => {
  const { id } = useParams();
  const [seller, setSeller] = useState(null);
  const [items, setItems] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);
  const [isFollowing, setIsFollowing] = useState(false);
  const [followerCount, setFollowerCount] = useState(0);
  const [followLoading, setFollowLoading] = useState(false);
  const { user, isAuthenticated } = useAuth();
  const toast = useToast();

  useEffect(() => {
    const fetchSeller = async () => {
      try {
        setIsLoading(true);
        const res = await api.get(`/users/seller/${id}`);
        if (res.data?.success) {
          setSeller(res.data.seller);
          setItems(res.data.items || []);
        }
      } catch (err) {
        setError(err.message || 'Store not found.');
      } finally {
        setIsLoading(false);
      }
    };

    const fetchFollowInfo = async () => {
      if (!FEATURES.SELLER_FOLLOW || !id) return;
      try {
        if (isAuthenticated && user?.role === 'buyer') {
          const res = await api.get(`/follows/status/${id}`);
          if (res.data?.success) {
            setIsFollowing(Boolean(res.data.isFollowing));
            setFollowerCount(res.data.followerCount || 0);
          }
        } else {
          const res = await api.get(`/follows/count/${id}`);
          if (res.data?.success) {
            setFollowerCount(res.data.followerCount || 0);
          }
        }
      } catch {
        // non-blocking
      }
    };

    if (id) {
      fetchSeller();
      fetchFollowInfo();
    }
  }, [id, isAuthenticated, user?.role]);

  const handleToggleFollow = async () => {
    if (!isAuthenticated || user?.role !== 'buyer') {
      toast.info('Please sign in as a buyer to follow bakers.');
      return;
    }
    try {
      setFollowLoading(true);
      if (isFollowing) {
        const res = await api.delete(`/follows/${id}`);
        if (res.data?.success) {
          setIsFollowing(false);
          setFollowerCount(res.data.followerCount ?? Math.max(0, followerCount - 1));
          toast.success('You no longer follow this baker.');
        }
      } else {
        const res = await api.post(`/follows/${id}`);
        if (res.data?.success) {
          setIsFollowing(true);
          setFollowerCount(res.data.followerCount ?? followerCount + 1);
          toast.success(res.data.message || 'You now follow this baker.');
        }
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Unable to update follow status.');
    } finally {
      setFollowLoading(false);
    }
  };

  const handleCopyLink = () => {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      toast.success('Link copied.');
      setTimeout(() => setCopied(false), 2000);
    }
  };

  if (isLoading) {
    return (
      <div className="min-h-[50vh] flex flex-col items-center justify-center gap-2">
        <RefreshCw className="w-8 h-8 text-caramel animate-spin" />
        <p className="text-xs text-bakery-600">Loading store...</p>
      </div>
    );
  }

  if (error || !seller) {
    return (
      <div className="max-w-md mx-auto px-4 py-20 text-center space-y-3">
        <div className="w-12 h-12 rounded-xl bg-bakery-100 text-chocolate mx-auto flex items-center justify-center shadow-xs">
          <Store className="w-6 h-6 text-caramel" />
        </div>
        <h2 className="text-xl font-serif font-bold text-chocolate">Seller not found</h2>
        <p className="text-xs text-bakery-600">{error || 'This store does not exist.'}</p>
        <Link to="/" className="btn-primary inline-flex text-xs py-2 px-4 shadow-xs">
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to home</span>
        </Link>
      </div>
    );
  }

  const joinedFormatted = seller.joinedDate || seller.createdAt
    ? new Date(seller.joinedDate || seller.createdAt).toLocaleDateString('en-US', { month: 'short', year: 'numeric' })
    : 'Recently';

  return (
    <div className="page-container py-8 space-y-6">
      {/* Storefront Hero Banner */}
      <motion.div
        initial={{ opacity: 0, y: -12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: TIMING.normal, ease: EASING.out }}
        className="rounded-2xl bg-chocolate text-white overflow-hidden p-5 sm:p-6"
      >
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-5">
          <div className="flex items-center gap-4">
            <div className="w-16 h-16 rounded-2xl bg-white/10 text-white font-serif font-bold text-2xl flex items-center justify-center shrink-0 border border-white/20">
              {seller.avatar ? (
                <img src={imageUrl(seller.avatar)} alt="" className="w-full h-full rounded-2xl object-cover" />
              ) : (
                seller.bakeryName?.charAt(0) || seller.name?.charAt(0) || 'B'
              )}
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-2xl sm:text-3xl font-serif font-bold text-white leading-tight">
                  {seller.bakeryName || `${seller.name}'s Bakery`}
                </h1>
                {seller.status === 'approved' && (
                  <CheckCircle2 className="w-5 h-5 text-emerald-300 shrink-0" />
                )}
              </div>
              <p className="text-white/80 text-sm mt-1">
                Owner: <strong className="text-white font-medium">{seller.name}</strong>
                {seller.address && <span> · {seller.address}</span>}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 self-start sm:self-auto">
            {FEATURES.SELLER_FOLLOW && (
              <span className="inline-flex items-center gap-1.5 text-sm text-white/80 mr-2">
                <Users className="w-3.5 h-3.5" />
                <span>{followerCount} follower{followerCount !== 1 ? 's' : ''}</span>
              </span>
            )}
            {FEATURES.SELLER_FOLLOW && (!user || user.role === 'buyer') && (
              <motion.button
                whileTap={buttonTap}
                type="button"
                disabled={followLoading}
                onClick={handleToggleFollow}
                className={`px-5 py-2.5 rounded-lg text-sm font-semibold inline-flex items-center gap-2 border transition-colors cursor-pointer ${
                  isFollowing
                    ? 'text-white border-white/40 hover:bg-white/10'
                    : 'bg-white border-white text-chocolate hover:bg-bakery-100'
                }`}
              >
                {isFollowing ? <UserCheck className="w-3.5 h-3.5" /> : <UserPlus className="w-3.5 h-3.5" />}
                <span>{isFollowing ? 'Unfollow' : 'Follow'}</span>
              </motion.button>
            )}
            <motion.button
              whileTap={buttonTap}
              type="button"
              onClick={handleCopyLink}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg text-sm font-semibold text-white border border-white/40 hover:bg-white/10 transition-colors"
            >
              <Copy className="w-3.5 h-3.5" />
              <span>{copied ? 'Link copied' : 'Share'}</span>
            </motion.button>
          </div>
        </div>

        {/* Bio & Details Bar */}
        <div className="mt-5 pt-4 border-t border-white/15 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-sm text-white/80">
          <p className="max-w-2xl text-white/90">
            {seller.bio || 'Home baker on MeethaCart'}
            {seller.bakeryCategories?.length > 0 && (
              <span className="block mt-1 text-white/70">{seller.bakeryCategories.join(', ')}</span>
            )}
          </p>
          <div className="flex items-center gap-1.5 shrink-0">
            <Calendar className="w-3.5 h-3.5" />
            <span>Selling since {joinedFormatted}</span>
          </div>
        </div>
      </motion.div>

      {/* Bakery Items Section */}
      <div className="space-y-4">
        <div>
          <h2 className="text-xl font-serif font-bold text-chocolate">
            Items from {seller.bakeryName || seller.name}
          </h2>
          <p className="text-xs text-bakery-600">
            {items.length} {items.length === 1 ? 'item' : 'items'} available
          </p>
        </div>

        {items.length === 0 ? (
          <div className="card-bakery text-center py-14 px-4">
            <ShoppingBag className="w-8 h-8 text-bakery-300 mx-auto mb-2" />
            <h3 className="text-sm font-semibold text-chocolate">
              No items listed yet
            </h3>
            <p className="text-xs text-bakery-500 mt-0.5">
              This baker has not added any items yet.
            </p>
          </div>
        ) : (
          <motion.div
            variants={staggerContainer(0.04)}
            initial="hidden"
            animate="visible"
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4"
          >
            {items.map((item) => (
              <ItemCard key={item._id} item={item} />
            ))}
          </motion.div>
        )}
      </div>
    </div>
  );
};

export default SellerPublicProfile;
