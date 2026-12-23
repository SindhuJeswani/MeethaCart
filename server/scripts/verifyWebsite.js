/**
 * Checks that the website and the server agree.
 *   1. Every API address the website calls exists on the server.
 *   2. Orders are labelled with the payment method that was really used.
 *   3. Text shown to people uses plain words.
 *   4. Every page uses the same page width, so its boxes line up with the top bar.
 * Needs no database. Run with: node scripts/verifyWebsite.js
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath, pathToFileURL } from 'url';

process.env.JWT_SECRET ||= 'only-for-this-test';
const { default: app } = await import('../app.js');

const clientSrc = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../client/src');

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

const segments = (address) => address.split('/').filter(Boolean);

// Express 4 keeps the mount path of a router only as a regular expression
const mountPath = (layer) =>
  layer.regexp.source
    .replace(/^\^/, '')
    .replace('\\/?(?=\\/|$)', '')
    .replace(/\\\//g, '/')
    .replace(/\\-/g, '-');

const serverRoutes = app._router.stack
  .filter((layer) => layer.name === 'router')
  .flatMap((mounted) =>
    mounted.handle.stack
      .filter((layer) => layer.route)
      .flatMap((layer) =>
        Object.keys(layer.route.methods).map((method) => ({
          method,
          parts: segments(mountPath(mounted) + layer.route.path)
        }))
      )
  );

const sourceFiles = fs
  .readdirSync(clientSrc, { recursive: true })
  .filter((file) => /\.jsx?$/.test(file))
  .map((file) => path.join(clientSrc, file));

const clientCalls = sourceFiles.flatMap((file) =>
  [...fs.readFileSync(file, 'utf8').matchAll(/\bapi\.(get|post|put|patch|delete)\(\s*(['"`])([\s\S]*?)\2/g)].map(
    ([, method, , address]) => ({
      file: path.basename(file),
      method,
      address: `/api${address.replace(/\$\{[^}]*\}/g, '*').split('?')[0]}`
    })
  )
);

const isServed = ({ method, address }) => {
  const wanted = segments(address);
  return serverRoutes.some(
    (route) =>
      route.method === method &&
      route.parts.length === wanted.length &&
      route.parts.every((part, i) => part.startsWith(':') || wanted[i] === '*' || part === wanted[i])
  );
};

console.log('\n1. API addresses used by the website');
assert('Website calls and server routes were both found', clientCalls.length > 50 && serverRoutes.length > 50,
  `${clientCalls.length} calls, ${serverRoutes.length} routes`);
for (const call of clientCalls) {
  assert(`${call.method.toUpperCase()} ${call.address} (${call.file})`, isServed(call), 'the server has no such address');
}

console.log('\n2. Payment method shown on orders');
const constants = await import(pathToFileURL(path.join(clientSrc, 'config/orderConstants.js')));
const label = constants.paymentMethodLabel ?? (() => 'no paymentMethodLabel function');
assert('A wallet order is labelled Wallet', label('Wallet') === 'Wallet', label('Wallet'));
assert('A cash order is labelled Cash on Delivery', label('COD') === 'Cash on Delivery', label('COD'));

const missing = (name) => () => `no ${name} function`;
const paidWith = constants.paidWith ?? missing('paidWith');
const cashDue = constants.cashDue ?? missing('cashDue');
const pointsReturned = constants.pointsReturned ?? missing('pointsReturned');
const splitPayment = constants.splitPayment ?? missing('splitPayment');
const orderWith = (paymentMethod, pointsUsed, paymentStatus = 'Pending') => ({ totalAmount: 1000, paymentMethod, pointsUsed, paymentStatus });
for (const [name, order, words, cash] of [
  ['cash', orderWith('COD', 0), 'Cash on Delivery', 1000],
  ['wallet money', orderWith('Wallet', 0), 'Wallet', 0],
  ['points and cash', orderWith('COD', 600), 'Points and Cash on Delivery', 400],
  ['points and wallet money', orderWith('Wallet', 600), 'Points and Wallet', 0],
  ['only points', orderWith('Wallet', 1000), 'Points', 0],
  ['an order from before points existed', orderWith('COD', undefined), 'Cash on Delivery', 1000]
]) {
  assert(`Paid with ${name}: "${words}", Rs. ${cash} cash to collect`, paidWith(order) === words && cashDue(order) === cash, `${paidWith(order)}, ${cashDue(order)}`);
}
assert('A rejected wallet order gives the whole total back as points', pointsReturned(orderWith('Wallet', 600, 'Refunded')) === 1000);
assert('A rejected cash order gives back only the points', pointsReturned(orderWith('COD', 600, 'Refunded')) === 600);
assert('Nothing is given back while an order is running', pointsReturned(orderWith('Wallet', 600, 'Collected')) === 0);
const rejected = (...payment) => ({ ...orderWith(...payment), status: 'Rejected' });
const cashAfterReject = [cashDue(rejected('COD', 600, 'Refunded')), cashDue(rejected('COD', 0))].join();
assert('No cash is collected for a rejected order', cashAfterReject === '0,0', cashAfterReject);
const refundNote = constants.refundNote ?? missing('refundNote');
for (const [name, order, words] of [
  ['paid by wallet', rejected('Wallet', 600, 'Refunded'), '1,000 points are back in your wallet.'],
  ['part paid with points', rejected('COD', 600, 'Refunded'), '600 points are back in your wallet.'],
  ['to be paid in cash', rejected('COD', 0), 'You do not have to pay anything.']
]) {
  assert(`A rejected order ${name} says: "${words}"`, refundNote(order) === words, refundNote(order));
}
const split = (total, points, usePoints) => JSON.stringify(splitPayment({ total, points, usePoints }));
assert('Points pay part of a bill', split(1000, 600, true) === '{"pointsUsed":600,"rest":400}', split(1000, 600, true));
assert('Points never pay more than the bill', split(1000, 2500, true) === '{"pointsUsed":1000,"rest":0}', split(1000, 2500, true));
assert('Points stay when the buyer does not use them', split(1000, 600, false) === '{"pointsUsed":0,"rest":1000}', split(1000, 600, false));

console.log('\n3. Moving between pages');
// Waiting for the old page to fade out left the screen empty when its data arrived during the fade
const appCode = fs.readFileSync(path.join(clientSrc, 'App.jsx'), 'utf8');
assert('A new page opens at once, without waiting for the old one', !/<AnimatePresence[^>]*mode="wait"/.test(appCode));

console.log('\n4. Plain words');
const withoutComments = (code) => code.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`])\/\/.*$/gm, '$1');
const serverRoot = path.resolve(clientSrc, '../../server');
const serverFiles = ['config', 'controllers', 'middleware', 'models', 'services', 'utils'].flatMap((folder) =>
  fs
    .readdirSync(path.join(serverRoot, folder), { recursive: true })
    .filter((file) => file.endsWith('.js'))
    .map((file) => path.join(serverRoot, folder, file))
);
const unwanted = /\b(demo|demonstration|artisan\w*|handcrafted|delicious|bespoke|governance)\b/gi;
const wordy = [...sourceFiles, ...serverFiles].flatMap((file) => {
  const found = withoutComments(fs.readFileSync(file, 'utf8')).match(unwanted);
  return found ? [`${path.basename(file)}: ${[...new Set(found)].join(', ')}`] : [];
});
assert('No page or message uses words like demo or artisan', wordy.length === 0, wordy.join(' | '));

console.log('\n5. Page width');
const ownWidth = sourceFiles
  .filter((file) => /[\\/]pages[\\/]/.test(file))
  .filter((file) => /page-container[^"]*\bmax-w-(?!md\b)|\bmax-w-(\[\d+px\]|\dxl) mx-auto px-|<main className="flex-1 /.test(fs.readFileSync(file, 'utf8')))
  .map((file) => path.basename(file));
assert('Every page uses the shared page width', ownWidth.length === 0, ownWidth.join(', '));

const wideTables = sourceFiles
  .filter((file) => /<table className="(?![^"]*\btable-stack\b)/.test(fs.readFileSync(file, 'utf8')))
  .map((file) => path.basename(file));
assert('Every table turns into cards on small screens', wideTables.length === 0, wideTables.join(', '));

console.log(`\nSummary: ${passed} passed, ${failed} failed.`);
process.exit(failed > 0 ? 1 : 0);
