import { getSettings } from '../services/settingsService.js';

/**
 * @desc    Settings the web app needs before or without signing in
 * @route   GET /api/settings/public
 * @access  Public
 */
export const getPublicSettings = async (req, res) => {
  try {
    const { defaultBiddingDays, demoWalletMaxTopup, allowGuestBrowsing } = await getSettings();
    return res.status(200).json({
      success: true,
      settings: { defaultBiddingDays, demoWalletMaxTopup, allowGuestBrowsing }
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Unable to load settings.' });
  }
};
