'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { sanitizeSelfProfilePatch } = require('../teko-user-profile');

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
    city: 'Lomé',
    kycStatus: 'approved',
    kycApprovedAt: 'now',
    KYCReviewer: 'user-supplied',
  }), { city: 'Lomé' });
  assert.deepEqual(sanitizeSelfProfilePatch([]), {});
  assert.deepEqual(sanitizeSelfProfilePatch(null), {});
});
