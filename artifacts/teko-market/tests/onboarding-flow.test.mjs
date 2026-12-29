import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { getAuthStartRoute } from '../src/authStartRoute.mjs';

test('every unauthenticated app launch starts with both introduction pages', () => {
  assert.equal(getAuthStartRoute(null), 'Onboarding');
  assert.equal(getAuthStartRoute(undefined), 'Onboarding');
  assert.equal(getAuthStartRoute(null, true), 'Onboarding');
  assert.equal(getAuthStartRoute({ role: 'Client' }), 'Client');
});

test('onboarding presents both French pages and completes before location access', async () => {
  const screen = await readFile(new URL('../src/screens/OnboardingScreen.js', import.meta.url), 'utf8');
  const app = await readFile(new URL('../App.js', import.meta.url), 'utf8');
  assert.match(screen, /Le marché local, dans votre poche/);
  assert.match(screen, /Faites grandir votre boutique/);
  assert.match(screen, /assets\/optimized\/market-vendor-photo\.webp/);
  assert.match(screen, /Une vendeuse présente ses légumes et tient un terminal de paiement/);
  assert.match(screen, /Découvrez des produits près de vous et soutenez les commerçants d’ici\./);
  assert.match(screen, /Créez votre boutique, publiez vos produits et trouvez de nouveaux clients sur TEKO Market\./);
  assert.match(screen, /finish\('Client'\)/);
  assert.match(screen, /finish\('Login'\)/);
  assert.match(screen, /<ScrollView[\s\S]*?horizontal[\s\S]*?pagingEnabled/);
  assert.match(screen, /onScroll=\{syncPageIndex\}/);
  assert.match(screen, /onMomentumScrollEnd=\{syncPageIndex\}/);
  assert.match(screen, /pagerRef\.current\?\.scrollTo/);
  assert.match(screen, /pages\.map\(\(page, index\) =>/);
  assert.match(screen, /testID=\{`onboarding-screen-\$\{index \+ 1\}`\}/);
  assert.doesNotMatch(screen, /PanResponder/);
  assert.match(app, /startFromUserGesture\(\)/);
  assert.match(app, /onboardingCompleted \|\| user\?\.id/);
  assert.match(app, /const \[onboardingCompleted, setOnboardingCompleted\] = useState\(false\)/);
  assert.doesNotMatch(app, /hasCompletedOnboarding|markOnboardingCompleted/);
  assert.match(app, /enabled=\{locationFlowEnabled\}/);
  assert.match(screen, /onboarding-primary-action/);
  assert.match(screen, /onboarding-login-action/);
  assert.match(screen, /<View style=\{styles\.artwork\}>[\s\S]*?resizeMode="cover"/);
  assert.doesNotMatch(screen, /illustrationArtwork|styles\.illustration|resizeMode=\{pageIndex/);
});

test('startup source includes both supplied onboarding images for splash preloading', async () => {
  const startupImages = await readFile(new URL('../src/startupImages.js', import.meta.url), 'utf8');
  assert.match(startupImages, /onboarding\/market-merchant-photo\.jpg/);
  assert.match(startupImages, /optimized\/market-vendor-photo\.webp/);
});
