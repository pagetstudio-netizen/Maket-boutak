'use strict';

const BLOCKED_CONTACT_MESSAGE =
  'Coordonnées non autorisées. Le partage de numéros de téléphone, d\'adresses e-mail et de liens vers des plateformes externes n\'est pas autorisé dans cette conversation. Continuez vos échanges directement sur TEKO MARKET.';

const ALLOWED_HOST_SUFFIXES = ['myteko.africa'];

const EXTERNAL_CONTACT_DOMAINS = [
  'wa.me',
  'whatsapp.com',
  'api.whatsapp.com',
  'chat.whatsapp.com',
  't.me',
  'telegram.me',
  'telegram.org',
  'tiktok.com',
  'vm.tiktok.com',
  'facebook.com',
  'fb.com',
  'fb.me',
  'm.me',
  'messenger.com',
  'instagram.com',
  'instagr.am',
  'snapchat.com',
  'x.com',
  'twitter.com',
  'signal.me',
  'viber.com',
];

const FRENCH_DIGIT_WORDS = {
  zero: '0',
  'zéro': '0',
  un: '1',
  une: '1',
  deux: '2',
  trois: '3',
  quatre: '4',
  cinq: '5',
  six: '6',
  sept: '7',
  huit: '8',
  neuf: '9',
};

function stripLegitimateNumericContext(text) {
  return String(text || '')
    // Strip legitimate TEKO URLs so IDs inside them aren't mistaken for phone numbers
    .replace(/https?:\/\/(?:[a-z0-9-]+\.)*myteko\.africa[^\s]*/gi, ' ')
    // Strip currency amounts (e.g. "15 000 F CFA", "1 500 000 FCFA", "25000 xof")
    .replace(/\b\d{1,3}(?:[\s.,]\d{3})+\s*(?:f\s*cfa|fcfa|cfa|xof|francs?)\b/gi, ' ')
    .replace(/\b\d+\s*(?:f\s*cfa|fcfa|cfa|xof|francs?)\b/gi, ' ')
    // Strip dates like 21/12/2026 or 2026-12-21
    .replace(/\b\d{1,2}[/-]\d{1,2}[/-]\d{2,4}\b/g, ' ')
    .replace(/\b\d{4}[/-]\d{1,2}[/-]\d{1,2}\b/g, ' ')
    // Strip order/payment references like CMD-2026-0041 or TEKO-12345678
    .replace(/\b(?:CMD|ORD|TEKO|REF|TXN|PAY)-[A-Z0-9-]{3,}\b/gi, ' ');
}

