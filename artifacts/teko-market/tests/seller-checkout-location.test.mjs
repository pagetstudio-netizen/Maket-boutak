import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const [checkout, addressScreen, app] = await Promise.all([
  readFile(new URL('../src/screens/CheckoutScreen.js', import.meta.url), 'utf8'),
  readFile(new URL('../src/screens/DeliveryAddressesScreen.js', import.meta.url), 'utf8'),
  readFile(new URL('../App.js', import.meta.url), 'utf8'),
]);

test('checkout no longer interrupts entry with the address popup and routes to the saved-address page', () => {
  assert.doesNotMatch(checkout, /locationModalVisible/);
  assert.match(checkout, /navigation\.navigate\('DeliveryAddresses', \{ returnToCheckout: true \}\)/);
  assert.match(checkout, /if \(deliveryItems\.length > 0 && !selectedAddress\) \{\s*setErr\(''\);\s*navigation\.navigate\('DeliveryAddresses', \{ returnToCheckout: true \}\);\s*return;\s*\}/);
  assert.match(app, /Stack\.Screen name="DeliveryAddresses" component=\{DeliveryAddressesScreen\} options=\{NH\}/);
});

test('saving a new address opened from checkout returns to the payment screen', () => {
  assert.match(addressScreen, /if \(returnToCheckout\) \{\s*navigation\.goBack\(\);\s*return;\s*\}/);
  assert.match(addressScreen, /isDefault: returnToCheckout \|\| addresses\.length === 0/);
});

test('delivery form offers selection and optional native GPS without free-typing region or city', () => {
  assert.match(addressScreen, /TOGO_REGIONS/);
  assert.match(addressScreen, /TOGO_LOCALITIES/);
  assert.match(addressScreen, /delivery-region-picker/);
  assert.match(addressScreen, /delivery-city-picker/);
  assert.match(addressScreen, /Détecter ma position GPS/);
  assert.match(addressScreen, /Location\.getForegroundPermissionsAsync\(\)/);
  assert.match(addressScreen, /Location\.requestForegroundPermissionsAsync\(\)/);
  assert.match(addressScreen, /Linking\.openSettings\(\)/);
  assert.match(addressScreen, /updateCurrentLocation\(/);
  assert.match(addressScreen, /KeyboardAwareScrollView/);
});

test('saved address and coordinates go with physical orders without exposing address phone', () => {
  assert.match(checkout, /address: deliveryItems\.length \? formatDeliveryAddressForOrder\(selectedAddress\) : ''/);
  assert.match(checkout, /deliveryCoordinates: deliveryItems\.length \? selectedAddress\?\.coordinates \|\| null : null/);
  assert.match(checkout, /deliveryArea: deliveryItems\.length \? selectedAddress\?\.city \|\| '' : ''/);
  assert.match(checkout, /deliveryRequired: deliveryItems\.length > 0/);
});
