/**
 * FYP-I checks for money and orders: MeethaCart_SRS_FINAL.pdf 4.16-4.21 (orders, wallet) and 4.24-4.26 (requests, bids).
 * Run: node scripts/verifyFyp1Orders.js   (in-memory database, never touches server/.env)
 */
import { startTestApp, withFailure } from './lib/testApp.js';
import { Order } from '../models/Order.js';
import { Item } from '../models/Item.js';
import { Cart } from '../models/Cart.js';
import { Wallet } from '../models/Wallet.js';
import { Bid } from '../models/Bid.js';
import { CustomRequest } from '../models/CustomRequest.js';
import { Notification } from '../models/Notification.js';
import { creditWallet, getOrCreateWallet } from '../services/walletService.js';
import { closeExpiredRequests } from '../services/customRequestService.js';

const t = await startTestApp();
const { check, section, request, makeUser, makeItem, fillCart, FUTURE } = t;

const admin = await makeUser('admin');
const seller = await makeUser('seller');
const rival = await makeUser('seller');

const fund = (user, amount) =>
  creditWallet({ userId: user.id, amount, description: 'Test funds', method: 'Card' });
const balance = async (user) => (await getOrCreateWallet(user.id)).balance;
const points = async (user) => (await getOrCreateWallet(user.id)).points;
const historySize = async (user) => (await Wallet.findOne({ user: user.id })).transactions.length;
const delivery = { deliveryAddress: 'House 1, Karachi', contactNumber: '03001234567' };
const checkout = (buyer, paymentMethod = 'Wallet') =>
  request('POST', '/orders', { token: buyer.token, body: { ...delivery, paymentMethod } });
const statuses = (responses) => responses.map((r) => r.status).sort().join(',');

const placeOrder = async (paymentMethod = 'Wallet', quantity = 1) => {
  const buyer = await makeUser('buyer');
  await fund(buyer, 5000);
  const item = await makeItem(seller);
  await fillCart(buyer, [{ item, quantity }]);
  const res = await checkout(buyer, paymentMethod);
  return { buyer, item, order: res.data.orders[0] };
};

const postRequest = async (buyer, overrides = {}) =>
  CustomRequest.create({
    buyer: buyer.id,
    title: 'Birthday cake',
    description: 'Two tiers',
    occasion: 'Birthday',
    size: '2 lb',
    flavor: 'Chocolate',
    budget: 5000,
    requiredDate: FUTURE(10),
    biddingDeadline: FUTURE(5),
    ...overrides
  });
const makeBid = (req, from, price = 3000) =>
  Bid.create({ request: req._id, seller: from.id, price, deliveryTime: '3 days', note: 'Fresh cream' });
const accept = (buyer, req, bid, paymentMethod = 'Wallet') =>
  request('POST', `/custom-requests/${req._id}/bids/${bid._id}/accept`, {
    token: buyer.token,
    body: { ...delivery, paymentMethod }
  });

await section('4.16 Place Order', async () => {
  const buyer = await makeUser('buyer');
  await fund(buyer, 5000);
  const item = await makeItem(seller);
  await fillCart(buyer, [{ item, quantity: 2 }]);
  const historyBefore = await historySize(buyer);
  const failed = await withFailure(Order, 'create', () => checkout(buyer));
  check('a failed order says "Server error. Order was not placed."', failed.message === 'Server error. Order was not placed.', failed.message);
  check('a failed order takes no money', (await balance(buyer)) === 5000, `balance ${await balance(buyer)}`);
  check('a failed order leaves no trace in the wallet history', (await historySize(buyer)) === historyBefore);
  check('a failed order keeps the stock', (await Item.findById(item._id)).stock === 10);
  check('a failed order keeps the cart', (await Cart.findOne({ buyer: buyer.id })).items.length === 1);

  const results = await Promise.all([checkout(buyer), checkout(buyer)]);
  check('pressing Place Order twice makes one order', (await Order.countDocuments({ buyer: buyer.id })) === 1, statuses(results));
  check('pressing Place Order twice charges once', (await balance(buyer)) === 3000, `balance ${await balance(buyer)}`);

  const lastOne = await makeItem(seller, { stock: 1 });
  const rivals = await Promise.all([makeUser('buyer'), makeUser('buyer')]);
  for (const b of rivals) {
    await fund(b, 5000);
    await fillCart(b, [{ item: lastOne }]);
  }
  const race = await Promise.all(rivals.map((b) => checkout(b)));
  check('two buyers cannot both buy the last cake', statuses(race) === '201,400', statuses(race));
  check('stock never goes below zero', (await Item.findById(lastOne._id)).stock === 0);
  const loser = rivals[race.findIndex((r) => r.status === 400)];
  check('the buyer who missed out keeps their money', loser && (await balance(loser)) === 5000);
  check('the buyer who missed out is told why', race.some((r) => r.message === 'An item in your cart is no longer available'));
});

