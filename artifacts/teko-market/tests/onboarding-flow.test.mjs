import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { getAuthStartRoute } from '../src/authStartRoute.mjs';

test('logged-out app launches route through onboarding every time', () => {
  assert.equal(getAuthStartRoute(null), 'Onboarding');
  assert.equal(getAuthStartRoute(undefined), 'Onboarding');
});

test('onboarding presents both French pages and routes to client or login', async () => {
  const screen = await readFile(new URL('../src/screens/OnboardingScreen.js', import.meta.url), 'utf8');
  assert.match(screen, /Le marché local, dans votre poche/);
  assert.match(screen, /Faites grandir votre boutique/);
  assert.match(screen, /Découvrez des produits près de vous et soutenez les commerçants d’ici\./);
  assert.match(screen, /Créez votre boutique, publiez vos produits et trouvez de nouveaux clients sur TEKO Market\./);
  assert.match(screen, /navigation\.replace\('Client'\)/);
  assert.match(screen, /navigation\.replace\('Login'\)/);
  assert.match(screen, /onboarding-primary-action/);
  assert.match(screen, /onboarding-login-action/);
  assert.match(screen, /illustrationArtwork: \{[^}]*marginHorizontal: 12[^}]*borderRadius: 24[^}]*overflow: 'hidden'/);
  assert.match(screen, /illustration: \{\s*transform: \[\{ scale: 1\.28 \}, \{ translateY: -8 \}\]/);
});

test('startup source includes both supplied onboarding images for splash preloading', async () => {
  const startupImages = await readFile(new URL('../src/startupImages.js', import.meta.url), 'utf8');
  assert.match(startupImages, /onboarding\/market-merchant-photo\.jpg/);
  assert.match(startupImages, /onboarding\/merchant-illustration\.png/);
});
