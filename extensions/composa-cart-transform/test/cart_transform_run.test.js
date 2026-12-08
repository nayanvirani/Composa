import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cartTransformRun } from '../src/cart_transform_run.js';
import { message, sign } from '../src/signature.js';

const SHOP = 'maison-oro.myshopify.com';
const SECRET = 'test-secret';

function line({ id = 'gid://shopify/CartLine/1', price = 210050, base = 95000, cur = 'USD', lnk = null, tamper = false, title = 'Custom ring', img = 'https://cdn.example.com/x.png' } = {}) {
  const components = lnk ? lnk.split(',').map((p) => ({ variant_id: p.split(':')[0], cents: Number(p.split(':')[1]) })) : [];
  const sig = sign(SECRET, message(SHOP, 'cfg_1', price, base, cur, components));
  return {
    id,
    quantity: 2,
    merchandise: { __typename: 'ProductVariant', id: 'gid://shopify/ProductVariant/500' },
    configId: { value: 'cfg_1' },
    price: { value: String(tamper ? price - 100000 : price) },
    base: { value: String(base) },
    currency: { value: cur },
    signature: { value: sig },
    linked: lnk ? { value: lnk } : null,
    title: { value: title },
    image: { value: img },
  };
}

const input = (mode, lines, rate = '1.0') => ({
  presentmentCurrencyRate: rate,
  cart: { lines },
  cartTransform: { metafield: { jsonValue: { v: 1, shop: SHOP, secret: SECRET, mode } } },
});

test('update mode sets the signed price', () => {
  const out = cartTransformRun(input('update', [line()]));
  assert.deepEqual(out.operations, [{
    lineUpdate: { cartLineId: 'gid://shopify/CartLine/1', price: { adjustment: { fixedPricePerUnit: { amount: '2100.50' } } }, title: 'Custom ring', image: { url: 'https://cdn.example.com/x.png' } },
  }]);
});

test('expand mode uses the own variant and linked add-ons, converted to presentment currency', () => {
  const out = cartTransformRun(input('expand', [line({ price: 100000, lnk: '4711:20000' })], '0.5'));
  const items = out.operations[0].lineExpand.expandedCartItems;
  assert.deepEqual(items.map((i) => [i.merchandiseId, i.price.adjustment.fixedPricePerUnit.amount]), [
    ['gid://shopify/ProductVariant/500', '400.00'],
    ['gid://shopify/ProductVariant/4711', '100.00'],
  ]);
});

test('tampered, unsigned and foreign lines are left alone', () => {
  const plain = { id: 'gid://shopify/CartLine/9', quantity: 1, merchandise: { __typename: 'ProductVariant', id: 'gid://shopify/ProductVariant/1' } };
  const out = cartTransformRun(input('update', [line({ tamper: true }), plain]));
  assert.deepEqual(out.operations, []);
});

test('linked components can not be added after signing', () => {
  const l = line({ price: 100000 });
  l.linked = { value: '4711:1' };
  assert.deepEqual(cartTransformRun(input('expand', [l])).operations, []);
});

test('discount mode and missing config do nothing', () => {
  assert.deepEqual(cartTransformRun(input('discount', [line()])).operations, []);
  assert.deepEqual(cartTransformRun({ cart: { lines: [line()] }, cartTransform: { metafield: null } }).operations, []);
});

test('non-https images are not passed to checkout', () => {
  const out = cartTransformRun(input('update', [line({ img: 'javascript:alert(1)' })]));
  assert.equal(out.operations[0].lineUpdate.image, undefined);
});

function linkedLine(price, components, opts = {}) {
  const enc = components.map((c) => c.variant_id + ':' + c.cents + (c.quantity !== 1 ? ':' + c.quantity : '')).join(',');
  const l = line({ price, ...opts });
  l.signature = { value: sign(SECRET, message(SHOP, 'cfg_1', price, 95000, 'USD', components)) };
  l.linked = { value: opts.tamperLinked || enc };
  return l;
}

test('add-on quantities expand into that many units of the add-on variant', () => {
  const comps = [{ variant_id: '101', cents: 1250, quantity: 2 }, { variant_id: '102', cents: 1800, quantity: 1 }];
  const out = cartTransformRun(input('expand', [linkedLine(100000, comps)]));
  const items = out.operations[0].lineExpand.expandedCartItems;
  assert.deepEqual(items.map((i) => [i.merchandiseId, i.quantity, i.price.adjustment.fixedPricePerUnit.amount]), [
    ['gid://shopify/ProductVariant/500', 1, '957.00'],
    ['gid://shopify/ProductVariant/101', 2, '12.50'],
    ['gid://shopify/ProductVariant/102', 1, '18.00'],
  ]);
});

test('free add-ons stay in the bundle at zero', () => {
  const out = cartTransformRun(input('expand', [linkedLine(50000, [{ variant_id: '101', cents: 0, quantity: 1 }])]));
  const items = out.operations[0].lineExpand.expandedCartItems;
  assert.deepEqual(items.map((i) => i.price.adjustment.fixedPricePerUnit.amount), ['500.00', '0.00']);
});

test('update-mode stores also expand when there are add-on products', () => {
  const out = cartTransformRun(input('update', [linkedLine(60000, [{ variant_id: '101', cents: 1000, quantity: 3 }])]));
  assert.ok(out.operations[0].lineExpand, 'expected lineExpand');
  assert.equal(out.operations[0].lineExpand.expandedCartItems[1].quantity, 3);
});

test('add-on quantities can not be raised after signing', () => {
  const comps = [{ variant_id: '101', cents: 1250, quantity: 2 }];
  const out = cartTransformRun(input('expand', [linkedLine(100000, comps, { tamperLinked: '101:1250:9' })]));
  assert.deepEqual(out.operations, []);
});
