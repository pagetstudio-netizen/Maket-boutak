'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const {
  buildShortReferralCodeUpdates,
  generateUniqueReferralCode,
  referralNamePrefix,
} = require('../teko-referral-code');

const serverSource = readFileSync(require.resolve('../teko-api-server.js'), 'utf8');
const migrationSource = readFileSync(require.resolve('../teko-api-migrate.js'), 'utf8');
const cartSource = readFileSync(require.resolve('../../../teko-market/src/cart.js'), 'utf8');

test('referral code generation uses a short normalized name prefix', async () => {
  const queriedCodes = [];
  const db = {
    async query(_sql, params) {
      queriedCodes.push(params[0]);
      return { rowCount: params[0] === 'AMINA' ? 1 : 0 };
    },
  };

  assert.equal(referralNamePrefix('Utilisateur Très Long'), 'UTILIS');
  assert.equal(await generateUniqueReferralCode(db, 'Amina'), 'AMINA01');
  assert.deepEqual(queriedCodes, ['AMINA', 'AMINA01']);
  assert.ok(queriedCodes[1].length <= 8);
});

test('email and Google registrations create short codes from the account name', () => {
  assert.match(serverSource, /generateUniqueReferralCode\(client, fullName\)/);
  assert.match(serverSource, /generateUniqueReferralCode\(client, identity\.fullName\)/);
});

test('valid codes remain unchanged while missing codes request a short generated code', () => {
  assert.match(serverSource, /body\.generate === true[\s\S]*?generateUniqueReferralCode\(client, account\.rows\[0\]\.full_name\)/);
  assert.match(cartSource, /if \(user\.inviteCode && isValidReferralCode\(user\.inviteCode\)\) return user\.inviteCode/);
  assert.match(cartSource, /body: \{ generate: true \}/);
});

test('the one-time migration shortens long codes and preserves short codes', () => {
  const updates = buildShortReferralCodeUpdates([
    { id: 'short-1', full_name: 'Unchanged', invite_code: 'KEEP1234' },
    { id: 'long-1', full_name: 'Alice Doe', invite_code: 'OLDREFERRAL1' },
    { id: 'long-2', full_name: 'Alice Dover', invite_code: 'OLDREFERRAL2' },
  ]);

  assert.deepEqual(updates, [
    { id: 'long-1', code: 'ALICED' },
    { id: 'long-2', code: 'ALICED01' },
  ]);
  assert.match(migrationSource, /const REFERRAL_CODE_MIGRATION_VERSION = 25/);
  assert.match(migrationSource, /const MIGRATION_VERSION = 26/);
  assert.match(migrationSource, /buildShortReferralCodeUpdates\(accounts\.rows\)/);
});
