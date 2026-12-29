'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { publicDeliveryAddresses, sanitizeSelfProfilePatch } = require('../teko-user-profile');
const apiServerSource = readFileSync(require.resolve('../teko-api-server'), 'utf8');

test('self-service profile updates retain normal fields but discard role and administrator fields', () => {
  assert.deepEqual(sanitizeSelfProfilePatch({
    gender: 'Homme',
    birthDate: '1993-10-21',
    avatar: 'https://example.test/avatar.png',
    role: 'Admin',
    adminRole: 'super_admin',
    permissions: ['*'],
    is_admin: true,
    disabled_at: 'now',
  }), {
    gender: 'Homme',
    birthDate: '1993-10-21',
    avatar: 'https://example.test/avatar.png',
  });
});

test('self-service profile updates cannot change KYC decisions or accept invalid objects', () => {
  assert.deepEqual(sanitizeSelfProfilePatch({
    gender: 'Femme',
    kycStatus: 'approved',
    kycApprovedAt: 'now',
    KYCReviewer: 'user-supplied',
  }), { gender: 'Femme' });
  assert.deepEqual(sanitizeSelfProfilePatch([]), {});
  assert.deepEqual(sanitizeSelfProfilePatch(null), {});
});

test('self-service profile updates discard prototype keys recursively', () => {
  const submitted = JSON.parse('{"__proto__":{"role":"Admin"},"constructor":{"prototype":{"isAdmin":true}},"sellerOnboarding":{"shopCreationStartedAt":"2026-12-22T00:00:00.000Z","__proto__":{"role":"Admin"},"constructor":{"prototype":{"permissions":["*"]}}}}');

  assert.deepEqual(sanitizeSelfProfilePatch(submitted), {
    sellerOnboarding: {
      shopCreationStartedAt: '2026-12-22T00:00:00.000Z',
    },
  });
});

test('delivery addresses are kept private in the customer profile and limited to safe fields', () => {
  assert.deepEqual(sanitizeSelfProfilePatch({
    deliveryAddresses: [
      {
        id: 'address-1',
        firstName: 'Ama',
        lastName: 'Mensah',
        phone: '+228 90 12 34 56',
        region: 'Maritime',
        city: 'Lomé',
        postalCode: '00000',
        addressLine1: 'Rue de la Paix',
        addressLine2: 'Appartement 3',
        coordinates: { latitude: 6.14, longitude: 1.21, injected: 'discarded' },
        isDefault: true,
        paymentPhone: 'must-not-be-kept',
        __proto__: { role: 'Admin' },
      },
    ],
    role: 'Admin',
  }), {
    deliveryAddresses: [{
      id: 'address-1',
      country: '',
      countryCode: '',
      firstName: 'Ama',
      lastName: 'Mensah',
      phone: '+228 90 12 34 56',
      region: 'Maritime',
      city: 'Lomé',
      postalCode: '00000',
      addressLine1: 'Rue de la Paix',
      addressLine2: 'Appartement 3',
      coordinates: { latitude: 6.14, longitude: 1.21 },
      isDefault: true,
    }],
  });
});

test('delivery address lists cap entries and keep a single default', () => {
  const addresses = Array.from({ length: 24 }, (_, index) => ({
    id: `address-${index}`,
    firstName: 'Ama',
    isDefault: index > 0,
  }));
  const saved = sanitizeSelfProfilePatch({ deliveryAddresses: addresses }).deliveryAddresses;
  assert.equal(saved.length, 20);
  assert.equal(saved.filter((address) => address.isDefault).length, 1);
  assert.equal(saved[1].isDefault, true);
});

test('public self-profile response exposes the sanitized saved address list directly', () => {
  const addresses = sanitizeSelfProfilePatch({
    deliveryAddresses: [{
      id: 'address-1',
      firstName: 'Ama',
      phone: '+228 90 12 34 56',
      isDefault: true,
      paymentPhone: 'must-not-be-kept',
    }],
  }).deliveryAddresses;

  assert.deepEqual(publicDeliveryAddresses({ deliveryAddresses: addresses }), addresses);
  assert.deepEqual(publicDeliveryAddresses({}), []);
  assert.match(apiServerSource, /deliveryAddresses: publicDeliveryAddresses\(row\.profile\)/);
});

test('delivery address single-line location accepts the merged legacy address length', () => {
  const fullAddress = 'A'.repeat(400);
  const saved = sanitizeSelfProfilePatch({
    deliveryAddresses: [{ id: 'address-long', addressLine1: fullAddress }],
  }).deliveryAddresses;
  assert.equal(saved[0].addressLine1, fullAddress);
});
