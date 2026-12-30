'use strict';

const paymentProviderPattern = /\bfeexpay\b|\bgombo(?:\s*(?:\+|plus))|\bgumbo(?:\s*(?:\+|plus))/gi;

function hidePaymentProviderNames(value) {
  if (typeof value !== 'string') return value;
  return value.replace(paymentProviderPattern, 'la plateforme de paiement');
}

function sanitizeUserNotification(notification) {
  if (!notification || typeof notification !== 'object') return notification;
  return {
    ...notification,
    title: hidePaymentProviderNames(notification.title),
    body: hidePaymentProviderNames(notification.body),
  };
}

module.exports = { hidePaymentProviderNames, sanitizeUserNotification };
