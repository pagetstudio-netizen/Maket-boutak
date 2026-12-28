import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import {
  areShopDeliveryRatesValid,
  getCheckoutDeliverySummary,
  getProductDeliveryDisplayInfo,
  getShopDeliveryDisplayInfo,
  normalizeShopDeliveryAreas,
  normalizeShopDeliveryRates,
  prepareShopDeliveryRates,
  SHOP_DELIVERY_CITIES,
  SHOP_SETUP_STEPS,
  SHOP_THEMES,
  toggleShopDeliveryAreaSelection,
} from '../src/sellerShopSetup.mjs';
import { getShopBannerUri } from '../src/shopBanners.mjs';

test('shop onboarding has seven distinct steps and keeps the name first', () => {
  assert.equal(SHOP_SETUP_STEPS.length, 7);
  assert.equal(SHOP_SETUP_STEPS[0].title, 'Votre boutique');
  assert.equal(SHOP_SETUP_STEPS[4].title, 'Vos zones');
  assert.equal(SHOP_SETUP_STEPS[5].title, 'Vos tarifs');
  assert.equal(new Set(SHOP_SETUP_STEPS.map((step) => step.title)).size, 7);
});

test('shop themes and delivery city suggestions are available for the Togo storefront', () => {
  assert.ok(SHOP_THEMES.length >= 4);
  assert.ok(SHOP_THEMES.every((theme) => theme.id && theme.primaryColor && theme.accentColor));
  assert.ok(SHOP_DELIVERY_CITIES.includes('Lomé'));
  assert.ok(SHOP_DELIVERY_CITIES.includes('Kara'));
  assert.ok(SHOP_DELIVERY_CITIES.includes('Dapaong'));
  assert.equal(new Set(SHOP_DELIVERY_CITIES).size, SHOP_DELIVERY_CITIES.length);
});

test('shop banner source supports a custom image and keeps the default fallback empty', () => {
  assert.equal(getShopBannerUri(), '');
  assert.equal(getShopBannerUri(null), '');
  assert.equal(getShopBannerUri({ banner: 'https://example.test/banner.jpg' }), 'https://example.test/banner.jpg');
  assert.equal(getShopBannerUri({ banner: { uri: 'file:///shop-banner.jpg' } }), 'file:///shop-banner.jpg');
  assert.equal(getShopBannerUri({ bannerUri: 'https://example.test/legacy.jpg' }), 'https://example.test/legacy.jpg');
});

test('delivery tariffs accept explicit free delivery and reject incomplete or invalid rows', () => {
  assert.equal(areShopDeliveryRatesValid([]), true);
  assert.equal(areShopDeliveryRatesValid([{ area: 'Lomé', amount: '0' }]), true);
  assert.equal(areShopDeliveryRatesValid([{ area: 'Kara', amount: '1500' }]), true);
  assert.equal(areShopDeliveryRatesValid([{ area: 'Lomé', amount: '' }]), false);
  assert.equal(areShopDeliveryRatesValid([{ area: '', amount: '500' }]), false);
  assert.equal(areShopDeliveryRatesValid([{ area: 'Lomé', amount: '-1' }]), false);
  assert.deepEqual(
    normalizeShopDeliveryRates([
      { area: ' Lomé ', amount: '0' },
      { area: 'Kara', amount: '' },
      { area: '', amount: '' },
    ]),
    [{ area: 'Lomé', amount: 0 }],
  );
});

test('shop delivery display preserves configured areas and only displays explicit prices', () => {
  assert.deepEqual(getShopDeliveryDisplayInfo({
    deliveryAreas: ['Lomé', 'Kara'],
    deliveryRates: [
      { area: 'Lomé', amount: 0 },
      { area: 'Kara', amount: '' },
    ],
  }), {
    areas: ['Lomé', 'Kara'],
    rates: [{ area: 'Lomé', amount: 0 }],
  });
  assert.deepEqual(getShopDeliveryDisplayInfo({
    deliveryRates: [{ area: 'Aného', amount: '900' }],
  }), {
    areas: ['Aného'],
    rates: [{ area: 'Aného', amount: 900 }],
  });
});

