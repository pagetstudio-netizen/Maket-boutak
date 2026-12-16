import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolveHomeBannerDestination } from '../src/homeBannerNavigation.mjs';

const homeScreen = readFileSync(new URL('../src/screens/HomeScreen.js', import.meta.url), 'utf8');
const sellerDashboard = readFileSync(new URL('../src/screens/SellerScreen.js', import.meta.url), 'utf8');

test('remotely managed banners appear on the client home, not the seller dashboard', () => {
  assert.match(homeScreen, /<HomeBanners navigation=\{navigation\} clientTabs/);
  assert.doesNotMatch(sellerDashboard, /HomeBanners|home-banner-/);
});

test('seller dashboard banner links can open the client marketplace tabs', () => {
  assert.deepEqual(
    resolveHomeBannerDestination({ clickable: true, actionType: 'page', actionTarget: 'Market' }),
    { type: 'route', route: 'Client', params: { screen: 'Market' } },
  );
  assert.deepEqual(
    resolveHomeBannerDestination({ clickable: true, actionType: 'page', actionTarget: 'Accueil' }),
    { type: 'route', route: 'Client', params: { screen: 'Accueil' } },
  );
});

test('seller dashboard maps client tabs and seller support to valid routes', () => {
  assert.deepEqual(
    resolveHomeBannerDestination({ clickable: true, actionType: 'page', actionTarget: 'Commandes' }),
    { type: 'route', route: 'Client', params: { screen: 'Commandes' } },
  );
  assert.deepEqual(
    resolveHomeBannerDestination({ clickable: true, actionType: 'page', actionTarget: 'Support' }),
    { type: 'route', route: 'Support', params: { topic: 'Vendeurs' } },
  );
});

test('disabled banners and blank destination links cannot navigate', () => {
  assert.equal(resolveHomeBannerDestination({ clickable: false, actionType: 'page', actionTarget: 'Market' }), null);
  assert.equal(resolveHomeBannerDestination({ clickable: true, actionType: 'page', actionTarget: '' }), null);
});
