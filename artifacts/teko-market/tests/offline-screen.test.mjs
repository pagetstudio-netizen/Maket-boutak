import assert from 'node:assert/strict';
import test from 'node:test';
import { isOfflineNetworkState } from '../src/networkStatus.mjs';

test('offline page is triggered only when the device has no active network connection', () => {
  assert.equal(isOfflineNetworkState({ isConnected: false }), true);
  assert.equal(isOfflineNetworkState({ isConnected: false, isInternetReachable: true }), true);
  assert.equal(isOfflineNetworkState({ isConnected: true, isInternetReachable: false }), false);
  assert.equal(isOfflineNetworkState({ isConnected: true, isInternetReachable: true }), false);
  assert.equal(isOfflineNetworkState({ isConnected: true }), false);
  assert.equal(isOfflineNetworkState(undefined), false);
});

test('offline page offers a retry action and automatically explains reconnection', async () => {
  const { readFile } = await import('node:fs/promises');
  const screen = await readFile(new URL('../src/components/OfflineScreen.js', import.meta.url), 'utf8');
  const boundary = await readFile(new URL('../src/components/NetworkBoundary.js', import.meta.url), 'utf8');
  assert.match(screen, /Réessayer/);
  assert.match(screen, /automatiquement dès que la connexion sera rétablie/);
  assert.match(boundary, /addNetworkStateListener/);
  assert.match(boundary, /getNetworkStateAsync/);
});