test('products inherit configured shop areas and display only the selected zone tariff', () => {
  const shop = {
    id: 'shop-1',
    deliveryAreas: ['Lomé', 'Kara'],
    deliveryRates: [
      { area: 'Lomé', amount: 500 },
      { area: 'Kara', amount: 1200 },
    ],
  };
  assert.deepEqual(getProductDeliveryDisplayInfo({}, shop), {
    areas: ['Lomé', 'Kara'],
    rates: [
      { area: 'Lomé', amount: 500 },
      { area: 'Kara', amount: 1200 },
    ],
  });
  assert.deepEqual(getProductDeliveryDisplayInfo({ deliveryAreas: ['Kara'] }, shop), {
    areas: ['Kara'],
    rates: [{ area: 'Kara', amount: 1200 }],
  });
});

test('checkout applies matching shop tariffs without rejecting customers outside product zones', () => {
  const shop = {
    id: 'shop-1',
    deliveryAreas: ['Lomé', 'Kara'],
    deliveryRates: [
      { area: 'Lomé', amount: 500 },
      { area: 'Kara', amount: 1200 },
    ],
  };
  const items = [
    { p: { id: 'p-1', name: 'Sac', shopId: shop.id, shop, deliveryAreas: ['Lomé'] }, q: 3 },
    { p: { id: 'p-2', name: 'Chemise', shopId: shop.id, shop, deliveryAreas: ['Lomé', 'Kara'] }, q: 2 },
  ];
  assert.deepEqual(getCheckoutDeliverySummary(items, 'Agoè, Lome', [shop]), {
    fee: 500,
  });
  const outsideSelectedZone = getCheckoutDeliverySummary(items, 'Kara', [shop]);
  assert.deepEqual(outsideSelectedZone, { fee: 1200 });
  assert.deepEqual(getCheckoutDeliverySummary(items, 'Atakpamé', [shop]), { fee: 0 });
});

test('selecting a delivery area keeps the onboarding state valid and removes its tariff when deselected', () => {
  const selected = toggleShopDeliveryAreaSelection(
    ['Lomé'],
    [{ area: 'Lomé', amount: '1200' }, null, { area: 'Kara', amount: '' }],
    'Kara',
  );
  assert.deepEqual(selected, {
    areas: ['Lomé', 'Kara'],
    rates: [{ area: 'Lomé', amount: '1200' }, { area: 'Kara', amount: '' }],
  });

  const deselected = toggleShopDeliveryAreaSelection(selected.areas, selected.rates, 'Lomé');
  assert.deepEqual(deselected, {
    areas: ['Kara'],
    rates: [{ area: 'Kara', amount: '' }],
  });
  assert.deepEqual(normalizeShopDeliveryAreas(undefined, [null, { area: ' Kara ' }]), ['Kara']);
  assert.deepEqual(prepareShopDeliveryRates(['Kara'], [null]), [{ area: 'Kara', amount: '' }]);
});