await section('4.17-4.19 Accept, reject and complete an order', async () => {
  const a = await placeOrder();
  const accepted = await Promise.all([1, 2].map(() => request('PATCH', `/orders/${a.order._id}/accept`, { token: seller.token })));
  check('accepting twice counts once', statuses(accepted) === '200,400', statuses(accepted));
  await request('PATCH', `/orders/${a.order._id}/status`, { token: seller.token, body: { nextStatus: 'Preparing' } });
  await request('PATCH', `/orders/${a.order._id}/status`, { token: seller.token, body: { nextStatus: 'Ready' } });
  const before = await balance(seller);
  const done = await Promise.all([1, 2].map(() => request('PATCH', `/orders/${a.order._id}/status`, { token: seller.token, body: { nextStatus: 'Completed' } })));
  check('completing twice pays the seller once', (await balance(seller)) - before === 1000, `paid ${(await balance(seller)) - before}, ${statuses(done)}`);

  const r = await placeOrder();
  const reject = () => request('PATCH', `/orders/${r.order._id}/reject`, { token: seller.token, body: { reason: 'No oven' } });
  const rejected = await Promise.all([reject(), reject()]);
  check('rejecting twice refunds once, as points', (await points(r.buyer)) === 1000 && (await balance(r.buyer)) === 4000, `points ${await points(r.buyer)}, ${statuses(rejected)}`);
  check('rejecting twice returns the stock once', (await Item.findById(r.item._id)).stock === 10);

  const f = await placeOrder();
  const broken = await withFailure(Wallet, 'findOneAndUpdate', () =>
    request('PATCH', `/orders/${f.order._id}/reject`, { token: seller.token, body: { reason: 'No oven' } }));
  const afterFailure = await Order.findById(f.order._id);
  check('if the refund fails the order stays open to retry', broken.status === 500 && afterFailure.status === 'Placed' && afterFailure.statusHistory.length === 1, `${broken.status} ${afterFailure.status}`);
  const retried = await request('PATCH', `/orders/${f.order._id}/reject`, { token: seller.token, body: { reason: 'No oven' } });
  check('retrying the rejection then refunds the buyer', retried.status === 200 && (await points(f.buyer)) === 1000);
});

await section('4.21 Wallet follows the admin setting', async () => {
  const buyer = await makeUser('buyer');
  await request('PUT', '/admin/settings', { token: admin.token, body: { defaultBiddingDays: 3, demoWalletMaxTopup: 500, allowGuestBrowsing: true } });
  const over = await request('POST', '/wallet/topup', { token: buyer.token, body: { amount: 501, method: 'Card' } });
  check('a top-up over the admin limit is refused', over.status === 400 && over.message === 'You can add up to Rs. 500 at one time', over.message);
  const ok = await request('POST', '/wallet/topup', { token: buyer.token, body: { amount: 500, method: 'Card' } });
  check('a top-up at the limit is accepted', ok.status === 200);
  const pub = await request('GET', '/settings/public');
  check('the app can read the settings it needs', pub.data.settings?.defaultBiddingDays === 3 && pub.data.settings?.demoWalletMaxTopup === 500, JSON.stringify(pub.data));
});

await section('4.24 Custom requests', async () => {
  const buyer = await makeUser('buyer');
  const base = { title: 'Cake', description: 'Nice', occasion: 'Eid', size: '2 lb', flavor: 'Vanilla', budget: 3000, requiredDate: FUTURE(10), biddingDeadline: FUTURE(4) };
  const post = (overrides) => request('POST', '/custom-requests', { token: buyer.token, body: { ...base, ...overrides } });
  const blank = await post({ description: ' ' });
  check('a missing description says "Please describe your request"', blank.message === 'Please describe your request', blank.message);
  const noBudget = await post({ budget: '' });
  check('the budget is optional', noBudget.status === 201 && noBudget.data.request.budget == null, `${noBudget.status} ${noBudget.message}`);
  const badBudget = await post({ budget: -5 });
  check('a budget that is given must be a positive number', badBudget.status === 400 && badBudget.message === 'Budget must be a positive number', badBudget.message);

  const auto = await post({ biddingDeadline: undefined });
  const days = (new Date(auto.data.request?.biddingDeadline) - Date.now()) / 86400000;
  check('no deadline given: the admin default period is used', auto.status === 201 && Math.abs(days - 3) < 0.1, `${auto.status} ${days}`);
  const soon = await post({ biddingDeadline: undefined, requiredDate: FUTURE(1) });
  check('the default deadline never passes the required date', soon.status === 201 && soon.data.request.biddingDeadline <= soon.data.request.requiredDate, `${soon.status} ${soon.message}`);

  const id = auto.data.request?._id;
  const edit = (body) => request('PATCH', `/custom-requests/${id}`, { token: buyer.token, body });
  const wrongOrder = await edit({ biddingDeadline: FUTURE(20) });
  check('an edit cannot move the deadline past the required date', wrongOrder.status === 400, `${wrongOrder.status}`);
  const cleared = await edit({ budget: '' });
  check('an edit can remove the budget', cleared.status === 200 && cleared.data.request.budget == null, `${cleared.status}`);
  const emptyTitle = await edit({ title: '  ' });
  check('an edit cannot blank a required field', emptyTitle.status === 400, `${emptyTitle.status}`);

  const closing = await postRequest(buyer);
  const bid = await makeBid(closing, seller);
  await request('PATCH', `/custom-requests/${closing._id}/close`, { token: buyer.token });
  check('closing a request marks its bids Not Selected', (await Bid.findById(bid._id)).status === 'Not Selected');
  check('closing a request tells the bidder', Boolean(await Notification.exists({ recipient: seller.id, type: 'bid_not_selected' })));

  const expired = await postRequest(buyer, { biddingDeadline: new Date(Date.now() - 1000) });
  const lateBid = await makeBid(expired, seller);
  await closeExpiredRequests();
  check('a request closes itself after the deadline', (await CustomRequest.findById(expired._id)).status === 'Closed');
  check('its bids become Not Selected', (await Bid.findById(lateBid._id)).status === 'Not Selected');

  const done = await postRequest(buyer);
  const winner = await makeBid(done, seller);
  await accept(buyer, done, winner, 'COD');
  await request('PATCH', `/custom-requests/${done._id}/close`, { token: buyer.token });
  check('closing an awarded request does not undo the accepted bid', (await Bid.findById(winner._id)).status === 'Accepted');
});

