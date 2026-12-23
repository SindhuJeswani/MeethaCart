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

console.log('\n3. Plain words');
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

console.log('\n4. Page width');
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
