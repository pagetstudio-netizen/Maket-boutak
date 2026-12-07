import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import test from 'node:test';

const auth = readFileSync(new URL('../src/screens/AuthScreens.js', import.meta.url), 'utf8');
const cart = readFileSync(new URL('../src/cart.js', import.meta.url), 'utf8');
const googleButton = new URL('../assets/google-sign-in-button.png', import.meta.url);

test('login screen matches the email-first reference copy and layout', () => {
  assert.match(auth, /<Text style=\{s\.loginTitle\}>Se connecter<\/Text>/);
  assert.match(auth, /<Text style=\{s\.loginEmailLabel\}>Address email<\/Text>/);
  assert.match(auth, /placeholder="Saisissez votre mail"/);
  assert.match(auth, /placeholder="Saisissez votre mot de passe"/);
  assert.match(auth, /Vous n&apos;avez pas de compte \? <Text style=\{s\.loginSignupLink\}>Inscrivez-vous ici<\/Text>/);
  assert.match(auth, /<Text style=\{s\.loginDividerText\}>ou<\/Text>/);
  assert.match(auth, /imageMode style=\{s\.loginGoogleButton\}/);
});

test('email is the credential for login, registration, and password reset', () => {
  assert.match(cart, /const login = \(email, pass\)/);
  assert.match(cart, /x\.email \|\| ''\)\.trim\(\)\.toLowerCase\(\) === normalizedEmail/);
  assert.match(cart, /const email = String\(account\.email \|\| ''\)\.trim\(\)\.toLowerCase\(\)/);
  assert.match(cart, /const resetPass = \(email, pass\)/);
  assert.match(auth, /keyboardType="email-address"/);
  assert.match(auth, /placeholder="Adresse e-mail"/);
});

test('the supplied Google sign-in button crop is a usable image asset', () => {
  const header = readFileSync(googleButton).subarray(0, 8);
  assert.deepEqual([...header], [137, 80, 78, 71, 13, 10, 26, 10]);
  assert.ok(statSync(googleButton).size > 1000);
});
