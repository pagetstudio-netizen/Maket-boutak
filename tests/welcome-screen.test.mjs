import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { getAuthStartRoute } from '../src/authStartRoute.mjs';

test('unauthenticated users start on welcome and signed-in users start at their role home', () => {
  assert.equal(getAuthStartRoute(null), 'Welcome');
  assert.equal(getAuthStartRoute({ role: 'Client' }), 'Client');
  assert.equal(getAuthStartRoute({ role: 'Vendeur' }), 'Vendeur');
  assert.equal(getAuthStartRoute({ role: 'Livreur' }), 'Livreur');
  assert.equal(getAuthStartRoute({ role: 'unknown' }), 'Client');
});

test('welcome screen preserves the reference copy, colors, curves, and dashboard action', async () => {
  const [screen, app] = await Promise.all([
    readFile(new URL('../src/screens/WelcomeScreen.js', import.meta.url), 'utf8'),
    readFile(new URL('../App.js', import.meta.url), 'utf8'),
  ]);
  assert.match(screen, /Bienvenue/);
  assert.match(screen, /Sur <Text style=\{styles\.brand\}>TEKO MARKET/);
  assert.match(screen, /Découvre des produits près de chez toi,/);
  assert.match(screen, /commande en quelques gestes ou crée ta/);
  assert.match(screen, /boutique en ligne\./);
  assert.match(screen, />allons-y<\/Text>/);
  assert.match(screen, /navigation\.replace\('Vendeur'\)/);
  assert.match(screen, /#02CA39/);
  assert.match(screen, /#FF5202/);
  assert.match(screen, /#D25D56/);
  assert.match(screen, /welcome-shopper\.png/);
  assert.match(screen, /top: '16\.5%', left: '4%', width: '62%'/);
  assert.match(screen, /right: '2\.7%',\s*bottom: '16%',\s*width: '38%'/);
  assert.match(screen, /Math\.max\(height \* 0\.79, width \* 1\.54 \+ 8\)/);
  assert.match(screen, /width: '61%', height: '61%'/);
  assert.match(screen, /resizeMode="stretch"/);
  assert.match(app, /initialRouteName=\{initialRouteName\}/);
  assert.match(app, /name="Welcome" component=\{WelcomeScreen\}/);
});
