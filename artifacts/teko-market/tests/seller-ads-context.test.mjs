import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const cartSource = readFileSync(new URL('../src/cart.js', import.meta.url), 'utf8');
const sellerScreensSource = readFileSync(new URL('../src/screens/SellerScreens.js', import.meta.url), 'utf8');

test('seller Ads receives the pricing refresh action from the cart context', () => {
  assert.match(cartSource, /const refreshSellerAdsPricing = useCallback\(async \(\) => \{/);
  assert.match(cartSource, /sellerAdsPricingError, refreshSellerAdsPricing, platformControls/);
  assert.match(sellerScreensSource, /sellerAdsPricingError, refreshSellerAdsPricing/);
  assert.match(sellerScreensSource, /useEffect\(\(\) => \{ void refreshSellerAdsPricing\(\); \}, \[refreshSellerAdsPricing\]\)/);
});

test('seller Ads supports complete-shop campaigns only with three published products', () => {
  assert.match(sellerScreensSource, /label="Que souhaitez-vous promouvoir \?"/);
  assert.match(sellerScreensSource, /value: 'product', label: 'Un produit'/);
  assert.match(sellerScreensSource, /value: 'shop', label: 'Toute la boutique'/);
  assert.match(sellerScreensSource, /const shopPromotionReady = mine\.length >= 3/);
  assert.match(sellerScreensSource, /targetType,\s*productId: targetType === 'product' \? pid : null,\s*shopId: sv\.shop\.id/);
  assert.match(cartSource, /body: \{\s*clientRequestId,\s*targetType,\s*shopId: String\(shopId \|\| ''\),\s*\.\.\.\(productId \? \{ productId \} : \{\}\)/);
});
