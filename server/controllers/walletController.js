import { getOrCreateWallet, creditWallet } from '../services/walletService.js';
import { getSettings } from '../services/settingsService.js';

const ALLOWED_TOPUP_METHODS = ['Demo Card', 'EasyPaisa (Demo)', 'JazzCash (Demo)', 'Bank Transfer (Demo)'];

/**
 * @desc    Get current user's demo wallet balance & transaction history
 * @route   GET /api/wallet
 * @access  Protected (Buyer, Seller)
 */
export const getMyWallet = async (req, res) => {
  try {
    const wallet = await getOrCreateWallet(req.user._id);

    const transactions = [...(wallet.transactions || [])].sort(
      (a, b) => new Date(b.createdAt) - new Date(a.createdAt)
    );

    return res.status(200).json({
      success: true,
      wallet: {
        balance: wallet.balance,
        transactions,
        isDemo: true
      }
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: 'Unable to load wallet. Please try again later.'
    });
  }
};

/**
 * @desc    Add demo funds to buyer's wallet
 * @route   POST /api/wallet/topup
 * @access  Protected (Buyer)
 */
export const addDemoFunds = async (req, res) => {
  try {
    const { amount, method } = req.body;
    const numericAmount = Number(amount);
    const { demoWalletMaxTopup } = await getSettings();

    if (!Number.isFinite(numericAmount) || numericAmount <= 0 || numericAmount > demoWalletMaxTopup) {
      return res.status(400).json({
        success: false,
        message:
          numericAmount > demoWalletMaxTopup
            ? `Maximum single demo top-up is Rs. ${demoWalletMaxTopup.toLocaleString()}`
            : 'Please enter a valid amount'
      });
    }

    const roundedAmount = Math.round(numericAmount);
    const selectedMethod = ALLOWED_TOPUP_METHODS.includes(method) ? method : 'Demo Top-up';

    const { wallet, transaction } = await creditWallet({
      userId: req.user._id,
      amount: roundedAmount,
      type: 'credit',
      description: `Added demo funds via ${selectedMethod}`,
      method: selectedMethod
    });

    const transactions = [...(wallet.transactions || [])].sort(
      (a, b) => new Date(b.createdAt) - new Date(a.createdAt)
    );

    return res.status(200).json({
      success: true,
      message: `Rs. ${roundedAmount.toLocaleString()} added to your demo wallet.`,
      transaction,
      wallet: {
        balance: wallet.balance,
        transactions,
        isDemo: true
      }
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: 'Transaction failed. Please try again later.'
    });
  }
};
