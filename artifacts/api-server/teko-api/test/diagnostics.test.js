'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const {
  clientErrorDedupeKey,
  normalizeClientErrorReport,
  normalizeFailurePath,
  sanitizeDiagnosticText,
} = require('../teko-diagnostics');
const { formatSecurityAlert } = require('../teko-telegram');

test('diagnostic text redacts credentials, email addresses, and phone numbers', () => {
  const text = sanitizeDiagnosticText(
    'Authorization: Bearer access-token password=supersecret user@example.com +228 90 12 34 56',
  );
  assert.doesNotMatch(text, /access-token|supersecret|user@example\.com|90 12 34 56/);
  assert.match(text, /\[REDACTED\]/);
  assert.match(text, /\[EMAIL\]/);
  assert.match(text, /\[PHONE\]/);
});

test('client error reports keep technical context but drop raw identifiers and request data', () => {
  const report = normalizeClientErrorReport({
    failedPath: '/v1/orders/order_98765432101234567890/status?email=user@example.com',
    failedMethod: 'post',
    status: 503,
    errorCode: 'PAYMENT_PROVIDER_DOWN',
    errorName: 'TekoApiError',
    technicalMessage: 'Authorization: Bearer private-token; phone=+228 90 12 34 56',
    clientStack: 'Error: Authorization: Bearer private-token',
    platform: 'android',
    appVersion: '1.2.3',
    appBuild: '42',
    email: 'user@example.com',
    phone: '+22890123456',
    password: 'private',
    token: 'private-token',
    requestBody: { card: 'private' },
    installationId: 'device-identifier',
  });

  assert.deepEqual(report, {
    category: 'payment',
    failedPath: '/v1/orders/:id/status',
    failedMethod: 'POST',
    status: 503,
    errorCode: 'PAYMENT_PROVIDER_DOWN',
    errorName: 'TekoApiError',
    technicalMessage: 'Authorization=[REDACTED]; phone=[PHONE]',
    clientStack: 'Error: Authorization=[REDACTED]',
    platform: 'android',
    appVersion: '1.2.3',
    appBuild: '42',
  });
  assert.doesNotMatch(JSON.stringify(report), /user@example\.com|device-identifier|private-token|supersecret/);
});

test('render error reports preserve a static app path and redact personal data', () => {
  const report = normalizeClientErrorReport({
    failedPath: '/v1/mobile/native-action',
    failedMethod: 'POST',
    status: 0,
    errorCode: 'APP_RENDER_abc123',
    errorName: 'TypeError',
    technicalMessage: 'Cannot render user@example.com with token=secret-value',
    clientStack: '\n in HomeScreen\n in NavigationContainer',
    platform: 'android',
    appVersion: '1.0.0',
    appBuild: '42',
  });

  assert.equal(report.failedPath, '/v1/mobile/native-action');
  assert.equal(report.errorCode, 'APP_RENDER_abc123');
  assert.equal(report.technicalMessage, 'Cannot render [EMAIL] with token=[REDACTED]');
  assert.match(report.clientStack, /HomeScreen/);
  assert.doesNotMatch(JSON.stringify(report), /user@example\.com|secret-value/);
});

test('client render diagnostics preserve the referral and loyalty screen names for Telegram', () => {
  for (const screen of ['referral-wallet', 'loyalty-wheel']) {
    const path = `/v1/mobile/${screen}`;
    const report = normalizeClientErrorReport({
      failedPath: path,
      failedMethod: 'POST',
      status: 0,
      errorCode: `APP_RENDER_${screen.replace(/-/g, '_')}`,
    });
    assert.equal(normalizeFailurePath(path), path);
    assert.equal(report.failedPath, path);
    const message = formatSecurityAlert({
      eventType: 'system.client_error',
      severity: 'high',
      data: report,
    });
    assert.match(message, new RegExp(`Action échouée : POST ${path.replaceAll('-', '\\-')}`));
  }
});

test('client error deduplication distinguishes routes and error codes', () => {
  const first = normalizeClientErrorReport({
    failedPath: '/v1/auth/login',
    failedMethod: 'POST',
    status: 503,
    errorCode: 'LOGIN_DISABLED',
  });
  const second = normalizeClientErrorReport({
    failedPath: '/v1/auth/register',
    failedMethod: 'POST',
    status: 503,
    errorCode: 'LOGIN_DISABLED',
  });
  assert.notEqual(clientErrorDedupeKey(first), clientErrorDedupeKey(second));
});

