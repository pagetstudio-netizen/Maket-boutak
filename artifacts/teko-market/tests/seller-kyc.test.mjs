import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { canPublishSellerProduct, canPublishSellerShop } from '../src/sellerKyc.mjs';

test('opening KYC loads the latest submission before deciding whether to show the form', async () => {
  const [screens, cart] = await Promise.all([
    readFile(new URL('../src/screens/SellerScreens.js', import.meta.url), 'utf8'),
    readFile(new URL('../src/cart.js', import.meta.url), 'utf8'),
  ]);
  assert.match(screens, /const \[statusLoading, setStatusLoading\] = useState\(true\)/);
  assert.match(screens, /useEffect\(\(\) => \{\s*if \(!user\?\.id\) \{\s*setStatusLoading\(false\);\s*return;\s*\}\s*void refreshSubmission\(\);\s*\}, \[user\?\.id\]\)/);
  assert.match(screens, /\{!verified && !pending && !statusLoading && !statusError && \(/);
  assert.match(cart, /const getSellerKyc = async \(\) => \{[\s\S]*?return submission;/);
  assert.match(screens, /Actualiser le statut de mon dossier/);
  assert.match(screens, /Impossible de vérifier votre dossier pour le moment/);
  assert.match(screens, /KYC_STORAGE_NOT_PRIVATE: 'La vérification sécurisée est momentanément indisponible/);
  assert.doesNotMatch(screens, /Le stockage des justificatifs doit être placé hors du dossier public/);
});

test('a seller shop stays private until the account has an actual KYC approval', () => {
  const shop = { id: 'shop-1', status: 'draft' };
  assert.equal(canPublishSellerShop(shop, false), false);
  assert.equal(canPublishSellerShop(null, true), false);
  assert.equal(canPublishSellerShop(shop, true), true);
});

test('a product can be public only inside an approved and public shop', () => {
  const shop = { id: 'shop-1', status: 'published' };
  const product = { id: 'product-1', shopId: 'shop-1' };
  assert.equal(canPublishSellerProduct(shop, product, false), false);
  assert.equal(canPublishSellerProduct({ ...shop, status: 'draft' }, product, true), false);
  assert.equal(canPublishSellerProduct({ ...shop, visibility: 'private' }, product, true), false);
  assert.equal(canPublishSellerProduct(shop, { ...product, shopId: 'shop-2' }, true), false);
  assert.equal(canPublishSellerProduct(shop, product, true), true);
});

test('new seller registration opens the KYC submission page with a draft escape route', async () => {
  const [auth, screens] = await Promise.all([
    readFile(new URL('../src/screens/AuthScreens.js', import.meta.url), 'utf8'),
    readFile(new URL('../src/screens/SellerScreens.js', import.meta.url), 'utf8'),
  ]);
  const app = await readFile(new URL('../App.js', import.meta.url), 'utf8');
  assert.match(auth, /routes: \[\{ name: 'SellerKyc', params: \{ entry: 'signup' \} \}\]/);
  assert.match(app, /name="SellerKyc" component=\{SellerKyc\} options=\{NH\}/);
  assert.match(screens, /assets\/optimized\/kyc-verification-mascot\.webp/);
  assert.match(screens, /Préparer mes brouillons/);
  assert.match(screens, /Numéro de la pièce/);
  assert.match(screens, /Numéro de téléphone/);
  assert.match(screens, /Adresse complète/);
  assert.match(screens, /selfieWithDocument/);
  assert.doesNotMatch(screens, /Vos justificatifs restent privés|Ils sont transmis à l’API/);
  assert.match(screens, /Le traitement de votre dossier prend au maximum 24 heures/);
  assert.match(screens, /Votre boutique pourra être publiée après son approbation/);
  assert.doesNotMatch(screens, /La boutique ne sera pas publiée automatiquement|Seul un administrateur TEKO peut approuver le dossier/);
});

test('shop and product visibility both enforce the KYC gate', async () => {
  const [cart, dashboard, products, shopForm] = await Promise.all([
    readFile(new URL('../src/cart.js', import.meta.url), 'utf8'),
    readFile(new URL('../src/screens/SellerScreen.js', import.meta.url), 'utf8'),
    readFile(new URL('../src/screens/SellerProductScreens.js', import.meta.url), 'utf8'),
    readFile(new URL('../src/screens/SellerShopScreen.js', import.meta.url), 'utf8'),
  ]);
  assert.match(cart, /patch\?\.visibility === 'public' && \(!hasVerifiedKyc \|\| sv\.shop\.status !== 'published'\)/);
  assert.match(cart, /if \(patch\?\.status === 'published' && !canPublishSellerShop/);
  assert.match(cart, /canPublishSellerProduct\(sv\.shop, product, hasVerifiedKyc\)/);
  assert.doesNotMatch(dashboard, /Vérifier mon identité/);
  assert.doesNotMatch(dashboard, /onPress=\{toggleShopVisibility\}/);
  assert.match(products, /else if \(!hasVerifiedKyc\) navigation\.navigate\('SellerKyc'\)/);
  assert.match(products, /else publishProduct\(product\.id\)/);
  assert.match(shopForm, /creatingShop && !hasVerifiedKyc/);
  assert.match(shopForm, /Votre vérification KYC doit être approuvée, puis la boutique validée par TEKO/);
  assert.match(cart, /setActionDialog\(\{ kind: 'notice'/);
});
