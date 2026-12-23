import React, { useState, useEffect, useCallback } from 'react';
import { motion } from 'framer-motion';
import api from '../../services/api';
import AdminSidebar from '../../components/admin/AdminSidebar';
import { ShoppingBag, RefreshCw, Search, Calendar } from 'lucide-react';
import { fadeUp, TIMING, EASING } from '../../animations/motion';

const STATUS_OPTIONS = ['all', 'Placed', 'Accepted', 'Preparing', 'Ready', 'Completed', 'Rejected'];

const OrdersPlaceholder = () => {
  const [orders, setOrders] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('all');
  const [dateFilter, setDateFilter] = useState('');
  const [searchQuery, setSearchQuery] = useState('');

  const fetchOrders = useCallback(async () => {
    try {
      setIsLoading(true);
      const params = new URLSearchParams();
      if (statusFilter !== 'all') params.set('status', statusFilter);
      if (dateFilter) params.set('date', dateFilter);

      const res = await api.get(`/admin/orders?${params.toString()}`);
      if (res.data?.success) {
        setOrders(res.data.orders || []);
      }
    } catch (err) {
      console.warn('Orders fetch:', err.message);
    } finally {
      setIsLoading(false);
    }
  }, [statusFilter, dateFilter]);

  useEffect(() => {
    fetchOrders();
  }, [fetchOrders]);

  const filteredOrders = orders.filter((o) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      (o.orderNumber || '').toLowerCase().includes(q) ||
      (o.buyer?.name || '').toLowerCase().includes(q) ||
      (o.seller?.bakeryName || o.seller?.name || '').toLowerCase().includes(q)
    );
  });

  return (
    <div className="flex flex-col md:flex-row min-h-[calc(100vh-80px)]">
      <AdminSidebar />

      <main className="flex-1 p-6 sm:p-8 space-y-6 bg-bakery-50/50 overflow-y-auto">
        <motion.div
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: TIMING.normal, ease: EASING.out }}
          className="flex flex-col sm:flex-row sm:items-center justify-between gap-4"
        >
          <div>
            <h1 className="text-2xl sm:text-3xl font-serif font-bold text-chocolate flex items-center gap-2.5">
              <ShoppingBag className="w-7 h-7 text-amber-600" />
              <span>Platform Orders</span>
            </h1>
            <p className="text-xs sm:text-sm text-bakery-600 mt-1">
              Monitor all marketplace orders across buyers and home bakers.
            </p>
          </div>

          <button
            type="button"
            onClick={fetchOrders}
            disabled={isLoading}
            className="btn-secondary text-xs py-2 px-3.5 inline-flex items-center gap-1.5 self-start sm:self-auto"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </motion.div>

        {/* Filters */}
        <div className="bg-white rounded-2xl border border-bakery-200 p-4 shadow-xs flex flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="w-4 h-4 text-bakery-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by order #, buyer, or bakery..."
              className="input-bakery pl-9 text-xs"
            />
          </div>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="input-bakery w-auto text-xs"
          >
            {STATUS_OPTIONS.map((st) => (
              <option key={st} value={st}>
                {st === 'all' ? 'All Statuses' : st}
              </option>
            ))}
          </select>

          <div className="flex items-center gap-1.5">
            <Calendar className="w-4 h-4 text-bakery-400" />
            <input
              type="date"
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
              className="input-bakery w-auto text-xs"
            />
            {dateFilter && (
              <button
                type="button"
                onClick={() => setDateFilter('')}
                className="text-xs text-caramel font-semibold hover:underline"
              >
                Clear
              </button>
            )}
          </div>
        </div>

        {/* Orders Table */}
        <motion.div
          variants={fadeUp}
          initial="hidden"
          animate="visible"
          className="bg-white rounded-2xl border border-bakery-200 shadow-warm overflow-hidden"
        >
          {isLoading ? (
            <div className="py-14 text-center text-xs text-bakery-500">Loading orders...</div>
          ) : filteredOrders.length === 0 ? (
            <div className="py-14 text-center text-xs text-bakery-500">
              No orders match the selected filters.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-bakery-50 border-b border-bakery-200 text-bakery-600 uppercase text-[10px]">
                  <tr>
                    <th className="px-4 py-3">Order #</th>
                    <th className="px-4 py-3">Buyer</th>
                    <th className="px-4 py-3">Bakery</th>
                    <th className="px-4 py-3">Total</th>
                    <th className="px-4 py-3">Payment</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-bakery-100">
                  {filteredOrders.map((order) => (
                    <tr key={order._id} className="hover:bg-bakery-50/50">
                      <td className="px-4 py-3 font-bold text-chocolate">#{order.orderNumber}</td>
                      <td className="px-4 py-3 text-bakery-700">{order.buyer?.name || 'Buyer'}</td>
                      <td className="px-4 py-3 text-bakery-700">
                        {order.seller?.bakeryName || order.seller?.name || 'Baker'}
                      </td>
                      <td className="px-4 py-3 font-bold text-caramel">
                        Rs. {order.totalAmount?.toLocaleString()}
                      </td>
                      <td className="px-4 py-3">
                        <span className="font-semibold text-chocolate">{order.paymentMethod || 'COD'}</span>
                        <span className="text-bakery-500 ml-1">({order.paymentStatus})</span>
                      </td>
                      <td className="px-4 py-3">
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-chocolate">
                          {order.status}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-bakery-500">
                        {new Date(order.createdAt).toLocaleDateString('en-PK', { dateStyle: 'medium' })}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </motion.div>
      </main>
    </div>
  );
};

export default OrdersPlaceholder;
