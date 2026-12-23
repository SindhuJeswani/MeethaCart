import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowRight, ShoppingBag, Store, Search, PackageCheck, UtensilsCrossed } from 'lucide-react';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import ItemCard from '../components/items/ItemCard';
import ProductShowcaseSlider from '../components/items/ProductShowcaseSlider';
import heroImg from '../assets/hero.jpg';
import { buttonTap, TIMING, EASING } from '../animations/motion';

const Home = () => {
  const { user } = useAuth();
  const isBaker = user?.role === 'seller';
  const biddingPage = isBaker ? '/seller/custom-requests' : '/custom-requests';
  const [categories, setCategories] = useState([]);
  const [latestItems, setLatestItems] = useState([]);
  const [availableCount, setAvailableCount] = useState(0);
  const [loadingItems, setLoadingItems] = useState(true);
  const [loadingCats, setLoadingCats] = useState(true);

  useEffect(() => {
    // 0. Fetch available items count
    const fetchCount = async () => {
      try {
        const res = await api.get('/items?limit=1');
        if (res.data?.success) {
          setAvailableCount(res.data.total ?? res.data.totalCount ?? 0);
        }
      } catch (err) {
        console.warn('Failed to load count:', err.message);
      }
    };

    // 1. Fetch categories
    const fetchCategories = async () => {
      try {
        const res = await api.get('/categories');
        if (res.data?.success) {
          setCategories(res.data.categories || []);
        }
      } catch (err) {
        console.warn('Failed to load categories:', err.message);
      } finally {
        setLoadingCats(false);
      }
    };

    // 2. Fetch latest items (limit 8)
    const fetchLatestItems = async () => {
      try {
        setLoadingItems(true);
        const res = await api.get('/items?limit=8&sort=newest');
        if (res.data?.success) {
          const approved = (res.data.items || []).filter(
            (item) => item.approvalStatus === 'Approved' && item.seller?.sellerStatus === 'approved'
          );
          setLatestItems(approved.slice(0, 8));
        }
      } catch (err) {
        console.warn('Failed to load latest items:', err.message);
      } finally {
        setLoadingItems(false);
      }
    };

    fetchCount();
    fetchCategories();
    fetchLatestItems();
  }, []);

  return (
    <div className="space-y-8 sm:space-y-12 pb-16">

      {/* 1. CATEGORY CHIPS BAR */}
      <div className="bg-white border-b border-bakery-200 py-3">
        <div className="page-container">
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar text-sm xl:text-[13px]">
            <Link
              to="/items"
              className="h-9 px-3 xl:px-2.5 rounded-lg inline-flex items-center bg-chocolate text-white font-medium whitespace-nowrap"
            >
              All items
            </Link>

            {loadingCats ? (
              <div className="flex gap-2">
                {[...Array(6)].map((_, i) => (
                  <div key={i} className="h-9 w-24 rounded-lg skeleton" />
                ))}
              </div>
            ) : (
              categories.map((cat) => (
                <motion.div key={cat._id} whileTap={buttonTap}>
                  <Link
                    to={`/items?category=${encodeURIComponent(cat.slug || cat.name)}`}
                    className="h-9 px-3 xl:px-2.5 rounded-lg inline-flex items-center border border-bakery-200 text-chocolate font-medium hover:bg-bakery-100 whitespace-nowrap transition-colors"
                  >
                    {cat.name || cat.slug}
                  </Link>
                </motion.div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* 2. COMPACT HERO BANNER with smooth entrance */}
      <motion.section
        initial={{ opacity: 0, y: 15 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: TIMING.normal, ease: EASING.out }}
        className="page-container"
      >
        <div className="card-bakery overflow-hidden grid grid-cols-1 md:grid-cols-12 items-stretch">
          
          {/* Left: Text & Actions */}
          <div className="p-6 sm:p-10 md:col-span-7 flex flex-col justify-center space-y-4">
            <h1 className="page-title">
              Homemade cakes and bakes from local bakers in Pakistan
            </h1>
            <p className="text-base text-bakery-700 max-w-lg leading-relaxed">
              Order ready items, or ask a baker to make a custom cake for your event.
              {availableCount > 0 && ` There are ${availableCount} items to choose from today.`}
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-2">
              <motion.div whileTap={buttonTap}>
                <Link
                  to="/items"
                  id="hero-browse-btn"
                  className="btn-primary text-sm"
                >
                  <ShoppingBag className="w-4 h-4" />
                  <span>Browse items</span>
                </Link>
              </motion.div>
              <motion.div whileTap={buttonTap}>
                <Link
                  to="/register?role=seller"
                  id="hero-seller-btn"
                  className="btn-secondary text-sm"
                >
                  <Store className="w-4 h-4" />
                  <span>Sell on MeethaCart</span>
                </Link>
              </motion.div>
            </div>
          </div>

          {/* Right: Realistic Image with gentle hover scale */}
          <div className="md:col-span-5 h-56 md:h-auto md:min-h-[320px] relative overflow-hidden bg-bakery-200">
            <img
              src={heroImg}
              alt="Freshly baked homemade cakes and pastries"
              className="absolute inset-0 w-full h-full object-cover"
            />
          </div>
        </div>
      </motion.section>

      {/* 2.5 PRODUCT SHOWCASE FLASH SLIDER */}
      <ProductShowcaseSlider />

      {/* 2.6 BIDDING STRIP */}
      {user?.role !== 'admin' && (
        <section className="page-container">
          <div className="card-bakery p-5 sm:p-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <h2 className="font-serif font-bold text-chocolate text-base sm:text-lg">
                {isBaker ? 'Buyers are asking for custom orders' : 'Need something special?'}
              </h2>
              <p className="text-xs sm:text-sm text-bakery-600">
                {isBaker
                  ? 'Accept a request, send your own price or ask the buyer a question.'
                  : 'Post what you want with your budget. Bakers answer with a price and you pick one.'}
              </p>
            </div>
            <Link to={biddingPage} className="btn-primary shrink-0 whitespace-nowrap">
              {isBaker ? 'See requests' : 'Start bidding'}
            </Link>
          </div>
        </section>
      )}

      {/* 3. LATEST ITEMS GRID */}
      <motion.section
        initial={{ opacity: 0, y: 15 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: TIMING.normal, ease: EASING.out }}
        className="page-container space-y-4"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1">
            <h2 className="text-xl sm:text-2xl font-serif font-bold text-chocolate">
              Latest items
            </h2>
            <p className="text-xs sm:text-sm text-bakery-600">
              Just added by home bakers
            </p>
          </div>
          <Link
            to="/items"
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-caramel hover:underline"
          >
            <span>View all items</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        {loadingItems ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {[...Array(8)].map((_, i) => (
              <div key={i} className="h-64 rounded-xl skeleton" />
            ))}
          </div>
        ) : latestItems.length === 0 ? (
          <div className="text-center py-12 bg-white rounded-xl border border-bakery-200 text-bakery-500 text-sm">
            No items yet
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {latestItems.map((item) => (
              <ItemCard key={item._id} item={item} />
            ))}
          </div>
        )}
      </motion.section>

      {/* 4. SELL ON MEETHACART STRIP */}
      <motion.section
        initial={{ opacity: 0, y: 20 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, margin: '-40px' }}
        transition={{ duration: TIMING.normal, ease: EASING.out }}
        className="page-container"
      >
        <div className="card-bakery p-5 sm:p-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <h3 className="font-serif font-bold text-chocolate text-base sm:text-lg">
              Are you a home baker?
            </h3>
            <p className="text-xs sm:text-sm text-bakery-600">
              List your items and get orders from buyers in your city.
            </p>
          </div>
          <motion.div whileTap={buttonTap}>
            <Link
              to="/register?role=seller"
              className="btn-primary shrink-0 whitespace-nowrap"
            >
              Become a seller
            </Link>
          </motion.div>
        </div>
      </motion.section>

      {/* 5. HOW IT WORKS with Staggered Scroll Reveal */}
      <motion.section
        initial={{ opacity: 0, y: 20 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, margin: '-40px' }}
        transition={{ duration: TIMING.normal, ease: EASING.out }}
        className="page-container"
      >
        <div className="space-y-4">
          <h2 className="text-xl sm:text-2xl font-serif font-bold text-chocolate">
            How MeethaCart works
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <motion.div
              transition={{ duration: 0.15 }}
            >
              <Link
                to="/items"
                className="card-bakery h-full flex items-start gap-3 p-5 group"
              >
                <div className="w-10 h-10 rounded-xl bg-[#EEF0F6] flex items-center justify-center shrink-0 text-chocolate">
                  <Search className="w-5 h-5" />
                </div>
                <div>
                  <h4 className="font-semibold text-chocolate text-base group-hover:underline">
                    <span>1. Find a baker or item</span>
                  </h4>
                  <p className="text-sm text-bakery-600 mt-1 leading-relaxed">
                    Search by item, category or city.
                  </p>
                </div>
              </Link>
            </motion.div>

            <motion.div
              transition={{ duration: 0.15 }}
            >
              <Link
                to={biddingPage}
                className="card-bakery h-full flex items-start gap-3 p-5 group"
              >
                <div className="w-10 h-10 rounded-xl bg-[#EEF0F6] flex items-center justify-center shrink-0 text-chocolate">
                  <UtensilsCrossed className="w-5 h-5" />
                </div>
                <div>
                  <h4 className="font-semibold text-chocolate text-base group-hover:underline">
                    <span>2. Order or ask for a custom cake</span>
                  </h4>
                  <p className="text-sm text-bakery-600 mt-1 leading-relaxed">
                    Buy a ready item, or post what you need and compare bids.
                  </p>
                </div>
              </Link>
            </motion.div>

            <motion.div
              transition={{ duration: 0.15 }}
            >
              <Link
                to="/items"
                className="card-bakery h-full flex items-start gap-3 p-5 group"
              >
                <div className="w-10 h-10 rounded-xl bg-[#EEF0F6] flex items-center justify-center shrink-0 text-chocolate">
                  <PackageCheck className="w-5 h-5" />
                </div>
                <div>
                  <h4 className="font-semibold text-chocolate text-base group-hover:underline">
                    <span>3. Get it delivered</span>
                  </h4>
                  <p className="text-sm text-bakery-600 mt-1 leading-relaxed">
                    The baker makes your order and you can follow each step.
                  </p>
                </div>
              </Link>
            </motion.div>
          </div>
        </div>
      </motion.section>

    </div>
  );
};

export default Home;