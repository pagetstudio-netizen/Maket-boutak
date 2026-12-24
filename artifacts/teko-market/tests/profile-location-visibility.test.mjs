import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

test('the mobile customer profile does not display the customer location card', async () => {
  const source = await readFile(new URL('../src/screens/InfoScreens.js', import.meta.url), 'utf8');
  const profileStart = source.indexOf('export function ProfileScreen(');
  const profileEnd = source.indexOf('\nexport function ', profileStart + 1);
  assert.ok(profileStart >= 0);
  assert.ok(profileEnd > profileStart);
  const profile = source.slice(profileStart, profileEnd);
  assert.doesNotMatch(profile, /currentLocation|Localisation actuelle|Position enregistrée pour votre compte/);
});

test('location capture and security-backed account data remain in place', async () => {
  const [locationCapture, server] = await Promise.all([
    readFile(new URL('../src/currentLocation.js', import.meta.url), 'utf8'),
    readFile(new URL('../../api-server/teko-api/teko-api-server.js', import.meta.url), 'utf8'),
  ]);
  assert.match(locationCapture, /getCurrentLocationPayload/);
  assert.match(server, /persistCurrentLocation/);
});
