/**
 * FYP-I checks for accounts, browsing, settings and live notifications: MeethaCart_SRS_FINAL.pdf 4.1-4.12, 4.23 and 4.34.
 * Run: node scripts/verifyFyp1Accounts.js   (in-memory database, never touches server/.env)
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import jwt from 'jsonwebtoken';
import { io } from 'socket.io-client';
import { startTestApp } from './lib/testApp.js';
import { User } from '../models/User.js';
import { Item } from '../models/Item.js';
import { Follow } from '../models/Follow.js';
import { Notification } from '../models/Notification.js';
import { Order } from '../models/Order.js';
import { Wallet } from '../models/Wallet.js';
import { emailService } from '../services/emailService.js';
import { otpService } from '../services/otpService.js';
import { createNotification, notifyMany } from '../services/notificationService.js';

const t = await startTestApp();
const { check, section, request, makeUser, makeItem, tokenFor, origin, PASSWORD } = t;
const uploads = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'uploads');

const admin = await makeUser('admin');
const BLOCKED = 'Your account has been blocked. Please contact the admin';
const AWAITING = 'Your seller account is awaiting admin approval';

const signIn = (user) => request('POST', '/auth/login', { body: { email: user.email, password: PASSWORD } });
const verifyNew = async (user) => {
  const { devOtp } = await otpService.createAndSendOtp(user.email, 'signup_verification');
  return request('POST', '/auth/verify-otp', { body: { email: user.email, otp: devOtp } });
};
const complete = (token, body) => request('POST', '/auth/complete-profile', { token, body });
const setSettings = (body) =>
  request('PUT', '/admin/settings', { token: admin.token, body: { defaultBiddingDays: 7, demoWalletMaxTopup: 100000, ...body } });

await section('4.1 Buyer sign up', async () => {
  const taken = await makeUser('buyer');
  const form = { name: 'New Buyer', email: 'new.buyer@gmail.com', phone: '03001234567', password: PASSWORD, confirmPassword: PASSWORD, role: 'buyer', preferredLanguage: 'Urdu', termsAgreed: true };
  for (const [what, change, message] of [
    ['an email that is already used', { email: taken.email }, 'Email already registered'],
    ['passwords that differ', { confirmPassword: 'Different1!' }, 'Passwords do not match'],
    ['a short password', { password: 'short', confirmPassword: 'short' }, 'The password must be at least 8 characters'],
    ['no phone number', { phone: '' }, 'Phone number is required'],
    ['a wrong phone number', { phone: '12' }, 'Invalid phone number'],
    ['no language chosen', { preferredLanguage: '' }, 'Please select your preferred language'],
    ['terms not agreed', { termsAgreed: false }, 'Please agree to the terms and conditions']
  ]) {
    const res = await request('POST', '/auth/register', { body: { ...form, ...change } });
    check(`${what}: "${message}"`, res.status === 400 && res.message === message, res.message);
  }
  const stranger = await request('POST', '/auth/login', { body: { email: 'nobody.here@gmail.com', password: PASSWORD } });
  check('signing in with an unknown email: "Invalid email or password"', stranger.status === 401 && stranger.message === 'Invalid email or password', stranger.message);
  const baker = await request('POST', '/auth/register', { body: { ...form, email: 'new.baker@gmail.com', role: 'seller' } });
  check('a seller signs up without a store name, which comes on the next screen', baker.status === 201, baker.message);

  const buyer = await makeUser('buyer', { isVerified: false });
  const verified = await verifyNew(buyer);
  check('verifying the email does not sign the buyer in yet', verified.status === 200 && !verified.data.token, JSON.stringify(verified.data).slice(0, 90));
  const pass = verified.data.onboardingToken;
  check('it opens the profile completion step', Boolean(pass));
  check('that pass cannot be used for anything else', (await request('GET', '/users/me', { token: pass })).status === 401);
  const blank = await complete(pass, { address: ' ' });
  check('a delivery address is required', blank.status === 400 && blank.message === 'Please enter a delivery address', blank.message);
  const ok = await complete(pass, { address: 'House 5, Lahore' });
  check('the delivery address is saved', ok.status === 200 && (await User.findById(buyer.id)).address === 'House 5, Lahore', `${ok.status}`);
  check('the buyer can then sign in', (await signIn(buyer)).status === 200);
  check('a demo wallet was created with the account', Boolean(await Wallet.exists({ user: buyer.id })));
  check('profile completion needs a pass', (await complete(undefined, { address: 'x' })).status === 401);
});

await section('4.2 Seller sign up', async () => {
  const seller = await makeUser('seller', { isVerified: false, sellerStatus: 'pending', bakeryName: 'Sweet Home' });
  const verified = await verifyNew(seller);
  check('a new seller gets no access after verifying', verified.status === 200 && !verified.data.token);
  const pass = verified.data.onboardingToken;
  await makeItem(seller, { approvalStatus: 'Pending' }); // creates the "Cakes" category
  const store = { bakeryName: 'Sweet Home', bio: 'Cakes from my kitchen', storeAddress: 'Clifton, Karachi', bakeryCategories: ['Cakes'] };

  for (const [field, message] of [
    ['bakeryName', 'Store name is required'],
    ['bio', 'Store description is required'],
    ['storeAddress', 'Store address is required'],
    ['bakeryCategories', 'Please choose at least one bakery category']
  ]) {
    const res = await complete(pass, { ...store, [field]: field === 'bakeryCategories' ? [] : ' ' });
    check(`missing ${field}: "${message}"`, res.status === 400 && res.message === message, res.message);
  }
  const madeUp = await complete(pass, { ...store, bakeryCategories: ['Not A Category'] });
  check('only categories managed by the admin are accepted', madeUp.status === 400, `${madeUp.status}`);

  const stuck = await signIn(seller);
  check('a seller who left early can come back to the store form', stuck.status === 403 && stuck.message === AWAITING && Boolean(stuck.data.onboardingToken), stuck.message);

  const badForm = new FormData();
  Object.entries(store).forEach(([k, v]) => badForm.append(k, Array.isArray(v) ? JSON.stringify(v) : v));
  badForm.append('logo', new Blob(['hello'], { type: 'text/plain' }), 'logo.txt');
  const badLogo = await request('POST', '/auth/complete-profile', { token: pass, form: badForm });
  check('a logo that is not a picture: "Invalid image format"', badLogo.status === 400 && /^Invalid image format/.test(badLogo.message), badLogo.message);

  const form = new FormData();
  Object.entries(store).forEach(([k, v]) => form.append(k, Array.isArray(v) ? JSON.stringify(v) : v));
  form.append('logo', new Blob([new Uint8Array([137, 80, 78, 71])], { type: 'image/png' }), 'logo.png');
  const saved = await request('POST', '/auth/complete-profile', { token: pass, form });
  const inDb = await User.findById(seller.id);
  check('the store information and logo are saved', saved.status === 200 && inDb.storeAddress === store.storeAddress && inDb.bakeryCategories.join() === 'Cakes' && inDb.avatar.startsWith('/uploads/'), `${saved.status} ${saved.message}`);
  check('screens that show the seller\'s address get the store address', inDb.address === store.storeAddress, inDb.address);
  if (inDb.avatar) fs.rmSync(path.join(uploads, path.basename(inDb.avatar)), { force: true });
  check('the seller is told to wait for approval', /awaiting admin approval/i.test(saved.message || ''), saved.message);
  await complete(pass, store);
  const alerts = await Notification.find({ recipient: admin.id, link: `/admin/sellers/${seller.id}` });
  check('the admin is notified once', alerts.length === 1, `${alerts.length}`);
  const later = await signIn(seller);
  check('a pending seller still cannot sign in', later.status === 403 && later.message === AWAITING && !later.data.onboardingToken);

  const profile = await request('GET', `/admin/sellers/${seller.id}`, { token: admin.token });
  check('the admin sees the full store details', profile.data.seller?.storeAddress === store.storeAddress && profile.data.seller?.bakeryCategories?.[0] === 'Cakes');
});

await section('4.3-4.5 Only approved sellers get in', async () => {
  const pending = await makeUser('seller', { sellerStatus: 'pending' });
  const rejected = await makeUser('seller', { sellerStatus: 'rejected', rejectionReason: 'Address not found' });
  const p = await request('GET', '/users/me', { token: pending.token });
  check('an old session of a pending seller is refused', p.status === 403 && p.message === AWAITING, `${p.status} ${p.message}`);
  check('an old session of a rejected seller is refused', (await request('GET', '/users/me', { token: rejected.token })).status === 403);
  const r = await signIn(rejected);
  check('a rejected seller learns the reason at sign in', r.message === 'Your seller registration was rejected' && r.data.rejectionReason === 'Address not found', JSON.stringify(r.data));
});

await section('4.5 and 4.9 One-time codes stay in the inbox', async () => {
  const user = await makeUser('buyer');
  const unverified = await makeUser('buyer', { isVerified: false });
  const other = await makeUser('buyer', { isVerified: false });
  const sent = [];
  const realTransporter = emailService.transporter;
  emailService.transporter = { sendMail: async (mail) => sent.push(mail.to) && {} };
  process.env.EMAIL_MODE = 'smtp';
  try {
    const replies = {
      'forgot password': await request('POST', '/auth/forgot-password', { body: { email: user.email } }),
      'resend code': await request('POST', '/auth/resend-otp', { body: { email: other.email, purpose: 'signup_verification' } }),
      'sign in before verifying': await signIn(unverified)
    };
    check('the codes were emailed', sent.length === 3, sent.join());
    for (const [what, reply] of Object.entries(replies)) {
      check(`${what}: the reply does not contain the code`, !('devOtp' in reply.data), JSON.stringify(reply.data));
    }
  } finally {
    delete process.env.EMAIL_MODE;
    emailService.transporter = realTransporter;
  }

  const code = await request('POST', '/auth/resend-otp', { body: { email: admin.email, purpose: 'login_2fa' } });
  check('nobody can ask for a code that replaces the password', code.status === 400, `${code.status}`);
  const side = await request('POST', '/auth/verify-login-otp', { body: { email: admin.email, otp: '123456' } });
  check('signing in always needs the password', side.status === 404, `${side.status}`);
});

await section('4.6-4.7 Blocking and unblocking', async () => {
  const block = (user, reason) => request('PATCH', `/admin/users/${user.id}/block`, { token: admin.token, body: { reason } });
  const unblock = (user) => request('PATCH', `/admin/users/${user.id}/unblock`, { token: admin.token });
  const buyer = await makeUser('buyer');
  const seller = await makeUser('seller');
  await block(buyer, 'Abuse');
  await block(seller, 'Fake photos');
  for (const [who, user] of [['buyer', buyer], ['seller', seller]]) {
    const res = await request('GET', '/users/me', { token: user.token });
    check(`blocking a ${who} ends the session they already have`, res.status === 403 && res.message === BLOCKED, `${res.status} ${res.message}`);
  }
  await unblock(seller);
  await unblock(buyer);
  check('an approved seller is approved again after unblocking', (await User.findById(seller.id)).sellerStatus === 'approved');
  check('unblocked users can sign in', (await signIn(buyer)).status === 200 && (await signIn(seller)).status === 200);
  check('unblocked users are notified', (await Notification.countDocuments({ recipient: { $in: [buyer.id, seller.id] }, title: /unblocked/i })) === 2);

  const waiting = await makeUser('seller', { sellerStatus: 'pending' });
  await block(waiting, 'Checking documents');
  await unblock(waiting);
  check('unblocking a seller who was never approved does not approve them', (await User.findById(waiting.id)).sellerStatus === 'pending', (await User.findById(waiting.id)).sellerStatus);

  const setStatus = (body) => request('PATCH', `/admin/sellers/${seller.id}/status`, { token: admin.token, body });
  const noReason = await setStatus({ status: 'blocked' });
  check('suspending from the seller page needs a reason too', noReason.status === 400 && noReason.message === 'Please enter a reason for blocking', noReason.message);
  await setStatus({ status: 'blocked', reason: 'Spam' });
  const suspended = await User.findById(seller.id);
  check('suspending from the seller page is a full block', suspended.isBlocked && suspended.blockReason === 'Spam');
  check('a blocked seller cannot be reset without unblocking', (await setStatus({ status: 'pending' })).status === 400);
});

await section('4.8 Update profile', async () => {
  const seller = await makeUser('seller');
  const put = (body) => request('PUT', '/users/profile', { token: seller.token, body });
  await put({ bakeryCategories: ['Cakes'], preferredLanguage: 'Urdu' });
  const saved = await User.findById(seller.id);
  check('a seller can change categories and language', saved.bakeryCategories.join() === 'Cakes' && saved.preferredLanguage === 'Urdu', saved.bakeryCategories.join());
  check('made-up categories are refused', (await put({ bakeryCategories: ['Nope'] })).status === 400);
  const longBio = await put({ bio: 'x'.repeat(501) });
  check('a description that is too long is explained', longBio.status === 400 && /500/.test(longBio.message), `${longBio.status} ${longBio.message}`);
  const session = await signIn(seller);
  check('sign in and profile use the same id field', session.data.user?._id === seller.id, String(session.data.user?._id));
});

await section('4.12 Browse, search and filter', async () => {
  const a = await makeUser('seller');
  const b = await makeUser('seller', { sellerStatus: 'pending' });
  await makeItem(a, { title: 'Ready cake' });
  await makeItem(a, { title: 'Sold out cake', stock: 0 });
  await makeItem(a, { title: 'Paused cake', isAvailable: false });
  await makeItem(a, { title: 'Unreviewed cake', approvalStatus: 'Pending' });
  const titles = async (q) => (await request('GET', `/items?seller=${a.id}${q}`)).data.items.map((i) => i.title).sort().join();
  check('by default only orderable items are listed', (await titles('')) === 'Ready cake', await titles(''));
  check('the availability filter can include the rest', (await titles('&availability=all')) === 'Paused cake,Ready cake,Sold out cake', await titles('&availability=all'));
  const sellers = await request('GET', '/users/sellers');
  const ids = (sellers.data.sellers || []).map((s) => s._id);
  check('the seller filter lists approved sellers only', ids.includes(a.id) && !ids.includes(b.id), `${sellers.status}`);
  check('the seller list gives away no contact details', (sellers.data.sellers || []).length > 0 && sellers.data.sellers.every((s) => !s.email && !s.phone));
  const sale = (status, totalAmount) => ({ orderNumber: `T-${status}`, buyer: admin.id, seller: a.id, items: [{ name: 'Cake', quantity: 1, price: totalAmount }], totalAmount, deliveryAddress: 'x', contactNumber: 'x', status });
  await Order.create([sale('Completed', 1500), sale('Placed', 700)]);
  const details = await request('GET', `/admin/sellers/${a.id}`, { token: admin.token });
  const m = details.data.metrics;
  check('the admin sees the seller\'s real sales', m.totalSales === 1500 && m.completedOrders === 1 && m.pendingOrders === 1, JSON.stringify({ s: m.totalSales, c: m.completedOrders, p: m.pendingOrders }));
  check('a seller with no reviews shows no rating', !details.data.metrics.averageRating && !details.data.metrics.totalReviews, `${details.data.metrics.averageRating} / ${details.data.metrics.totalReviews}`);
});

await section('4.22-4.23 Followers hear about new and updated items', async () => {
  const seller = await makeUser('seller', { bakeryName: 'Follow Me' });
  const fan = await makeUser('buyer');
  await Follow.create({ buyer: fan.id, seller: seller.id });
  const item = await makeItem(seller, { title: 'Honey cake', approvalStatus: 'Pending' });
  await request('PATCH', `/admin/items/${item._id}/accept`, { token: admin.token });
  await request('PUT', `/items/${item._id}`, { token: seller.token, body: { price: 900 } });
  await request('PATCH', `/admin/items/${item._id}/accept`, { token: admin.token });
  const titles = (await Notification.find({ recipient: fan.id }).sort({ _id: 1 })).map((n) => n.title);
  check('the first alert says new, the next says updated', titles.length === 2 && /^New Bake/.test(titles[0]) && /^Updated/.test(titles[1]), titles.join(' | '));

  // Items that were live before the wasPublished field existed do not have it set.
  const older = await makeItem(seller, { title: 'Older cake' });
  await Item.collection.updateOne({ _id: older._id }, { $unset: { wasPublished: '' } });
  await request('PUT', `/items/${older._id}`, { token: seller.token, body: { price: 950 } });
  await request('PATCH', `/admin/items/${older._id}/accept`, { token: admin.token });
  const olderAlert = await Notification.findOne({ recipient: fan.id }).sort({ _id: -1 });
  check('an item that was already live is announced as updated after an edit', /^Updated/.test(olderAlert?.title || ''), olderAlert?.title);
});

await section('4.23 Live pop-ups (Socket.IO)', async () => {
  const connect = (token) =>
    new Promise((resolve) => {
      const socket = io(origin, { auth: { token }, reconnection: false, timeout: 1500, transports: ['websocket'] });
      const inbox = [];
      socket.on('notification:new', (n) => inbox.push(n));
      socket.on('connect', () => resolve({ socket, inbox, ok: true }));
      socket.on('connect_error', (error) => resolve({ socket, inbox, ok: false, error: error.message }));
    });
  const settle = () => new Promise((resolve) => setTimeout(resolve, 250));

  const buyer = await makeUser('buyer');
  const other = await makeUser('buyer');
  const pending = await makeUser('seller', { sellerStatus: 'pending' });
  const live = await connect(buyer.token);
  const bystander = await connect(other.token);
  check('a signed-in user connects', live.ok, live.error);
  check('a stranger without a token cannot connect', !(await connect(undefined)).ok);
  check('a pending seller cannot connect', !(await connect(pending.token)).ok);

  await createNotification({ recipient: buyer.id, type: 'order_update', title: 'Order ready', message: 'Come and get it', link: '/orders/1' });
  await notifyMany([buyer.id], { type: 'order_update', title: 'Second', message: 'Hello' });
  await settle();
  check('pop-ups arrive at once', live.inbox.map((n) => n.title).join() === 'Order ready,Second', live.inbox.map((n) => n.title).join());
  check('nobody else receives them', bystander.inbox.length === 0);

  let blockedMessage = '';
  live.socket.on('account:blocked', (p) => { blockedMessage = p.message; });
  await request('PATCH', `/admin/users/${buyer.id}/block`, { token: admin.token, body: { reason: 'Abuse' } });
  await settle();
  check('blocking signs the user out straight away', blockedMessage === BLOCKED && !live.socket.connected, blockedMessage);
  live.socket.close();
  bystander.socket.close();
});

await section('4.34 System settings take effect', async () => {
  const buyer = await makeUser('buyer');
  const seller = await makeUser('seller');
  const item = await makeItem(seller);
  const pages = ['/items', `/items/${item._id}`, `/users/seller/${seller.id}`];
  const codes = async (token) => (await Promise.all(pages.map((p) => request('GET', p, { token })))).map((r) => r.status).join();
  await setSettings({ allowGuestBrowsing: false });
  check('guest browsing off: guests must sign in', (await codes()) === '401,401,401', await codes());
  check('guest browsing off: signed-in buyers still browse', (await codes(buyer.token)) === '200,200,200', await codes(buyer.token));
  await setSettings({});
  check('saving other settings leaves guest browsing alone', (await codes()) === '401,401,401', await codes());
  await setSettings({ allowGuestBrowsing: true });
  check('guest browsing on: guests browse', (await codes()) === '200,200,200', await codes());
});

await section('5.3 Security: signing secret', async () => {
  const buyer = await makeUser('buyer');
  const secret = process.env.JWT_SECRET;
  delete process.env.JWT_SECRET;
  const forged = jwt.sign({ id: buyer.id, role: 'buyer' }, 'meethacart_jwt_secret');
  const res = await request('GET', '/users/me', { token: forged });
  process.env.JWT_SECRET = secret;
  check('the secret written in the public code cannot forge a session', res.status === 401, `${res.status}`);
  check('normal sessions keep working', (await request('GET', '/users/me', { token: tokenFor(buyer.user) })).status === 200);
});

await t.finish();