test('Telegram system-error alerts include safe technical context without account secrets', () => {
  const message = formatSecurityAlert({
    eventType: 'system.api_error',
    severity: 'high',
    data: {
      errorCode: '42P01',
      status: 500,
      technicalMessage: 'relation missing; password=supersecret user@example.com +228 90 12 34 56',
      errorStack: 'Error: Authorization: Bearer private-token',
      attemptedEmail: 'user@example.com',
    },
    context: { method: 'POST', path: '/v1/orders', ipAddress: '192.0.2.10' },
  });

  assert.match(message, /42P01/);
  assert.match(message, /HTTP|Statut : 500/);
  assert.match(message, /Détail technique/);
  assert.match(message, /Trace technique/);
  assert.match(message, /192\.0\.2\.10/);
  assert.doesNotMatch(message, /supersecret|user@example\.com|private-token|90 12 34 56/);
});

test('security alerts distinguish approximate IP location from the reported login city', () => {
  const message = formatSecurityAlert({
    eventType: 'user.login.success',
    severity: 'info',
    actorName: 'Client TEKO',
    data: { locationLabel: 'Lomé, Maritime, Togo', latitude: 6.1725, longitude: 1.2314 },
    context: { method: 'POST', path: '/v1/auth/login', ipAddress: '192.0.2.10', city: 'Lomé', country: 'TG' },
    occurredAt: '2026-12-23T22:37:12.000Z',
  });

  assert.match(message, /Date\/heure de l’événement : 23\/12\/2026.*22:37:12 \(heure du Togo, UTC\+00:00\)/);
  assert.match(message, /✅ Connexion utilisateur réussie/);
  assert.match(message, /Compte : Client TEKO/);
  assert.match(message, /Route : POST \/v1\/auth\/login/);
  assert.match(message, /Lieu estimé via IP : Lomé, TG/);
  assert.match(message, /Ville\/région déclarée par l’appareil \(non vérifiée\) : Lomé, Maritime, Togo/);
  assert.doesNotMatch(message, /6\.1725|1\.2314/);
});

test('Telegram authentication alerts show action, outcome, and matching emoji', () => {
  const loginSuccess = formatSecurityAlert({
    eventType: 'user.login.success',
    severity: 'info',
    occurredAt: '2026-12-23T22:37:12.000Z',
  });
  const loginFailure = formatSecurityAlert({
    eventType: 'user.login.failed',
    severity: 'medium',
    occurredAt: '2026-12-23T22:37:12.000Z',
  });
  const registrationFailure = formatSecurityAlert({
    eventType: 'user.registration.failed',
    severity: 'medium',
    occurredAt: '2026-12-23T22:37:12.000Z',
  });
  const registrationSuccess = formatSecurityAlert({
    eventType: 'user.registration.success',
    severity: 'info',
    actorName: 'Awa Kossi',
    data: { role: 'Client', provider: 'google' },
    context: { method: 'POST', path: '/v1/auth/google', ipAddress: '192.0.2.11', country: 'TG' },
    occurredAt: '2026-12-23T22:37:12.000Z',
  });

  assert.match(loginSuccess, /✅ Connexion utilisateur réussie/);
  assert.match(loginFailure, /❌ Échec de connexion utilisateur/);
  assert.match(registrationSuccess, /✅ 📝 Inscription réussie/);
  assert.match(registrationSuccess, /Compte : Awa Kossi/);
  assert.match(registrationSuccess, /Rôle : Client/);
  assert.match(registrationSuccess, /Authentification : google/);
  assert.match(registrationSuccess, /IP : 192\.0\.2\.11/);
  assert.match(registrationSuccess, /Route : POST \/v1\/auth\/google/);
  assert.match(registrationFailure, /❌ 📝 Échec d’inscription/);
});

test('server errors on authentication routes identify the failed action', () => {
  const registrationFailure = formatSecurityAlert({
    eventType: 'system.api_error',
    severity: 'high',
    data: { category: 'authentication', authAction: 'registration', status: 500 },
    context: { path: '/v1/auth/register', method: 'POST' },
    occurredAt: '2026-12-23T22:37:12.000Z',
  });

  assert.match(registrationFailure, /❌ 📝 Échec d’inscription \(erreur serveur\)/);
  assert.match(registrationFailure, /Route : POST \/v1\/auth\/register/);
});
