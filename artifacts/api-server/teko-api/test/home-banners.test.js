const test = require('node:test');
const assert = require('node:assert/strict');
const {
  hasConfiguredHomeBanners,
  homeBannerFromRow,
  normalizeHomeBannerInput,
} = require('../teko-home-banners');

const validBanner = {
  title: 'Promotion de la semaine',
  description: 'Offres disponibles sur TEKO.',
  imageAssetId: 'media-123e4567-e89b-12d3-a456-426614174000',
  sortOrder: 0,
  isActive: true,
  startsAt: '2026-12-20T00:00:00.000Z',
  endsAt: '2026-12-31T23:59:59.000Z',
  clickable: true,
  actionType: 'category',
  actionTarget: 'Mode',
};

test('home banner input accepts safe scheduled category campaigns', () => {
  assert.deepEqual(normalizeHomeBannerInput(validBanner), validBanner);
});

test('TEKO internal destinations allow only registered client pages', () => {
  for (const destination of ['Accueil', 'Market', 'Cart', 'Commandes', 'Profil', 'Favoris', 'Support']) {
    assert.equal(
      normalizeHomeBannerInput({ ...validBanner, actionType: 'page', actionTarget: destination }).actionTarget,
      destination,
    );
  }
  assert.throws(
    () => normalizeHomeBannerInput({ ...validBanner, actionType: 'page', actionTarget: 'AdminPanel' }),
    { code: 'INVALID_BANNER_INTERNAL_DESTINATION' },
  );
});

test('informational banners are normalized to non-clickable without a destination', () => {
  const result = normalizeHomeBannerInput({
    ...validBanner,
    clickable: false,
    actionType: 'external',
    actionTarget: 'javascript:alert(1)',
  });
  assert.equal(result.clickable, false);
  assert.equal(result.actionType, 'none');
  assert.equal(result.actionTarget, '');
});

test('external banner links reject non-HTTPS URLs and embedded credentials', () => {
  assert.throws(
    () => normalizeHomeBannerInput({ ...validBanner, actionType: 'external', actionTarget: 'http://example.com' }),
    { code: 'INVALID_BANNER_EXTERNAL_URL' },
  );
  assert.throws(
    () => normalizeHomeBannerInput({ ...validBanner, actionType: 'external', actionTarget: 'https://user:pass@example.com' }),
    { code: 'INVALID_BANNER_EXTERNAL_URL' },
  );
});

test('banner schedule requires the end to follow the start', () => {
  assert.throws(
    () => normalizeHomeBannerInput({ ...validBanner, endsAt: '2026-12-19T00:00:00.000Z' }),
    { code: 'INVALID_BANNER_SCHEDULE' },
  );
});

test('banner analytics and schedule status are calculated from persisted values', () => {
  const result = homeBannerFromRow({
    id: 'banner-1',
    title: 'Promo',
    image_asset_id: 'media-1',
    image_url: 'https://api.pagetstudio-back.top/media/a.webp',
    sort_order: 1,
    is_active: true,
    starts_at: null,
    ends_at: null,
    clickable: true,
    action_type: 'shop',
    action_target: 'shop-1',
    impressions: '200',
    clicks: '13',
  });
  assert.equal(result.status, 'active');
  assert.equal(result.ctr, 6.5);
});

test('banner configuration remains explicit after all rows are deleted', async () => {
  const queryResult = async (hasRows, hasAdminHistory) => hasConfiguredHomeBanners({
    async query() {
      return { rows: [{ has_rows: hasRows, has_admin_history: hasAdminHistory }] };
    },
  });
  assert.equal(await queryResult(false, false), false);
  assert.equal(await queryResult(true, false), true);
  assert.equal(await queryResult(false, true), true);
});
