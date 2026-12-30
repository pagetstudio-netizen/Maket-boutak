'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const {
  hidePaymentProviderNames,
  sanitizeUserNotification,
} = require('../teko-notification-privacy');

const serverSource = readFileSync(require.resolve('../teko-api-server.js'), 'utf8');

test('notification text hides known payment gateway brands but keeps selected operators', () => {
  assert.equal(
    hidePaymentProviderNames('FeexPay a confirmé le paiement via Mixx by Yas.'),
    'la plateforme de paiement a confirmé le paiement via Mixx by Yas.',
  );
  assert.equal(
    hidePaymentProviderNames('Gombo+ a signalé un échec.'),
    'la plateforme de paiement a signalé un échec.',
  );
  assert.equal(hidePaymentProviderNames(undefined), undefined);
});

test('stored notification rows are sanitized when returned to the mobile app', () => {
  assert.deepEqual(
    sanitizeUserNotification({
      id: 'notification-1',
      title: 'FeexPay a confirmé le paiement',
      body: 'GumboPlus a signalé un échec.',
      data: { icon: 'card-outline' },
    }),
    {
      id: 'notification-1',
      title: 'la plateforme de paiement a confirmé le paiement',
      body: 'la plateforme de paiement a signalé un échec.',
      data: { icon: 'card-outline' },
    },
  );
});

test('notification history, popup claims and push messages sanitize provider brands', () => {
  assert.match(serverSource, /result\.rows\.map\(sanitizeUserNotification\)/);
  assert.match(serverSource, /notification: sanitizeUserNotification\(notification\)/);
  assert.match(serverSource, /title: hidePaymentProviderNames\(title\)/);
  assert.match(serverSource, /body: hidePaymentProviderNames\(body\)/);
});
