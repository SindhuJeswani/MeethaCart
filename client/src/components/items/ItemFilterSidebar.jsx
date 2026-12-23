import React from 'react';
import { Filter, RotateCcw } from 'lucide-react';

const ItemFilterSidebar = ({
  categories = [],
  selectedCategory,
  onSelectCategory,
  sellers = [],
  selectedSeller,
  onSelectSeller,
  minPrice,
  onChangeMinPrice,
  maxPrice,
  onChangeMaxPrice,
  showUnavailable,
  onToggleUnavailable,
  isEggless,
  onToggleEggless,
  onResetFilters
}) => {
  return (
    <aside className="w-full lg:w-60 space-y-5 shrink-0">
      <div className="card-bakery p-4 space-y-5">
        
        {/* Title & Reset */}
        <div className="flex items-center justify-between pb-3 border-b border-bakery-200">
          <div className="flex items-center gap-1.5">
            <Filter className="w-4 h-4 text-caramel" />
            <h3 className="font-semibold text-chocolate text-sm">
              Filters
            </h3>
          </div>
          <button
            type="button"
            onClick={onResetFilters}
            className="text-xs text-caramel hover:text-chocolate flex items-center gap-1 transition-colors"
          >
            <RotateCcw className="w-3 h-3" />
            <span>Reset</span>
          </button>
        </div>

        {/* Categories Section */}
        <div className="space-y-2">
          <label className="block text-xs font-semibold text-bakery-700">
            Category
          </label>
          <div className="space-y-1">
            <button
              type="button"
              onClick={() => onSelectCategory('all')}
              className={`w-full text-left px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors flex items-center justify-between ${
                selectedCategory === 'all'
                  ? 'bg-caramel/15 text-chocolate font-semibold'
                  : 'text-bakery-700 hover:bg-bakery-100'
              }`}
            >
              <span>All items</span>
              {selectedCategory === 'all' && (
                <span className="w-1.5 h-1.5 rounded-full bg-caramel"></span>
              )}
            </button>

            {categories.map((cat) => (
              <button
                key={cat._id}
                type="button"
                onClick={() => onSelectCategory(cat.slug || cat._id)}
                className={`w-full text-left px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors flex items-center justify-between ${
                  selectedCategory === cat.slug || selectedCategory === cat._id
                    ? 'bg-caramel/15 text-chocolate font-semibold'
                    : 'text-bakery-700 hover:bg-bakery-100'
                }`}
              >
                <span>{cat.name || cat.slug}</span>
                {(selectedCategory === cat.slug || selectedCategory === cat._id) && (
                  <span className="w-1.5 h-1.5 rounded-full bg-caramel"></span>
                )}
              </button>
            ))}
          </div>
        </div>

        {/* Seller */}
        <div className="space-y-2 pt-3 border-t border-bakery-200">
          <label className="block text-xs font-semibold text-bakery-700">
            <span className="block mb-2">Seller</span>
            <select
              value={selectedSeller}
              onChange={(e) => onSelectSeller(e.target.value)}
              className="input-bakery text-xs py-2 font-medium"
            >
              <option value="all">All sellers</option>
              {sellers.map(({ _id, bakeryName, name }) => (
                <option key={_id} value={_id}>
                  {bakeryName || name}
                </option>
              ))}
            </select>
          </label>
        </div>

        {/* Price Range */}
        <div className="space-y-2.5 pt-3 border-t border-bakery-200">
          <label className="flex items-center justify-between gap-3 text-xs font-semibold text-bakery-700">
            <span className="whitespace-nowrap">Min price (Rs.)</span>
            <input
              type="number"
              min="0"
              step="100"
              value={minPrice}
              onChange={(e) => onChangeMinPrice(e.target.value)}
              placeholder="0"
              className="input-bakery text-xs py-1.5 px-2 w-24 text-right"
            />
          </label>
          <div className="flex items-center justify-between">
            <label className="text-xs font-semibold text-bakery-700">
              Max price
            </label>
            <span className="text-xs font-bold text-chocolate bg-bakery-100 px-2 py-0.5 rounded">
              Rs. {Number(maxPrice).toLocaleString()}
            </span>
          </div>

          <input
            type="range"
            min="300"
            max="6000"
            step="100"
            value={maxPrice}
            aria-label="Max price"
            onChange={(e) => onChangeMaxPrice(e.target.value)}
            className="w-full accent-caramel cursor-pointer"
          />

          <div className="flex justify-between text-[11px] text-bakery-500">
            <span>Rs. 300</span>
            <span>Rs. 6,000+</span>
          </div>
        </div>

        {/* Availability */}
        <div className="pt-3 border-t border-bakery-200">
          <span className="text-xs font-semibold text-bakery-700 block mb-2">Availability</span>
          <label className="flex items-center gap-2 p-2 rounded-md hover:bg-bakery-100 transition-colors cursor-pointer border border-bakery-200">
            <input
              type="checkbox"
              checked={showUnavailable}
              onChange={(e) => onToggleUnavailable(e.target.checked)}
              className="w-4 h-4 rounded text-caramel focus:ring-caramel border-bakery-300"
            />
            <span className="text-xs font-medium text-bakery-800">Include unavailable items</span>
          </label>
        </div>

        {/* Dietary Filter (Eggless) */}
        <div className="pt-3 border-t border-bakery-200">
          <label className="text-xs font-semibold text-bakery-700 block mb-2">
            Dietary preference
          </label>
          <label className="flex items-center gap-2 p-2 rounded-md hover:bg-bakery-100 transition-colors cursor-pointer border border-bakery-200">
            <input
              type="checkbox"
              checked={isEggless}
              onChange={(e) => onToggleEggless(e.target.checked)}
              className="w-4 h-4 rounded text-caramel focus:ring-caramel border-bakery-300"
            />
            <span className="text-xs font-medium text-bakery-800">
              Eggless only
            </span>
          </label>
        </div>

      </div>
    </aside>
  );
};

export default ItemFilterSidebar;
