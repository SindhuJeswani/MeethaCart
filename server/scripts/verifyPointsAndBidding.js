/**
 * Checks for wallet points, the Accept button on requests and the chat between a buyer and a baker.
 * Run: node scripts/verifyPointsAndBidding.js   (in-memory database, never touches server/.env)
 */
import { io } from 'socket.io-client';
import { startTestApp, withFailure } from './lib/testApp.js';
import { Order } from '../models/Order.js';
import { Bid } from '../models/Bid.js';
import { CustomRequest } from '../models/CustomRequest.js';
import { Notification } from '../models/Notification.js';
import { creditWallet, getOrCreateWallet } from '../services/walletService.js';

const t = await startTestApp();
const { check, section, request, makeUser, makeItem, fillCart, origin, FUTURE } = t;

const baker = await makeUser('seller');
const rival = await makeUser('seller');
const delivery = { deliveryAddress: 'House 1, Karachi', contactNumber: '03001234567' };
const statuses = (responses) => responses.map((r) => r.status).sort().join(',');

const give = (user, amount, unit) =>
  creditWallet({ userId: user.id, amount, unit, description: 'Test', method: 'Card' });
const walletOf = async (user) => {
  const { balance, points, transactions } = await getOrCreateWallet(user.id);
  return { money: balance, points, transactions };
};
const has = async (user, money, points) => {
  const w = await walletOf(user);
  return { ok: w.money === money && w.points === points, seen: `money ${w.money}, points ${w.points}` };
};

const buyerWith = async ({ money = 0, points = 0 } = {}) => {
  const buyer = await makeUser('buyer');
  if (money) await give(buyer, money);
  if (points) await give(buyer, points, 'points');
  return buyer;
};
const checkout = (buyer, body) => request('POST', '/orders', { token: buyer.token, body: { ...delivery, ...body } });
const orderOf = async (buyer, body, price = 1000) => {
  await fillCart(buyer, [{ item: await makeItem(baker, { price }) }]);
  return checkout(buyer, body);
};
const reject = (order, from = baker) =>
  request('PATCH', `/orders/${order._id}/reject`, { token: from.token, body: { reason: 'No oven' } });
const complete = async (order, from = baker) => {
  await request('PATCH', `/orders/${order._id}/accept`, { token: from.token });
  let last;
  for (const nextStatus of ['Preparing', 'Ready', 'Completed']) {
    last = await request('PATCH', `/orders/${order._id}/status`, { token: from.token, body: { nextStatus } });
  }
  return last;
};

const postRequest = (buyer, overrides = {}) =>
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
const choose = (buyer, req, bid, body) =>
  request('POST', `/custom-requests/${req._id}/bids/${bid._id}/accept`, { token: buyer.token, body: { ...delivery, ...body } });

await section('Refunds come back as points', async () => {
  const buyer = await buyerWith({ money: 5000 });
  const fresh = await request('GET', '/wallet', { token: buyer.token });
  check('a new wallet has 0 points', fresh.data.wallet?.points === 0, JSON.stringify(fresh.data.wallet?.points));

  const { data } = await orderOf(buyer, { paymentMethod: 'Wallet' });
  const [first, second] = await Promise.all([reject(data.orders[0]), reject(data.orders[0])]);
  const after = await has(buyer, 4000, 1000);
  check('a rejected Rs. 1,000 order gives 1,000 points once, and no money', after.ok, `${after.seen}, ${statuses([first, second])}`);
  const [entry] = (await walletOf(buyer)).transactions;
  check('the history shows the refund in points', entry.type === 'refund' && entry.unit === 'points' && entry.amount === 1000, JSON.stringify(entry));
  check('money entries say they are money', (await walletOf(buyer)).transactions.at(-1).unit === 'money');
  const notice = await Notification.findOne({ recipient: buyer.id, title: /Rejected/ });
  check('the buyer is told about the points', /1,000 points/.test(notice?.message), notice?.message);

  const cash = await orderOf(buyer, { paymentMethod: 'COD' });
  await reject(cash.data.orders[0]);
  const same = await has(buyer, 4000, 1000);
  check('a rejected cash order gives no points, because nothing was paid', same.ok, same.seen);
});