test('the form saves a selected theme, logo, delivery areas, and optional tariffs', async () => {
  const [form, profile, banner, market, cart] = await Promise.all([
    readFile(new URL('../src/screens/SellerShopScreen.js', import.meta.url), 'utf8'),
    readFile(new URL('../src/screens/SellerProfileScreen.js', import.meta.url), 'utf8'),
    readFile(new URL('../src/components/ShopBanner.js', import.meta.url), 'utf8'),
    readFile(new URL('../src/screens/MarketScreen.js', import.meta.url), 'utf8'),
    readFile(new URL('../src/cart.js', import.meta.url), 'utf8'),
  ]);
  assert.match(form, /ImagePicker\.launchImageLibraryAsync/);
  assert.match(form, /1 Mo maximum/);
  assert.match(form, /const pickBanner = async/);
  assert.match(form, /banner: bannerUri \? \{ uri: bannerUri, mimeType: bannerMimeType \} : null/);
  assert.match(form, /5 \* 1024 \* 1024/);
  assert.match(form, /ShopBanner/);
  assert.match(banner, /require\('\.\.\/\.\.\/assets\/optimized\/default-shop-banner\.webp'\)/);
  assert.match(banner, /LinearGradient/);
  assert.match(banner, /logoCenter: \{ \.\.\.StyleSheet\.absoluteFillObject, alignItems: 'center', justifyContent: 'center' \}/);
  assert.match(banner, /resizeMode="contain"/);
  assert.match(form, /logoUri[\s\S]*?resizeMode="contain"/);
  assert.match(form, /theme: \{/);
  assert.match(form, /deliveryAreas,/);
  assert.match(form, /normalizeShopDeliveryRates\(deliveryRates\)/);
  assert.match(form, /toggleShopDeliveryAreaSelection\(deliveryAreas, deliveryRates, area\)/);
  assert.match(form, /mimeType: logoMimeType/);
  assert.match(cart, /purpose=shop_logo/);
  assert.match(cart, /purpose=shop_banner/);
  assert.match(cart, /uri: asset\.url/);
  assert.match(cart, /mediaAssetId: asset\.id/);
  assert.match(cart, /localBannerNeedsUpload/);
  assert.match(cart, /withoutLocalMedia\(\)/);
  assert.match(profile, /themePrimary/);
  assert.doesNotMatch(profile, /<ShopBanner|bannerUri=\{bannerUri\}/);
  assert.match(market, /<SponsoredShopsSection/);
  assert.doesNotMatch(market, /<ShopBanner/);
});

test('the identity step supports the shop logo and an optional cover photo', async () => {
  const form = await readFile(new URL('../src/screens/SellerShopScreen.js', import.meta.url), 'utf8');
  const logoStep = form.match(/if \(stepIndex === 3\) \{([\s\S]*?)\n    \}\n\n    if \(stepIndex === 4\)/)?.[1] || '';
  assert.match(logoStep, /IDENTITÉ DE LA BOUTIQUE/);
  assert.match(logoStep, /Un logo qui vous ressemble/);
  assert.match(logoStep, /identityPreviewCard/);
  assert.match(logoStep, /iconPicker/);
  assert.match(logoStep, /bannerUploadSection/);
  assert.match(logoStep, /pickBanner/);
  assert.match(logoStep, /Retirer la bannière/);
});

test('the first screen asks only for the shop name and description before moving to categories', async () => {
  const form = await readFile(new URL('../src/screens/SellerShopScreen.js', import.meta.url), 'utf8');
  const firstStep = form.match(/if \(stepIndex === 0\) \{([\s\S]*?)\n    \}\n\n    if \(stepIndex === 1\)/)?.[1] || '';
  assert.match(firstStep, /label="Nom de la boutique \*"/);
  assert.match(firstStep, /label="Description de la boutique"/);
  assert.doesNotMatch(firstStep, /Catégorie|SelectField/);
  assert.match(form, /Sélectionnez jusqu’à trois catégories/);
});

test('seller shop contacts are not configurable or displayed, while private shop socials are not rendered', async () => {
  const [form, profile, sellerManagement, apiData] = await Promise.all([
    readFile(new URL('../src/screens/SellerShopScreen.js', import.meta.url), 'utf8'),
    readFile(new URL('../src/screens/SellerProfileScreen.js', import.meta.url), 'utf8'),
    readFile(new URL('../src/screens/SellerManagementScreens.js', import.meta.url), 'utf8'),
    readFile(new URL('../../api-server/teko-api/teko-shop-data.js', import.meta.url), 'utf8'),
  ]);
  assert.doesNotMatch(form, /label="(?:Téléphone|WhatsApp|Adresse e-mail)"/);
  assert.doesNotMatch(form, /phone:\s*phone|email:\s*email|whatsapp:\s*whatsapp|social:\s*shop\?\.social/);
  assert.match(form, /réservées à l’administration/);
  assert.doesNotMatch(profile, /socialLinks|socialValues|Linking\.openURL/);
  assert.doesNotMatch(sellerManagement, /socialFields|setSocial|saveSocial|Réseaux sociaux/);
  assert.match(apiData, /PRIVATE_SHOP_CONTACT_KEYS/);
  assert.match(apiData, /adminShopContactSummary/);
});

test('shop creation keeps the native page title without the duplicate TEKO brand row', async () => {
  const [form, app] = await Promise.all([
    readFile(new URL('../src/screens/SellerShopScreen.js', import.meta.url), 'utf8'),
    readFile(new URL('../App.js', import.meta.url), 'utf8'),
  ]);
  assert.doesNotMatch(form, /brandRow|brandMark|brandName|brandAccent/);
  assert.match(app, /name="SellerShop" component=\{SellerShop\} options=\{T\('Ma boutique'\)\}/);
});

test('delivery tariff fields retain usable widths on narrow screens', async () => {
  const form = await readFile(new URL('../src/screens/SellerShopScreen.js', import.meta.url), 'utf8');
  assert.match(form, /rateRow: \{ width: '100%'/);
  assert.match(form, /rateArea: \{ flex: 1\.05, minWidth: 0/);
  assert.match(form, /rateAmount: \{ flex: 1, minWidth: 0/);
  assert.match(form, /rateInput: \{ flex: 1, flexShrink: 1, minWidth: 0, width: 0/);
  assert.match(form, /currency: \{ flexShrink: 0/);
  assert.match(form, /removeRateButton: \{ width: 30, flexShrink: 0/);
});