function hasPhoneNumber(text) {
  const cleaned = stripLegitimateNumericContext(text);

  // 1. Explicit international prefix (+228, 00228, +33, etc.) followed by digits
  if (/(?:\+|00)\s*\d[\d\s.\-_/()]{6,18}\d/.test(cleaned)) {
    return true;
  }

  // 2. Digit runs (with optional spaces, dots, dashes, slashes, underscores, parens) containing 8 to 15 digits
  const candidateRuns = cleaned.match(/\d[\d\s.\-_/()]{6,22}\d/g) || [];
  for (const run of candidateRuns) {
    const digitsOnly = run.replace(/\D/g, '');
    if (digitsOnly.length >= 8 && digitsOnly.length <= 15) {
      return true;
    }
  }

  // 3. Spelled-out French digits sequence (at least 8 consecutive digit words)
  const tokens = cleaned
    .toLowerCase()
    .replace(/[^a-zàâçéèêëîïôûùüÿñæœ0-9]+/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  let consecutiveDigits = 0;
  for (const token of tokens) {
    if (FRENCH_DIGIT_WORDS[token] || /^\d$/.test(token)) {
      consecutiveDigits += 1;
      if (consecutiveDigits >= 8) return true;
    } else {
      consecutiveDigits = 0;
    }
  }

  return false;
}

function hasEmail(text) {
  const value = String(text || '');
  // Standard email
  if (/\b[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}\b/i.test(value)) {
    return true;
  }
  // Obfuscated email: "nom [at] gmail [dot] com" or "nom arobase gmail point com"
  if (/\b[a-z0-9._%+-]+\s*(?:\[at\]|\(at\)|arobase|arrobase|chez|@)\s*[a-z0-9-]+\s*(?:\[dot\]|\(dot\)|point|\.)\s*(?:com|fr|net|org|africa|tg|bj|ci|sn|gmail|yahoo|outlook|hotmail)\b/i.test(value)) {
    return true;
  }
  // Direct email provider mention with handle
  if (/\b[a-z0-9._%+-]{2,}\s+(?:gmail|yahoo|hotmail|outlook|icloud|protonmail)\b/i.test(value)) {
    return true;
  }
  return false;
}

function hasWhatsApp(text) {
  const value = String(text || '');
  if (/\b(?:wa\.me|api\.whatsapp\.com|chat\.whatsapp\.com|whatsapp\.com)\b/i.test(value)) {
    return true;
  }
  if (/\b(?:wh?ats?\s*app|watsap|whatsap|wtsap|wsp)\b/i.test(value)) {
    return true;
  }
  return false;
}

function hasSocialPlatformContact(text) {
  const value = String(text || '');
  const urls = value.match(/(?:https?:\/\/|www\.)[^\s]+/gi) || [];
  for (const rawUrl of urls) {
    const normalized = rawUrl.toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '');
    const host = normalized.split(/[/?#]/)[0];
    if (ALLOWED_HOST_SUFFIXES.some((suffix) => host === suffix || host.endsWith(`.${suffix}`))) {
      continue;
    }
    if (EXTERNAL_CONTACT_DOMAINS.some((domain) => host === domain || host.endsWith(`.${domain}`))) {
      return true;
    }
  }
  // Bare contact shortlinks without http://
  if (/\b(?:t\.me|m\.me|fb\.me|vm\.tiktok\.com|instagr\.am)\/[a-z0-9._-]+/i.test(value)) {
    return true;
  }
  // Social platform names paired with handle or contact intent
  if (/\b(?:tik\s*tok|instagram|insta|facebook|messenger|telegram|télégram|snapchat|snap)\b/i.test(value)) {
    if (/@[a-z0-9._-]{2,}|(?:mon|ma|sur|compte|page|profil|pseudo|id|contact|écris|ecris|ajoute|rejoins|passe)/i.test(value)) {
      return true;
    }
  }
  return false;
}

function hasOffPlatformRequest(text) {
  const value = String(text || '').toLowerCase();
  const patterns = [
    /\bhors\s+(?:de\s+)?teko\b/i,
    /\ben\s+dehors\s+de\s+teko\b/i,
    /\bsans\s+passer\s+par\s+teko\b/i,
    /\b(?:appelle|contacte|écris|ecris|joins)[\s-]*moi\s+(?:au|sur|par|en\s+dehors|hors)\b/i,
    /\b(?:mon|ton)\s+(?:num[ée]ro|num|t[ée]l[ée]phone|tel|contact)\b/i,
    /\b(?:envoie|donne|passe)[\s-]*(?:moi\s+)?(?:ton|votre|mon)\s+(?:num[ée]ro|num|contact|mail|e-?mail)\b/i,
    /\b(?:paye|paie|r[èe]gle|envoie)\s+(?:moi\s+)?directement\s+(?:sur|par|via)\s+(?:flooz|tmoney|mixx|moov|mobile\s*money|mon\s+num[ée]ro)\b/i,
  ];
  return patterns.some((pattern) => pattern.test(value));
}

function computeWarningLevel(attemptNumber) {
  const count = Math.max(1, Number(attemptNumber) || 1);
  if (count >= 4) return 'escalated';
  if (count >= 2) return 'warning';
  return 'notice';
}

function inspectNegotiationContent(text) {
  const value = String(text || '').trim();
  if (!value) {
    return { blocked: false, detectedTypes: [] };
  }

  const detectedTypes = [];
  if (hasPhoneNumber(value)) detectedTypes.push('phone_number');
  if (hasEmail(value)) detectedTypes.push('email');
  if (hasWhatsApp(value)) detectedTypes.push('whatsapp');
  if (hasSocialPlatformContact(value)) detectedTypes.push('social_contact');
  if (hasOffPlatformRequest(value)) detectedTypes.push('off_platform_request');

  return {
    blocked: detectedTypes.length > 0,
    detectedTypes,
    message: detectedTypes.length > 0 ? BLOCKED_CONTACT_MESSAGE : null,
  };
}

module.exports = {
  BLOCKED_CONTACT_MESSAGE,
  computeWarningLevel,
  inspectNegotiationContent,
};
