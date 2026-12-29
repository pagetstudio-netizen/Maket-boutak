import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import {
  formatReverseGeocodeAddress,
  formatShopLocations,
  getReadableAddressLabel,
} from '../src/locationDisplay.mjs';

const addressScreen = await readFile(new URL('../src/screens/DeliveryAddressesScreen.js', import.meta.url), 'utf8');
const tracking = await readFile(new URL('../src/screens/TrackingScreen.js', import.meta.url), 'utf8');
const product = await readFile(new URL('../src/screens/ProductScreen.js', import.meta.url), 'utf8');
const shopProfile = await readFile(new URL('../src/screens/SellerProfileScreen.js', import.meta.url), 'utf8');
const sellerLocations = await readFile(new URL('../src/screens/SellerManagementScreens.js', import.meta.url), 'utf8');

test('GPS reverse geocoding shows neighborhood and city, not street numbers', () => {
  assert.equal(formatReverseGeocodeAddress({
    name: '12',
    street: 'Rue 12',
    streetNumber: '12',
    district: 'Bè',
    city: 'Lomé',
    region: 'Maritime',
    country: 'Togo',
  }), 'Bè, Lomé');
  assert.equal(formatReverseGeocodeAddress({ district: 'Lomé', city: 'Lomé' }), 'Lomé');
  assert.equal(formatReverseGeocodeAddress(null), '');
});

test('saved GPS coordinates are never used as a customer-facing address', () => {
  assert.equal(getReadableAddressLabel('GPS 6.13160, 1.22400'), '');
  assert.equal(getReadableAddressLabel('Bè, Lomé'), 'Bè, Lomé');
  assert.match(addressScreen, /formatReverseGeocodeAddress\(place\)/);
  assert.doesNotMatch(addressScreen, /GPS \$\{coordinates\.latitude\.toFixed/);
  assert.match(tracking, /getReadableAddressLabel\(order\?\.address\)/);
  assert.doesNotMatch(tracking, /GPS \{coordinates\.latitude\.toFixed/);
});

test('product and shop profile pages use readable saved shop locations', () => {
  assert.equal(formatShopLocations([
    { address: 'Bè-Kpota', place: 'Lomé', region: 'Maritime' },
  ]), 'Bè-Kpota, Lomé, Maritime');
  assert.match(product, /formatShopLocations\(productShop\.locations, productShop\.city\)/);
  assert.match(shopProfile, /formatShopLocations\(sellerShop\.locations, sellerShop\.city\)/);
  assert.match(sellerLocations, /Location\.reverseGeocodeAsync\(coordinates\)/);
  assert.match(sellerLocations, /place: current\.place \|\| city/);
  assert.match(sellerLocations, /address: current\.address \|\| district/);
  assert.doesNotMatch(sellerLocations, /Coordonnées GPS ajoutées/);
});
