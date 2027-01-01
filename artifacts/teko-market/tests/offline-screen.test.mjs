import assert from 'node:assert/strict';
import test from 'node:test';
import { isNetworkRequestUnavailable, isOfflineNetworkState } from '../src/networkStatus.mjs';

test('offline page is triggered only when the device has no active network connection', () => {
  assert.equal(isOfflineNetworkState({ isConnected: false }), true);
  assert.equal(isOfflineNetworkState({ isConnected: false, isInternetReachable: true }), true);
  assert.equal(isOfflineNetworkState({ isConnected: true, isInternetReachable: false }), true);
  assert.equal(isOfflineNetworkState({ isConnected: true, isInternetReachable: true }), false);
  assert.equal(isOfflineNetworkState({ isConnected: true }), false);
  assert.equal(isOfflineNetworkState(undefined), false);
});

test('network-level update check failures use the offline page, not HTTP service errors', () => {
  assert.equal(isNetworkRequestUnavailable(new TypeError('Network request failed')), true);
  assert.equal(isNetworkRequestUnavailable({ code: 'API_TIMEOUT' }), true);
  assert.equal(isNetworkRequestUnavailable({ code: 'NETWORK_ERROR' }), true);
  assert.equal(isNetworkRequestUnavailable(new Error('fetch failed')), true);
  assert.equal(isNetworkRequestUnavailable(new Error('Fetch request has been canceled')), true);
  assert.equal(isNetworkRequestUnavailable({ cause: new Error('Network request failed') }), true);
  assert.equal(isNetworkRequestUnavailable({ code: 'DATABASE_UNAVAILABLE', status: 503 }), false);
});

test('offline page shows the requested full-screen message and an actionable retry button', async () => {
  const { readFile } = await import('node:fs/promises');
  const screen = await readFile(new URL('../src/components/OfflineScreen.js', import.meta.url), 'utf8');
  const boundary = await readFile(new URL('../src/components/NetworkBoundary.js', import.meta.url), 'utf8');
  const app = await readFile(new URL('../App.js', import.meta.url), 'utf8');
  const updateGate = await readFile(new URL('../src/components/AppUpdateGate.js', import.meta.url), 'utf8');
  assert.match(screen, /Aucune connexion internet/);
  assert.match(screen, /Si vous pensez qu'il s'agit d'une erreur, veuillez vérifier votre connexion et réessayer\./);
  assert.match(screen, /offline-shopkeeper\.jpg/);
  assert.match(screen, /offline-gradient\.png/);
  assert.match(screen, /colors\.offlineAction/);
  assert.match(screen, /borderRadius: 8/);
  assert.match(screen, /width: '100%'/);
  assert.doesNotMatch(screen, /pageDot|pagination|cloud-offline-outline/);
  assert.match(screen, /Réessayer/);
  assert.match(screen, /onPress=\{onRetry\}/);
  assert.match(boundary, /addNetworkStateListener/);
  assert.match(boundary, /networkEventSequence === 0/);
  assert.match(boundary, /getNetworkStateAsync/);
  assert.match(boundary, /onConnectionAvailable\?\.\(\)/);
  assert.match(app, /<NetworkBoundary onConnectionAvailable=\{handleConnectionAvailable\}>[\s\S]*?<AppUpdateGate networkRetryCount=\{networkRetryCount\}>/);
  assert.match(boundary, /offlineRef\.current = true;\s+setOffline\(true\)/);
  assert.doesNotMatch(boundary, /setTimeout|offlineTimer/);
  assert.match(updateGate, /networkRetryCount > 0 && \['checking', 'error', 'offline'\]\.includes\(currentPhase\.current\)/);
  assert.match(updateGate, /isNetworkRequestUnavailable\(error\)/);
  assert.match(updateGate, /phase === 'offline'/);
});
