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
