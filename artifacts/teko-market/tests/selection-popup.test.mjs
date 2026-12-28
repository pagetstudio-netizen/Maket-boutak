import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const source = (path) => readFileSync(new URL(`../src/${path}`, import.meta.url), 'utf8');
const ui = source('ui.js');

test('shared selection control opens a searchable bottom popup with radio and checkbox rows', () => {
  assert.match(ui, /export function SelectField/);
  assert.match(ui, /animationType="slide"/);
  assert.match(ui, /multiple \? 'checkbox' : 'radio-button-on'/);
  assert.match(ui, /\{multiple &&/);
  assert.match(ui, /onChange\?\.\(draft\)/);
  assert.match(ui, /Rechercher dans la liste/);
});

test('checkout uses provider radio rows and shop/product forms use the shared selection popup', () => {
  const checkout = source('screens/CheckoutScreen.js');
  const shop = source('screens/SellerShopScreen.js');
  const product = source('screens/SellerProductScreens.js');
  const profile = source('screens/InfoScreens.js');
  assert.match(checkout, /accessibilityRole="radio"/);
  assert.match(checkout, /paymentOptions\.map\(\(option\)/);
  assert.match(shop, /SHOP_THEMES/);
  assert.match(shop, /toggleCategory/);
  assert.match(shop, /label="Nom de la boutique \*"/);
  assert.match(profile, /return <PersonalInfoScreen navigation=\{navigation\} fallbackRoute="Client" \/>;/);
  assert.match(product, /label="Type de produit"/);
  assert.match(product, /label="Catégorie"/);
  assert.match(product, /label="Couleurs disponibles"/);
});

test('catalog and shop filters use selection controls while help topics remain horizontally scrollable', () => {
  const catalog = source('screens/CategoryScreen.js');
  const support = source('screens/SupportScreen.js');
  const orders = source('screens/OrdersScreen.js');
  const shopProfile = source('screens/SellerProfileScreen.js');
  const transactions = source('screens/SellerFinanceScreens.js');
  assert.match(catalog, /label="Catégorie"/);
  assert.match(catalog, /label="Trier par"/);
  assert.doesNotMatch(catalog, /const Chip =/);
  assert.match(support, /horizontal/);
  assert.match(support, /topics\.map/);
  assert.doesNotMatch(support, /<SelectField/);
  assert.match(orders, /label="Filtrer les commandes"/);
  assert.match(shopProfile, /label="Catégorie"/);
  assert.match(transactions, /paymentFilters\.map/);
  assert.match(transactions, /statusFilterSelected/);
});
