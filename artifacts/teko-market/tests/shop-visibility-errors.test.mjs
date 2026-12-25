import assert from 'node:assert/strict';
import test from 'node:test';
import { getShopVisibilityFailureMessage } from '../src/shopVisibilityErrors.mjs';

test('shop visibility reports a missing KYC approval without exposing API codes', () => {
  const message = getShopVisibilityFailureMessage({ code: 'KYC_REQUIRED', status: 403 });
  assert.match(message, /vérification KYC approuvée/);
  assert.doesNotMatch(message, /KYC_REQUIRED|403/);
});

test('shop visibility identifies when Plesk still enforces the former approval rule', () => {
  const message = getShopVisibilityFailureMessage({ code: 'SHOP_REVIEW_REQUIRED', status: 409 });
  assert.match(message, /serveur Plesk applique encore l’ancienne règle/);
  assert.doesNotMatch(message, /SHOP_REVIEW_REQUIRED|409/);
});

test('shop visibility maps temporary server and connectivity failures to neutral French copy', () => {
  assert.match(getShopVisibilityFailureMessage({ code: 'API_TIMEOUT', status: 408 }), /Vérifiez votre connexion/);
  assert.match(getShopVisibilityFailureMessage({ code: 'API_ERROR', status: 503 }), /temporairement indisponible/);
});

test('shop visibility does not reveal unexpected technical details', () => {
  const message = getShopVisibilityFailureMessage({ code: 'DB_QUERY_FAILED', status: 500 });
  assert.match(message, /temporairement indisponible/);
  assert.doesNotMatch(message, /DB_QUERY_FAILED|500/);
});
