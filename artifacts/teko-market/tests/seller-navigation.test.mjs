import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { SHOP_SETUP_STEPS } from '../src/sellerShopSetup.mjs';
import { goBackOrNavigate } from '../src/navigation.mjs';

const appSource = readFileSync(new URL('../App.js', import.meta.url), 'utf8');
const cartSource = readFileSync(new URL('../src/cart.js', import.meta.url), 'utf8');
const homeSource = readFileSync(new URL('../src/screens/HomeScreen.js', import.meta.url), 'utf8');
const productDetailSource = readFileSync(new URL('../src/screens/ProductScreen.js', import.meta.url), 'utf8');
const shopProfileSource = readFileSync(new URL('../src/screens/SellerProfileScreen.js', import.meta.url), 'utf8');
const sellerSharedSource = readFileSync(new URL('../src/screens/SellerShared.js', import.meta.url), 'utf8');
const uiSource = readFileSync(new URL('../src/ui.js', import.meta.url), 'utf8');
const sellerScreenSource = readFileSync(new URL('../src/screens/SellerScreen.js', import.meta.url), 'utf8');
const withdrawalSource = readFileSync(new URL('../src/screens/SellerWithdrawalModal.js', import.meta.url), 'utf8');
const shopSource = readFileSync(new URL('../src/screens/SellerShopScreen.js', import.meta.url), 'utf8');
const financeSource = readFileSync(new URL('../src/screens/SellerFinanceScreens.js', import.meta.url), 'utf8');
const productFormSource = readFileSync(new URL('../src/screens/SellerProductScreens.js', import.meta.url), 'utf8');
const analyticsSource = readFileSync(new URL('../src/screens/SellerAnalyticsScreen.js', import.meta.url), 'utf8');
const backButtonSource = readFileSync(new URL('../src/components/BackButton.js', import.meta.url), 'utf8');
const referralWalletSource = readFileSync(new URL('../src/screens/ReferralWalletScreen.js', import.meta.url), 'utf8');
const authScreensSource = readFileSync(new URL('../src/screens/AuthScreens.js', import.meta.url), 'utf8');
const checkoutSource = readFileSync(new URL('../src/screens/CheckoutScreen.js', import.meta.url), 'utf8');
const cartScreenSource = readFileSync(new URL('../src/screens/CartScreen.js', import.meta.url), 'utf8');
const ordersScreenSource = readFileSync(new URL('../src/screens/OrdersScreen.js', import.meta.url), 'utf8');
const profileScreenSource = readFileSync(new URL('../src/screens/InfoScreens.js', import.meta.url), 'utf8');
const clientTabBarSource = readFileSync(new URL('../src/ClientTabBar.js', import.meta.url), 'utf8');
const appConfigSource = readFileSync(new URL('../app.json', import.meta.url), 'utf8');
const navigationDividerPluginSource = readFileSync(new URL('../plugins/withTransparentNavigationBarDivider.js', import.meta.url), 'utf8');

test('seller pages keep the side drawer without a bottom seller navigation bar', () => {
  const sellerPage = sellerSharedSource.match(
    /export function SellerPage\([\s\S]*?\n}\n\nexport function SellerField/,
  )?.[0];

  assert.ok(sellerPage, 'SellerPage wrapper should be present');
  assert.match(sellerPage, /drawerOpen/);
  assert.match(sellerPage, /drawerPanel/);
  assert.doesNotMatch(sellerPage, /SellerMenu|sellerBottomNav|sellerTabBar/);
});

test('customer orders use the favorites-style header and a direct cart shortcut', () => {
  const header = ordersScreenSource.match(/<View style=\{s\.header\}>[\s\S]*?<\/View>\n\n      \{customerOrders\.length/)?.[0] || '';

  assert.match(header, /name="receipt-outline"/);
  assert.match(header, /headerTitleLayer/);
  assert.match(header, /Mes commandes/);
  assert.match(header, /testID="orders-cart"/);
  assert.match(header, /navigation\.navigate\('Client', \{ screen: 'Panier' \}\)/);
  assert.match(header, /name="cart-outline"/);
  assert.match(ordersScreenSource, /header: \{ height: 54,[^}]*backgroundColor: colors\.white \}/);
});

