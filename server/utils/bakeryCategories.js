import { Category } from '../models/Category.js';
import { UserFacingError } from './allOrNothing.js';

/** Reads the bakery categories a seller picked (JSON array or form field) and checks they exist. */
export const readBakeryCategories = async (value) => {
  let names = value;
  if (typeof value === 'string') {
    try {
      names = JSON.parse(value);
    } catch {
      names = value.split(',');
    }
  }
  const chosen = [...new Set([names].flat().map((name) => String(name ?? '').trim()).filter(Boolean))];
  const known = await Category.countDocuments({ name: { $in: chosen } });
  if (known !== chosen.length) {
    throw new UserFacingError('Please choose bakery categories from the list');
  }
  return chosen;
};
