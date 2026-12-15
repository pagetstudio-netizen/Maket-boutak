import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { getSellerAnalytics, getSellerAnalyticsRange, parseAnalyticsDateInput } from '../src/sellerAnalytics.mjs';

const source = readFileSync(new URL('../src/screens/SellerAnalyticsScreen.js', import.meta.url), 'utf8');
const appSource = readFileSync(new URL('../App.js', import.meta.url), 'utf8');

const now = new Date(2026, 0, 10, 12);
const sevenDayRange = getSellerAnalyticsRange('7days', now);

const orders = [
  {
    id: 'paid-order',
    createdAt: '2026-01-10T09:00:00.000Z',
    status: 'Confirmée',
    paymentStatus: 'paid',
    sellerAmount: 1500,
    sellerNetAmount: 1200,
    countryCode: 'TG',
    sellerItems: [],
  },
  {
    id: 'pending-order',
    createdAt: '2026-01-09T09:00:00.000Z',
    status: 'Confirmée',
    paymentStatus: 'unverified',
    sellerAmount: 2200,
    country: 'Ghana',
    sellerItems: [],
  },
  {
    id: 'cancelled-order',
    createdAt: '2026-01-08T09:00:00.000Z',
    status: 'Annulée',
    paymentStatus: 'unverified',
    sellerAmount: 5000,
    country: 'Togo',
    sellerItems: [],
  },
  {
    id: 'old-order',
    createdAt: '2025-12-01T09:00:00.000Z',
    status: 'Confirmée',
    paymentStatus: 'paid',
    sellerAmount: 3000,
    sellerItems: [],
  },
];

test('analytics aggregate the selected shop orders without counting unverified money as revenue', () => {
  const stats = getSellerAnalytics({
    orders,
    products: [{ id: 'product-a' }, { id: 'product-b' }],
    ads: [{ id: 'product-a' }],
    range: sevenDayRange,
  });

  assert.equal(stats.productCount, 2);
  assert.equal(stats.activeAdCount, 1);
  assert.equal(stats.orderCount, 3);
  assert.equal(stats.orderVolume, 3700);
  assert.equal(stats.revenue, 1200);
  assert.equal(stats.revenueOrderCount, 1);
  assert.equal(stats.revenueSeries.length, 7);
  assert.equal(stats.revenueSeries.reduce((sum, point) => sum + point.value, 0), 1200);
  assert.deepEqual(stats.countries.map(({ name, count }) => [name, count]), [['Togo', 2], ['Ghana', 1]]);
  assert.equal(stats.visitorCount, null);
  assert.equal(stats.estimatedProfit, null);
});

test('status and date filters update the order metrics and custom dates are validated', () => {
  const paid = getSellerAnalytics({ orders, range: sevenDayRange, orderFilter: 'paid' });
  const pending = getSellerAnalytics({ orders, range: sevenDayRange, orderFilter: 'pending' });
  const cancelled = getSellerAnalytics({ orders, range: sevenDayRange, orderFilter: 'cancelled' });

  assert.equal(paid.orderCount, 1);
  assert.equal(paid.orderVolume, 1500);
  assert.equal(pending.orderCount, 1);
  assert.equal(pending.revenue, 0);
  assert.equal(cancelled.orderCount, 1);
  assert.equal(cancelled.orderVolume, 0);

  assert.equal(parseAnalyticsDateInput('2024-02-29')?.getDate(), 29);
  assert.equal(parseAnalyticsDateInput('2025-02-29'), null);
  assert.equal(getSellerAnalyticsRange('custom', now, '2026-01-09', '2026-01-10').valid, true);
  assert.equal(getSellerAnalyticsRange('custom', now, '2026-01-11', '2026-01-10').valid, false);
});

test('statistics replaces the monthly report navigation and shows empty states for unavailable metrics', () => {
  assert.match(source, /<Text style=\{s\.headerTitle\} numberOfLines=\{1\} adjustsFontSizeToFit minimumFontScale=\{0\.85\}>[\s\S]*?Statistiques/);
  assert.match(source, /Suivez vos performances en temps réel/);
  assert.match(source, /getSellerAnalytics\(\{ orders: sellerOrders, products, ads: activeAds, range, orderFilter \}\)/);
  assert.match(source, /stats\.visitorCount == null \? '0'/);
  assert.match(source, /stats\.estimatedProfit == null \? fcfa\(0\)/);
  assert.match(source, /<EmptyStateIllustration variant="lost" width=\{emptyArtWidth\} height=\{emptyArtWidth \* 0\.682\} \/>/);
  assert.doesNotMatch(source, /Aucun revenu confirmé|Les revenus apparaîtront après confirmation|Seuls les paiements vérifiés sont comptés comme revenus|Aucun pays n’est renseigné/);
  assert.doesNotMatch(source, /Top pays|countriesCard|countryRow/);
  assert.match(source, /Télécharger les commandes CSV/);
  assert.match(source, /quickFilters/);
  assert.match(source, /togglePanel\('filters'\)/);
  assert.doesNotMatch(source, /<Modal|SheetFrame/);
  assert.match(appSource, /name="SellerAnalytics" component=\{SellerAnalyticsScreen\} options=\{NH\}/);
  assert.doesNotMatch(appSource, /SellerReports|Rapport mensuel/);
});
