import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const apiClient = readFileSync(new URL('../src/tekoApi.js', import.meta.url), 'utf8');
const authMessages = readFileSync(new URL('../src/authErrorMessages.mjs', import.meta.url), 'utf8');
const cart = readFileSync(new URL('../src/cart.js', import.meta.url), 'utf8');
const sellerProfile = readFileSync(new URL('../src/screens/SellerProfileScreen.js', import.meta.url), 'utf8');
const sellerManagement = readFileSync(new URL('../src/screens/SellerManagementScreens.js', import.meta.url), 'utf8');
const sellerAnalytics = readFileSync(new URL('../src/screens/SellerAnalyticsScreen.js', import.meta.url), 'utf8');
const reportFunction = apiClient.match(/async function reportClientApiError[\s\S]*?\n}\n/)?.[0] || '';
const renderReportFunction = apiClient.match(/export function reportClientRenderError[\s\S]*?\n}\n/)?.[0] || '';

test('mobile API failures are reported without sending action bodies or session tokens', () => {
  assert.ok(reportFunction);
  assert.match(reportFunction, /\/v1\/client-errors/);
  assert.match(reportFunction, /failedPath|safePath/);
  assert.match(reportFunction, /technicalMessage/);
  assert.match(reportFunction, /safePath === '\/v1\/auth\/me' && safeMethod === 'GET' && Number\(error\?\.status\) === 401/);
  assert.doesNotMatch(reportFunction, /fetchOptions\.body|Authorization|password|paymentPin|otp/i);
  assert.match(apiClient, /Number\(error\?\.status\) >= 500/);
  assert.match(apiClient, /response\.headers\?\.get\?\.\('Retry-After'\)/);
  assert.match(apiClient, /retryAfterSeconds/);
  assert.match(apiClient, /export function reportClientActionError/);
});

test('render crashes use the safe diagnostic endpoint without session or raw stack traces', () => {
  assert.ok(renderReportFunction);
  assert.match(renderReportFunction, /\/v1\/client-errors/);
  assert.match(renderReportFunction, /renderErrorFingerprint/);
  assert.match(renderReportFunction, /CLIENT_RENDER_SCREENS\.has\(screen\)/);
  assert.match(renderReportFunction, /failedPath: `\/v1\/mobile\/\$\{safeScreen\}`/);
  assert.match(renderReportFunction, /clientStack: String\(componentStack \|\| ''\)/);
  assert.doesNotMatch(renderReportFunction, /Authorization|readSessionToken|error\?\.stack/);
});

test('authentication failures never expose HTTP status or server exception text', () => {
  assert.match(authMessages, /service de connexion est temporairement indisponible/i);
  assert.match(authMessages, /Adresse e-mail ou mot de passe incorrect/);
  assert.doesNotMatch(authMessages, /HTTP|error\?\.message/);
  assert.match(cart, /'Service d’inscription indisponible\. Veuillez réessayer plus tard\.'/);
  assert.doesNotMatch(sellerProfile, /error\?\.message \|\| 'Réessayez/);
  assert.doesNotMatch(sellerManagement, /shareError\.message \|\|/);
  assert.doesNotMatch(sellerAnalytics, /error\?\.message \|\|/);
});