await section('Paying with points', async () => {
  const mixed = await buyerWith({ money: 2000, points: 600 });
  const paid = await orderOf(mixed, { paymentMethod: 'Wallet', pointsToUse: 600 });
  const order = paid.data.orders?.[0];
  let now = await has(mixed, 1600, 0);
  check('points pay part and wallet money pays the rest', paid.status === 201 && order.pointsUsed === 600 && order.paymentStatus === 'Collected' && now.ok, `${paid.message} ${now.seen}`);
  await reject(order);
  now = await has(mixed, 1600, 1000);
  check('rejecting it gives back the whole total as points', now.ok, now.seen);

  const cash = await buyerWith({ points: 600 });
  const cashOrder = (await orderOf(cash, { paymentMethod: 'COD', pointsToUse: 600 })).data.orders?.[0];
  check('points pay part and cash is due for the rest', cashOrder?.pointsUsed === 600 && cashOrder.paymentMethod === 'COD' && cashOrder.paymentStatus === 'Pending');
  await reject(cashOrder);
  now = await has(cash, 0, 600);
  check('rejecting it gives back only the points, not the cash that was never paid', now.ok, now.seen);
  check('and the order says Refunded', (await Order.findById(cashOrder._id)).paymentStatus === 'Refunded');

  const full = await buyerWith({ points: 2500 });
  const free = (await orderOf(full, { paymentMethod: 'COD', pointsToUse: 2500 })).data.orders?.[0];
  now = await has(full, 0, 1500);
  check('points never take more than the total', now.ok && free?.pointsUsed === 1000, now.seen);
  check('an order fully paid by points has no cash to collect', free?.paymentMethod === 'Wallet' && free.paymentStatus === 'Collected', `${free?.paymentMethod} ${free?.paymentStatus}`);

  const plain = await buyerWith({ money: 2000, points: 600 });
  await orderOf(plain, { paymentMethod: 'Wallet' });
  now = await has(plain, 1000, 600);
  check('points stay untouched when the buyer does not use them', now.ok, now.seen);
});

await section('Points that cannot be used', async () => {
  const buyer = await buyerWith({ money: 100, points: 600 });
  const tooMany = await orderOf(buyer, { paymentMethod: 'COD', pointsToUse: 700 });
  check('more points than the buyer has: "You do not have enough points"', tooMany.status === 400 && tooMany.message === 'You do not have enough points', tooMany.message);
  for (const bad of [-5, 'abc', {}]) {
    const res = await checkout(buyer, { paymentMethod: 'COD', pointsToUse: bad });
    check(`${JSON.stringify(bad)} points: "Please enter a valid number of points"`, res.status === 400 && res.message === 'Please enter a valid number of points', `${res.status} ${res.message}`);
  }
  const short = await checkout(buyer, { paymentMethod: 'Wallet', pointsToUse: 600 });
  check('too little money for the rest: "Insufficient wallet balance"', short.message === 'Insufficient wallet balance', short.message);
  const broken = await withFailure(Order, 'create', () => checkout(buyer, { paymentMethod: 'COD', pointsToUse: 600 }));
  const now = await has(buyer, 100, 600);
  check('when an order fails, the points stay', broken.status === 500 && now.ok, `${broken.status} ${now.seen}`);
  check('and the history has no trace of it', (await walletOf(buyer)).transactions.length === 2);

  const twice = await buyerWith({ points: 600 });
  await fillCart(twice, [{ item: await makeItem(baker) }]);
  const req = await postRequest(twice);
  const bid = await makeBid(req, baker);
  const both = await Promise.all([
    checkout(twice, { paymentMethod: 'COD', pointsToUse: 600 }),
    choose(twice, req, bid, { paymentMethod: 'COD', pointsToUse: 600 })
  ]);
  const left = await has(twice, 0, 0);
  check('the same points cannot pay for two orders at once', statuses(both) === '201,400' && left.ok, `${statuses(both)} ${left.seen}`);
});

