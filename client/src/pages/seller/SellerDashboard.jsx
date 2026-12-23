import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { useAuth } from '../../context/AuthContext';
import CategoryPicker from '../../components/auth/CategoryPicker';
import { imageUrl } from '../../utils/imageUrl';
import {
  Store,
  User,
  Languages,
  ImagePlus,
  Phone,
  MapPin,
  Save,
  CheckCircle2,
  AlertCircle,
  Clock,
  XCircle,
  FileText,
  PlusCircle,
  ShoppingBag,
  ExternalLink
} from 'lucide-react';
import { fadeUp, buttonTap, TIMING, EASING } from '../../animations/motion';

const SellerDashboard = () => {
  const { user, updateProfile } = useAuth();

  const [name, setName] = useState(user?.name || '');
  const [preferredLanguage, setPreferredLanguage] = useState(user?.preferredLanguage || 'English');
  const [bakeryCategories, setBakeryCategories] = useState(user?.bakeryCategories || []);
  const [logo, setLogo] = useState(null);
  const [logoPreview, setLogoPreview] = useState('');
  const [bakeryName, setBakeryName] = useState(user?.bakeryName || '');
  const [bio, setBio] = useState(user?.bio || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [address, setAddress] = useState(user?.storeAddress || user?.address || '');

  const [isSaving, setIsSaving] = useState(false);
  const [savedSuccess, setSavedSuccess] = useState(false);
  const [error, setError] = useState('');

  const isApproved = user?.sellerStatus === 'approved';
  const isPending = user?.sellerStatus === 'pending';
  const isBlocked = user?.sellerStatus === 'blocked';

  useEffect(() => {
    if (!logo) {
      setLogoPreview('');
      return undefined;
    }
    const url = URL.createObjectURL(logo);
    setLogoPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [logo]);

  const handleSave = async (e) => {
    e.preventDefault();
    setIsSaving(true);
    setSavedSuccess(false);
    setError('');

    try {
      const form = new FormData();
      form.append('name', name.trim());
      form.append('bakeryName', bakeryName.trim());
      form.append('bio', bio.trim());
      form.append('phone', phone.trim());
      form.append('storeAddress', address.trim());
      form.append('preferredLanguage', preferredLanguage);
      form.append('bakeryCategories', JSON.stringify(bakeryCategories));
      if (logo) form.append('logo', logo);

      const res = await updateProfile(form);
      if (res?.success) {
        setLogo(null);
        setSavedSuccess(true);
        setTimeout(() => setSavedSuccess(false), 3000);
      }
    } catch (err) {
      setError(err.response?.data?.message || err.message || 'Failed to update bakery profile.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="page-container py-8 space-y-6">
      {/* Seller Storefront Status Banner */}
      <motion.div
        initial={{ opacity: 0, y: -12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: TIMING.normal, ease: EASING.out }}
        className="rounded-2xl text-white p-5 sm:p-6 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4"
        style={{ backgroundColor: 'var(--nav-bg)' }}
      >
        <div className="flex items-center gap-4">
          <div className="w-16 h-16 rounded-2xl bg-white/10 text-white font-serif font-bold text-2xl flex items-center justify-center shrink-0 border border-white/20 uppercase">
            {user?.avatar ? (
              <img src={imageUrl(user.avatar)} alt="" className="w-full h-full rounded-2xl object-cover" />
            ) : (
              user?.bakeryName?.charAt(0) || user?.name?.charAt(0) || 'S'
            )}
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <h1 className="text-2xl sm:text-3xl font-serif font-bold text-white leading-tight">
                {user?.bakeryName || `${user?.name}'s Bakery`}
              </h1>
              {isApproved && (
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-300">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Approved
                </span>
              )}
              {isPending && (
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-300">
                  <Clock className="w-3.5 h-3.5" />
                  Waiting for approval
                </span>
              )}
              {isBlocked && (
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-rose-300">
                  <XCircle className="w-3.5 h-3.5" />
                  Blocked
                </span>
              )}
            </div>
            <p className="text-white/80 text-sm mt-1 break-all">
              {user?.name} · {user?.email}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isApproved && (
            <Link
              to="/seller/orders"
              className="btn-secondary"
            >
              <ShoppingBag className="w-3.5 h-3.5" />
              <span>Orders</span>
            </Link>
          )}
          {isApproved && (
            <Link
              to={`/seller/${user?._id}`}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg text-sm font-semibold text-white border border-white/40 hover:bg-white/10 transition-colors"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>View Store</span>
            </Link>
          )}
          {isApproved && (
            <Link
              to="/seller/items/new"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg text-sm font-semibold text-white border border-white/40 hover:bg-white/10 transition-colors"
            >
              <PlusCircle className="w-3.5 h-3.5" />
              <span>Add New Item</span>
            </Link>
          )}
        </div>
      </motion.div>

      {/* Main Grid: Kitchen Settings Form + Actions */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Storefront Details Form */}
        <motion.div
          variants={fadeUp}
          initial="hidden"
          animate="visible"
          className="lg:col-span-8 card-bakery p-5 sm:p-6 space-y-6"
        >
          <div className="border-b border-bakery-200/80 pb-4">
            <h2 className="font-serif font-bold text-chocolate text-xl flex items-center gap-2">
              <Store className="w-5 h-5 text-caramel" />
              <span>Store Details</span>
            </h2>
            <p className="text-xs text-bakery-600 mt-1">
              Buyers see this on your store page
            </p>
          </div>

          <AnimatePresence>
            {savedSuccess && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-center gap-2"
              >
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>Store details saved.</span>
              </motion.div>
            )}

            {error && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-800 text-xs flex items-center gap-2"
              >
                <AlertCircle className="w-4 h-4 text-red-500 shrink-0" />
                <span>{error}</span>
              </motion.div>
            )}
          </AnimatePresence>

          <form onSubmit={handleSave} noValidate className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="seller-name" className="block text-xs font-semibold text-bakery-700 mb-1.5">
                  Your Name <span className="text-red-500">*</span>
                </label>
                <div className="relative">
                  <User className="w-4 h-4 text-bakery-400 absolute left-3.5 top-3.5" />
                  <input
                    id="seller-name"
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="input-bakery pl-10"
                  />
                </div>
              </div>
              <div>
                <label htmlFor="seller-language" className="block text-xs font-semibold text-bakery-700 mb-1.5">
                  Preferred Language <span className="text-red-500">*</span>
                </label>
                <div className="relative">
                  <Languages className="w-4 h-4 text-bakery-400 absolute left-3.5 top-3.5" />
                  <select
                    id="seller-language"
                    value={preferredLanguage}
                    onChange={(e) => setPreferredLanguage(e.target.value)}
                    className="input-bakery pl-10"
                  >
                    <option value="English">English</option>
                    <option value="Urdu">Urdu (اردو)</option>
                  </select>
                </div>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-bakery-700 mb-1.5">
                Store Name <span className="text-red-500">*</span>
              </label>
              <div className="relative">
                <Store className="w-4 h-4 text-bakery-400 absolute left-3.5 top-3.5" />
                <input
                  type="text"
                  value={bakeryName}
                  onChange={(e) => setBakeryName(e.target.value)}
                  className="input-bakery pl-10 font-bold"
                  placeholder="e.g. Fatima's Oven Art"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-bakery-700 mb-1.5">
                About Your Store <span className="text-xs text-bakery-400 font-normal lowercase">(optional)</span>
              </label>
              <div className="relative">
                <FileText className="w-4 h-4 text-bakery-400 absolute left-3.5 top-3.5" />
                <textarea
                  rows={3}
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  className="input-bakery pl-10"
                  placeholder="What do you bake?"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-bakery-700 mb-1.5">
                Phone <span className="text-xs text-bakery-400 font-normal lowercase">(optional)</span>
              </label>
              <div className="relative">
                <Phone className="w-4 h-4 text-bakery-400 absolute left-3.5 top-3.5" />
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="0300 1234567"
                  className="input-bakery pl-10"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-bakery-700 mb-1.5">
                Address <span className="text-xs text-bakery-400 font-normal lowercase">(optional)</span>
              </label>
              <div className="relative">
                <MapPin className="w-4 h-4 text-bakery-400 absolute left-3.5 top-3.5" />
                <input
                  type="text"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="e.g. Clifton Block 4, Karachi"
                  className="input-bakery pl-10"
                />
              </div>
            </div>

            <CategoryPicker chosen={bakeryCategories} onChange={setBakeryCategories} required={false} />

            <div>
              <span className="block text-xs font-semibold text-bakery-700 mb-1.5">
                Store Logo <span className="text-xs text-bakery-400 font-normal lowercase">(optional)</span>
              </span>
              <label className="flex items-center gap-3 p-3 rounded-xl border border-dashed border-bakery-300 hover:bg-bakery-50 cursor-pointer focus-within:ring-2 focus-within:ring-caramel">
                {logoPreview || user?.avatar ? (
                  <img
                    src={logoPreview || imageUrl(user.avatar)}
                    alt="Store logo"
                    className="w-12 h-12 rounded-lg object-cover"
                  />
                ) : (
                  <ImagePlus className="w-5 h-5 text-caramel" />
                )}
                <span className="text-xs font-medium text-bakery-700 truncate">
                  {logo ? logo.name : 'Choose a JPG, PNG or WebP picture'}
                </span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(e) => setLogo(e.target.files?.[0] || null)}
                  className="sr-only"
                />
              </label>
            </div>

            <div className="pt-2">
              <motion.button
                whileTap={buttonTap}
                type="submit"
                disabled={isSaving}
                className="btn-primary"
              >
                <Save className="w-4 h-4" />
                <span>{isSaving ? 'Saving...' : 'Save'}</span>
              </motion.button>
            </div>
          </form>
        </motion.div>

        {/* Right: Catalog Management & Storefront Links */}
        <div className="lg:col-span-4 space-y-6">
          <motion.div
            variants={fadeUp}
            initial="hidden"
            animate="visible"
            className="card-bakery p-5 sm:p-6 space-y-3"
          >
            <h3 className="font-serif font-bold text-chocolate text-base">
              My Items
            </h3>
            <p className="text-xs text-bakery-600">
              {isApproved
                ? 'Change prices, photos and stock'
                : 'You can add items after an admin approves your store.'}
            </p>

            <div className="pt-1 space-y-2">
              {isApproved ? (
                <>
                  <Link
                    to="/seller/items"
                    className="btn-secondary w-full"
                  >
                    <ShoppingBag className="w-3.5 h-3.5 text-caramel" />
                    <span>View My Items</span>
                  </Link>
                  <Link
                    to="/seller/items/new"
                    className="btn-primary w-full"
                  >
                    <PlusCircle className="w-3.5 h-3.5" />
                    <span>Add New Item</span>
                  </Link>
                </>
              ) : (
                <div className="p-3 bg-amber-50 rounded-xl border border-amber-200 text-center text-xs text-amber-900 font-medium">
                  An admin is checking your store.
                </div>
              )}
            </div>
          </motion.div>

          <div className="card-bakery p-5 sm:p-6 space-y-3">
            <h3 className="font-serif font-bold text-chocolate text-base">
              Go to
            </h3>
            <div className="-mx-2 text-sm">
              {isApproved && (
                <Link
                  to="/seller/orders"
                  className="flex items-center justify-between h-10 px-2 rounded-lg hover:bg-bakery-100 transition-colors"
                >
                  <span className="font-medium text-bakery-800">Orders</span>
                  <ShoppingBag className="w-3.5 h-3.5 text-caramel" />
                </Link>
              )}
              {isApproved && (
                <Link
                  to={`/seller/${user?._id}`}
                  className="flex items-center justify-between h-10 px-2 rounded-lg hover:bg-bakery-100 transition-colors"
                >
                  <span className="font-medium text-bakery-800">My store page</span>
                  <ExternalLink className="w-3.5 h-3.5 text-caramel" />
                </Link>
              )}
              <Link
                to="/items"
                className="flex items-center justify-between h-10 px-2 rounded-lg hover:bg-bakery-100 transition-colors"
              >
                <span className="font-medium text-bakery-800">All items on MeethaCart</span>
                <ShoppingBag className="w-3.5 h-3.5 text-caramel" />
              </Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default SellerDashboard;
