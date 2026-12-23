import React, { useState, useEffect } from 'react';
import api from '../../services/api';
import { useToast } from '../../context/ToastContext';
import { useSettings } from '../../context/SettingsContext';
import AdminSidebar from '../../components/admin/AdminSidebar';
import { Settings, Save } from 'lucide-react';

const AdminSettings = () => {
  const toast = useToast();
  const { refreshSettings } = useSettings();
  const [defaultBiddingDays, setDefaultBiddingDays] = useState(7);
  const [demoWalletMaxTopup, setDemoWalletMaxTopup] = useState(100000);
  const [allowGuestBrowsing, setAllowGuestBrowsing] = useState(true);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    api
      .get('/admin/settings')
      .then((res) => {
        if (res.data?.success && res.data.settings) {
          setDefaultBiddingDays(res.data.settings.defaultBiddingDays ?? 7);
          setDemoWalletMaxTopup(res.data.settings.demoWalletMaxTopup ?? 100000);
          setAllowGuestBrowsing(res.data.settings.allowGuestBrowsing ?? true);
        }
      })
      .catch(() => toast.error('Unable to load system settings.'))
      .finally(() => setIsLoading(false));
  }, [toast]);

  const handleSave = async (e) => {
    e.preventDefault();
    try {
      setIsSaving(true);
      const res = await api.put('/admin/settings', {
        defaultBiddingDays: Number(defaultBiddingDays),
        demoWalletMaxTopup: Number(demoWalletMaxTopup),
        allowGuestBrowsing
      });
      if (res.data?.success) {
        toast.success('System settings saved.');
        refreshSettings();
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Server error. Changes were not saved.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="flex flex-col md:flex-row min-h-[calc(100vh-80px)]">
      <AdminSidebar />

      <main className="flex-1 p-6 sm:p-8 space-y-6 bg-bakery-50/50 overflow-y-auto">
        <div>
          <h1 className="text-2xl sm:text-3xl font-serif font-bold text-chocolate flex items-center gap-2.5">
            <Settings className="w-7 h-7 text-amber-600" />
            <span>System Settings</span>
          </h1>
          <p className="text-xs sm:text-sm text-bakery-600 mt-1">
            Configure platform defaults for custom request bidding and demo wallet limits.
          </p>
        </div>

        <form
          onSubmit={handleSave}
          className="bg-white rounded-2xl border border-bakery-200 p-6 max-w-xl shadow-warm space-y-4"
        >
          {isLoading ? (
            <p className="text-xs text-bakery-500">Loading settings...</p>
          ) : (
            <>
              <div>
                <label className="block text-xs font-semibold text-bakery-700 mb-1">
                  Default Custom Request Bidding Period (Days)
                </label>
                <input
                  type="number"
                  min="1"
                  max="60"
                  value={defaultBiddingDays}
                  onChange={(e) => setDefaultBiddingDays(e.target.value)}
                  className="input-bakery text-xs"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-bakery-700 mb-1">
                  Demo Wallet Max Single Top-up (PKR)
                </label>
                <input
                  type="number"
                  min="100"
                  max="1000000"
                  value={demoWalletMaxTopup}
                  onChange={(e) => setDemoWalletMaxTopup(e.target.value)}
                  className="input-bakery text-xs"
                  required
                />
              </div>

              <label className="flex items-center gap-2.5 text-xs font-medium text-chocolate cursor-pointer">
                <input
                  type="checkbox"
                  checked={allowGuestBrowsing}
                  onChange={(e) => setAllowGuestBrowsing(e.target.checked)}
                  className="rounded border-bakery-300"
                />
                <span>Allow guest browsing of public bakery items</span>
              </label>

              <button
                type="submit"
                disabled={isSaving}
                className="btn-primary text-xs py-2.5 px-5 font-bold inline-flex items-center gap-1.5"
              >
                <Save className="w-4 h-4" />
                <span>{isSaving ? 'Saving...' : 'Save Settings'}</span>
              </button>
            </>
          )}
        </form>
      </main>
    </div>
  );
};

export default AdminSettings;
