import React, { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import api from '../../services/api';
import ItemCard from '../../components/items/ItemCard';
import ItemFilterSidebar from '../../components/items/ItemFilterSidebar';
import {
  X,
  SlidersHorizontal,
  ShoppingBag,
  ChevronLeft,
  ChevronRight,
  CheckCircle2
} from 'lucide-react';
import {
  staggerContainer,
  buttonTap,
  TIMING,
  EASING
} from '../../animations/motion';

const BrowseItems = () => {
  const [searchParams, setSearchParams] = useSearchParams();

  const [items, setItems] = useState([]);
  const [categories, setCategories] = useState([]);
  const [sellers, setSellers] = useState([]);
  const [loadError, setLoadError] = useState('');
  const [totalCount, setTotalCount] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [isLoading, setIsLoading] = useState(true);
  const [isMobileFilterOpen, setIsMobileFilterOpen] = useState(false);

  // Derived state from URL searchParams (single source of truth)
  const search = searchParams.get('search') || '';
  const selectedCategory = searchParams.get('category') || 'all';
  const selectedSeller = searchParams.get('seller') || 'all';
  const minPrice = searchParams.get('minPrice') || '';
  const maxPrice = searchParams.get('maxPrice') || '6000';
  const showUnavailable = searchParams.get('availability') === 'include';
  const isEggless = searchParams.get('isEggless') === 'true';
  const sort = searchParams.get('sort') || 'newest';
  const page = Math.max(Number(searchParams.get('page')) || 1, 1);
  const limitParam = searchParams.get('limit');
  const limit = ['12', '24', 'all'].includes(limitParam) ? limitParam : '12';

  // Ensure page and limit are always in the URL
  useEffect(() => {
    let needsUpdate = false;
    const nextParams = new URLSearchParams(searchParams);
    if (!searchParams.get('page')) {
      nextParams.set('page', '1');
      needsUpdate = true;
    }
    if (!searchParams.get('limit')) {
      nextParams.set('limit', '12');
      needsUpdate = true;
    }
    if (needsUpdate) {
      setSearchParams(nextParams, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  // Load category list on mount
  useEffect(() => {
    const fetchCats = async () => {
      try {
        const res = await api.get('/categories');
        if (res.data?.success) {
          setCategories(res.data.categories || []);
        }
      } catch (err) {
        console.warn('Failed to load categories:', err.message);
      }
    };
    fetchCats();
    api
      .get('/users/sellers')
      .then((res) => setSellers(res.data?.sellers || []))
      .catch((err) => console.warn('Failed to load sellers:', err.message));
  }, []);

  // Fetch items whenever searchParams change
  useEffect(() => {
    let isCurrent = true;
    const fetchItems = async () => {
      try {
        setIsLoading(true);
        setLoadError('');
        const queryParams = new URLSearchParams();

        if (search.trim()) queryParams.append('search', search.trim());
        if (selectedCategory && selectedCategory !== 'all') queryParams.append('category', selectedCategory);
        if (selectedSeller !== 'all') queryParams.append('seller', selectedSeller);
        if (Number(minPrice) > 0) queryParams.append('minPrice', minPrice);
        if (Number(maxPrice) < 6000) queryParams.append('maxPrice', maxPrice);
        if (showUnavailable) queryParams.append('availability', 'all');
        if (isEggless) queryParams.append('isEggless', 'true');
        if (sort) queryParams.append('sort', sort);
        queryParams.append('page', String(page));
        queryParams.append('limit', limit);

        const res = await api.get(`/items?${queryParams.toString()}`);
        if (isCurrent && res.data?.success) {
          const total = res.data.total ?? res.data.totalCount ?? 0;
          const pages = res.data.pages ?? res.data.totalPages ?? 1;
          setItems(res.data.items || []);
          setTotalCount(total);
          setTotalPages(pages);
        }
      } catch (err) {
        if (!isCurrent) return;
        console.error('Failed to load items:', err);
        setItems([]);
        setTotalCount(0);
        setLoadError('Unable to load items. Please try again.');
      } finally {
        if (isCurrent) setIsLoading(false);
      }
    };

    fetchItems();
    return () => {
      isCurrent = false; // a newer search replaced this one
    };
  }, [search, selectedCategory, selectedSeller, minPrice, maxPrice, showUnavailable, isEggless, sort, page, limit]);

  const sellerName = sellers.find((s) => s._id === selectedSeller)?.bakeryName || 'Selected seller';
  const hasFilters =
    selectedCategory !== 'all' ||
    selectedSeller !== 'all' ||
    Number(minPrice) > 0 ||
    Number(maxPrice) < 6000 ||
    showUnavailable ||
    isEggless;

  // Helper to update filters: resets page to 1
  const updateFilter = (updates) => {
    const nextParams = new URLSearchParams(searchParams);
    nextParams.set('page', '1');

    Object.entries(updates).forEach(([key, value]) => {
      if (value === undefined || value === null || value === '' || value === 'all' || (key === 'maxPrice' && Number(value) >= 6000) || (key === 'minPrice' && !(Number(value) > 0)) || (key === 'isEggless' && !value)) {
        nextParams.delete(key);
      } else {
        nextParams.set(key, String(value));
      }
    });

    if (!nextParams.get('limit')) {
      nextParams.set('limit', limit);
    }

    setSearchParams(nextParams);
    document.getElementById('items-grid')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handlePageChange = (nextPage) => {
    const nextParams = new URLSearchParams(searchParams);
    nextParams.set('page', String(nextPage));
    if (!nextParams.get('limit')) {
      nextParams.set('limit', limit);
    }
    setSearchParams(nextParams);
    document.getElementById('items-grid')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleLimitChange = (nextLimit) => {
    const nextParams = new URLSearchParams(searchParams);
    nextParams.set('page', '1');
    nextParams.set('limit', nextLimit);
    setSearchParams(nextParams);
    document.getElementById('items-grid')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleResetFilters = () => {
    const nextParams = new URLSearchParams();
    nextParams.set('page', '1');
    nextParams.set('limit', '12');
    setSearchParams(nextParams);
    document.getElementById('items-grid')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <div className="page-container py-8 space-y-6">
      {/* Page Title & Highlights Banner (Redundant Search Box Removed) */}
      <motion.div
        initial={{ opacity: 0, y: -10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: TIMING.normal, ease: EASING.out }}
        className="page-head"
      >
        <div>
          <h1 className="page-title">
            All items
          </h1>
          <p className="text-sm text-bakery-600 mt-1">
            Homemade by bakers across Pakistan
          </p>
        </div>

        {/* Marketplace Trust & Freshness Highlights */}
        <div className="flex flex-wrap items-center gap-2.5 self-start md:self-auto">
          <motion.button
            whileTap={buttonTap}
            type="button"
            onClick={() => {
              updateFilter({ isEggless: !isEggless });
            }}
            className={`inline-flex items-center gap-2 h-10 px-4 rounded-lg text-sm font-semibold transition-colors border cursor-pointer ${
              isEggless
                ? 'bg-emerald-700 text-white border-emerald-700'
                : 'bg-white hover:bg-emerald-50 text-emerald-800 border-[#A9AFC2]'
            }`}
            title="Toggle Eggless filter"
          >
            <span>Eggless Only</span>
            {isEggless && <CheckCircle2 className="w-3.5 h-3.5 text-white" />}
          </motion.button>
        </div>
      </motion.div>

      {/* Main Catalog Layout */}
      <div className="flex flex-col lg:flex-row gap-6 items-start">
        {/* Desktop Filter Sidebar */}
        <div className="hidden lg:block shrink-0">
          <ItemFilterSidebar
            categories={categories}
            selectedCategory={selectedCategory}
            onSelectCategory={(cat) => updateFilter({ category: cat })}
            sellers={sellers}
            selectedSeller={selectedSeller}
            onSelectSeller={(id) => updateFilter({ seller: id })}
            minPrice={minPrice}
            onChangeMinPrice={(p) => updateFilter({ minPrice: p })}
            maxPrice={maxPrice}
            onChangeMaxPrice={(p) => updateFilter({ maxPrice: p })}
            showUnavailable={showUnavailable}
            onToggleUnavailable={(val) => updateFilter({ availability: val ? 'include' : '' })}
            isEggless={isEggless}
            onToggleEggless={(val) => updateFilter({ isEggless: val })}
            onResetFilters={handleResetFilters}
          />
        </div>

        {/* Mobile Filter Toggle Drawer */}
        <div className="lg:hidden w-full">
          <motion.button
            whileTap={buttonTap}
            type="button"
            onClick={() => setIsMobileFilterOpen(!isMobileFilterOpen)}
            className="w-full btn-secondary text-xs py-2 px-3 flex items-center justify-between"
          >
            <div className="flex items-center gap-1.5 font-semibold text-chocolate">
              <SlidersHorizontal className="w-4 h-4 text-caramel" />
              <span>Filter items</span>
            </div>
            {hasFilters && (
              <span className="w-2 h-2 rounded-full bg-caramel"></span>
            )}
          </motion.button>

          <AnimatePresence>
            {isMobileFilterOpen && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                transition={{ duration: TIMING.normal, ease: EASING.out }}
                className="mt-3 overflow-hidden"
              >
                <ItemFilterSidebar
                  categories={categories}
                  selectedCategory={selectedCategory}
                  onSelectCategory={(cat) => {
                    updateFilter({ category: cat });
                    setIsMobileFilterOpen(false);
                  }}
                  sellers={sellers}
                  selectedSeller={selectedSeller}
                  onSelectSeller={(id) => updateFilter({ seller: id })}
                  minPrice={minPrice}
                  onChangeMinPrice={(p) => updateFilter({ minPrice: p })}
                  maxPrice={maxPrice}
                  onChangeMaxPrice={(p) => updateFilter({ maxPrice: p })}
                  showUnavailable={showUnavailable}
                  onToggleUnavailable={(val) => updateFilter({ availability: val ? 'include' : '' })}
                  isEggless={isEggless}
                  onToggleEggless={(val) => updateFilter({ isEggless: val })}
                  onResetFilters={handleResetFilters}
                />
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Catalog Results Grid */}
        <div id="items-grid" className="flex-1 w-full space-y-4 scroll-mt-24">
          {/* Controls Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
            <span className="font-semibold text-chocolate">
              {isLoading ? "..." : (totalCount || items.length)} items
            </span>

            <div className="flex items-center gap-3 ml-auto">
              {/* Limit selector */}
              <div className="flex items-center gap-1.5">
                <label className="text-xs font-medium text-bakery-600 whitespace-nowrap">
                  Show:
                </label>
                <select
                  value={limit}
                  onChange={(e) => {
                    handleLimitChange(e.target.value);
                  }}
                  className="input-bakery text-xs py-1 px-2 bg-white font-medium rounded-md"
                >
                  <option value="12">12</option>
                  <option value="24">24</option>
                  <option value="all">All ({totalCount})</option>
                </select>
              </div>

              {/* Sort selector */}
              <div className="flex items-center gap-1.5">
                <label className="text-xs font-medium text-bakery-600 whitespace-nowrap">
                  Sort:
                </label>
                <select
                  value={sort}
                  onChange={(e) => {
                    updateFilter({ sort: e.target.value });
                  }}
                  className="input-bakery text-xs py-1 px-2.5 bg-white font-medium rounded-md"
                >
                  <option value="newest">Newest first</option>
                  <option value="price_asc">Price: low to high</option>
                  <option value="price_desc">Price: high to low</option>
                </select>
              </div>
            </div>
          </div>

          {/* Active Filter Pills with Animated Entrance */}
          {(hasFilters || search) && (
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="text-bakery-500">Active filters:</span>

              {search && (
                <motion.span
                  initial={{ opacity: 0, scale: 0.9 }}
                  animate={{ opacity: 1, scale: 1 }}
                  className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-bakery-100 text-chocolate font-medium border border-bakery-200"
                >
                  <span>"{search}"</span>
                  <button onClick={() => updateFilter({ search: '' })} className="hover:text-strawberry">
                    <X className="w-3 h-3" />
                  </button>
                </motion.span>
              )}

              {selectedCategory !== 'all' && (
                <motion.span
                  initial={{ opacity: 0, scale: 0.9 }}
                  animate={{ opacity: 1, scale: 1 }}
                  className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-bakery-100 text-chocolate font-medium border border-bakery-200"
                >
                  <span>Category: {selectedCategory}</span>
                  <button onClick={() => updateFilter({ category: 'all' })} className="hover:text-strawberry">
                    <X className="w-3 h-3" />
                  </button>
                </motion.span>
              )}

              {selectedSeller !== 'all' && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-bakery-100 text-chocolate font-medium border border-bakery-200">
                  <span>Seller: {sellerName}</span>
                  <button type="button" aria-label="Remove filter" onClick={() => updateFilter({ seller: 'all' })} className="hover:text-strawberry">
                    <X className="w-3 h-3" />
                  </button>
                </span>
              )}

              {Number(minPrice) > 0 && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-bakery-100 text-chocolate font-medium border border-bakery-200">
                  <span>From Rs. {Number(minPrice).toLocaleString()}</span>
                  <button type="button" aria-label="Remove filter" onClick={() => updateFilter({ minPrice: '' })} className="hover:text-strawberry">
                    <X className="w-3 h-3" />
                  </button>
                </span>
              )}

              {showUnavailable && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-bakery-100 text-chocolate font-medium border border-bakery-200">
                  <span>Including unavailable</span>
                  <button type="button" aria-label="Remove filter" onClick={() => updateFilter({ availability: '' })} className="hover:text-strawberry">
                    <X className="w-3 h-3" />
                  </button>
                </span>
              )}

              {Number(maxPrice) < 6000 && (
                <motion.span
                  initial={{ opacity: 0, scale: 0.9 }}
                  animate={{ opacity: 1, scale: 1 }}
                  className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-bakery-100 text-chocolate font-medium border border-bakery-200"
                >
                  <span>Under Rs. {Number(maxPrice).toLocaleString()}</span>
                  <button onClick={() => updateFilter({ maxPrice: '6000' })} className="hover:text-strawberry">
                    <X className="w-3 h-3" />
                  </button>
                </motion.span>
              )}

              {isEggless && (
                <motion.span
                  initial={{ opacity: 0, scale: 0.9 }}
                  animate={{ opacity: 1, scale: 1 }}
                  className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-800 font-medium border border-emerald-200"
                >
                  <span>Eggless only</span>
                  <button onClick={() => updateFilter({ isEggless: false })} className="hover:text-rose-700">
                    <X className="w-3 h-3" />
                  </button>
                </motion.span>
              )}

              <button
                type="button"
                onClick={handleResetFilters}
                className="text-xs text-caramel hover:text-caramel-dark underline font-medium ml-1"
              >
                Clear all
              </button>
            </div>
          )}

          {/* Item Grid with Layout Animations */}
          {isLoading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4 sm:gap-5">
              {[1, 2, 3, 4, 5, 6].map((i) => (
                <div key={i} className="card-bakery aspect-[4/5] rounded-xl skeleton skeleton-shimmer" />
              ))}
            </div>
          ) : items.length === 0 ? (
            <motion.div
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              className="bg-white rounded-xl border border-bakery-200 text-center py-16 px-4 shadow-sm"
            >
              <ShoppingBag className="w-10 h-10 text-bakery-300 mx-auto mb-2" />
              <h3 className="text-base font-serif font-bold text-chocolate mb-1">
                {loadError ? 'Something went wrong' : 'No items found'}
              </h3>
              <p className="text-xs text-bakery-600 max-w-sm mx-auto mb-4">
                {loadError || 'No items found. Try changing your search or filters'}
              </p>
              <motion.button
                whileTap={buttonTap}
                type="button"
                onClick={handleResetFilters}
                className="btn-primary text-xs py-1.5 px-4 inline-flex shadow-xs"
              >
                Clear all filters
              </motion.button>
            </motion.div>
          ) : (
            <motion.div
              layout
              variants={staggerContainer(0.04)}
              initial="hidden"
              animate="visible"
              className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4 sm:gap-5"
            >
              <AnimatePresence>
                {items.map((item) => (
                  <ItemCard key={item._id} item={item} />
                ))}
              </AnimatePresence>
            </motion.div>
          )}

          {/* Pagination Controls with Micro-Interactions */}
          {totalPages > 1 && (
            <div className="pt-4 flex flex-col sm:flex-row items-center justify-between gap-3 border-t border-bakery-200">
              <span className="text-xs text-bakery-600 font-medium">
                Page {page} of {totalPages}
              </span>
              <div className="flex items-center gap-1.5">
                <motion.button
                  whileTap={buttonTap}
                  type="button"
                  disabled={page <= 1}
                  onClick={() => {
                    handlePageChange(Math.max(page - 1, 1));
                  }}
                  className="btn-secondary text-xs py-1 px-2.5 disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1 shadow-xs"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                  <span>Previous</span>
                </motion.button>
                {Array.from({ length: totalPages }, (_, i) => i + 1).map((pNum) => (
                  <motion.button
                    key={pNum}
                    whileTap={buttonTap}
                    type="button"
                    onClick={() => {
                      handlePageChange(pNum);
                    }}
                    className={`w-7 h-7 rounded-md text-xs font-bold transition-colors ${
                      page === pNum
                        ? 'bg-caramel text-white shadow-xs'
                        : 'bg-white text-chocolate border border-bakery-200 hover:bg-bakery-50'
                    }`}
                  >
                    {pNum}
                  </motion.button>
                ))}
                <motion.button
                  whileTap={buttonTap}
                  type="button"
                  disabled={page >= totalPages}
                  onClick={() => {
                    handlePageChange(Math.min(page + 1, totalPages));
                  }}
                  className="btn-secondary text-xs py-1 px-2.5 disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1 shadow-xs"
                >
                  <span>Next</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </motion.button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default BrowseItems;
