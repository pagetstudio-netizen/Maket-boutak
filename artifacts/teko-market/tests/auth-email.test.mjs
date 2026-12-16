import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import test from 'node:test';
import { getLoginErrorMessage } from '../src/authErrorMessages.mjs';

const auth = readFileSync(new URL('../src/screens/AuthScreens.js', import.meta.url), 'utf8');
const cart = readFileSync(new URL('../src/cart.js', import.meta.url), 'utf8');
const loginErrors = readFileSync(new URL('../src/authErrorMessages.mjs', import.meta.url), 'utf8');
const googleButton = new URL('../assets/google-sign-in-button.png', import.meta.url);
const googleGIcon = new URL('../assets/google-g-icon.png', import.meta.url);

test('login restores the black-and-white screen and top return button', () => {
  assert.match(auth, /<Text style=\{\[s\.loginTitle,[\s\S]*?\]\}>\s*Connexion\s*<\/Text>/);
  assert.match(auth, /require\('\.\.\/\.\.\/assets\/teko-auth-logo\.png'\)/);
  assert.equal((auth.match(/Buy Easy, Sell Freely/g) || []).length, 2);
  assert.doesNotMatch(auth, /La marketplace du Togo/);
  assert.match(auth, /<BackButton[\s\S]*?inset=\{false\}/);
  assert.match(auth, /goBackOrNavigate\(navigation, 'Client'\)/);
  assert.match(auth, /placeholder="Adresse e-mail"/);
  assert.match(auth, /placeholder="Mot de passe"/);
  assert.match(auth, /Mot de passe oublié \?/);
  assert.match(auth, /Pas de compte \? <Text style=\{s\.loginSignupLink\}>S’inscrire<\/Text>/);
  assert.match(auth, /<GoogleButton\s+navigation=\{navigation\}\s+style=\{\[/);
  assert.match(auth, /loginScreen: \{[^}]*backgroundColor: authBlack/);
  assert.match(auth, /loginHeader: \{[^}]*backgroundColor: authBlack/);
  assert.match(auth, /loginSheet: \{[^}]*backgroundColor: colors\.white/);
  assert.match(auth, /<View style=\{s\.loginHeader\} \/>/);
  assert.doesNotMatch(auth, /borderBottomLeftRadius: 36 \* scale, borderBottomRightRadius: 36 \* scale/);
  assert.match(auth, /borderTopLeftRadius: 36 \* scale, borderTopRightRadius: 36 \* scale/);
  assert.match(auth, /backgroundColor: '#18252B'/);
});

test('email is the credential for login, registration, and password reset', () => {
  assert.match(cart, /const login = async \(email, pass\)/);
  assert.match(cart, /tekoApi\('\/v1\/auth\/login'/);
  assert.match(cart, /setApiSessionToken\(response\.token\)/);
  assert.match(cart, /apiLoginSucceeded = true/);
  assert.match(cart, /getLoginErrorMessage\(error, \{ apiLoginSucceeded \}\)/);
  assert.match(cart, /const email = String\(account\.email \|\| ''\)\.trim\(\)\.toLowerCase\(\)/);
  assert.match(cart, /tekoApi\('\/v1\/auth\/register'/);
  assert.match(cart, /const resetPass = \(email, pass\)/);
  assert.match(auth, /keyboardType="email-address"/);
  assert.match(auth, /placeholder="Adresse e-mail"/);
});

test('login errors distinguish API outages, rate limits, rejected requests, and profile loading', () => {
  assert.match(loginErrors, /error\?\.code === 'API_TIMEOUT'/);
  assert.match(loginErrors, /error\?\.status === 429/);
  assert.match(loginErrors, /status >= 500/);
  assert.match(loginErrors, /status >= 400/);
  assert.match(loginErrors, /apiLoginSucceeded/);
  assert.equal(getLoginErrorMessage({ code: 'API_TIMEOUT' }), 'Le serveur de connexion ne répond pas assez vite. Réessayez.');
  assert.match(getLoginErrorMessage({ status: 503 }), /HTTP 503/);
  assert.match(getLoginErrorMessage({ status: 401 }), /HTTP 401/);
  assert.match(getLoginErrorMessage({ status: 429 }), /Trop de tentatives/);
  assert.match(getLoginErrorMessage({ status: 401 }, { apiLoginSucceeded: true }), /chargement du compte a échoué \(HTTP 401\)/);
});

test('login and registration show errors through toast feedback, not inline text', () => {
  const login = auth.match(/export function LoginScreen\([\s\S]*?(?=\nconst stepT)/)?.[0] || '';
  const register = auth.match(/export function RegisterScreen\([\s\S]*?(?=\nexport function ForgotScreen)/)?.[0] || '';
  assert.ok(login);
  assert.ok(register);
  assert.doesNotMatch(login, /setErr|loginError|{!!err/);
  assert.doesNotMatch(register, /setErr|s\.error|{!!err/);
  assert.match(login, /showActionFeedback\(/);
  assert.match(register, /showActionFeedback\(/);
});

test('the supplied Google sign-in button crop is a usable image asset', () => {
  const header = readFileSync(googleButton).subarray(0, 8);
  assert.deepEqual([...header], [137, 80, 78, 71, 13, 10, 26, 10]);
  assert.ok(statSync(googleButton).size > 1000);
});

test('authentication buttons use the multicolor Google G asset, not a monochrome icon', () => {
  const button = auth.match(/function GoogleButton[\s\S]*?\nconst g = StyleSheet\.create/)?.[0] || '';
  const png = readFileSync(googleGIcon);
  assert.match(button, /require\('\.\.\/\.\.\/assets\/google-g-icon\.png'\)/);
  assert.doesNotMatch(button, /<Ionicons name="logo-google"/);
  assert.equal(png.readUInt32BE(16), 96);
  assert.equal(png.readUInt32BE(20), 96);
});
