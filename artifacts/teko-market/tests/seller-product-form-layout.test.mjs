import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const formSource = readFileSync(new URL('../src/screens/SellerProductScreens.js', import.meta.url), 'utf8');
const appSource = readFileSync(new URL('../App.js', import.meta.url), 'utf8');

test('product form presents the photo and detail cards in the reference order, in French', () => {
  const photoSection = formSource.indexOf('icon="camera-outline"\n          title="Photos"');
  const detailsSection = formSource.indexOf('icon="document-text-outline" title="Détails"');
  assert.ok(photoSection >= 0);
  assert.ok(detailsSection > photoSection);
  assert.match(formSource, /photos · \$\{MIN_IMAGES\} minimum/);
  assert.match(formSource, /required="Obligatoire"/);
  assert.match(formSource, /Ajouter une photo/);
  assert.match(formSource, /Que vendez-vous \?/);
  assert.match(formSource, /Commencez par votre meilleure photo/);
  assert.match(formSource, /borderStyle: 'dashed'/);
  assert.doesNotMatch(formSource, /Create Listing|Add Photo|What are you selling\?|Required/);
});

test('restyled form keeps existing product save, photo, digital, discount and draft preview behavior', () => {
  assert.match(formSource, /ImagePicker\.launchImageLibraryAsync/);
  assert.match(formSource, /allowsEditing: true,[\s\S]*?aspect: \[1, 1\]/);
  assert.match(formSource, /testID="product-add-cropped-photo"/);
  assert.match(formSource, /imageDimensions,/);
  assert.match(formSource, /resizeMode="contain" accessibilityLabel=\{`Photo \$\{index \+ 1\} du produit`\}/);
  assert.match(formSource, /DocumentPicker\.getDocumentAsync/);
  assert.match(formSource, /updateProduct\(existing\.id, next\)/);
  assert.match(formSource, /addProduct\(next, \{ suppressFeedback: publishAfterSave \}\)/);
  assert.match(formSource, /status: 'draft'/);
  assert.match(formSource, /calculateProductPrice/);
  assert.match(formSource, /setPreviewOpen\(true\)/);
  assert.match(formSource, /<Pressable\s+onPress=\{\(\) => \(existing \? save\(\) : openSaveChoices\(\)\)\}/);
  assert.match(appSource, /name="SellerProductForm"[\s\S]*?options=\{\{ headerShown: false \}\}/);
  assert.match(formSource, /showSellerAccountMenu=\{Boolean\(existing\)\}/);
});

test('new product save opens a top-down choice between draft and publication', () => {
  assert.match(formSource, /const canPublishOnCreate = Boolean\([\s\S]*?hasVerifiedKyc[\s\S]*?sv\.shop\?\.status === 'published'[\s\S]*?sv\.shop\.visibility !== 'private'/);
  assert.match(formSource, /testID="product-save-options"/);
  assert.match(formSource, /onShow=\{\(\) => Animated\.spring\(saveChoiceTranslateY,[\s\S]*?toValue: 0/);
  assert.match(formSource, /testID="product-save-draft"/);
  assert.match(formSource, /Enregistrer en brouillon/);
  assert.match(formSource, /testID="product-save-publish"/);
  assert.match(formSource, /Publier le produit/);
  assert.match(formSource, /publishBlockMessage/);
  assert.doesNotMatch(formSource, /testID="product-publish-button"/);
  assert.match(formSource, /void save\(false\)/);
  assert.match(formSource, /void save\(true\)/);
  assert.match(formSource, /publishProduct\(saved\.id, saved\)/);
  assert.match(formSource, /icon="eye-outline" title="Aperçu du brouillon"/);
});
