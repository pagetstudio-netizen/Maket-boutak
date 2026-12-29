import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import {
  createEmptyDeliveryAddress,
  formatDeliveryAddressForOrder,
  getDefaultDeliveryAddress,
  normalizeDeliveryAddress,
  TOGO_LOCALITIES,
  TOGO_REGIONS,
  validateDeliveryAddress,
} from '../src/deliveryAddresses.mjs';

test('address form offers all five Togo regions and a broad searchable place register', () => {
  assert.deepEqual(TOGO_REGIONS, ['Maritime', 'Plateaux', 'Centrale', 'Kara', 'Savanes']);
  assert.ok(TOGO_LOCALITIES.length > 3_800);
  assert.ok(TOGO_LOCALITIES.includes('Lomé'));
  assert.ok(TOGO_LOCALITIES.includes('Dapaong'));
});

test('address validation requires selected locality, region, recipient, phone and detailed address', () => {
  const address = {
    ...createEmptyDeliveryAddress(),
    firstName: 'Ama',
    lastName: 'Mensah',
    phone: '90123456',
    region: 'Maritime',
    city: 'Lomé',
    postalCode: '00000',
    addressLine1: 'Rue de la Paix',
  };
  assert.equal(validateDeliveryAddress(address), '');
  assert.match(validateDeliveryAddress({ ...address, city: 'Mon village' }), /ville ou un village/);
  assert.match(validateDeliveryAddress({ ...address, region: 'Autre' }), /région/);
  assert.match(validateDeliveryAddress({ ...address, phone: '1234' }), /8 chiffres/);
});

test('order delivery text includes recipient and location but never delivery phone', () => {
  const address = normalizeDeliveryAddress({
    firstName: 'Ama',
    lastName: 'Mensah',
    phone: '90123456',
    region: 'Maritime',
    city: 'Lomé',
    postalCode: '00000',
    addressLine1: 'Rue de la Paix',
    addressLine2: 'Appartement 3',
  });
  const orderAddress = formatDeliveryAddressForOrder(address);
  assert.match(orderAddress, /Ama Mensah/);
  assert.match(orderAddress, /Rue de la Paix/);
  assert.match(orderAddress, /Lomé/);
  assert.doesNotMatch(orderAddress, /90123456|228/);
});

test('default address helper uses the selected default or first saved record', () => {
  const first = { id: 'first' };
  const second = { id: 'second', isDefault: true };
  assert.equal(getDefaultDeliveryAddress([first, second]), second);
  assert.equal(getDefaultDeliveryAddress([first]), first);
  assert.equal(getDefaultDeliveryAddress([]), null);
});

test('account exposes a dedicated address-management action', async () => {
  const profile = await readFile(new URL('../src/screens/InfoScreens.js', import.meta.url), 'utf8');
  assert.match(profile, /Adresses de livraison/);
  assert.match(profile, /go\('DeliveryAddresses'\)/);
});
