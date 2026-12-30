import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const source = (path) => readFile(new URL(path, import.meta.url), 'utf8');

test('role screen uses supplied artwork and sends buyer and seller selections to registration', async () => {
  const screen = await source('../src/screens/RoleScreen.js');
  assert.match(screen, /assets\/optimized\/role-collage\.webp/);
  assert.match(screen, /20261210_225344_1796944071416\.png/);
  assert.match(screen, /Je souhaite acheter/);
  assert.match(screen, /Je suis un vendeur/);
  assert.match(screen, /En continuant, vous acceptez nos conditions d’utilisation et notre politique de confidentialité\./);
  assert.match(screen, /navigation\.navigate\('Register', \{[\s\S]*role,[\s\S]*roleSelected: true,[\s\S]*returnTo: route\?\.params\?\.returnTo,[\s\S]*returnParams: route\?\.params\?\.returnParams/);
  assert.match(screen, /testID=\{`signup-role-\$\{role\.toLowerCase\(\)\}`\}/);
  assert.match(screen, /accessibilityRole="button"/);
});

test('profile and login signup entry points open the role choice first', async () => {
  const [profile, auth] = await Promise.all([
    source('../src/screens/InfoScreens.js'),
    source('../src/screens/AuthScreens.js'),
  ]);
  assert.match(profile, /id: 'signup', icon: 'person-add-outline', label: 'Créer un compte', onPress: go\('Role'\)/);
  assert.match(auth, /onPress=\{\(\) => navigation\.navigate\('Role', \{\s*returnTo: route\?\.params\?\.returnTo,\s*returnParams: route\?\.params\?\.returnParams/);
});

test('registration starts with information form and takes the selected role through Google and account creation', async () => {
  const auth = await source('../src/screens/AuthScreens.js');
  const cart = await source('../src/cart.js');
  const informationStep = auth.match(/\{step === 0 && \(\s*<>([\s\S]*?)<\/>\s*\)\}/)?.[1] || '';
  const passwordStep = auth.match(/\{step === 1 && \(\s*<>([\s\S]*?)<\/>\s*\)\}/)?.[1] || '';
  assert.match(auth, /const selectedRole = route\?\.params\?\.role/);
  assert.match(auth, /route\?\.params\?\.roleSelected === true/);
  assert.match(auth, /navigation\.replace\('Role', params\)/);
  assert.match(auth, /if \(!hasChosenRole\) return null/);
  assert.match(auth, /if \(step === 0 && !name\.trim\(\)\)/);
  assert.match(auth, /if \(step === 0 && !isValidEmail\(email\)\)/);
  assert.doesNotMatch(auth, /Qui êtes-vous \?|const roles = \[/);
  assert.doesNotMatch(informationStep, /Code de parrainage/);
  assert.match(passwordStep, /Code de parrainage \(facultatif\)/);
  assert.match(auth, /<GoogleButton navigation=\{navigation\} role=\{role\} returnTo=\{route\?\.params\?\.returnTo\} returnParams=\{route\?\.params\?\.returnParams\} \/>/);
  assert.match(cart, /role: account\.role === 'Vendeur' \? 'Vendeur' : 'Client'/);
  assert.match(cart, /tekoApi\('\/v1\/auth\/register'/);
  assert.match(cart, /setApiSessionToken\(response\.token\)/);
  assert.match(auth, /GoogleComplete/);
});

test('registration omits the device notice while keeping account legal access intact', async () => {
  const [auth, app, info] = await Promise.all([
    source('../src/screens/AuthScreens.js'),
    source('../App.js'),
    source('../src/screens/InfoScreens.js'),
  ]);
  assert.doesNotMatch(auth, /Pour protéger votre compte, TEKO enregistre/);
  assert.doesNotMatch(auth, /securityPolicyLink|navigate\('LegalInfo'/);
  assert.match(app, /name="LegalInfo" component=\{LegalInfoScreen\}/);
  assert.match(info, /export function LegalInfoScreen/);
  assert.match(info, /title="Conditions d’utilisation"/);
  assert.match(info, /title="Politique de remboursement"/);
  assert.match(info, /title="À propos de TEKO"/);
});
