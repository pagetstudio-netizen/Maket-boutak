'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {
  canManageOtherDevices,
  evaluateDeviceRisk,
  legacyDeviceSessionReference,
  normalizeDevicePayload,
} = require('../teko-device-security');

test('device payload accepts only mobile platforms and bounded non-empty installation IDs', () => {
  assert.equal(normalizeDevicePayload(null), null);
  assert.equal(normalizeDevicePayload({
    installationId: 'short',
    platform: 'android',
  }), null);
  assert.equal(normalizeDevicePayload({
    installationId: 'teko-installation-id-123456',
    platform: 'web',
  }), null);
  const payload = normalizeDevicePayload({
    installationId: 'teko-installation-id-123456',
    platform: 'ANDROID',
    modelName: 'Pixel\u0000 8',
    appVersion: '0.1.0',
    isPhysicalDevice: true,
    unexpectedField: 'must not be persisted',
  });
  assert.deepEqual(payload, {
    installationId: 'teko-installation-id-123456',
    platform: 'android',
    manufacturer: null,
    brand: null,
    modelName: 'Pixel 8',
    osVersion: null,
    appVersion: '0.1.0',
    appBuild: null,
    isPhysicalDevice: true,
  });
});

test('risk evaluator keeps ordinary new-device sign-ins low and reports every scored signal', () => {
  assert.deepEqual(evaluateDeviceRisk(), {
    riskScore: 0,
    riskLevel: 'low',
    signals: [],
  });
  const result = evaluateDeviceRisk({ isNewDevice: true });
  assert.equal(result.riskScore, 10);
  assert.equal(result.riskLevel, 'low');
  assert.equal(result.signals[0].code, 'new_device');
});

test('risk evaluator escalates shared devices, registration bursts, failed logins, and attestation failures', () => {
  const result = evaluateDeviceRisk({
    sharedAccountCount: 3,
    registrationsFromIp: 8,
    failedLoginsFromIp: 10,
    integrityFailed: true,
  });
  assert.equal(result.riskScore, 100);
  assert.equal(result.riskLevel, 'critical');
  assert.deepEqual(result.signals.map((signal) => signal.code), [
    'shared_device',
    'registration_velocity',
    'login_failures',
    'integrity_failed',
  ]);
});

test('two linked accounts produce a visible medium-risk signal without automatic blocking', () => {
  const result = evaluateDeviceRisk({ sharedAccountCount: 2 });
  assert.equal(result.riskLevel, 'medium');
  assert.equal(result.signals[0].code, 'shared_device');
});

test('a reported simulator is only a low-weight review signal', () => {
  const result = evaluateDeviceRisk({ isPhysicalDevice: false });
  assert.equal(result.riskScore, 5);
  assert.equal(result.riskLevel, 'low');
  assert.equal(result.signals[0].code, 'virtual_device');
});

test('only a session at least five days old can manage other devices', () => {
  const now = Date.parse('2026-12-30T12:00:00.000Z');
  const threshold = 5 * 24 * 60 * 60 * 1000;
  assert.equal(canManageOtherDevices(new Date(now - threshold + 1).toISOString(), now), false);
  assert.equal(canManageOtherDevices(new Date(now - threshold).toISOString(), now), true);
  assert.equal(canManageOtherDevices('not-a-date', now), false);
  assert.equal(canManageOtherDevices(new Date(now + 1).toISOString(), now), false);
});

test('legacy session references are stable, opaque, and scoped to the account', () => {
  const reference = legacyDeviceSessionReference('user-1', 'session-hash');
  assert.match(reference, /^legacy-session-[a-f0-9]{24}$/);
  assert.equal(legacyDeviceSessionReference('user-1', 'session-hash'), reference);
  assert.notEqual(legacyDeviceSessionReference('user-2', 'session-hash'), reference);
  assert.notEqual(reference, 'session-hash');
});
