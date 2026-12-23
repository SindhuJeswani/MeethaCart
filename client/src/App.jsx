import React, { useState } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';

// Context Providers
import { AuthProvider, useAuth } from './context/AuthContext';
import { ToastProvider } from './context/ToastContext';
import { CartProvider } from './context/CartContext';
import { SettingsProvider } from './context/SettingsContext';
import { FEATURES } from './config/features';

// Clean up any legacy language and theme preferences from localStorage
if (typeof window !== 'undefined' && window.localStorage) {
  try {
    localStorage.removeItem('meethacart_lang');
    localStorage.removeItem('meethacart_lang_selected');
    localStorage.removeItem('meethacart-theme');
  } catch (e) {
    // ignore
  }
}

// Common Components
import Navbar from './components/common/Navbar';
import Footer from './components/common/Footer';
import ProtectedRoute from './components/guards/ProtectedRoute';
import BrowseGate from './components/guards/BrowseGate';
import SplashScreen from './components/common/SplashScreen';
import TopProgressBar from './components/common/TopProgressBar';

// Public Pages (Milestone 3)
import Welcome from './pages/Welcome';
import Home from './pages/Home';
import Login from './pages/auth/Login';
import Register from './pages/auth/Register';
import VerifyOtp from './pages/auth/VerifyOtp';
import CompleteProfile from './pages/auth/CompleteProfile';
import ForgotPassword from './pages/auth/ForgotPassword';
import ResetPassword from './pages/auth/ResetPassword';
import BrowseItems from './pages/buyer/BrowseItems';
import ItemDetails from './pages/buyer/ItemDetails';
import SellerPublicProfile from './pages/buyer/SellerPublicProfile';
import LegalPage from './pages/LegalPage';

// Protected Buyer Pages (Milestone 3)
import BuyerDashboard from './pages/buyer/BuyerDashboard';

// Protected Seller Pages (Milestone 3)
import SellerDashboard from './pages/seller/SellerDashboard';
import SellerItems from './pages/seller/SellerItems';
import AddEditItem from './pages/seller/AddEditItem';

// Protected Admin Pages (Milestone 3)
import AdminDashboard from './pages/admin/AdminDashboard';
import SellerApprovals from './pages/admin/SellerApprovals';
import SellerDetail from './pages/admin/SellerDetail';
import CategoryManager from './pages/admin/CategoryManager';
import UserList from './pages/admin/UserList';
import ItemReviews from './pages/admin/ItemReviews';
import OrdersPlaceholder from './pages/admin/OrdersPlaceholder';
import AdminModeration from './pages/admin/AdminModeration';
import AdminSettings from './pages/admin/AdminSettings';

// 404 Not Found Page
import NotFound from './pages/NotFound';

// Future Pages (Loaded conditionally behind FEATURES flags)
import CartPage from './pages/buyer/CartPage';
import CheckoutPage from './pages/buyer/CheckoutPage';
import OrderConfirmationPage from './pages/buyer/OrderConfirmationPage';
import OrderTrackingPage from './pages/buyer/OrderTrackingPage';
import SellerOrders from './pages/seller/SellerOrders';
import WalletPage from './pages/buyer/WalletPage';
import NotificationsPage from './pages/buyer/NotificationsPage';
import CustomRequestsPage from './pages/buyer/CustomRequestsPage';
import SellerCustomRequests from './pages/seller/SellerCustomRequests';

// Visitor Entry point: handles first-time vs returning guest vs logged-in user
const IndexRoute = () => {
  const { user, token } = useAuth();

  if (token && user) {
    if (user.role === 'admin') return <Navigate to="/admin/dashboard" replace />;
    if (user.role === 'seller') return <Navigate to="/seller/dashboard" replace />;
    return <Home />;
  }

  const hasVisited = localStorage.getItem('meethacart_guest_visited');
  if (hasVisited) {
    return <Home />;
  }

  return <Navigate to="/welcome" replace />;
};