await section('Points across two bakers and on a bid', async () => {
  const buyer = await buyerWith({ points: 1500 });
  await fillCart(buyer, [{ item: await makeItem(baker) }, { item: await makeItem(rival) }]);
  const { data } = await checkout(buyer, { paymentMethod: 'COD', pointsToUse: 1500 });
  const used = data.orders?.map((o) => o.pointsUsed).sort((a, b) => b - a).join(',');
  check('a cart from two bakers uses the points on one order, then the next', used === '1000,500', used);

  const bidder = await buyerWith({ points: 1000, money: 5000 });
  const req = await postRequest(bidder);
  const bid = await makeBid(req, baker);
  const won = await choose(bidder, req, bid, { paymentMethod: 'Wallet', pointsToUse: 1000 });
  const now = await has(bidder, 3000, 0);
  check('points can pay for a chosen bid', won.data.order?.pointsUsed === 1000 && now.ok, `${won.message} ${now.seen}`);
});

await section('Bakers are paid in money for points', async () => {
  const chef = await makeUser('seller');
  const make = async (body) => {
    const buyer = await buyerWith({ money: 2000, points: 400 });
    await fillCart(buyer, [{ item: await makeItem(chef) }]);
    return (await checkout(buyer, body)).data.orders[0];
  };
  const cashOrder = await make({ paymentMethod: 'COD', pointsToUse: 400 });
  await complete(cashOrder, chef);
  let now = await has(chef, 400, 0);
  check('cash order: the baker collects the cash and gets the points part in the wallet', now.ok, now.seen);
  await complete(await make({ paymentMethod: 'Wallet', pointsToUse: 400 }), chef);
  now = await has(chef, 1400, 0);
  check('wallet order: the baker gets the full total', now.ok, now.seen);
  await complete(await make({ paymentMethod: 'COD' }), chef);
  now = await has(chef, 1400, 0);
  check('plain cash order: nothing is added to the wallet', now.ok, now.seen);
});

await section('A baker accepts a request at the buyer\'s budget', async () => {
  const buyer = await buyerWith();
  const req = await postRequest(buyer);
  const agree = (from, body, target = req) =>
    request('POST', `/custom-requests/${target._id}/bids`, { token: from.token, body: { acceptsBudget: true, ...body } });

  const twice = await Promise.all([agree(baker, { budget: 5000 }), agree(baker, { budget: 5000 })]);
  const bid = await Bid.findOne({ request: req._id, seller: baker.id });
  check('one click makes one bid at the budget', statuses(twice) === '201,400' && bid?.price === 5000 && bid.acceptsBudget === true, `${statuses(twice)} ${bid?.price}`);
  const notice = await Notification.findOne({ recipient: buyer.id, type: 'new_bid' });
  check('the buyer is told who accepted', notice?.message === `${baker.user.bakeryName} accepted your request for Rs. 5,000`, notice?.message);

  await request('PATCH', `/custom-requests/${req._id}`, { token: buyer.token, body: { budget: 3500 } });
  const stale = await agree(rival, { budget: 5000 });
  check('if the budget changed in the meantime, the baker must look again', stale.status === 409 && stale.message === 'The budget is now Rs. 3,500. Please check the request again', stale.message);
  const priced = await request('POST', `/custom-requests/${req._id}/bids`, { token: rival.token, body: { price: 4200, deliveryTime: '2 days', note: 'With flowers' } });
  check('a bid with the baker\'s own price is not marked as accepting the budget', priced.data.bid?.acceptsBudget === false, JSON.stringify(priced.data.bid?.acceptsBudget));

  const open = await postRequest(buyer, { budget: null });
  const noBudget = await agree(baker, { budget: null }, open);
  check('without a budget there is nothing to accept', noBudget.status === 400 && noBudget.message === 'This request has no budget. Please place a bid with your price', noBudget.message);

  const final = await choose(buyer, req, bid, { paymentMethod: 'COD' });
  check('choosing that baker as final makes the order at the agreed price', final.data.order?.totalAmount === 5000 && final.data.order.seller === baker.id, final.message);
  check('the other baker is told', Boolean(await Notification.exists({ recipient: rival.id, type: 'bid_not_selected' })));
  check('the order does not show words the buyer never wrote', final.data.order?.note === '', final.data.order?.note);

  const own = await postRequest(buyer);
  const ownBid = await makeBid(own, baker);
  const ordered = await choose(buyer, own, ownBid, { paymentMethod: 'COD', note: 'Ring the bell' });
  const line = ordered.data.order?.items[0].customizationNote;
  check('what the baker offered stays on the order, next to the buyer\'s own note', line === 'Occasion: Birthday · Delivery: 3 days · Baker: Fresh cream' && ordered.data.order.note === 'Ring the bell', `${line} / ${ordered.data.order?.note}`);
});

