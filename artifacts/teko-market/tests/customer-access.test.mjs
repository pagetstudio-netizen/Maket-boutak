import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { customerActionRequiresAuth } from '../src/customerAccess.mjs';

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

test('guest orders and profile tabs show an access page and can return after authentication', async () => {
  const [app, gate, auth] = await Promise.all([
    readFile(new URL('../App.js', import.meta.url), 'utf8'),
    readFile(new URL('../src/screens/CustomerAuthRequiredScreen.js', import.meta.url), 'utf8'),
    readFile(new URL('../src/screens/AuthScreens.js', import.meta.url), 'utf8'),
  ]);
  assert.match(app, /component=\{CustomerOrdersTab\}/);
  assert.match(app, /component=\{CustomerAccountTab\}/);
  assert.match(app, /function ClientLoyaltyTab\(props\)[\s\S]*?return user\?\.id[\s\S]*?<CustomerAuthRequiredScreen \{\.\.\.props\} target="Fidélité" \/>/);
  assert.match(gate, /Compte requis/);
  assert.match(gate, /Se connecter/);
  assert.match(gate, /Créer un compte/);
  assert.match(gate, /onPress=\{\(\) => openAuth\('Role'\)\}/);
  assert.doesNotMatch(gate, /role:\s*'Client'/);
  assert.match(gate, /testID="guest-sign-up"/);
  assert.match(gate, /navigate\(screen, params\)/);
  assert.match(auth, /route\?\.params\?\.returnTo/);
  assert.match(auth, /route\.params = \{ screen: returnTo \}/);
});
