import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { hidePaymentProviderNames } from '../src/notificationPrivacy.mjs';

test('notification text hides payment gateway brands without changing operator names', () => {
  assert.equal(
    hidePaymentProviderNames('FeexPay a confirmé le paiement via Mixx by Yas.'),
    'la plateforme de paiement a confirmé le paiement via Mixx by Yas.',
  );
  assert.equal(
    hidePaymentProviderNames('Gombo+ a signalé un échec.'),
    'la plateforme de paiement a signalé un échec.',
  );
  assert.equal(
    hidePaymentProviderNames('GumboPlus a signalé un échec.'),
    'la plateforme de paiement a signalé un échec.',
  );
  assert.equal(hidePaymentProviderNames(null), null);
});

test('client and seller notification mapping uses sanitized titles and bodies', async () => {
  const cart = await readFile(new URL('../src/cart.js', import.meta.url), 'utf8');
  assert.match(cart, /hidePaymentProviderNames\(item\.title\)/);
  assert.match(cart, /hidePaymentProviderNames\(item\.body\)/);
});

test('integration management displays generic gateway labels, not provider names', async () => {
  const page = await readFile(new URL('../../teko-admin/src/components/PaymentProvidersPage.tsx', import.meta.url), 'utf8');
  assert.match(page, /Passerelle \$\{index \+ 1\}/);
  assert.match(page, /providerLabel\(provider\.id\)/);
  assert.doesNotMatch(page, /provider\.name/);
  assert.doesNotMatch(page, /\{tx\.providerId\}<\/div>/);
});
