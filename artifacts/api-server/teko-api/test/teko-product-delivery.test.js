'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const {
  configuredShopDeliveryAreas,
  productAllowsDeliveryArea,
  validateProductDeliveryAreas,
} = require('../teko-product-delivery');

const apiSource = fs.readFileSync(path.join(__dirname, '..', 'teko-api-server.js'), 'utf8');
const productRouteStart = apiSource.indexOf("const productCollection = route === '/v1/products';");
const productRouteEnd = apiSource.indexOf("if (route === '/v1/seller/reviews'", productRouteStart);
const productRoutes = apiSource.slice(productRouteStart, productRouteEnd);
const shop = {
  deliveryAreas: ['Lomé', 'Kara'],
  deliveryRates: [
    { area: 'Lomé', amount: 500 },
    { area: 'Kara', amount: 1200 },
  ],
};

test('product delivery areas default to the shop zones and accept only configured selections', () => {
  assert.deepEqual(configuredShopDeliveryAreas(shop), ['Lomé', 'Kara']);
  assert.deepEqual(validateProductDeliveryAreas(undefined, shop), ['Lomé', 'Kara']);
  assert.deepEqual(validateProductDeliveryAreas(['Kara'], shop), ['Kara']);
  assert.throws(
    () => validateProductDeliveryAreas(['Atakpamé'], shop),
    { code: 'INVALID_PRODUCT_DELIVERY_AREAS', status: 400 },
  );
  assert.throws(
    () => validateProductDeliveryAreas([], shop),
    { code: 'PRODUCT_DELIVERY_AREAS_REQUIRED', status: 400 },
  );
});

test('orders are not blocked when the buyer is outside a configured delivery area', () => {
  assert.equal(productAllowsDeliveryArea({ deliveryAreas: ['Lomé'] }, 'Agoè, Lome'), true);
  assert.equal(productAllowsDeliveryArea({ deliveryAreas: ['Lomé'] }, 'Kara'), false);
  assert.equal(productAllowsDeliveryArea({}, 'Kara'), true);
  assert.doesNotMatch(apiSource, /productAllowsDeliveryArea\(product\.data \|\| \{\}, deliveryArea\)/);
  assert.doesNotMatch(apiSource, /PRODUCT_DELIVERY_AREA_UNAVAILABLE/);
  assert.match(apiSource, /if \(!match\) return 0;/);
  assert.match(apiSource, /shopDeliveryFee\(product\.shop_data, deliveryArea\)/);
});

test('product creation and edits require a seller session and stay scoped to the owner', () => {
  assert.ok(productRouteStart >= 0 && productRouteEnd > productRouteStart);
  assert.match(productRoutes, /if \(productCollection && req\.method === 'POST'\) \{\s*ensureSeller\(user\);/);
  assert.match(productRoutes, /if \(productMatch && \['PATCH', 'PUT'\]\.includes\(req\.method\)\) \{\s*ensureSeller\(user\);/);
  assert.match(productRoutes, /if \(productMatch && req\.method === 'DELETE'\) \{\s*ensureSeller\(user\);/);
  assert.match(productRoutes, /WHERE id = \$1 AND owner_id = \$2/);
  assert.match(productRoutes, /WHERE p\.id = \$1 AND p\.owner_id = \$2/);
  assert.match(productRoutes, /WHERE id = \$1 AND owner_id = \$2\s+AND EXISTS/);
  assert.match(productRoutes, /SELECT id, data FROM teko_shops WHERE id = \$1 AND owner_id = \$2/);
  assert.match(productRoutes, /VALUES \(\$1, \$2, \$3, \$4, \$5, \$6, 'draft', \$7, \$8, '\{\}'::jsonb\)/);
  assert.match(productRoutes, /WHERE id = \$1 AND owner_id = \$2 RETURNING \*/);
});
