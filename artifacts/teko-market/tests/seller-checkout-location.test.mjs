import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const checkout = await readFile(new URL('../src/screens/CheckoutScreen.js', import.meta.url), 'utf8');

test('checkout opens a bottom sheet and requires a location before continuing', () => {
  assert.match(checkout, /locationModalVisible/);
  assert.match(checkout, /animationType="slide"/);
  assert.match(checkout, /items\.length > 0 && !done && !locationReady/);
  assert.match(checkout, /if \(!locationReady\) return setErr\('Ajoutez votre localisation/);
  assert.match(checkout, /disabled=\{!locationReady\}/);
});

test('buyer can enter a place manually or request foreground GPS themselves', () => {
  assert.match(checkout, /placeholder="Quartier, rue, ville ou village"/);
  assert.match(checkout, /Détecter ma position GPS/);
  assert.match(checkout, /Location\.getForegroundPermissionsAsync\(\)/);
  assert.match(checkout, /Location\.requestForegroundPermissionsAsync\(\)/);
  assert.match(checkout, /permission\.canAskAgain/);
  assert.match(checkout, /Linking\.openSettings\(\)/);
  assert.match(checkout, /locationNeedsSettings/);
  assert.match(checkout, /Platform\.OS === 'web'[\s\S]*getCurrentLocationPayload\(\)/);
  assert.match(checkout, /Dans les réglages du site de votre navigateur/);
  assert.match(checkout, /onPress=\{useCurrentLocation\}/);
  assert.match(checkout, /setDeliveryCoordinates\(coordinates\)/);
  assert.match(checkout, /updateCurrentLocation\(/);
  assert.match(checkout, /Localisation ajoutée à cette commande/);
});

test('location and coordinates are saved with the order without forcing delivery tracking', () => {
  assert.match(checkout, /address: addr\.trim\(\)/);
  assert.match(checkout, /deliveryCoordinates,/);
  assert.match(checkout, /deliveryRequired: deliveryItems\.length > 0/);
});
