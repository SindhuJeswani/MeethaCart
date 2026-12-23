import { SystemSettings } from '../models/SystemSettings.js';

/** The admin's system settings; the defaults are stored the first time they are needed. */
export const getSettings = () =>
  SystemSettings.findOneAndUpdate(
    { key: 'global' },
    { $setOnInsert: { key: 'global' } },
    { new: true, upsert: true, setDefaultsOnInsert: true }
  );
