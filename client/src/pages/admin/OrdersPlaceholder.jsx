import React, { useState, useEffect, useCallback } from 'react';
import { motion } from 'framer-motion';
import api from '../../services/api';
import { shortDate } from '../../utils/dates';
import { paidWith } from '../../config/orderConstants';
import AdminSidebar from '../../components/admin/AdminSidebar';
import { RefreshCw, Search } from 'lucide-react';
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
    <div className="flex-1 flex flex-col md:flex-row">
      <AdminSidebar />

      <main className="admin-main">
        <motion.div
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: TIMING.normal, ease: EASING.out }}
          className="page-head"
        >
          <div>
            <h1 className="page-title flex flex-wrap items-center gap-3">
              <span>Orders</span>
            </h1>
            <p className="text-sm text-bakery-600 mt-1">
              Every order placed on MeethaCart
            </p>
          </div>

          <button
            type="button"
            onClick={fetchOrders}
            disabled={isLoading}
            className="btn-secondary self-start sm:self-auto"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </motion.div>

        {/* Filters */}
        <div className="card-bakery p-4 grid grid-cols-1 sm:grid-cols-[minmax(0,1fr)_180px] lg:grid-cols-[minmax(0,1fr)_180px_220px] gap-3 items-center">
          <div className="relative sm:col-span-2 lg:col-span-1">
            <Search className="w-4 h-4 text-bakery-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by order number, buyer or bakery"
              className="input-bakery !pl-9"
            />
          </div>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="input-bakery"
          >
            {STATUS_OPTIONS.map((st) => (
              <option key={st} value={st}>
                {st === 'all' ? 'All Statuses' : st}
              </option>
            ))}
          </select>

          <div className="flex items-center gap-2">
            <input
              type="date"
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
              className="input-bakery"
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
          className="card-bakery overflow-hidden"
        >
          {isLoading ? (
            <div className="py-14 text-center text-xs text-bakery-500">Loading orders...</div>
          ) : filteredOrders.length === 0 ? (
            <div className="py-14 text-center text-xs text-bakery-500">
              No orders match these filters.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="table-stack w-full text-left text-sm">
                <thead className="border-b border-bakery-200 text-bakery-600 text-xs">
                  <tr>
                    <th className="px-4 py-3">Order</th>
                    <th className="px-4 py-3">Buyer</th>
                    <th className="px-4 py-3">Bakery</th>
                    <th className="px-4 py-3">Total</th>
                    <th className="px-4 py-3">Payment</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-bakery-200">
                  {filteredOrders.map((order) => (
                    <tr key={order._id} className="hover:bg-bakery-50/50">
                      <td className="px-4 py-3 font-semibold text-chocolate whitespace-nowrap">#{order.orderNumber}</td>
                      <td className="px-4 py-3 text-bakery-700">{order.buyer?.name || 'Buyer'}</td>
                      <td className="px-4 py-3 text-bakery-700">
                        {order.seller?.bakeryName || order.seller?.name || 'Baker'}
                      </td>
                      <td className="px-4 py-3 font-semibold text-chocolate whitespace-nowrap">
                        Rs. {order.totalAmount?.toLocaleString()}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span className="text-chocolate">{paidWith(order)}</span>
                        <span className="text-bakery-500 ml-1">({order.paymentStatus})</span>
                      </td>
                      <td className="px-4 py-3">
                        <span className="px-2 py-0.5 rounded-md text-xs font-semibold bg-[#EEF0F6] text-chocolate">
                          {order.status}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-bakery-600 whitespace-nowrap">
                        {shortDate(order.createdAt)}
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
