'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {
  decideUpdate,
  getAppUpdateStats,
  identityFromRequest,
  normalizeAppUpdateConfig,
  recordAppUpdateStatus,
} = require('../teko-app-updates');

const requiredPolicy = normalizeAppUpdateConfig({
  android: {
    mode: 'required',
    currentVersion: '1.2.0',
    currentBuild: '120',
    minimumVersion: '1.1.0',
    minimumBuild: '110',
  },
});

test('disabled update policy never blocks an installation', () => {
  const config = normalizeAppUpdateConfig({});
  assert.equal(decideUpdate(config.android, { appVersion: '0.1.0', appBuild: '1' }).status, 'disabled');
});

test('required update compares both version and numeric build', () => {
  assert.equal(decideUpdate(requiredPolicy.android, { appVersion: '1.0.9', appBuild: '119' }).status, 'required');
  assert.equal(decideUpdate(requiredPolicy.android, { appVersion: '1.2.0', appBuild: '109' }).status, 'required');
  assert.equal(decideUpdate(requiredPolicy.android, { appVersion: '1.1.0', appBuild: '110' }).status, 'current');
  assert.equal(decideUpdate(requiredPolicy.android, { appVersion: '', appBuild: '' }).status, 'required');
});

test('recommended mode proposes a newer build without blocking or requiring a minimum', () => {
  const config = normalizeAppUpdateConfig({
    ios: {
      mode: 'recommended',
      currentVersion: '2.0.0',
      currentBuild: '200',
      minimumVersion: '',
      minimumBuild: '',
    },
  });
  assert.equal(decideUpdate(config.ios, { appVersion: '1.9.0', appBuild: '199' }).status, 'recommended');
  assert.equal(decideUpdate(config.ios, { appVersion: '2.0.0', appBuild: '200' }).status, 'current');
});

test('update policy rejects invalid ranges and non-numeric build values', () => {
  assert.throws(
    () => normalizeAppUpdateConfig({
      android: {
        mode: 'required',
        currentVersion: '1.2.0',
        currentBuild: '120',
        minimumVersion: '1.3.0',
        minimumBuild: '110',
      },
    }),
    { code: 'INVALID_UPDATE_RANGE' },
  );
  assert.throws(
    () => normalizeAppUpdateConfig({
      ios: {
        mode: 'required',
        currentVersion: '1.2.0',
        currentBuild: 'build-120',
        minimumVersion: '1.1.0',
        minimumBuild: '110',
      },
    }),
    { code: 'INVALID_UPDATE_BUILD' },
  );
});

test('request identity requires a known platform and a long installation ID', () => {
  assert.equal(identityFromRequest({ headers: { 'x-teko-platform': 'web' } }), null);
  const identity = identityFromRequest({
    headers: {
      'x-teko-platform': 'android',
      'x-teko-installation-id': 'teko-installation-1234567890',
      'x-teko-app-version': '1.2.0',
      'x-teko-app-build': '120',
    },
  });
  assert.deepEqual(identity, {
    platform: 'android',
    installationId: 'teko-installation-1234567890',
    appVersion: '1.2.0',
    appBuild: '120',
  });
});

test('update event counts distinguish connected accounts and preserve only the latest state', async () => {
  const calls = [];
  const pool = {
    async query(sql, params) {
      calls.push({ sql, params });
      if (calls.length === 1) {
        return { rows: [{ platform: 'android', installations: 2, blocked: 1, recommended: 0, current: 1, users: 2, blocked_users: 1, recommended_users: 0, current_users: 1, last_checked_at: '2026-12-16T00:00:00Z' }] };
      }
      return { rows: [{ platform: 'android', app_version: '1.2.0', app_build: '120', state: 'current', installations: 1, users: 1 }] };
    },
  };
  const result = await getAppUpdateStats(pool, '30d');
  assert.match(calls[0].sql, /DISTINCT ON \(installation_id, platform, user_id\)/);
  assert.match(calls[0].sql, /count\(DISTINCT user_id\).*blocked_users/s);
  assert.equal(result.platforms.android.installations, 2);
  assert.equal(result.platforms.android.blockedUsers, 1);
  assert.equal(result.versions[0].users, 1);
});

test('update event de-duplication retains one account context per installation', async () => {
  const calls = [];
  const pool = {
    async query(sql, params) {
      calls.push({ sql, params });
      return { rows: [] };
    },
  };
  const identity = { installationId: 'teko-installation-1234567890', platform: 'android', appVersion: '1.2.0', appBuild: '120' };
  await recordAppUpdateStatus(pool, { identity, state: 'current', userId: 'user-123' });
  assert.match(calls[0].sql, /user_id IS NOT DISTINCT FROM \$3/);
  assert.match(calls[0].sql, /interval '12 hours'/);
  assert.equal(calls[0].params[2], 'user-123');
});
