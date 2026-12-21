import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const appSource = readFileSync(new URL('../App.js', import.meta.url), 'utf8');
const recoverySource = readFileSync(new URL('../src/imagePickerRecovery.mjs', import.meta.url), 'utf8');
const shopSource = readFileSync(new URL('../src/screens/SellerShopScreen.js', import.meta.url), 'utf8');
const kycSource = readFileSync(new URL('../src/screens/SellerScreens.js', import.meta.url), 'utf8');
const productSource = readFileSync(new URL('../src/screens/SellerProductScreens.js', import.meta.url), 'utf8');

test('Android pending picker results return to the saved form and field', () => {
  assert.match(appSource, /ImagePicker\.getPendingResultAsync\(\)/);
  assert.match(appSource, /readImagePickerRequest\(\)/);
  assert.match(appSource, /navigationRef\.navigate\(pendingImageRecovery\.request\.screen/);
  assert.match(appSource, /imagePickerRecovery:\s*\{[\s\S]*?field: pendingImageRecovery\.request\.field/);
  assert.match(appSource, /state === 'active'\) void recoverPendingImagePicker/);
  assert.match(recoverySource, /saveImagePickerRequest/);
  assert.match(recoverySource, /SecureStore\.setItemAsync/);
  assert.match(recoverySource, /SecureStore\.deleteItemAsync/);
});

test('shop logo, KYC, and product image pickers save recovery context', () => {
  for (const source of [shopSource, kycSource, productSource]) {
    assert.match(source, /saveImagePickerRequest\(/);
    assert.match(source, /clearImagePickerRequest\(/);
    assert.match(source, /route\?\.params\?\.imagePickerRecovery/);
  }
  assert.match(kycSource, /field: key/);
});