await section('4.25 One active bid per seller', async () => {
  const buyer = await makeUser('buyer');
  const req = await postRequest(buyer);
  const bidBody = { price: 3000, deliveryTime: '2 days', note: 'Soft sponge' };
  const send = () => request('POST', `/custom-requests/${req._id}/bids`, { token: seller.token, body: bidBody });
  const both = await Promise.all([send(), send(), send()]);
  check('sending a bid several times at once saves one', (await Bid.countDocuments({ request: req._id, status: 'Active' })) === 1, statuses(both));
  check('the extra bid gets the SRS message', both.some((r) => r.message === 'You already have an active bid on this request'));
  const mine = await Bid.findOne({ request: req._id });
  await request('DELETE', `/custom-requests/${req._id}/bids/${mine._id}`, { token: seller.token });
  check('after withdrawing, the seller can bid again', (await send()).status === 201);
});

await section('4.26 Accept a bid', async () => {
  const buyer = await makeUser('buyer');
  await fund(buyer, 10000);
  const req = await postRequest(buyer);
  const bid = await makeBid(req, seller);
  const other = await makeBid(req, rival, 2500);
  const history = await historySize(buyer);

  const failed = await withFailure(Order, 'create', () => accept(buyer, req, bid));
  check('a failure says "Server error. Bid was not accepted."', failed.message === 'Server error. Bid was not accepted.', failed.message);
  check('a failure takes no money and leaves no wallet entry', (await balance(buyer)) === 10000 && (await historySize(buyer)) === history, `balance ${await balance(buyer)}`);
  const stillOpen = await CustomRequest.findById(req._id);
  check('a failure leaves the request open with both bids active', stillOpen.status === 'Open' && !stillOpen.acceptedBid && (await Bid.countDocuments({ request: req._id, status: 'Active' })) === 2);

  const results = await Promise.all([accept(buyer, req, bid), accept(buyer, req, bid), accept(buyer, req, other)]);
  check('accepting several times at once makes exactly one order', (await Order.countDocuments({ buyer: buyer.id })) === 1, statuses(results));
  const order = await Order.findOne({ buyer: buyer.id });
  check('the buyer pays exactly the accepted price', (await balance(buyer)) === 10000 - order.totalAmount, `balance ${await balance(buyer)}`);
  const closed = await CustomRequest.findById(req._id);
  check('the request is closed and linked to that order', closed.status === 'Closed' && String(closed.convertedOrder) === String(order._id));
  const finalBids = (await Bid.find({ request: req._id })).map((b) => b.status).sort().join(',');
  check('one bid is Accepted and the other Not Selected', finalBids === 'Accepted,Not Selected', finalBids);
  check('the others are told "This request is already closed"', results.some((r) => r.message === 'This request is already closed'), results.map((r) => r.message).join(' | '));

  const poor = await makeUser('buyer');
  const poorReq = await postRequest(poor);
  const poorBid = await makeBid(poorReq, seller);
  const broke = await accept(poor, poorReq, poorBid);
  check('too little money: "Insufficient wallet balance" and the request stays open', broke.message === 'Insufficient wallet balance' && (await CustomRequest.findById(poorReq._id)).status === 'Open', broke.message);

  const shady = await makeUser('seller');
  const shadyBid = await makeBid(poorReq, shady);
  await request('PATCH', `/admin/users/${shady.id}/block`, { token: admin.token, body: { reason: 'Fraud' } });
  const refused = await accept(poor, poorReq, shadyBid, 'COD');
  check('a blocked baker\'s bid cannot be accepted', refused.status === 400 && (await Order.countDocuments({ seller: shady.id })) === 0, `${refused.status}`);
});

await t.finish();
