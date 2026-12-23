import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const cartSource = readFileSync(new URL('../src/cart.js', import.meta.url), 'utf8');
const infoScreensSource = readFileSync(new URL('../src/screens/InfoScreens.js', import.meta.url), 'utf8');
const uiSource = readFileSync(new URL('../src/ui.js', import.meta.url), 'utf8');
const modalSource = readFileSync(new URL('../src/ActionFeedbackModal.js', import.meta.url), 'utf8');
const toastSource = readFileSync(new URL('../src/ActionFeedbackToast.js', import.meta.url), 'utf8');
const busSource = readFileSync(new URL('../src/actionFeedback.js', import.meta.url), 'utf8');
const profileSource = readFileSync(new URL('../src/screens/SellerProfileScreen.js', import.meta.url), 'utf8');
const sellerManagementSource = readFileSync(new URL('../src/screens/SellerManagementScreens.js', import.meta.url), 'utf8');
const sellerFinanceSource = readFileSync(new URL('../src/screens/SellerFinanceScreens.js', import.meta.url), 'utf8');

test('success, error, warning, and info feedback use dismissible status toasts', () => {
  assert.match(cartSource, /<ActionFeedbackModal/);
  assert.match(cartSource, /<ActionFeedbackToast toast=\{actionToast\} onDismiss=\{dismissActionToast\}/);
  assert.match(cartSource, /if \(dialog\.kind === 'confirm'\)/);
  assert.doesNotMatch(cartSource, /if \(tone === 'error'\)/);
  assert.match(cartSource, /isRepeatedActionResult\(dialog\)/);
  assert.match(cartSource, /showActionFeedback\('Quantité mise à jour'/);
  assert.match(cartSource, /showActionFeedback\(adding \? 'Ajouté aux favoris'/);
  assert.match(modalSource, /dialog\.icon/);
  assert.match(toastSource, /pointerEvents="box-none"/);
  assert.match(toastSource, /ActionFeedbackToast\(\{ toast, onDismiss, style \}\)/);
  assert.match(toastSource, /\[s\.position, style\]/);
  assert.match(toastSource, /position: \{ position: 'absolute', top: 88/);
  assert.match(toastSource, /accessibilityLabel="Fermer la notification"/);
  assert.match(toastSource, /success: \{ label: 'Succès'/);
  assert.match(toastSource, /error: \{ label: 'Erreur'/);
  assert.match(toastSource, /warning: \{ label: 'Avertissement'/);
  assert.match(toastSource, /info: \{ label: 'Info'/);
  assert.match(toastSource, /progressBar/);
  assert.match(busSource, /ACTION_TOAST_DURATION_MS = 5000/);
  assert.doesNotMatch(toastSource, /<Text style=\{s\.message\} numberOfLines=/);
  assert.match(toastSource, /message: \{ flex: 1, minWidth: 0, flexShrink: 1/);
  const addBlock = cartSource.match(/const add = async \(p, \{ incrementExisting = true, variant = null \} = \{\}\) => \{[\s\S]*?\n  \};/);
  assert.ok(addBlock, 'cart add action should remain available');
  assert.match(addBlock[0], /showActionFeedback\('Ajouté au panier', \[p\.name, variant\?\.label\]\.filter\(Boolean\)\.join\(' · '\), 'cart-outline'\)/);
  assert.match(addBlock[0], /Choisissez une variante/);
});

test('client profile asks for confirmation before logging out', () => {
  const profileScreen = infoScreensSource.match(/export function ProfileScreen\([\s\S]*?(?=\nexport function ProfileEditScreen)/)?.[0] || '';
  assert.ok(profileScreen);
  assert.match(profileScreen, /confirmAction\(\{/);
  assert.match(profileScreen, /confirmLabel: 'Déconnexion'/);
  assert.match(profileScreen, /cancelLabel: 'Annuler'/);
  assert.match(profileScreen, /onPress=\{signOut\}/);
  assert.match(profileScreen, /void logout\(\)/);
});

test('destructive confirmations also use the shared in-app modal', () => {
  assert.match(uiSource, /openActionFeedback\(\{/);
  assert.doesNotMatch(uiSource, /Alert\.alert|window\.confirm/);
  assert.match(modalSource, /dialog\.confirmLabel \|\| 'Confirmer'/);
  assert.match(modalSource, /dialog\.cancelLabel \|\| 'Annuler'/);
  assert.match(busSource, /registerActionFeedbackHandler/);
});

test('copy and share actions ignore repeated taps and cancelled browser shares do not retry', () => {
  assert.match(profileSource, /shareInProgress\.current/);
  assert.match(profileSource, /error\?\.name !== 'AbortError'/);
  assert.match(sellerManagementSource, /shareInProgress\.current/);
  assert.match(sellerFinanceSource, /shareInProgress\.current/);
  assert.doesNotMatch(sellerFinanceSource, /shareFeedback/);
});

test('identical action results are deduplicated briefly', async () => {
  const { isRepeatedActionResult } = await import('../src/actionFeedback.js');
  const dialog = { title: 'Lien copié', message: 'Le lien est prêt.', icon: 'copy-outline', tone: 'success' };
  assert.equal(isRepeatedActionResult(dialog, 1000), false);
  assert.equal(isRepeatedActionResult(dialog, 1200), true);
  assert.equal(isRepeatedActionResult(dialog, 3000), false);
});