test('seller headers show a neutral account shortcut except on analytics', () => {
  assert.match(sellerSharedSource, /showSellerAccountMenu = true/);
  assert.match(sellerSharedSource, /navigation\.setOptions\(\{\s*headerRight:/);
  assert.match(sellerSharedSource, /nativeHeaderRoutes/);
  assert.match(sellerSharedSource, /headerRight:\s*useNativeHeaderAccount\s*\?/);
  assert.match(sellerSharedSource, /enabled: showAccountMenu && !isDashboard && !useNativeHeaderAccount/);
  assert.doesNotMatch(sellerSharedSource, /sellerAccountOnlyHeader/);
  assert.doesNotMatch(sellerSharedSource, /sellerPageHeaderTitle|sellerPageHeaderCopy/);
  const nativeHeaderRoutes = sellerSharedSource.match(/const nativeHeaderRoutes = new Set\(\[([\s\S]*?)\]\)/)?.[1] || '';
  for (const route of ['SellerShop', 'SellerProducts', 'SellerLocations', 'SellerTools']) {
    assert.match(nativeHeaderRoutes, new RegExp(route));
  }
  assert.doesNotMatch(nativeHeaderRoutes, /Vendeur|SellerAnalytics/);
  assert.match(sellerSharedSource, /navigation\?\.navigate\('ReferralWallet'\)/);
  assert.match(sellerSharedSource, /navigation\?\.navigate\('Settings'\)/);
  assert.match(sellerSharedSource, /sellerAccountTrigger:.*backgroundColor: 'transparent'/);
  assert.doesNotMatch(sellerScreenSource, /SellerAccountTrigger|SellerAccountWidget/);
  assert.match(financeSource, /SellerPageTitle contentStyle=\{\[s\.historyHeroTop/);
  assert.match(withdrawalSource, /<SellerSectionTitle>Compte de retrait<\/SellerSectionTitle>/);
  assert.match(analyticsSource, /showSellerAccountMenu=\{false\}/);
});

test('closed selection and account menus do not leave hidden modal layers mounted', () => {
  assert.match(uiSource, /\{visible && \(\s*<Modal\s+visible/);
  assert.match(sellerSharedSource, /\{showAccountMenu && accountMenuOpen && \(\s*<Modal/);
});

test('client tabs float above the bottom and keep every destination label visible', () => {
  const clientTabs = appSource.match(/function ClientTabs\(\)[\s\S]*?\n}\n\nconst T/)?.[0];

  assert.ok(clientTabs, 'ClientTabs navigator should be present');
  for (const screen of ['Accueil', 'Market', 'Commandes', 'Panier', 'Profil']) {
    assert.match(clientTabs, new RegExp(`name="${screen}"`));
  }
  assert.match(clientTabs, /tabBar=\{\(props\) =>/);
  assert.match(clientTabs, /compact=\{scrolling\}/);
  assert.match(clientTabs, /sceneStyle: \{ paddingBottom: 82 \+ insets\.bottom, backgroundColor: colors\.canvas \}/);
  assert.match(clientTabs, /const contentUnderSystemBar = \{ sceneStyle: \{ paddingBottom: 0 \} \}/);
  assert.match(clientTabs, /name="Accueil" component=\{HomeScreen\} options=\{contentUnderSystemBar\}/);
  assert.match(clientTabs, /name="Market" component=\{MarketScreen\} options=\{contentUnderSystemBar\}/);
  assert.match(clientTabs, /initialRouteName="Accueil"/);
  assert.match(appSource, /<Stack\.Screen name="Cart" component=\{CustomerCartStackRoute\}/);
  assert.match(clientTabs, /name="Panier"[\s\S]*component=\{CustomerCartTab\}[\s\S]*\.\.\.contentUnderSystemBar/);
  assert.match(clientTabs, /name="Profil" component=\{CustomerAccountTab\} options=\{contentUnderSystemBar\}/);
  assert.match(clientTabs, /name="Commandes" component=\{CustomerOrdersTab\}/);
  assert.doesNotMatch(clientTabs, /name="Fidélité"/);
  assert.match(clientTabBarSource, /Panier: 'cart'/);
  assert.match(homeSource, /contentContainerStyle=\{\{ paddingHorizontal: 16, paddingBottom: 132 \}\}/);
  assert.match(profileScreenSource, /contentContainerStyle=\{\{ padding: 16, paddingBottom: 132 \}\}/);
  assert.match(appConfigSource, /"expo-navigation-bar"[\s\S]*"enforceContrast": false[\s\S]*"style": "light"/);
  assert.match(appConfigSource, /withTransparentNavigationBarDivider/);
  assert.match(navigationDividerPluginSource, /android:navigationBarDividerColor/);
  assert.match(navigationDividerPluginSource, /#00000000/);
  assert.match(clientTabs, /sceneStyle: \{ paddingBottom: 82 \+ insets\.bottom, backgroundColor: colors\.canvas \}/);
});

test('floating client tab capsule is light, inset and shrinks while a tab screen scrolls', () => {
  assert.match(clientTabBarSource, /left: 22/);
  assert.match(clientTabBarSource, /right: 22/);
  assert.match(clientTabBarSource, /Platform\.OS === 'ios'[\s\S]*Math\.max\(22, insets\.bottom \+ 18\)/);
  assert.match(clientTabBarSource, /backgroundColor: '#F5F5EF'/);
  assert.match(clientTabBarSource, /color: colors\.black/);
  assert.match(clientTabBarSource, /adjustsFontSizeToFit[\s\S]*minimumFontScale=\{0\.88\}/);
  for (const icon of ["Accueil: 'home'", "Market: 'storefront'", "Commandes: 'receipt'", "Panier: 'cart'", "Profil: 'person'"]) {
    assert.ok(clientTabBarSource.includes(icon), `${icon} should use a filled icon`);
  }
  assert.match(clientTabBarSource, /<Text[\s\S]*numberOfLines=\{1\}[\s\S]*style=\{\[styles\.label, focused && styles\.activeLabel\]\}/);
  assert.match(clientTabBarSource, /toValue: compact \? 0\.74 : 1/);
  assert.match(clientTabBarSource, /duration: 280/);
  assert.match(clientTabBarSource, /Easing\.out\(Easing\.cubic\)/);
  assert.match(clientTabBarSource, /Animated\.View style=\{\[styles\.capsule, \{ transform: \[\{ scale \}\] \}\]\}/);
  for (const source of [homeSource, cartScreenSource, ordersScreenSource, profileScreenSource]) {
    assert.match(source, /useClientTabScroll/);
    assert.match(source, /onScroll=\{onScroll\}/);
  }
});

test('account removes the tracking shortcut and offers one clear contact action', () => {
  const profile = profileScreenSource.match(/export function ProfileScreen\([\s\S]*?\n}\n/)?.[0] || '';

  assert.ok(profile, 'ProfileScreen should be present');
  assert.doesNotMatch(profile, /Suivre une livraison/);
  assert.match(profile, /id: 'contact', icon: 'logo-whatsapp', label: 'Contacter nous', onPress: go\('Contact'\)/);
  assert.match(profile, /<View style=\{s\.profileActionGrid\}>[\s\S]*actions\.map/);
  assert.match(profileScreenSource, /profileActionTile: \{[\s\S]*?width: '48%'/);
});

test('customer help shortcuts use Centre d’aide in the home menu and account', () => {
  const profile = profileScreenSource.match(/export function ProfileScreen\([\s\S]*?\n}\n/)?.[0] || '';

  assert.match(profile, /id: 'support', icon: 'help-circle-outline', label: 'Centre d’aide', onPress: go\('Support'\)/);
  assert.match(homeSource, /\['help-circle-outline', 'Centre d’aide', \(\) => goRoot\('Support'\)\]/);
});

test('account and customer home provide a loyalty shortcut', () => {
  const profile = profileScreenSource.match(/export function ProfileScreen\([\s\S]*?\n}\n/)?.[0] || '';

  assert.ok(profile, 'ProfileScreen should be present');
  assert.match(profile, /id: 'loyalty', icon: 'gift-outline', label: 'Fidélité TEKO', onPress: go\('LoyaltyWheel'\)/);
  assert.match(homeSource, /\['gift-outline', 'Fidélité TEKO'/);
  assert.match(profile, /id: 'discussions', icon: 'chatbubbles-outline', label: 'Mes discussions et négociation', onPress: go\('NegotiationsInbox'\)/);
  assert.ok(
    profile.indexOf("id: 'discussions'") < profile.indexOf("id: 'contact'"),
    'discussions should appear before general contact and settings actions',
  );
});

test('account removes duplicate profile and legal links while Settings keeps them', () => {
  const profile = profileScreenSource.match(/export function ProfileScreen\([\s\S]*?\n}\n/)?.[0] || '';
  const settings = profileScreenSource.match(/export function SettingsScreen\([\s\S]*?(?=\nfunction SettingsNavigationRow)/)?.[0] || '';

  assert.ok(profile, 'ProfileScreen should be present');
  assert.ok(settings, 'SettingsScreen should be present');
  assert.doesNotMatch(profile, /Modifier mon profil/);
  assert.doesNotMatch(profile, /Conditions d'utilisation|Politique de remboursement|À propos de TEKO/);
  assert.match(settings, /title="Conditions d’utilisation"[\s\S]*?openLegalPage\('terms'\)/);
  assert.match(settings, /title="Politique de remboursement"[\s\S]*?openLegalPage\('refund'\)/);
  assert.match(settings, /title="À propos de TEKO"[\s\S]*?openLegalPage\('about'\)/);
  assert.match(profileScreenSource, /refund: 'https:\/\/myteko\.africa\/politique-remboursement\.html'/);
  assert.match(profileScreenSource, /about: 'https:\/\/myteko\.africa\/a-propos\.html'/);
  assert.match(profileScreenSource, /terms: 'https:\/\/myteko\.africa\/conditions-utilisation\.html'/);
  assert.match(profileScreenSource, /const openLegalPage = \(page\) => Linking\.openURL\(LEGAL_PAGE_URLS\[page\]\)/);
});

test('seller tools keep routes registered but remove the two requested menu entries', () => {
  assert.match(sellerSharedSource, /\['ribbon-outline', 'Certification', 'Certification'\]/);
  assert.match(appSource, /<Stack\.Screen name="Certification"/);
  for (const screen of ['SellerPersonalInfo', 'SellerLocations', 'SellerStorage', 'SellerShopDetails']) {
    assert.match(appSource, new RegExp(`<Stack\\.Screen name="${screen}"`));
  }
  for (const screen of ['SellerPersonalInfo', 'SellerLocations']) {
    assert.ok(sellerSharedSource.includes(screen), `${screen} should be reachable from the seller drawer`);
  }
  assert.doesNotMatch(sellerSharedSource, /Compléter ma boutique|Stockage et médias/);
  const tools = financeSource.match(/const toolLinks = \[([\s\S]*?)\n\];/)?.[1] || '';
  assert.doesNotMatch(tools, /Compléter ma boutique|Stockage et médias/);
});

test('seller drawer opens the public tariff page in the device browser', () => {
  assert.match(sellerSharedSource, /\['pricetag-outline', 'Tarifs', 'Tarifs'\]/);
  assert.match(sellerSharedSource, /import \{[^}]*Linking[^}]*\} from 'react-native'/);
  assert.match(sellerSharedSource, /if \(route === 'Tarifs'\) \{\s*Linking\.openURL\('https:\/\/myteko\.africa\/tarifs\.html'\)/);
});

test('shop creation follows the seven-step TEKO flow and keeps physical addresses optional', () => {
  assert.equal(SHOP_SETUP_STEPS.length, 7);
  assert.equal(SHOP_SETUP_STEPS[0].title, 'Votre boutique');
  assert.equal(SHOP_SETUP_STEPS[4].title, 'Vos zones');
  assert.equal(SHOP_SETUP_STEPS[5].title, 'Vos tarifs');
  assert.match(shopSource, /deliveryAreas/);
  assert.match(shopSource, /deliveryRates/);
  assert.match(shopSource, /locations: shop\?\.locations \|\| \[\]/);
  assert.doesNotMatch(shopSource, /requestForegroundPermissionsAsync/);
  assert.doesNotMatch(shopSource, /VOTRE BOUTIQUE TEKO|s\.titleRow|s\.livePreview|s\.stepTitle|s\.stepSubtitle/);
  assert.match(shopSource, /SHOP_SETUP_STEPS\.map/);
  assert.match(shopSource, /storeCategoryOptions\.map/);
});

test('seller and client back controls share the Statistics chevron without changing forward arrows', () => {
  assert.match(backButtonSource, /name="chevron-back"/);
  assert.match(backButtonSource, /inset = true/);
  assert.match(backButtonSource, /width: 32,\s*marginLeft: 14/);
  assert.match(appSource, /headerBackVisible: false/);
  assert.match(appSource, /headerTitleAlign: 'center'/);
  assert.match(appSource, /headerLeft: \(\{ canGoBack \}\)/);
  assert.match(appSource, /\['SellerTransactions', 'SellerAnalytics'\]\.includes\(route\.name\)/);
  assert.match(analyticsSource, /<BackButton onPress=/);
  assert.match(analyticsSource, /inset=\{false\}/);
  for (const source of [financeSource, productFormSource, profileScreenSource, referralWalletSource, authScreensSource]) {
    assert.match(source, /BackButton/);
    assert.doesNotMatch(source, /Ionicons name="arrow-back"/);
  }
  assert.match(homeSource, /categoriesAtEnd \? 'chevron-back' : 'chevron-forward'/);
  assert.match(shopSource, /stepIndex === SHOP_SETUP_STEPS\.length - 1 \? \(shop \? 'Enregistrer' : 'Créer ma boutique'\) : 'Continuer'/);
  assert.match(shopSource, /icon=\{stepIndex === 0 \? 'close-outline' : 'chevron-back'\}/);
});

test('back navigation returns to history or uses the screen-specific fallback', () => {
  const calls = [];
  const withHistory = {
    canGoBack: () => true,
    goBack: () => calls.push('back'),
    navigate: (...args) => calls.push(['navigate', ...args]),
  };
  const directEntry = {
    canGoBack: () => false,
    goBack: () => calls.push('unexpected back'),
    navigate: (...args) => calls.push(['navigate', ...args]),
  };

  assert.equal(goBackOrNavigate(withHistory, 'Vendeur'), 'back');
  assert.deepEqual(calls, ['back']);
  calls.length = 0;
  assert.equal(goBackOrNavigate(directEntry, 'SellerProducts', { source: 'direct' }), 'fallback');
  assert.deepEqual(calls, [['navigate', 'SellerProducts', { source: 'direct' }]]);
});

test('screen-specific back fallbacks preserve seller, customer and authentication destinations', () => {
  assert.match(analyticsSource, /goBackOrNavigate\(navigation, 'Vendeur'\)/);
  assert.match(financeSource, /goBackOrNavigate\(navigation, 'Vendeur'\)/);
  assert.match(productFormSource, /goBackOrNavigate\(navigation, 'SellerProducts'\)/);
  assert.match(profileScreenSource, /homeRoute = user\?\.role === 'Vendeur' \? 'Vendeur' : 'Client'/);
  assert.match(referralWalletSource, /goBackOrNavigate\(navigation, homeRoute\)/);
  assert.match(authScreensSource, /backFallback = 'Client'/);
  assert.match(authScreensSource, /backFallback="Login"/);
  assert.match(authScreensSource, /goBackOrNavigate\(navigation, 'Login'\)/);
  assert.match(authScreensSource, /setStep\(step \+ 1\)/);
  assert.match(homeSource, /onScroll=\{onScroll\}/);
});

test('seller orders can be searched by reference and products use configured delivery zones', () => {
  assert.match(financeSource, /Rechercher par référence/);
  assert.match(productFormSource, /Aperçu du brouillon/);
  assert.match(productFormSource, /Zones de livraison de ce produit/);
  assert.match(productFormSource, /Aucun frais supplémentaire par article/);
  assert.doesNotMatch(productFormSource, /Frais de livraison par article/);
  assert.doesNotMatch(checkoutSource, /Standard \(24-48 h\)|Express \(même jour\)/);
});

test('shop profiles support certification details, following, sharing and catalog search', () => {
  assert.match(shopProfileSource, /MaterialIcons name="verified"/);
  assert.match(shopProfileSource, /animationType="slide"/);
  assert.match(shopProfileSource, /toggleFollowShop\(x\.id\)/);
  assert.match(shopProfileSource, /Rechercher un produit/);
  assert.match(shopProfileSource, /getShopShareUrl\(x\.id\)/);
  assert.match(shopProfileSource, /recordShopShareEvent\(x\.id, 'link_generated'/);
  assert.match(appSource, /https:\/\/share\.myteko\.africa/);
  assert.match(cartSource, /followedShops/);
  assert.match(homeSource, /Produits de vos boutiques suivies/);
});

test('product details let buyers select thumbnails and swipe through the gallery', () => {
  assert.match(productDetailSource, /p\?\.gallery/);
  assert.match(productDetailSource, /p\?\.images/);
  assert.match(productDetailSource, /gallery\.length > 1/);
  assert.match(productDetailSource, /scrollToIndex\(\{ index, animated: true \}\)/);
  assert.match(productDetailSource, /onMomentumScrollEnd/);
});

test('application safe-area provider protects fixed bottom actions on phones', () => {
  assert.match(appSource, /<SafeAreaProvider initialMetrics=\{initialWindowMetrics\}>[\s\S]*?<CartProvider>[\s\S]*?<AppNavigation/);
  assert.match(appSource, /function AppNavigation\(\{ onboardingCompleted, onOnboardingCompleted \}\)[\s\S]*?<NavigationContainer/);
  assert.match(productDetailSource, /<SafeAreaView edges=\{\['bottom'\]\}/);
  assert.match(productDetailSource, /<View style=\{s\.bar\}>/);
  assert.match(checkoutSource, /const insets = useSafeAreaInsets\(\)/);
  assert.match(checkoutSource, /navigation\.navigate\('DeliveryAddresses', \{ returnToCheckout: true \}\)/);
  assert.doesNotMatch(checkoutSource, /locationModalVisible/);
});
