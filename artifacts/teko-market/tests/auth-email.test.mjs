import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import test from 'node:test';
import { getLoginErrorMessage } from '../src/authErrorMessages.mjs';
import { ACCOUNT_EMAIL_MESSAGE, isAllowedAccountEmail } from '../src/emailPolicy.mjs';
import { getGoogleAuthErrorMessage } from '../src/googleAuthErrors.mjs';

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
  assert.match(auth, /<GoogleButton\s+navigation=\{navigation\}\s+returnTo=\{route\?\.params\?\.returnTo\}\s+style=\{\[/);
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
  assert.match(cart, /getLoginErrorMessage\(error\)/);
  assert.match(cart, /const email = String\(account\.email \|\| ''\)\.trim\(\)\.toLowerCase\(\)/);
  assert.match(cart, /tekoApi\('\/v1\/auth\/register'/);
  assert.match(cart, /const resetPass = \(email, pass\)/);
  assert.match(auth, /keyboardType="email-address"/);
  assert.match(auth, /placeholder="Adresse e-mail"/);
});

test('only Gmail and iCloud account addresses are accepted by the client', () => {
  for (const email of [
    'teko.user@gmail.com',
    'TEKO.USER@googlemail.com',
    'teko.user@icloud.com',
    'teko.user@me.com',
    'teko.user@mac.com',
  ]) {
    assert.equal(isAllowedAccountEmail(email), true, email);
  }
  for (const email of [
    'teko.user@outlook.com',
    'teko.user@gmail.com.example.org',
    'not-an-email',
    'teko user@gmail.com',
  ]) {
    assert.equal(isAllowedAccountEmail(email), false, email);
  }
  assert.equal(ACCOUNT_EMAIL_MESSAGE, 'Veuillez utiliser un e-mail valide.');
});

test('login explains known credential errors without revealing codes or server failures', () => {
  assert.equal(getLoginErrorMessage({ code: 'INVALID_CREDENTIALS', status: 401 }), 'Adresse e-mail ou mot de passe incorrect.');
  assert.equal(getLoginErrorMessage({ code: 'INVALID_EMAIL', status: 400 }), ACCOUNT_EMAIL_MESSAGE);
  assert.equal(getLoginErrorMessage({ code: 'UNSUPPORTED_EMAIL_DOMAIN', status: 400 }), ACCOUNT_EMAIL_MESSAGE);
  assert.equal(getGoogleAuthErrorMessage({ code: 'UNSUPPORTED_EMAIL_DOMAIN' }), ACCOUNT_EMAIL_MESSAGE);
  assert.equal(getLoginErrorMessage({ code: 'API_TIMEOUT', status: 408 }), 'Le service de connexion est temporairement indisponible. Réessayez plus tard.');
  assert.equal(getLoginErrorMessage({ code: 'DATABASE_FAILURE', status: 500, message: 'relation missing' }), 'Le service de connexion est temporairement indisponible. Réessayez plus tard.');
  assert.equal(getLoginErrorMessage({ code: 'LOGIN_DISABLED', message: 'LOGIN_DISABLED SQLSTATE 503' }), 'Le service de connexion est temporairement indisponible. Réessayez plus tard.');
  assert.equal(getLoginErrorMessage({ code: 'RATE_LIMITED', status: 429, retryAfterSeconds: 17 }), 'Trop de requêtes, veuillez réessayer dans 17 secondes.');
  assert.equal(getLoginErrorMessage({ status: 429 }), 'Trop de requêtes, veuillez réessayer dans quelques instants.');
  assert.doesNotMatch(loginErrors, /HTTP \$\{|error\.status|error\?\.message/);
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
