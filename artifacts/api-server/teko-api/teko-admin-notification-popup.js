'use strict';

const ADMIN_POPUP_TARGETS = Object.freeze({
  Notifications: 'all',
  Market: 'all',
  Support: 'all',
  Contact: 'all',
  ClientHome: 'client',
  ClientOrders: 'client',
  ClientProfile: 'client',
  Cart: 'client',
  Favorites: 'client',
  ClientTransactions: 'client',
  LoyaltyWheel: 'client',
  Vendeur: 'seller',
  SellerShop: 'seller',
  SellerProducts: 'seller',
  SellerAds: 'seller',
  SellerKyc: 'seller',
  SellerCodes: 'seller',
  SellerWallet: 'seller',
  SellerTransactions: 'seller',
  SellerAnalytics: 'seller',
  Certification: 'seller',
  SellerReviews: 'seller',
  ExternalUrl: 'external',
});

const SELLER_AUDIENCES = new Set(['Vendeur', 'kyc_unverified', 'kyc_verified', 'ads_none']);

function isValidAdminPopupUrl(value) {
  if (typeof value !== 'string' || value.length < 9 || value.length > 2048) return false;
  try {
    const url = new URL(value);
    return url.protocol === 'https:'
      && Boolean(url.hostname)
      && !url.username
      && !url.password;
  } catch {
    return false;
  }
}

function normalizeAdminNotificationPopupInput(popupInput, audience, fail) {
  if (!popupInput || typeof popupInput !== 'object' || Array.isArray(popupInput)) {
    throw fail(400, 'INVALID_BROADCAST_POPUP', 'Choisissez un visuel valide pour la notification pop-up.');
  }

  const imageKey = String(popupInput.imageKey || '');
  const allowedImages = ['community', 'seller', 'marketplace', 'icon_bell', 'icon_megaphone', 'icon_gift'];
  if (!allowedImages.includes(imageKey)) {
    throw fail(400, 'INVALID_BROADCAST_POPUP_IMAGE', 'Choisissez un visuel valide pour la notification pop-up.');
  }

  const buttonLabel = typeof popupInput.buttonLabel === 'string'
    ? popupInput.buttonLabel.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim()
    : '';
  const buttonTarget = popupInput.buttonTarget == null ? '' : String(popupInput.buttonTarget);
  const buttonUrl = popupInput.buttonUrl == null ? '' : String(popupInput.buttonUrl).trim();

  if (buttonLabel.length > 40 || (buttonLabel.length > 0 && buttonLabel.length < 2)) {
    throw fail(400, 'INVALID_BROADCAST_BUTTON_LABEL', 'Le texte du bouton doit contenir entre 2 et 40 caractères.');
  }
  if (buttonLabel && !Object.hasOwn(ADMIN_POPUP_TARGETS, buttonTarget)) {
    throw fail(400, 'INVALID_BROADCAST_BUTTON_TARGET', 'Choisissez une destination valide pour le bouton.');
  }
  if (!buttonLabel && (buttonTarget || buttonUrl)) {
    throw fail(400, 'INVALID_BROADCAST_BUTTON_TARGET', 'Ajoutez un texte au bouton avant de choisir sa destination.');
  }
  if (buttonLabel && buttonTarget === 'ExternalUrl' && !isValidAdminPopupUrl(buttonUrl)) {
    throw fail(400, 'INVALID_BROADCAST_BUTTON_URL', 'Saisissez un lien HTTPS valide, sans identifiant ni mot de passe.');
  }
  if (buttonLabel && buttonTarget !== 'ExternalUrl' && buttonUrl) {
    throw fail(400, 'INVALID_BROADCAST_BUTTON_URL', 'Un lien externe ne peut être ajouté qu’à une destination externe.');
  }

  const targetAudience = ADMIN_POPUP_TARGETS[buttonTarget];
  if (buttonLabel && targetAudience === 'seller' && !SELLER_AUDIENCES.has(audience)) {
    throw fail(400, 'INVALID_BROADCAST_BUTTON_TARGET', 'Cette destination est réservée aux notifications envoyées aux vendeurs.');
  }
  if (buttonLabel && targetAudience === 'client' && audience !== 'Client') {
    throw fail(400, 'INVALID_BROADCAST_BUTTON_TARGET', 'Cette destination est réservée aux notifications envoyées aux clients.');
  }

  return {
    imageKey,
    ...(buttonLabel ? {
      buttonLabel,
      buttonTarget,
      ...(buttonTarget === 'ExternalUrl' ? { buttonUrl } : {}),
    } : {}),
  };
}

module.exports = {
  ADMIN_POPUP_TARGETS,
  isValidAdminPopupUrl,
  normalizeAdminNotificationPopupInput,
};
