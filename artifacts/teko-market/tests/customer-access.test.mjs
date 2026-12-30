import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { customerActionRequiresAuth } from '../src/customerAccess.mjs';
import { redirectToLogin, registerAuthRedirectHandler } from '../src/authNavigation.mjs';

test('category exploration, product filters, and assistance stay public', () => {
  for (const action of ['categories', 'filters', 'support']) {
    assert.equal(customerActionRequiresAuth(action, false), false, `${action} should stay public`);
  }
});

test('orders, profile, favorites, cart, and referrals require a signed-in user', () => {
  for (const action of ['orders', 'profile', 'favorites', 'cart', 'referrals']) {
    assert.equal(customerActionRequiresAuth(action, false), true, `${action} should require authentication`);
    assert.equal(customerActionRequiresAuth(action, true), false, `${action} should work after authentication`);
  }
});

test('home menu only renders the discussions shortcut for a signed-in user', async () => {
  const home = await readFile(new URL('../src/screens/HomeScreen.js', import.meta.url), 'utf8');
  const menu = home.match(/const menuItems = \[([\s\S]*?)\n  \];/)?.[1] || '';
  const signedInDiscussionEntry = menu.match(/\.\.\.\(user\?\.id \? \[([\s\S]*?)\] : \[\]\)/)?.[1] || '';

  assert.ok(menu, 'customer menu should be present');
  assert.match(signedInDiscussionEntry, /'Mes discussions'/);
  assert.match(signedInDiscussionEntry, /navigate\('NegotiationsInbox'\)/);
  assert.doesNotMatch(menu.replace(signedInDiscussionEntry, ''), /'Mes discussions'/);
});

test('unknown customer actions fail closed for guests', () => {
  assert.equal(customerActionRequiresAuth('unknown', false), true);
});

test('guest orders, cart, and profile tabs redirect to Login and preserve the requested destination', async () => {
  const [app, gate, auth] = await Promise.all([
    readFile(new URL('../App.js', import.meta.url), 'utf8'),
    readFile(new URL('../src/screens/CustomerAuthRequiredScreen.js', import.meta.url), 'utf8'),
    readFile(new URL('../src/screens/AuthScreens.js', import.meta.url), 'utf8'),
  ]);
  assert.match(app, /component=\{CustomerOrdersTab\}/);
  assert.match(app, /component=\{CustomerAccountTab\}/);
  assert.match(app, /name="Panier"[\s\S]*component=\{CustomerCartTab\}/);
  assert.doesNotMatch(app, /ClientLoyaltyTab|Tab\.Screen name="Fidélité"/);
  assert.match(app, /function CustomerCartTab[\s\S]*CustomerAuthRequiredScreen[\s\S]*target="Panier"/);
  assert.match(gate, /rootNavigation\.navigate\('Login',[\s\S]*returnTo: target/);
  assert.match(gate, /return null/);
  assert.doesNotMatch(gate, /Compte requis|guest-sign-up|Créer un compte/);
  assert.match(auth, /clientTabRoutes\.has\(returnTo\)/);
  assert.match(auth, /clientStackRoutes\.has\(returnTo\)/);
});

test('account-only pages and referral tools redirect unauthenticated visitors to Login', async () => {
  const app = await readFile(new URL('../App.js', import.meta.url), 'utf8');
  for (const [route, component] of [
    ['Favoris', 'CustomerFavoritesRoute'],
    ['Checkout', 'CustomerCheckoutRoute'],
    ['DeliveryAddresses', 'CustomerAddressesRoute'],
    ['Notifications', 'CustomerNotificationsRoute'],
    ['ClientTransactions', 'CustomerTransactionsRoute'],
    ['ConnectedDevices', 'CustomerConnectedDevicesRoute'],
    ['Settings', 'CustomerSettingsRoute'],
    ['ReferralWallet', 'CustomerReferralWalletRoute'],
    ['LoyaltyWheel', 'CustomerLoyaltyWheelRoute'],
    ['NegotiationsInbox', 'CustomerNegotiationsInboxRoute'],
    ['NegotiationChat', 'CustomerNegotiationChatRoute'],
  ]) {
    assert.match(app, new RegExp(`name="${route}" component=\\{${component}\\}`));
  }
});

test('account-required feedback redirects to Login instead of showing an authentication toast', async () => {
  const [app, cart, authNavigation] = await Promise.all([
    readFile(new URL('../App.js', import.meta.url), 'utf8'),
    readFile(new URL('../src/cart.js', import.meta.url), 'utf8'),
    readFile(new URL('../src/authNavigation.mjs', import.meta.url), 'utf8'),
  ]);
  assert.match(app, /registerAuthRedirectHandler\(\(params\) => \{\s*if \(navigationRef\.isReady\(\)\) navigationRef\.navigate\('Login', params\)/);
  assert.match(cart, /if \(!user\?\.id && \['Connexion requise', 'Boutique requise'\]\.includes\(title\)\) \{\s*redirectToLogin\(\);\s*return;\s*\}/);
  assert.match(authNavigation, /export function redirectToLogin/);
});

test('auth navigation carries the requested route and parameters to Login', () => {
  const calls = [];
  const cleanup = registerAuthRedirectHandler((params) => calls.push(params));
  try {
    assert.equal(redirectToLogin({ returnTo: 'Checkout', returnParams: { orderId: 'order-1' } }), true);
    assert.deepEqual(calls, [{ returnTo: 'Checkout', returnParams: { orderId: 'order-1' } }]);
  } finally {
    cleanup();
  }
});
