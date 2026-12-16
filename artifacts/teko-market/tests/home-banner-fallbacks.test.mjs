import test from 'node:test';
import assert from 'node:assert/strict';
import {
  chooseHomeBannersAfterRefresh,
  OFFICIAL_HOME_BANNER_FALLBACKS,
} from '../src/homeBannerFallbacks.mjs';

test('the actual TEKO home banners remain available when the server route is unavailable', () => {
  assert.deepEqual(
    OFFICIAL_HOME_BANNER_FALLBACKS.map(({ title, actionTarget }) => [title, actionTarget]),
    [
      ['Mode & Pagnes', 'Mode'],
      ['Électronique', 'Électronique'],
      ['Vendeurs certifiés', 'Market'],
    ],
  );
  assert.equal(chooseHomeBannersAfterRefresh(null, []).length, 3);
});

test('a successful server response replaces the bundled fallback when banners are configured', () => {
  const remote = [{ id: 'managed-banner', title: 'Bannière administrée' }];
  assert.deepEqual(chooseHomeBannersAfterRefresh({ items: remote }, OFFICIAL_HOME_BANNER_FALLBACKS), remote);
  assert.deepEqual(
    chooseHomeBannersAfterRefresh({ items: [], hasConfiguredBanners: true }, OFFICIAL_HOME_BANNER_FALLBACKS),
    [],
  );
});

test('an empty unconfigured or legacy API response keeps the official client banners visible', () => {
  const bundled = OFFICIAL_HOME_BANNER_FALLBACKS.map((banner) => ({ ...banner, imageSource: banner.imageKey }));
  assert.deepEqual(
    chooseHomeBannersAfterRefresh({ items: [], hasConfiguredBanners: false }, [], bundled),
    bundled,
  );
  assert.deepEqual(
    chooseHomeBannersAfterRefresh({ items: [] }, [], bundled),
    bundled,
  );
});

test('a temporary refresh failure preserves the last successful banners', () => {
  const lastKnown = [{ id: 'managed-banner', title: 'Bannière administrée' }];
  assert.equal(chooseHomeBannersAfterRefresh(null, lastKnown), lastKnown);
});
