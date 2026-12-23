import React, { useState, useEffect } from 'react';
import api from '../../services/api';
import { useToast } from '../../context/ToastContext';
import { useSettings } from '../../context/SettingsContext';
import AdminSidebar from '../../components/admin/AdminSidebar';
import { Save } from 'lucide-react';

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
        toast.success('Settings saved.');
        refreshSettings();
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Server error. Changes were not saved.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="flex-1 flex flex-col md:flex-row">
      <AdminSidebar />

      <main className="admin-main">
        <div>
          <h1 className="page-title flex flex-wrap items-center gap-3">
            <span>System Settings</span>
          </h1>
          <p className="text-sm text-bakery-600 mt-1">
            Bidding time and wallet limit for the whole site
          </p>
        </div>

        <form
          onSubmit={handleSave}
          className="card-bakery p-5 sm:p-6 max-w-xl space-y-4"
        >
          {isLoading ? (
            <p className="text-xs text-bakery-500">Loading settings...</p>
          ) : (
            <>
              <div>
                <label className="block text-xs font-semibold text-bakery-700 mb-1">
                  Days open for bids on a custom request
                </label>
                <input
                  type="number"
                  min="1"
                  max="60"
                  value={defaultBiddingDays}
                  onChange={(e) => setDefaultBiddingDays(e.target.value)}
                  className="input-bakery"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-bakery-700 mb-1">
                  Most money a buyer can add to the wallet at one time (Rs.)
                </label>
                <input
                  type="number"
                  min="100"
                  max="1000000"
                  value={demoWalletMaxTopup}
                  onChange={(e) => setDemoWalletMaxTopup(e.target.value)}
                  className="input-bakery"
                  required
                />
              </div>

              <label className="flex items-center gap-2.5 text-sm text-chocolate cursor-pointer">
                <input
                  type="checkbox"
                  checked={allowGuestBrowsing}
                  onChange={(e) => setAllowGuestBrowsing(e.target.checked)}
                  className="rounded border-bakery-300"
                />
                <span>Let visitors browse items without signing in</span>
              </label>

              <button
                type="submit"
                disabled={isSaving}
                className="btn-primary"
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
