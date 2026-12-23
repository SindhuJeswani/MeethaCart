import express from 'express';
import mongoose from 'mongoose';
import jwt from 'jsonwebtoken';
import { MongoMemoryServer } from 'mongodb-memory-server';

import { User } from '../models/User.js';
import { Category } from '../models/Category.js';
import { Item } from '../models/Item.js';
import { Cart } from '../models/Cart.js';
import { Order } from '../models/Order.js';
import { Wallet } from '../models/Wallet.js';

import walletRoutes from '../routes/walletRoutes.js';
import orderRoutes from '../routes/orderRoutes.js';
import cartRoutes from '../routes/cartRoutes.js';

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
  app.use('/api/wallet', walletRoutes);
  app.use('/api/cart', cartRoutes);
  app.use('/api/orders', orderRoutes);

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
    const seller = await User.create({
      name: 'Baker Ali',
      email: 'baker.m6@test.pk',
      password: 'Password123!',
      role: 'seller',
      bakeryName: 'Sweet Crust M6',
      isVerified: true,
      sellerStatus: 'approved'
    });

    const buyer = await User.create({
      name: 'Buyer Sara',
      email: 'buyer.m6@test.pk',
      password: 'Password123!',
      role: 'buyer',
      isVerified: true
    });

    const category = await Category.create({
      name: 'M6 Cakes',
      description: 'Test cakes'
    });

    const item = await Item.create({
      seller: seller._id,
      category: category._id,
      title: 'Fudge Cake M6',
      description: 'Rich chocolate fudge cake',
      price: 1500,
      stock: 5,
      prepTime: '2 hours',
      images: ['/uploads/test-cake.png'],
      isAvailable: true,
      approvalStatus: 'Approved'
    });

    const buyerToken = signToken(buyer);
    const sellerToken = signToken(seller);

    // 1. Auto-create wallet on GET
    const w1 = await reqJson('/wallet', 'GET', buyerToken);
    assert('Buyer wallet auto-created with 0 balance', w1.status === 200 && w1.data.wallet.balance === 0 && w1.data.wallet.isDemo === true);

    const sw1 = await reqJson('/wallet', 'GET', sellerToken);
    assert('Seller wallet auto-created with 0 balance', sw1.status === 200 && sw1.data.wallet.balance === 0);

    // 2. Top-up validation
    const badTopUp1 = await reqJson('/wallet/topup', 'POST', buyerToken, { amount: -50 });
    assert('Negative top-up rejected with 400', badTopUp1.status === 400);

    const badTopUp2 = await reqJson('/wallet/topup', 'POST', buyerToken, { amount: 0 });
    assert('Zero top-up rejected with 400', badTopUp2.status === 400);

    const sellerTopUp = await reqJson('/wallet/topup', 'POST', sellerToken, { amount: 500 });
    assert('Seller blocked from buyer-only top-up (403)', sellerTopUp.status === 403);

    const goodTopUp = await reqJson('/wallet/topup', 'POST', buyerToken, {
      amount: 2000,
      method: 'EasyPaisa'
    });
    assert(
      'Valid top-up updates balance & records transaction',
      goodTopUp.status === 200 &&
        goodTopUp.data.wallet.balance === 2000 &&
        goodTopUp.data.wallet.transactions.length === 1 &&
        goodTopUp.data.wallet.transactions[0].type === 'credit'
    );

    // 3. Add 2 items (3000 PKR > 2000 PKR balance) -> Insufficient balance check
    await Cart.create({
      buyer: buyer._id,
      items: [{ item: item._id, quantity: 2, price: 1500 }]
    });

    const failOrder = await reqJson('/orders', 'POST', buyerToken, {
      deliveryAddress: 'Clifton Block 2, Karachi',
      contactNumber: '03001234567',
      paymentMethod: 'Wallet'
    });
    assert(
      'Insufficient wallet balance rejected (400)',
      failOrder.status === 400 && failOrder.data.message === 'Insufficient wallet balance'
    );
    const itemAfterFail = await Item.findById(item._id);
    assert('Item stock untouched after failed wallet checkout', itemAfterFail.stock === 5);

    // 4. Top-up 2000 more (total 4000) -> Order 2 items (3000) -> Success!
    await reqJson('/wallet/topup', 'POST', buyerToken, { amount: 2000, method: 'Card' });

    const okOrder = await reqJson('/orders', 'POST', buyerToken, {
      deliveryAddress: 'Clifton Block 2, Karachi',
      contactNumber: '03001234567',
      paymentMethod: 'Wallet'
    });
    assert(
      'Wallet checkout succeeds (201) with Collected status',
      okOrder.status === 201 &&
        okOrder.data.orders.length === 1 &&
        okOrder.data.orders[0].paymentMethod === 'Wallet' &&
        okOrder.data.orders[0].paymentStatus === 'Collected'
    );

    const wAfterOrder = await reqJson('/wallet', 'GET', buyerToken);
    assert('Buyer wallet debited to 1000 PKR', wAfterOrder.data.wallet.balance === 1000);

    // 5. Reject order -> the 3000 comes back as points, the money stays at 1000
    const order1Id = okOrder.data.orders[0]._id;
    const rejectRes = await reqJson(`/orders/${order1Id}/reject`, 'PATCH', sellerToken, {
      reason: 'Out of fresh cream'
    });
    assert(
      'Rejected Wallet order sets paymentStatus=Refunded',
      rejectRes.status === 200 && rejectRes.data.order.paymentStatus === 'Refunded'
    );

    const wAfterRefund = await reqJson('/wallet', 'GET', buyerToken);
    assert(
      'Buyer gets 3000 points back with a refund entry',
      wAfterRefund.data.wallet.balance === 1000 &&
        wAfterRefund.data.wallet.points === 3000 &&
        wAfterRefund.data.wallet.transactions[0].type === 'refund'
    );

    // 6. Pay another order (1500) with points and complete it -> Seller credited 1500 in money
    await Cart.findOneAndUpdate(
      { buyer: buyer._id },
      { items: [{ item: item._id, quantity: 1, price: 1500 }] },
      { upsert: true }
    );
    const order2Res = await reqJson('/orders', 'POST', buyerToken, {
      deliveryAddress: 'DHA Phase 6, Karachi',
      contactNumber: '03001234567',
      paymentMethod: 'Wallet',
      pointsToUse: 1500
    });
    const order2Id = order2Res.data.orders[0]._id;

    await reqJson(`/orders/${order2Id}/accept`, 'PATCH', sellerToken);
    await reqJson(`/orders/${order2Id}/status`, 'PATCH', sellerToken, { nextStatus: 'Preparing' });
    await reqJson(`/orders/${order2Id}/status`, 'PATCH', sellerToken, { nextStatus: 'Ready' });
    const completeRes = await reqJson(`/orders/${order2Id}/status`, 'PATCH', sellerToken, {
      nextStatus: 'Completed'
    });
    assert('Completed Wallet order succeeds', completeRes.status === 200 && completeRes.data.order.status === 'Completed');

    const sellerWalletAfter = await reqJson('/wallet', 'GET', sellerToken);
    assert(
      'Seller wallet credited 1500 PKR on Wallet order completion',
      sellerWalletAfter.data.wallet.balance === 1500 &&
        sellerWalletAfter.data.wallet.transactions[0].type === 'credit'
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
