import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
  Store,
  ArrowRight,
  Clock,
  ShieldCheck
} from 'lucide-react';
import api from '../../services/api';
import { imageUrl } from '../../utils/imageUrl';
import fallbackImg from '../../assets/fallback-item.jpg';

const ProductShowcaseCard = ({ item }) => {
  const sellerName =
    item?.seller?.bakeryName ||
    item?.seller?.name ||
    'Home Baker';

  const sellerCity = (() => {
    const raw = item?.seller?.city || item?.seller?.location || item?.seller?.address || '';
    if (!raw) return '';
    const low = raw.toLowerCase();
    if (low.includes('karachi')) return 'Karachi';
    if (low.includes('lahore')) return 'Lahore';
    if (low.includes('islamabad')) return 'Islamabad';
    return raw.split(',')[0].trim();
  })();

  const title = item?.title;

  return (
    <Link
      to={`/items/${item?._id}`}
      className="group card-item shrink-0 snap-start w-[70%] sm:w-[calc((100%-32px)/3)] lg:w-[calc((100%-48px)/4)] flex flex-col overflow-hidden text-left"
    >
      {/* Product Image & Badges Container */}
      <div className="relative aspect-[4/3] w-full bg-bakery-100 overflow-hidden">
        <img
          src={imageUrl(item?.images?.[0], fallbackImg)}
          alt={title || 'Bakery item'}
          loading="lazy"
          onError={(e) => {
            e.currentTarget.src = fallbackImg;
          }}
          className="w-full h-full object-cover"
        />

        {/* Dietary / City Overlay Badge */}
        <div className="absolute bottom-3 left-3 flex flex-wrap items-center gap-1 pointer-events-none">
          {item?.isEggless && (
            <span className="px-2 py-0.5 rounded-md text-xs font-medium bg-emerald-700 text-white">
              Eggless
            </span>
          )}
          {sellerCity && (
            <span className="px-2 py-0.5 rounded-md text-xs font-medium bg-white text-chocolate">
              {sellerCity}
            </span>
          )}
        </div>

      </div>

      {/* Card Details */}
      <div className="p-3 sm:p-4 flex flex-col flex-grow justify-between gap-3">
        <div>
          {/* Seller / Bakery Name with Verification Icon */}
          <div className="flex items-center gap-1.5 text-xs text-bakery-600 mb-1">
            <Store className="w-3.5 h-3.5 text-caramel shrink-0" />
            <span className="truncate font-medium">{sellerName}</span>
            <ShieldCheck className="w-3 h-3 text-emerald-600 shrink-0" />
          </div>

          {/* Cake Title */}
          <h4 className="font-serif font-bold text-chocolate text-sm sm:text-base line-clamp-2 leading-snug group-hover:text-caramel transition-colors">
            {title}
          </h4>
        </div>

        {/* Price */}
        <div>
          <div className="flex items-center justify-between gap-2">
            <div>
              <span className="text-sm sm:text-base font-bold text-chocolate font-serif leading-none">
                Rs. {Number(item?.price || 0).toLocaleString()}
              </span>
            </div>
            {item?.preparationTimeHours ? (
              <div className="flex items-center gap-1 text-xs text-bakery-600">
                <Clock className="w-3 h-3" />
                <span>{item.preparationTimeHours}h prep</span>
              </div>
            ) : null}
          </div>

        </div>
      </div>
    </Link>
  );
};

const ProductShowcaseSlider = () => {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let isMounted = true;
    const fetchShowcaseItems = async () => {
      try {
        setLoading(true);
        const res = await api.get('/items?limit=16&sort=newest');
        if (isMounted && res.data?.success) {
          const validItems = (res.data.items || []).filter(
            (it) => it && it.isAvailable !== false
          );
          setItems(validItems);
        }
      } catch (err) {
        console.warn('Failed to load showcase slider items:', err.message);
      } finally {
        if (isMounted) setLoading(false);
      }
    };

    fetchShowcaseItems();
    return () => {
      isMounted = false;
    };
  }, []);

  if (!loading && items.length === 0) {
    return null;
  }

  return (
    <section className="page-container">
      <div>
        {/* Header Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
          <div className="space-y-1">
            <h2 className="text-xl sm:text-2xl font-serif font-bold text-chocolate">
              New from our bakers
            </h2>
            <p className="text-xs sm:text-sm text-bakery-600">
              The newest items on MeethaCart
            </p>
          </div>

          {/* Clean View All Action */}
          <div className="flex items-center gap-2 self-start sm:self-auto shrink-0">
            <Link
              to="/items"
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-caramel hover:underline"
            >
              <span>View all</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>

        <div>
          {loading ? (
            /* Skeleton Loading State */
            <div className="flex gap-4 overflow-hidden">
              {[...Array(6)].map((_, i) => (
                <div
                  key={i}
                  className="card-item shrink-0 w-[70%] sm:w-[calc((100%-32px)/3)] lg:w-[calc((100%-48px)/4)] h-72 p-3 space-y-3"
                >
                  <div className="aspect-[4/3] w-full rounded-xl bg-bakery-200/70" />
                  <div className="h-4 bg-bakery-200/70 rounded w-3/4" />
                  <div className="h-3 bg-bakery-200/50 rounded w-1/2" />
                  <div className="h-5 bg-bakery-200/70 rounded w-1/3 mt-2" />
                </div>
              ))}
            </div>
          ) : (
            <div className="flex items-stretch gap-4 overflow-x-auto snap-x pb-2">
              {items.map((item) => (
                <ProductShowcaseCard
                  key={item._id}
                  item={item}
                />
              ))}
            </div>
          )}
        </div>

      </div>
    </section>
  );
};

export default ProductShowcaseSlider;
