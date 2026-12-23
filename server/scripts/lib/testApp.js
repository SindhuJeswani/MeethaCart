import http from 'http';
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { MongoMemoryServer } from 'mongodb-memory-server';

import app from '../../app.js';
import { User } from '../../models/User.js';
import { Category } from '../../models/Category.js';
import { Item } from '../../models/Item.js';
import { Cart } from '../../models/Cart.js';
import { attachRealtime } from '../../services/realtimeService.js';

// These scripts never read server/.env: they use a throwaway in-memory database and a throwaway secret.
process.env.JWT_SECRET = 'verification-scripts-only';

const PASSWORD = 'Password123!';
// One cheap hash shared by every test user, so creating users stays fast.
const PASSWORD_HASH = bcrypt.hashSync(PASSWORD, 4);
const FUTURE = (days) => new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();

export const startTestApp = async () => {
  const mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());
  await Promise.all(Object.values(mongoose.models).map((model) => model.init()));

  const server = http.createServer(app);
  attachRealtime(server);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const origin = `http://127.0.0.1:${server.address().port}`;

  let passed = 0;
  const failures = [];
  const check = (name, condition, detail = '') => {
    if (condition) {
      passed += 1;
      console.log(`  [PASS] ${name}`);
    } else {
      failures.push(name);
      console.log(`  [FAIL] ${name}${detail ? ` -> ${detail}` : ''}`);
    }
  };

  const section = async (title, fn) => {
    console.log(`\n${title}`);
    try {
      await fn();
    } catch (error) {
      check(`${title}: ran to the end`, false, error.message);
    }
  };

  const request = async (method, path, { token, body, form } = {}) => {
    const headers = {};
    if (token) headers.Authorization = `Bearer ${token}`;
    if (body) headers['Content-Type'] = 'application/json';
    const res = await fetch(`${origin}/api${path}`, {
      method,
      headers,
      body: form || (body ? JSON.stringify(body) : undefined)
    });
    const data = await res.json().catch(() => ({}));
    return { status: res.status, data, message: data.message };
  };

  const tokenFor = (user) =>
    jwt.sign({ id: user._id, role: user.role }, process.env.JWT_SECRET, { expiresIn: '1h' });

  let counter = 0;
  const makeUser = async (role, overrides = {}) => {
    counter += 1;
    // insertMany skips the password-hashing hook; the hash above is already final.
    const [user] = await User.insertMany([{
      name: `Test ${role} ${counter}`,
      email: `${role}${counter}@test.pk`,
      password: PASSWORD_HASH,
      role,
      isVerified: true,
      ...(role === 'seller' ? { bakeryName: `Bakery ${counter}`, sellerStatus: 'approved' } : {}),
      ...overrides
    }]);
    return { user, id: user._id.toString(), token: tokenFor(user), email: user.email };
  };

  let category;
  const makeItem = async (seller, overrides = {}) => {
    category ||= await Category.create({ name: 'Cakes', slug: 'cakes' });
    counter += 1;
    return Item.create({
      title: `Cake ${counter}`,
      description: 'A cake made for testing',
      category: category._id,
      seller: seller.id,
      price: 1000,
      stock: 10,
      images: ['/uploads/test.png'],
      isAvailable: true,
      approvalStatus: 'Approved',
      ...overrides
    });
  };

  const fillCart = (buyer, items) =>
    Cart.findOneAndUpdate(
      { buyer: buyer.id },
      {
        $set: {
          items: items.map(({ item, quantity = 1 }) => ({
            item: item._id,
            itemTitle: item.title,
            quantity,
            price: item.price
          }))
        }
      },
      { upsert: true, new: true }
    );

  const finish = async () => {
    server.closeAllConnections?.();
    await new Promise((resolve) => server.close(resolve));
    await mongoose.disconnect();
    await mongod.stop();
    console.log(`\n${passed} passed, ${failures.length} failed`);
    failures.forEach((name) => console.log(`  - ${name}`));
    process.exit(failures.length ? 1 : 0);
  };

  return { server, origin, check, section, request, tokenFor, makeUser, makeItem, fillCart, finish, FUTURE, PASSWORD };
};

/** Make one model method fail for the duration of fn, to simulate the database dropping out mid-way. */
export const withFailure = async (target, method, fn) => {
  const original = target[method];
  target[method] = () => {
    throw new Error('Simulated database failure');
  };
  try {
    return await fn();
  } finally {
    target[method] = original;
  }
};