const openChat = (user, req, other) =>
  request('POST', '/chats', { token: user.token, body: { requestId: req._id, sellerId: other?.id } });
const say = (user, chatId, text) => request('POST', `/chats/${chatId}/messages`, { token: user.token, body: { text } });
const read = (user, chatId, query = '') => request('GET', `/chats/${chatId}${query}`, { token: user.token });
const unread = async (user) => (await request('GET', '/chats/unread', { token: user.token })).data.unread;
const chatsOf = async (user) => (await request('GET', '/chats', { token: user.token })).data.chats || [];
const listen = (user) =>
  new Promise((resolve, fail) => {
    const socket = io(origin, { auth: { token: user.token }, reconnection: false, transports: ['websocket'] });
    const inbox = [];
    socket.on('chat:message', (event) => inbox.push(event));
    socket.on('connect', () => resolve({ socket, inbox }));
    socket.on('connect_error', fail);
  });
const settle = () => new Promise((resolve) => setTimeout(resolve, 250));

await section('Chat about a request', async () => {
  const buyer = await buyerWith();
  const req = await postRequest(buyer);
  const opened = await Promise.all([openChat(baker, req), openChat(baker, req)]);
  const chatId = opened[0].data.chat?._id;
  check('a baker opens one chat per request, even with a double click', Boolean(chatId) && chatId === opened[1].data.chat?._id, statuses(opened));
  check('an empty chat is not listed', (await chatsOf(buyer)).length === 0 && (await chatsOf(baker)).length === 0);

  const [buyerTab, bakerTab] = await Promise.all([listen(buyer), listen(baker)]);
  const sent = await say(baker, chatId, '  Do you want it eggless?  ');
  await say(baker, chatId, 'And which colour?');
  await settle();
  check('the buyer gets the message live', sent.status === 201 && buyerTab.inbox[0]?.message?.text === 'Do you want it eggless?' && buyerTab.inbox[0].chatId === chatId, JSON.stringify(buyerTab.inbox[0]));
  check('it says who wrote it and about what', buyerTab.inbox[0]?.from === baker.user.bakeryName && buyerTab.inbox[0].requestTitle === 'Birthday cake');
  check('only the buyer has unread messages', (await unread(buyer)) === 2 && (await unread(baker)) === 0, `${await unread(buyer)} ${await unread(baker)}`);
  const [listed] = await chatsOf(buyer);
  check('the chat list shows the baker, the last message and the count', listed?.other.name === baker.user.bakeryName && listed.lastMessage === 'And which colour?' && listed.unread === 2, JSON.stringify(listed));

  await request('PATCH', `/chats/${chatId}/read`, { token: buyer.token });
  check('reading clears the count', (await unread(buyer)) === 0);
  await say(buyer, chatId, 'Yes, eggless and pink');
  await settle();
  check('the baker gets the answer live', bakerTab.inbox.at(-1)?.message.text === 'Yes, eggless and pink' && (await unread(baker)) === 1);
  buyerTab.socket.disconnect();
  bakerTab.socket.disconnect();
  const history = (await read(baker, chatId)).data;
  check('both see the messages in order', history.messages?.map((m) => m.text).join('|') === 'Do you want it eggless?|And which colour?|Yes, eggless and pink');

  const mine = (await request('GET', '/custom-requests/my-requests', { token: buyer.token })).data.requests[0];
  check('the buyer sees a baker who is only chatting', mine.chats?.length === 1 && mine.chats[0].seller._id === baker.id && mine.bids.length === 0, JSON.stringify(mine.chats));
  const open = (await request('GET', '/custom-requests/open', { token: baker.token })).data.requests.find((r) => r._id === String(req._id));
  check('the baker sees unread messages on the request', open?.chatUnread === 1, String(open?.chatUnread));
});

