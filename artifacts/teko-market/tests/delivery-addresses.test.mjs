import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import {
  createEmptyDeliveryAddress,
  deliveryAddressListsMatch,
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
    addressLine1: 'Rue de la Paix',
  };
  assert.equal(validateDeliveryAddress(address), '');
  assert.match(validateDeliveryAddress({ ...address, city: 'Mon village' }), /ville ou un village/);
  assert.match(validateDeliveryAddress({ ...address, region: 'Autre' }), /région/);
  assert.match(validateDeliveryAddress({ ...address, phone: '1234' }), /8 chiffres/);
});

test('one address field accepts legacy address lines and omits postal code', () => {
  const address = normalizeDeliveryAddress({
    addressLine1: 'Rue de la Paix',
    addressLine2: 'Appartement 3',
    postalCode: '00000',
    city: 'Lomé',
    region: 'Maritime',
  });
  assert.equal(address.addressLine1, 'Rue de la Paix, Appartement 3');
  assert.equal('addressLine2' in address, false);
  assert.equal('postalCode' in address, false);
  assert.equal(formatDeliveryAddressForOrder(address), 'Rue de la Paix, Appartement 3, Lomé, Maritime, Togo');
});

test('order delivery text includes recipient and location but never delivery phone', () => {
  const address = normalizeDeliveryAddress({
    firstName: 'Ama',
    lastName: 'Mensah',
    phone: '90123456',
    region: 'Maritime',
    city: 'Lomé',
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

test('address save is confirmed only when the server returns the complete saved list', () => {
  const requested = [
    normalizeDeliveryAddress({
      id: 'address-1',
      firstName: 'Ama',
      lastName: 'Mensah',
      phone: '90123456',
      region: 'Maritime',
      city: 'Lomé',
      addressLine1: 'Rue de la Paix',
      isDefault: true,
    }),
  ];
  assert.equal(deliveryAddressListsMatch(requested, requested), true);
  assert.equal(deliveryAddressListsMatch(requested, []), false);
  assert.equal(deliveryAddressListsMatch(requested, [{ ...requested[0], addressLine1: '' }]), false);
  assert.equal(deliveryAddressListsMatch([], []), true);
});

test('account exposes a dedicated address-management action', async () => {
  const profile = await readFile(new URL('../src/screens/InfoScreens.js', import.meta.url), 'utf8');
  assert.match(profile, /Adresses de livraison/);
  assert.match(profile, /go\('DeliveryAddresses'\)/);
});

test('delivery form uses one full-address field and explains seller delivery access accurately', async () => {
  const source = await readFile(new URL('../src/screens/DeliveryAddressesScreen.js', import.meta.url), 'utf8');
  assert.match(source, /label="Adresse complète"/);
  assert.match(source, /testID="delivery-address"/);
  assert.doesNotMatch(source, /Code postal|Ligne 1 d’adresse|Ligne 2 d’adresse|delivery-postal-code|delivery-address-line2/);
  assert.match(source, /La boutique concernée reçoit les informations/);
  assert.doesNotMatch(source, /reste privé|n’est pas transmis au vendeur|n’est pas communiqué au vendeur/);
});

test('delivery-address save button has rounded corners', async () => {
  const source = await readFile(new URL('../src/screens/DeliveryAddressesScreen.js', import.meta.url), 'utf8');
  assert.match(source, /saveButton: \{[^}]*borderRadius: 12/);
});

test('delivery-address privacy and cookies link opens the in-app privacy policy', async () => {
  const source = await readFile(new URL('../src/screens/DeliveryAddressesScreen.js', import.meta.url), 'utf8');
  assert.match(source, /navigation\.navigate\('LegalInfo', \{ type: 'privacy' \}\)/);
  assert.match(source, /accessibilityLabel="Ouvrir la politique de confidentialité"/);
  assert.match(source, /testID="delivery-privacy-policy"/);
});

test('delivery-address save scopes its payload correctly and does not reference it from profile editing', async () => {
  const cart = await readFile(new URL('../src/cart.js', import.meta.url), 'utf8');
  const api = await readFile(new URL('../src/tekoApi.js', import.meta.url), 'utf8');
  const profileUpdate = cart
    .split('const updateProfile = async (patch) => {')[1]
    .split('const saveDeliveryAddresses = async')[0];
  const addressSave = cart
    .split('const saveDeliveryAddresses = async (deliveryAddresses) => {')[1]
    .split('const updateCurrentLocation')[0];
  assert.doesNotMatch(profileUpdate, /requestedAddresses/);
  assert.match(addressSave, /if \(!Array\.isArray\(deliveryAddresses\)\)/);
  assert.match(addressSave, /const requestedAddresses = deliveryAddresses/);
  assert.match(addressSave, /deliveryAddresses: requestedAddresses/);
  assert.match(addressSave, /let updatedUser = toAppUser\(response\.user\)/);
  assert.match(addressSave, /if \(!deliveryAddressListsMatch\(requestedAddresses, savedAddresses\)\) \{\s*const verificationResponse = await tekoApi\('\/v1\/auth\/me'\);\s*updatedUser = toAppUser\(verificationResponse\.user\);\s*savedAddresses = updatedUser\?\.deliveryAddresses;\s*\}/);
  assert.match(addressSave, /deliveryAddressListsMatch\(requestedAddresses, savedAddresses\)/);
  assert.doesNotMatch(addressSave, /:\s*requestedAddresses\s*;/);
  assert.match(addressSave, /tekoApi\('\/v1\/me'/);
  assert.match(addressSave, /reportDeliveryAddressSaveMismatch\(\s*requestedAddresses\.length,\s*Array\.isArray\(savedAddresses\) \? savedAddresses\.length : null,\s*true,\s*\)/);
  assert.match(api, /reportDeliveryAddressSaveMismatch\(requestedCount, savedCount, usedProfileRefresh = false\)[\s\S]*?DELIVERY_ADDRESS_PERSISTENCE_MISMATCH[\s\S]*?reportClientApiError\('\/v1\/me', 'PATCH', error\)/);
  assert.match(api, /authenticated profile reread[\s\S]*?contained \${returnedCount} delivery addresses; \${expectedCount} were requested/);
});
