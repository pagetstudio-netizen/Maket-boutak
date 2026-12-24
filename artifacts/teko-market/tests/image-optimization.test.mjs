import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const appRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const optimizedImages = [
  ['attached_assets/20261210_225152_1796944071358.png', 'assets/optimized/role-collage.webp'],
  ['attached_assets/image_1796947535411.png', 'assets/optimized/default-shop-banner.webp'],
  ['assets/kyc-verification-mascot-transparent.png', 'assets/optimized/kyc-verification-mascot.webp'],
  ['assets/onboarding/merchant-illustration.png', 'assets/optimized/merchant-illustration.webp'],
  ['assets/onboarding/market-vendor-photo.jpg', 'assets/optimized/market-vendor-photo.webp'],
];

test('large bundled images use smaller WebP versions and originals remain available', () => {
  for (const [originalPath, optimizedPath] of optimizedImages) {
    const original = path.join(appRoot, originalPath);
    const optimized = path.join(appRoot, optimizedPath);
    assert.ok(existsSync(original), `Original image missing: ${originalPath}`);
    assert.ok(existsSync(optimized), `Optimized image missing: ${optimizedPath}`);
    const maxSizeRatio = originalPath.endsWith('.jpg') ? 0.6 : 0.2;
    assert.ok(
      statSync(optimized).size < statSync(original).size * maxSizeRatio,
      `${optimizedPath} should remain below ${Math.round(maxSizeRatio * 100)}% of its original size`,
    );
  }
});

test('screens preload and render optimized images instead of the large originals', () => {
  const sources = [
    ['src/screens/RoleScreen.js', /assets\/optimized\/role-collage\.webp/],
    ['src/components/ShopBanner.js', /assets\/optimized\/default-shop-banner\.webp/],
    ['src/screens/SellerScreens.js', /assets\/optimized\/kyc-verification-mascot\.webp/],
    ['src/screens/OnboardingScreen.js', /assets\/optimized\/market-vendor-photo\.webp/],
    ['src/startupImages.js', /assets\/optimized\/market-vendor-photo\.webp/],
  ];
  for (const [sourcePath, pattern] of sources) {
    assert.match(readFileSync(path.join(appRoot, sourcePath), 'utf8'), pattern, sourcePath);
  }
});
