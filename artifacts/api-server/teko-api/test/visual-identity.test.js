'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {
  DEFAULT_CONFIG,
  applyScheduledConfig,
  normalizeClientVisualReport,
  normalizeTheme,
  normalizeVisualConfig,
} = require('../teko-visual-identity');

test('default visual identity keeps the existing green app icon and app palette', () => {
  const result = normalizeVisualConfig(DEFAULT_CONFIG);
  assert.equal(result.currentIconId, 'classic-green');
  assert.equal(result.enabled, true);
  assert.equal(result.theme.colors.green, '#B9F36A');
});

test('theme colors accept only six digit hex values and bound copy length', () => {
  assert.equal(normalizeTheme({ colors: { green: '#21FF79' } }).colors.green, '#21FF79');
  assert.throws(() => normalizeTheme({ colors: { green: 'javascript:alert(1)' } }), { code: 'INVALID_VISUAL_COLOR' });
  assert.throws(() => normalizeTheme({ texts: { homeTagline: 'x'.repeat(181) } }), { code: 'INVALID_VISUAL_TEXT' });
});

test('visual assets only accept HTTPS URLs without credentials', () => {
  assert.equal(normalizeTheme({ images: { homeHeroUrl: 'https://cdn.example.com/hero.png' } }).images.homeHeroUrl,
    'https://cdn.example.com/hero.png');
  assert.throws(() => normalizeTheme({ images: { homeHeroUrl: 'http://cdn.example.com/hero.png' } }), {
    code: 'INVALID_VISUAL_URL',
  });
  assert.throws(() => normalizeTheme({ images: { homeHeroUrl: 'https://name:password@example.com/a.png' } }), {
    code: 'INVALID_VISUAL_URL',
  });
});

test('scheduled icon activation updates current and previous IDs exactly once', () => {
  const scheduled = {
    ...DEFAULT_CONFIG,
    configurationVersion: 2,
    scheduledActivation: { iconId: 'black', at: '2026-12-15T12:00:00.000Z' },
  };
  const result = applyScheduledConfig(scheduled, new Date('2026-12-16T12:00:00.000Z'));
  assert.equal(result.activated, true);
  assert.equal(result.config.currentIconId, 'black');
  assert.equal(result.config.previousIconId, 'classic-green');
  assert.equal(result.config.scheduledActivation, null);
  assert.equal(result.config.configurationVersion, 3);
  assert.equal(applyScheduledConfig(result.config, new Date('2026-12-17T12:00:00.000Z')).activated, false);
});

test('device reports reject invalid platforms and cannot claim an unsupported applied icon', () => {
  assert.throws(() => normalizeClientVisualReport({
    installationId: 'installation-123456789', platform: 'web',
  }), { code: 'INVALID_VISUAL_REPORT' });
  assert.throws(() => normalizeClientVisualReport({
    installationId: 'installation-123456789', platform: 'android',
    availableIconIds: ['classic-green'], appliedIconId: 'black', status: 'applied',
  }), { code: 'INVALID_VISUAL_REPORT' });
  const report = normalizeClientVisualReport({
    installationId: 'installation-123456789', platform: 'ios',
    availableIconIds: ['classic-green', 'black', 'unknown'],
    appliedIconId: 'black', status: 'applied', configurationVersion: 4,
  });
  assert.deepEqual(report.availableIconIds, ['classic-green', 'black']);
  assert.equal(report.appliedIconId, 'black');
});
