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

test('offline page shows the requested full-screen message and an actionable retry button', async () => {
  const { readFile } = await import('node:fs/promises');
  const screen = await readFile(new URL('../src/components/OfflineScreen.js', import.meta.url), 'utf8');
  const boundary = await readFile(new URL('../src/components/NetworkBoundary.js', import.meta.url), 'utf8');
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
  assert.match(boundary, /getNetworkStateAsync/);
});
