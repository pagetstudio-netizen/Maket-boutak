import assert from 'node:assert/strict';
import test from 'node:test';
import { getCheckoutErrorMessage, getServiceUnavailableMessage } from '../src/paymentErrorMessages.mjs';

test('checkout converts expected payment problems into clear French messages', () => {
  assert.equal(
    getCheckoutErrorMessage({ code: 'PAYMENT_PHONE_REQUIRED' }),
    'Saisissez le numéro Mobile Money associé au moyen de paiement choisi.',
  );
  assert.equal(
    getCheckoutErrorMessage({ code: 'PAYMENT_PROVIDER_NOT_READY', message: 'Provider credentials missing' }),
    'Ce moyen de paiement n’est pas disponible pour le moment. Choisissez-en un autre ou réessayez plus tard.',
  );
  assert.equal(
    getCheckoutErrorMessage({ code: 'PAYMENTS_DISABLED', message: 'PAYMENTS_DISABLED' }),
    'Le paiement est temporairement indisponible. Réessayez plus tard.',
  );
});

test('uncertain payment failures ask customers to check orders before retrying', () => {
  const message = 'La commande n’a pas pu être confirmée. Consultez « Mes commandes » avant de réessayer.';
  assert.equal(getCheckoutErrorMessage({ code: 'API_TIMEOUT', status: 408 }), message);
  assert.equal(getCheckoutErrorMessage({ status: 503, message: 'Database unavailable' }), message);
  assert.equal(getCheckoutErrorMessage({ name: 'TypeError', message: 'Failed to fetch' }), message);
});

test('checkout rate limits display the real cooldown without showing a technical code', () => {
  assert.equal(
    getCheckoutErrorMessage({ code: 'RATE_LIMITED', status: 429, retryAfterSeconds: 12 }),
    'Trop de requêtes, veuillez réessayer dans 12 secondes.',
  );
  assert.equal(
    getCheckoutErrorMessage({ status: 429 }),
    'Trop de requêtes, veuillez réessayer dans quelques instants.',
  );
});

test('service notices remove technical codes and hide internal exception text', () => {
  assert.equal(
    getServiceUnavailableMessage('Paiements momentanément suspendus (PAYMENTS_DISABLED).', 'Le paiement est indisponible.'),
    'Paiements momentanément suspendus',
  );
  assert.equal(
    getServiceUnavailableMessage('PAYMENTS_DISABLED SQLSTATE 503', 'Le paiement est indisponible.'),
    'Le paiement est indisponible.',
  );
  assert.equal(
    getServiceUnavailableMessage('Service indisponible (HTTP 503).', 'Le paiement est indisponible.'),
    'Service indisponible',
  );
  assert.equal(
    getServiceUnavailableMessage('Internal server error: relation missing', 'Le paiement est indisponible.'),
    'Le paiement est indisponible.',
  );
});
