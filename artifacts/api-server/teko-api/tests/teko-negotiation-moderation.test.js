'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const {
  BLOCKED_CONTACT_MESSAGE,
  computeWarningLevel,
  inspectNegotiationContent,
} = require('../teko-negotiation-moderation');

test('blocks phone numbers including obfuscated and spelled-out formats', () => {
  const cases = [
    'Appelle moi au 90 12 34 56',
    'Mon num +228 90-12-34-56',
    '9.0.1.2.3.4.5.6',
    '00228 91 22 33 44',
    'neuf zéro un deux trois quatre cinq six',
  ];
  for (const text of cases) {
    const res = inspectNegotiationContent(text);
    assert.equal(res.blocked, true, `Expected blocked for: ${text}`);
    assert.ok(res.detectedTypes.includes('phone_number'), `Expected phone_number for: ${text}`);
    assert.equal(res.message, BLOCKED_CONTACT_MESSAGE);
  }
});

test('blocks standard and obfuscated email addresses', () => {
  const cases = [
    'Ecris moi à vendeur.lome@gmail.com',
    'Mon mail: kofi [at] yahoo [dot] fr',
    'kofi arobase gmail point com',
  ];
  for (const text of cases) {
    const res = inspectNegotiationContent(text);
    assert.equal(res.blocked, true, `Expected blocked for: ${text}`);
    assert.ok(res.detectedTypes.includes('email'), `Expected email for: ${text}`);
  }
});

test('blocks WhatsApp, social platform links/handles, and off-platform requests', () => {
  const wa = inspectNegotiationContent('Viens sur https://wa.me/22890123456');
  assert.equal(wa.blocked, true);
  assert.ok(wa.detectedTypes.includes('whatsapp'));

  const tk = inspectNegotiationContent('Regarde mon tiktok @kofitech_tg');
  assert.equal(tk.blocked, true);
  assert.ok(tk.detectedTypes.includes('social_contact'));

  const tg = inspectNegotiationContent('Ecris sur t.me/kofitech');
  assert.equal(tg.blocked, true);
  assert.ok(tg.detectedTypes.includes('social_contact'));

  const ig = inspectNegotiationContent('Passe sur https://instagram.com/kofitech');
  assert.equal(ig.blocked, true);
  assert.ok(ig.detectedTypes.includes('social_contact'));

  const off = inspectNegotiationContent('On peut régler hors TEKO pour éviter les frais ?');
  assert.equal(off.blocked, true);
  assert.ok(off.detectedTypes.includes('off_platform_request'));
  assert.match(BLOCKED_CONTACT_MESSAGE, /contacts \(téléphone ou e-mail\)/);
  assert.match(BLOCKED_CONTACT_MESSAGE, /liens et de réseaux sociaux/);
});

test('preserves legitimate negotiation messages, prices, dates, order refs, and TEKO/document links', () => {
  const allowed = [
    'Bonjour, est-ce possible à 15 000 F CFA ?',
    'Je peux descendre à 16 000 FCFA si vous prenez aujourd’hui le 21/12/2026.',
    'Voici le produit sur TEKO : https://share.myteko.africa/p/1234567890',
    'Voici la fiche technique PDF : https://fabricant.example.com/manuel-eco-2026.pdf',
    'Ma commande précédente CMD-2026-00419822 s’est très bien passée.',
    'Est-ce que la batterie tient 12 heures en continu ?',
    'Livraison à Lomé demain à 14h30 pour 2 articles à 1 250 000 F CFA ?',
  ];
  for (const text of allowed) {
    const res = inspectNegotiationContent(text);
    assert.equal(res.blocked, false, `Expected allowed (no false positive) for: ${text}, got ${JSON.stringify(res.detectedTypes)}`);
  }
});

test('computeWarningLevel escalates progressively without auto-banning', () => {
  assert.equal(computeWarningLevel(1), 'notice');
  assert.equal(computeWarningLevel(2), 'warning');
  assert.equal(computeWarningLevel(3), 'warning');
  assert.equal(computeWarningLevel(4), 'escalated');
  assert.equal(computeWarningLevel(10), 'escalated');
});
