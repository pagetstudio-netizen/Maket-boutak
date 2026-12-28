import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import {
  DIGITAL_FILE_EXTENSIONS,
  DIGITAL_PRODUCT_FORMATS,
  DIGITAL_STORE_CATEGORY,
  MAX_DIGITAL_FILE_BYTES,
  formatFileSize,
  validateDigitalFile,
} from '../src/digitalProducts.mjs';

test('digital shop category and formats cover ebooks, PDFs, courses, and common files', () => {
  assert.equal(DIGITAL_STORE_CATEGORY, 'Produits digitaux');
  assert.deepEqual(DIGITAL_PRODUCT_FORMATS.map((item) => item.value), ['ebook', 'pdf', 'course', 'other']);
  assert.ok(DIGITAL_FILE_EXTENSIONS.includes('pdf'));
  assert.ok(DIGITAL_FILE_EXTENSIONS.includes('epub'));
  assert.ok(DIGITAL_FILE_EXTENSIONS.includes('mp4'));
});

test('digital file import validates formats and a 100 MB maximum', () => {
  assert.equal(validateDigitalFile({ name: 'guide.pdf', size: 2000 }), null);
  assert.match(validateDigitalFile({ name: 'installer.exe', size: 2000 }), /Formats acceptés/);
  assert.match(validateDigitalFile({ name: 'lesson.mp4', size: MAX_DIGITAL_FILE_BYTES + 1 }), /100 Mo/);
  assert.equal(formatFileSize(2 * 1024 * 1024), '2,0 Mo');
});

test('shop categories support digital products and enforce the three-category limit', async () => {
  const shop = await readFile(new URL('../src/screens/SellerShopScreen.js', import.meta.url), 'utf8');
  assert.match(shop, /selectedCategories/);
  assert.match(shop, /toggleCategory/);
  assert.match(shop, /au maximum trois catégories/);
  assert.match(shop, /categories: selectedCategories/);
  assert.match(shop, /digitalSalesEnabled: selectedCategories\.includes\(DIGITAL_STORE_CATEGORY\)/);
});

test('digital product type needs a digital-enabled shop and an imported file', async () => {
  const form = await readFile(new URL('../src/screens/SellerProductScreens.js', import.meta.url), 'utf8');
  assert.match(form, /shopAllowsDigital/);
  assert.match(form, /DocumentPicker\.getDocumentAsync/);
  assert.match(form, /productType === 'digital' && !digitalFile/);
  assert.match(form, /digitalFile: productType === 'digital'/);
  assert.match(form, /digitalAsset: productType === 'digital'/);
});

test('local file URIs stay outside customer-facing product/order data and downloads stay locked', async () => {
  const [cart, checkout, checkoutResult, product, demo, icons] = await Promise.all([
    readFile(new URL('../src/cart.js', import.meta.url), 'utf8'),
    readFile(new URL('../src/screens/CheckoutScreen.js', import.meta.url), 'utf8'),
    readFile(new URL('../src/screens/CheckoutResultScreen.js', import.meta.url), 'utf8'),
    readFile(new URL('../src/screens/ProductScreen.js', import.meta.url), 'utf8'),
    readFile(new URL('../src/demo.js', import.meta.url), 'utf8'),
    readFile(new URL('../src/icons.js', import.meta.url), 'utf8'),
  ]);
  assert.match(cart, /const \{ digitalAsset, \.\.\.productData \} = product/);
  assert.match(cart, /const \{ digitalAsset, \.\.\.productPatch \} = patch/);
  assert.match(checkout, /p\.productType !== 'digital'/);
  assert.match(checkoutResult, /Le fichier numérique reste indisponible/);
  assert.match(product, /Le téléchargement sera disponible après validation réelle du paiement/);
  assert.match(demo, /name: 'Produits digitaux'/);
  assert.match(icons, /'Produits digitaux': require\('\.\.\/assets\/icons\/produits-digitaux\.png'\)/);
});
