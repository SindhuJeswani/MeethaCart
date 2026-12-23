import express from 'express';
import mongoose from 'mongoose';
import jwt from 'jsonwebtoken';
import { MongoMemoryServer } from 'mongodb-memory-server';

import { User } from '../models/User.js';
import { Order } from '../models/Order.js';
import { Notification } from '../models/Notification.js';

import followRoutes from '../routes/followRoutes.js';
import notificationRoutes from '../routes/notificationRoutes.js';
import customRequestRoutes from '../routes/customRequestRoutes.js';
import walletRoutes from '../routes/walletRoutes.js';
import adminRoutes from '../routes/adminRoutes.js';

const signToken = (user) =>
  jwt.sign(
    { id: user._id, role: user.role },
    process.env.JWT_SECRET,
    { expiresIn: '1h' }
  );

let passed = 0;
let failed = 0;

const assert = (name, cond, detail = '') => {
  if (cond) {
    passed += 1;
    console.log(`  [PASS] ${name}`);
  } else {
    failed += 1;
    console.error(`  [FAIL] ${name}${detail ? ` -> ${detail}` : ''}`);
  }
};

process.env.JWT_SECRET ||= 'only-for-this-test';
async function run() {
  const mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());

  const app = express();
  app.use(express.json());
  app.use('/api/follows', followRoutes);
  app.use('/api/notifications', notificationRoutes);
  app.use('/api/custom-requests', customRequestRoutes);
  app.use('/api/wallet', walletRoutes);
  app.use('/api/admin', adminRoutes);

  const server = app.listen(0);
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}/api`;

  const reqJson = async (path, method = 'GET', token = null, body = null) => {
    const headers = { 'Content-Type': 'application/json' };
    if (token) headers.Authorization = `Bearer ${token}`;
    const res = await fetch(`${baseUrl}${path}`, {
      method,
      headers,
      body: body ? JSON.stringify(body) : undefined
    });
    const data = await res.json();
    return { status: res.status, data };
  };

  try {
    const admin = await User.create({
      name: 'Admin',
      email: 'admin.fyp1@test.pk',
      password: 'Password123!',
      role: 'admin',
      isVerified: true
    });

    const seller1 = await User.create({
      name: 'Baker One',
      email: 'baker1.fyp1@test.pk',
      password: 'Password123!',
      role: 'seller',
      bakeryName: 'Bakery One',
      isVerified: true,
      sellerStatus: 'approved'
    });

    const seller2 = await User.create({
      name: 'Baker Two',
      email: 'baker2.fyp1@test.pk',
      password: 'Password123!',
      role: 'seller',
      bakeryName: 'Bakery Two',
      isVerified: true,
      sellerStatus: 'approved'
    });

    const buyer = await User.create({
      name: 'Buyer One',
      email: 'buyer.fyp1@test.pk',
      password: 'Password123!',
      role: 'buyer',
      isVerified: true
    });

    const adminToken = signToken(admin);
    const seller1Token = signToken(seller1);
    const seller2Token = signToken(seller2);
    const buyerToken = signToken(buyer);

    // --- M7: Follow & Unfollow ---
    const f1 = await reqJson(`/follows/${seller1._id}`, 'POST', buyerToken);
    assert('Buyer follows seller1', f1.status === 201 && f1.data.isFollowing === true && f1.data.followerCount === 1);

    const fDup = await reqJson(`/follows/${seller1._id}`, 'POST', buyerToken);
    assert('Duplicate follow rejected (400)', fDup.status === 400);

    const fList = await reqJson('/follows/my-following', 'GET', buyerToken);
    assert('Followed sellers list returns seller1', fList.status === 200 && fList.data.sellers.length === 1);

    const uf = await reqJson(`/follows/${seller1._id}`, 'DELETE', buyerToken);
    assert('Buyer unfollows seller1', uf.status === 200 && uf.data.isFollowing === false && uf.data.followerCount === 0);

    // --- M8: Custom Requests & Bidding ---
    const pastDate = new Date(Date.now() - 86400000).toISOString();
    const futureDeadline = new Date(Date.now() + 2 * 86400000).toISOString();
    const futureRequired = new Date(Date.now() + 5 * 86400000).toISOString();

    const badReq = await reqJson('/custom-requests', 'POST', buyerToken, {
      title: 'Past Cake',
      description: 'Test',
      occasion: 'Birthday',
      size: '2 lbs',
      flavor: 'Chocolate',
      budget: 3000,
      requiredDate: pastDate,
      biddingDeadline: futureDeadline
    });
    assert('Past requiredDate rejected (400)', badReq.status === 400);

    const goodReq = await reqJson('/custom-requests', 'POST', buyerToken, {
      title: '2-Tier Wedding Cake',
      description: 'White floral buttercream cake',
      occasion: 'Wedding',
      size: '4 lbs / 25 servings',
      flavor: 'Vanilla Bean',
      budget: 8000,
      requiredDate: futureRequired,
      biddingDeadline: futureDeadline
    });
    assert('Valid custom request created (201) with Open status', goodReq.status === 201 && goodReq.data.request.status === 'Open');
    const reqId = goodReq.data.request._id;

    // Sellers see open request
    const openList = await reqJson('/custom-requests/open', 'GET', seller1Token);
    assert('Approved seller sees open custom request', openList.status === 200 && openList.data.requests.length === 1);

    // Seller 1 bids
    const bid1 = await reqJson(`/custom-requests/${reqId}/bids`, 'POST', seller1Token, {
      price: 7500,
      deliveryTime: '3 days',
      note: 'Fresh cream & sugar flowers included'
    });
    assert('Seller 1 submits bid (201)', bid1.status === 201);

    // Duplicate active bid by Seller 1 rejected
    const dupBid = await reqJson(`/custom-requests/${reqId}/bids`, 'POST', seller1Token, {
      price: 7000,
      deliveryTime: '3 days',
      note: 'Second bid'
    });
    assert('Duplicate active bid by same seller rejected (400)', dupBid.status === 400);

    // Seller 2 bids
    const bid2 = await reqJson(`/custom-requests/${reqId}/bids`, 'POST', seller2Token, {
      price: 7200,
      deliveryTime: '2 days',
      note: 'Free delivery included'
    });
    assert('Seller 2 submits bid (201)', bid2.status === 201);

    // Buyer top-up wallet and accept bid2 via Wallet
    await reqJson('/wallet/topup', 'POST', buyerToken, { amount: 10000, method: 'Demo Card' });

    const acceptRes = await reqJson(
      `/custom-requests/${reqId}/bids/${bid2.data.bid._id}/accept`,
      'POST',
      buyerToken,
      {
        deliveryAddress: 'Clifton Block 5, Karachi',
        contactNumber: '03001234567',
        paymentMethod: 'Wallet'
      }
    );
    assert(
      'Accepting bid converts to 1 Order (Wallet) and closes request',
      acceptRes.status === 201 &&
        acceptRes.data.order.totalAmount === 7200 &&
        acceptRes.data.order.paymentMethod === 'Wallet' &&
        acceptRes.data.request.status === 'Closed'
    );

    const wAfter = await reqJson('/wallet', 'GET', buyerToken);
    assert('Buyer wallet debited to 2800 PKR', wAfter.data.wallet.balance === 2800);

    // Accepting again fails
    const acceptAgain = await reqJson(
      `/custom-requests/${reqId}/bids/${bid1.data.bid._id}/accept`,
      'POST',
      buyerToken,
      {
        deliveryAddress: 'Clifton Block 5, Karachi',
        contactNumber: '03001234567',
        paymentMethod: 'COD'
      }
    );
    assert('Cannot accept bid on closed request (400)', acceptAgain.status === 400);

    // --- M7 Notifications check ---
    const buyerNotifs = await reqJson('/notifications', 'GET', buyerToken);
    assert(
      'Buyer received new_bid notifications',
      buyerNotifs.status === 200 && buyerNotifs.data.notifications.length >= 2 && buyerNotifs.data.unreadCount >= 2
    );

    const markAll = await reqJson('/notifications/read-all', 'PATCH', buyerToken);
    assert('Mark all notifications read sets unreadCount=0', markAll.status === 200 && markAll.data.unreadCount === 0);

    // --- Admin FYP-I: Orders, Moderation, Settings ---
    const adminOrders = await reqJson('/admin/orders', 'GET', adminToken);
    assert('Admin orders endpoint returns converted order', adminOrders.status === 200 && adminOrders.data.orders.length === 1);

    const req2 = await reqJson('/custom-requests', 'POST', buyerToken, {
      title: 'Spam Request',
      description: 'Inappropriate content',
      occasion: 'Test',
      size: '1 lb',
      flavor: 'Vanilla',
      budget: 1000,
      requiredDate: futureRequired,
      biddingDeadline: futureDeadline
    });

    const modNoReason = await reqJson(
      `/admin/moderation/requests/${req2.data.request._id}/remove`,
      'PATCH',
      adminToken,
      { reason: '' }
    );
    assert('Admin moderation requires non-empty reason (400)', modNoReason.status === 400);

    const modOk = await reqJson(
      `/admin/moderation/requests/${req2.data.request._id}/remove`,
      'PATCH',
      adminToken,
      { reason: 'Spam listing' }
    );
    assert('Admin removes request with reason and notifies owner', modOk.status === 200 && modOk.data.request.status === 'Removed');

    const settingsUpdate = await reqJson('/admin/settings', 'PUT', adminToken, {
      defaultBiddingDays: 10,
      demoWalletMaxTopup: 50000,
      allowGuestBrowsing: true
    });
    assert(
      'Admin updates system settings',
      settingsUpdate.status === 200 && settingsUpdate.data.settings.defaultBiddingDays === 10
    );

    console.log(`\nSummary: ${passed} passed, ${failed} failed.`);
    if (failed > 0) process.exitCode = 1;
  } finally {
    server.close();
    await mongoose.disconnect();
    await mongod.stop();
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
