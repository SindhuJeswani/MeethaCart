import React, { useEffect, useState } from 'react';
import api from '../../services/api';
import { labelClass } from './FormNotes';

/** Lets a seller tick the bakery categories the store offers. */
const CategoryPicker = ({ chosen, onChange, required = true }) => {
  const [categories, setCategories] = useState([]);
  const [loadError, setLoadError] = useState('');

  useEffect(() => {
    api
      .get('/categories')
      .then((res) => setCategories(res.data?.categories || []))
      .catch((err) => setLoadError(err.message));
  }, []);

  const toggle = (name) =>
    onChange(chosen.includes(name) ? chosen.filter((entry) => entry !== name) : [...chosen, name]);

  return (
    <fieldset>
      <legend className={labelClass}>
        Bakery categories {required && <span className="text-rose-500">*</span>}
      </legend>
      {loadError && <p className="text-xs text-rose-600">{loadError}</p>}
      <div className="flex flex-wrap gap-2">
        {categories.map(({ _id, name }) => (
          <label
            key={_id}
            className={`px-3 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer transition-colors focus-within:ring-2 focus-within:ring-caramel ${
              chosen.includes(name)
                ? 'bg-caramel text-white border-caramel'
                : 'bg-white text-bakery-700 border-bakery-200 hover:bg-bakery-100'
            }`}
          >
            <input
              type="checkbox"
              checked={chosen.includes(name)}
              onChange={() => toggle(name)}
              className="sr-only"
            />
            {name}
          </label>
        ))}
      </div>
    </fieldset>
  );
};

export default CategoryPicker;
