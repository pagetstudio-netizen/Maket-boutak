'use strict';

const OFFER_VALIDITY_HOURS = 24;
const MAX_MESSAGE_LENGTH = 1000;
const MAX_REPORT_DETAILS_LENGTH = 500;

const ALLOWED_REPORT_REASONS = Object.freeze([
  'Comportement inapproprié ou harcèlement',
  'Tentative de paiement hors TEKO / arnaque',
  'Produit trompeur ou non conforme',
  'Spam ou messages abusifs',
  'Autre motif',
]);

function negotiationError(status, code, message) {
  return Object.assign(new Error(message), { status, code });
}

function validateMessageBody(input) {
  const body = String(input || '').trim();
  if (!body) {
    throw negotiationError(400, 'EMPTY_MESSAGE', 'Écrivez un message avant d’envoyer.');
  }
  if (body.length > MAX_MESSAGE_LENGTH) {
    throw negotiationError(400, 'MESSAGE_TOO_LONG', `Votre message ne doit pas dépasser ${MAX_MESSAGE_LENGTH} caractères.`);
  }
  return body;
}

function normalizeOfferOriginalPrice(originalPrice) {
  const base = Number(originalPrice);
  const normalized = Math.round(base);
  if (!Number.isFinite(base) || base < 1 || !Number.isSafeInteger(normalized) || normalized < 1) {
    throw negotiationError(400, 'INVALID_PRODUCT_PRICE', 'Le prix du produit est invalide.');
  }
  return normalized;
}

function validateProposedPrice(proposedPrice, originalPrice) {
  const price = Number(proposedPrice);
  const base = normalizeOfferOriginalPrice(originalPrice);
  if (!Number.isSafeInteger(price) || price < 1) {
    throw negotiationError(400, 'INVALID_OFFER_PRICE', 'Saisissez un prix entier supérieur à 0 F CFA.');
  }
  if (price >= base) {
    throw negotiationError(400, 'OFFER_NOT_LOWER', `Le prix proposé doit être inférieur au prix initial (${base.toLocaleString('fr-FR')} F CFA).`);
  }
  return price;
}

function validateReportPayload({ reason, details = '' } = {}) {
  const cleanReason = String(reason || '').trim();
  if (!cleanReason || cleanReason.length < 3 || cleanReason.length > 160) {
    throw negotiationError(400, 'INVALID_REPORT_REASON', 'Choisissez un motif de signalement.');
  }
  return {
    reason: cleanReason,
    details: String(details || '').trim().slice(0, MAX_REPORT_DETAILS_LENGTH),
  };
}

function computeOfferExpiry(now = new Date(), hours = OFFER_VALIDITY_HOURS) {
  return new Date(now.getTime() + hours * 60 * 60 * 1000).toISOString();
}

function canAccessConversation(conversation, userId) {
  if (!conversation || !userId) return false;
  return conversation.buyer_id === userId || conversation.seller_id === userId;
}

function isOfferActionable(offer, now = new Date()) {
  if (!offer || offer.status !== 'pending') return false;
  const expiresAt = new Date(offer.expires_at);
  return Number.isFinite(expiresAt.getTime()) && expiresAt.getTime() > now.getTime();
}

function isOfferUsableForCheckout(offer, { buyerId, productId, now = new Date() } = {}) {
  if (!offer) return false;
  if (offer.status !== 'accepted') return false;
  if (offer.order_id) return false;
  if (offer.buyer_id !== buyerId || offer.product_id !== productId) return false;
  const expiresAt = new Date(offer.expires_at);
  return Number.isFinite(expiresAt.getTime()) && expiresAt.getTime() > now.getTime();
}

module.exports = {
  ALLOWED_REPORT_REASONS,
  MAX_MESSAGE_LENGTH,
  MAX_REPORT_DETAILS_LENGTH,
  OFFER_VALIDITY_HOURS,
  canAccessConversation,
  computeOfferExpiry,
  isOfferActionable,
  isOfferUsableForCheckout,
  negotiationError,
  normalizeOfferOriginalPrice,
  validateMessageBody,
  validateProposedPrice,
  validateReportPayload,
};