function AppContent() {
  const location = useLocation();
  const [showSplash, setShowSplash] = useState(() => {
    if (typeof window === 'undefined') return false;
    const prefersReduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const alreadySeen = sessionStorage.getItem('meethacart_splash_seen');
    return !prefersReduced && !alreadySeen;
  });

  const isWelcomePage = location.pathname === '/welcome';

  return (
    <>
      <TopProgressBar />
      {showSplash && <SplashScreen onFinish={() => setShowSplash(false)} />}
      <div className="min-h-screen w-full flex flex-col font-sans overflow-x-hidden selection:bg-amber-200 selection:text-amber-900" style={{ backgroundColor: 'var(--color-bg)' }}>
        {!isWelcomePage && <Navbar />}
        <main className="flex-1 flex flex-col overflow-x-hidden">
          <AnimatePresence mode="wait">
            <motion.div
              key={location.pathname}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
              className="flex-1 flex flex-col"
            >
              <Routes location={location}>
                {/* ── Public Milestone 3 Routes ── */}
                <Route path="/" element={<IndexRoute />} />
                <Route path="/welcome" element={<Welcome />} />
                <Route path="/login" element={<Login />} />
                <Route path="/register" element={<Register />} />
                <Route path="/verify-otp" element={<VerifyOtp />} />
                <Route path="/complete-profile" element={<CompleteProfile />} />
                <Route path="/forgot-password" element={<ForgotPassword />} />
                <Route path="/reset-password" element={<ResetPassword />} />
                <Route path="/terms" element={<LegalPage type="terms" />} />
                <Route path="/privacy" element={<LegalPage type="privacy" />} />
                <Route path="/seller/:id" element={<BrowseGate><SellerPublicProfile /></BrowseGate>} />
                <Route path="/items" element={<BrowseGate><BrowseItems /></BrowseGate>} />
                <Route path="/items/:id" element={<BrowseGate><ItemDetails /></BrowseGate>} />

                {/* ── M4/M5 routes are enabled; later milestone routes remain feature-gated ── */}
                <Route
                  path="/cart"
                  element={
                    FEATURES.CART_AND_CHECKOUT ? (
                      <ProtectedRoute allowedRoles={['buyer']}>
                        <CartPage />
                      </ProtectedRoute>
                    ) : <NotFound />
                  }
                />
                <Route
                  path="/checkout"
                  element={
                    FEATURES.CART_AND_CHECKOUT ? (
                      <ProtectedRoute allowedRoles={['buyer']}>
                        <CheckoutPage />
                      </ProtectedRoute>
                    ) : <NotFound />
                  }
                />
                <Route
                  path="/orders/confirmation"
                  element={
                    FEATURES.CART_AND_CHECKOUT ? (
                      <ProtectedRoute allowedRoles={['buyer']}>
                        <OrderConfirmationPage />
                      </ProtectedRoute>
                    ) : <NotFound />
                  }
                />
                <Route
                  path="/orders/:id"
                  element={
                    FEATURES.ORDERS_AND_TRACKING ? (
                      <ProtectedRoute allowedRoles={['buyer']}>
                        <OrderTrackingPage />
                      </ProtectedRoute>
                    ) : <NotFound />
                  }
                />
                <Route
                  path="/seller/orders"
                  element={
                    FEATURES.ORDERS_AND_TRACKING ? (
                      <ProtectedRoute allowedRoles={['seller', 'admin']}>
                        <SellerOrders />
                      </ProtectedRoute>
                    ) : <NotFound />
                  }
                />
                <Route
                  path="/wallet"
                  element={
                    FEATURES.WALLET_AND_PAYMENTS ? (
                      <ProtectedRoute allowedRoles={['buyer', 'seller']}>
                        <WalletPage />
                      </ProtectedRoute>
                    ) : <NotFound />
                  }
                />
                <Route
                  path="/notifications"
                  element={
                    FEATURES.NOTIFICATIONS ? (
                      <ProtectedRoute allowedRoles={['buyer', 'seller', 'admin']}>
                        <NotificationsPage />
                      </ProtectedRoute>
                    ) : <NotFound />
                  }
                />
                <Route
                  path="/custom-requests"
                  element={
                    FEATURES.CUSTOM_REQUESTS_BIDDING ? (
                      <ProtectedRoute allowedRoles={['buyer']}>
                        <CustomRequestsPage />
                      </ProtectedRoute>
                    ) : <NotFound />
                  }
                />
                <Route
                  path="/seller/custom-requests"
                  element={
                    FEATURES.CUSTOM_REQUESTS_BIDDING ? (
                      <ProtectedRoute allowedRoles={['seller', 'admin']}>
                        <SellerCustomRequests />
                      </ProtectedRoute>
                    ) : <NotFound />
                  }
                />

                {/* ── Protected Buyer Routes (Milestone 3) ── */}
                <Route
                  path="/buyer/dashboard"
                  element={
                    <ProtectedRoute allowedRoles={['buyer']}>
                      <BuyerDashboard />
                    </ProtectedRoute>
                  }
                />

                {/* ── Protected Seller Routes (Milestone 3) ── */}
                <Route
                  path="/seller/dashboard"
                  element={
                    <ProtectedRoute allowedRoles={['seller', 'admin']}>
                      <SellerDashboard />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/seller/items"
                  element={
                    <ProtectedRoute allowedRoles={['seller', 'admin']}>
                      <SellerItems />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/seller/items/new"
                  element={
                    <ProtectedRoute allowedRoles={['seller', 'admin']}>
                      <AddEditItem />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/seller/items/:id/edit"
                  element={
                    <ProtectedRoute allowedRoles={['seller', 'admin']}>
                      <AddEditItem />
                    </ProtectedRoute>
                  }
                />

                {/* ── Protected Admin Routes (Milestone 3) ── */}
                <Route path="/admin" element={<Navigate to="/admin/dashboard" replace />} />
                <Route
                  path="/admin/dashboard"
                  element={
                    <ProtectedRoute allowedRoles={['admin']}>
                      <AdminDashboard />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/admin/sellers"
                  element={
                    <ProtectedRoute allowedRoles={['admin']}>
                      <SellerApprovals />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/admin/sellers/:id"
                  element={
                    <ProtectedRoute allowedRoles={['admin']}>
                      <SellerDetail />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/admin/categories"
                  element={
                    <ProtectedRoute allowedRoles={['admin']}>
                      <CategoryManager />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/admin/users"
                  element={
                    <ProtectedRoute allowedRoles={['admin']}>
                      <UserList />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/admin/item-reviews"
                  element={
                    <ProtectedRoute allowedRoles={['admin']}>
                      <ItemReviews />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/admin/orders"
                  element={
                    <ProtectedRoute allowedRoles={['admin']}>
                      <OrdersPlaceholder />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/admin/moderation"
                  element={
                    <ProtectedRoute allowedRoles={['admin']}>
                      <AdminModeration />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/admin/settings"
                  element={
                    <ProtectedRoute allowedRoles={['admin']}>
                      <AdminSettings />
                    </ProtectedRoute>
                  }
                />

                {/* ── 404 Catch-All ── */}
                <Route path="*" element={<NotFound />} />
              </Routes>
            </motion.div>
          </AnimatePresence>
        </main>
        {!isWelcomePage && <Footer />}
      </div>
    </>
  );
}

function App() {
  return (
    <AuthProvider>
      <SettingsProvider>
        <CartProvider>
          <ToastProvider>
            <Router>
              <AppContent />
            </Router>
          </ToastProvider>
        </CartProvider>
      </SettingsProvider>
    </AuthProvider>
  );
}

export default App;