await section('Who may chat, and what may be sent', async () => {
  const buyer = await buyerWith();
  const stranger = await buyerWith();
  const admin = await makeUser('admin');
  const req = await postRequest(buyer);
  const chatId = (await openChat(baker, req)).data.chat?._id;
  await say(baker, chatId, 'Hello');

  const outside = await Promise.all([read(rival, chatId), say(rival, chatId, 'Hi'), read(stranger, chatId), say(stranger, chatId, 'Hi')]);
  check('nobody else can read or write in a chat', statuses(outside) === '404,404,404,404', statuses(outside));
  check('a signed-out visitor is refused', (await request('GET', `/chats/${chatId}`)).status === 401);
  check('the admin has no chats', (await request('GET', '/chats', { token: admin.token })).status === 403);
  check('a wrong chat number is "not found", not an error', (await read(buyer, 'abc')).status === 404);
  const other = await openChat(stranger, req, baker);
  check('a buyer cannot open a chat on someone else\'s request', other.status === 404, `${other.status}`);
  const silent = await openChat(buyer, req, rival);
  check('a buyer can only write to a baker who answered', silent.status === 400 && silent.message === 'This baker has not answered your request', silent.message);
  await makeBid(req, rival);
  check('after a bid the buyer can start the chat', (await openChat(buyer, req, rival)).status === 200);

  for (const [what, text] of [['a blank message', '   '], ['no message', undefined], ['something that is not text', { a: 1 }]]) {
    const res = await say(buyer, chatId, text);
    check(`${what}: "Please write a message"`, res.status === 400 && res.message === 'Please write a message', `${res.status} ${res.message}`);
  }
  const long = await say(buyer, chatId, 'a'.repeat(1001));
  check('more than 1,000 letters is refused', long.status === 400 && long.message === 'A message can have up to 1,000 letters', long.message);
  check('1,000 letters is fine', (await say(buyer, chatId, 'a'.repeat(1000))).status === 201);

  for (let i = 0; i < 53; i += 1) await say(baker, chatId, `m${i}`);
  const newest = (await read(buyer, chatId)).data;
  check('a long chat opens with the newest 50', newest.messages?.length === 50 && newest.messages.at(-1).text === 'm52' && newest.hasMore === true, `${newest.messages?.length} ${newest.hasMore}`);
  const older = (await read(buyer, chatId, `?before=${newest.messages?.[0]._id}`)).data;
  check('and the older ones can be loaded', older.messages?.length === 5 && older.messages[0].text === 'Hello' && older.hasMore === false, `${older.messages?.length}`);
});

await section('Chat after the final choice', async () => {
  const CLOSED = 'This request is closed, so you can no longer write here';
  const buyer = await buyerWith();
  const req = await postRequest(buyer);
  const chat = (await openChat(baker, req)).data.chat?._id;
  const lost = (await openChat(rival, req)).data.chat?._id;
  await say(rival, lost, 'I can do it');
  const bid = await makeBid(req, baker);
  await makeBid(req, rival);
  await choose(buyer, req, bid, { paymentMethod: 'COD' });

  const going = await Promise.all([say(buyer, chat, 'See you Friday'), say(baker, chat, 'Thank you')]);
  check('the buyer and the final baker can keep chatting', statuses(going) === '201,201', statuses(going));
  const stopped = await Promise.all([say(rival, lost, 'Please'), say(buyer, lost, 'Sorry')]);
  check('the other chats are closed for both', stopped.every((r) => r.status === 400 && r.message === CLOSED), stopped.map((r) => r.message).join('|'));
  const old = (await read(rival, lost)).data;
  check('but can still be read', old.messages?.length === 1 && old.canWrite === false, JSON.stringify(old.canWrite));
  const late = await openChat(await makeUser('seller'), req);
  check('no new chat can start on a closed request', late.status === 400 && late.message === CLOSED, late.message);

  const removed = await postRequest(buyer);
  const gone = (await openChat(baker, removed)).data.chat?._id;
  await CustomRequest.updateOne({ _id: removed._id }, { $set: { status: 'Removed' } });
  check('a request removed by the admin closes its chat', (await say(baker, gone, 'Hi')).message === CLOSED);

  const shady = await makeUser('seller');
  const next = await postRequest(buyer);
  const shadyChat = (await openChat(shady, next)).data.chat?._id;
  await say(shady, shadyChat, 'Pay me first');
  const boss = await makeUser('admin');
  await request('PATCH', `/admin/users/${shady.id}/block`, { token: boss.token, body: { reason: 'Fraud' } });
  const blocked = await say(buyer, shadyChat, 'Hello?');
  check('a blocked baker cannot be written to', blocked.status === 400 && blocked.message === 'This account is no longer available', blocked.message);
});

await t.finish();
