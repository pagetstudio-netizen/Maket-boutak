'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {
  decideUpdate,
  getAppUpdateStats,
  getPublicUpdatePolicy,
  identityFromRequest,
  invalidateAppUpdateConfigCache,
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

test('public iOS update policy includes the administrator deployment flag and App Store link', async () => {
  invalidateAppUpdateConfigCache();
  const pool = {
    async query(sql, params) {
      if (params?.[0] === 'app_update_policy') {
        return {
          rows: [{
            setting_value: {
              ios: {
                mode: 'required',
                currentVersion: '1.2.0',
                currentBuild: '120',
                minimumVersion: '1.1.0',
                minimumBuild: '110',
              },
            },
          }],
        };
      }
      assert.match(sql, /setting_key IN \('share_config', 'app_update_policy'\)/);
      return {
        rows: [{
          setting_key: 'share_config',
          setting_value: {
            appleAppStoreUrl: 'https://apps.apple.com/app/teko/id123456789',
            iosAppStoreDeployed: true,
          },
        }],
      };
    },
  };

  const policy = await getPublicUpdatePolicy(pool, 'ios', { appVersion: '1.0.0', appBuild: '100' });
  assert.equal(policy.status, 'required');
  assert.equal(policy.iosAppStoreDeployed, true);
  assert.equal(policy.storeUrl, 'https://apps.apple.com/app/teko/id123456789');
});

test('iOS update policy defaults to not deployed when no administrator declaration exists', async () => {
  invalidateAppUpdateConfigCache();
  const pool = {
    async query(sql, params) {
      if (params?.[0] === 'app_update_policy') {
        return {
          rows: [{
            setting_value: {
              ios: {
                mode: 'required',
                currentVersion: '1.2.0',
                currentBuild: '120',
                minimumVersion: '1.1.0',
                minimumBuild: '110',
              },
            },
          }],
        };
      }
      return { rows: [{ setting_key: 'share_config', setting_value: { appleAppStoreUrl: 'https://apps.apple.com/app/teko/id123456789' } }] };
    },
  };

  const policy = await getPublicUpdatePolicy(pool, 'ios', { appVersion: '1.0.0', appBuild: '100' });
  assert.equal(policy.iosAppStoreDeployed, false);
  assert.equal(policy.storeUrl, 'https://apps.apple.com/app/teko/id123456789');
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
  invalidateAppUpdateConfigCache();
  const pool = {
    async query(sql, params) {
      calls.push({ sql, params });
      if (params?.[0] === 'app_update_policy') {
        return {
          rows: [{
            setting_value: {
              android: {
                mode: 'recommended',
                currentVersion: '1.2.0',
                currentBuild: '120',
              },
            },
          }],
        };
      }
      if (sql.includes('AS outdated_users')) {
        return { rows: [{ platform: 'android', outdated_users: 1 }] };
      }
      if (sql.includes('AS blocked_users')) {
        return { rows: [{ platform: 'android', installations: 2, blocked: 1, recommended: 0, current: 1, users: 2, blocked_users: 1, recommended_users: 0, current_users: 1, last_checked_at: '2026-12-16T00:00:00Z' }] };
      }
      return { rows: [{ platform: 'android', app_version: '1.2.0', app_build: '120', state: 'current', installations: 1, users: 1 }] };
    },
  };
  const result = await getAppUpdateStats(pool, '30d');
  const summaryQuery = calls.find(({ sql }) => sql.includes('AS blocked_users'));
  assert.match(summaryQuery.sql, /DISTINCT ON \(installation_id, platform, user_id\)/);
  assert.match(summaryQuery.sql, /count\(DISTINCT user_id\).*blocked_users/s);
  assert.equal(result.platforms.android.installations, 2);
  assert.equal(result.platforms.android.blockedUsers, 1);
  assert.equal(result.platforms.android.outdatedUsers, 1);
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
