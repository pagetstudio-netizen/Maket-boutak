const test = require('node:test');
const assert = require('node:assert/strict');
const {
  ADMIN_POPUP_TARGETS,
  isValidAdminPopupUrl,
  normalizeAdminNotificationPopupInput,
} = require('../teko-admin-notification-popup');

function fail(status, code, message) {
  return Object.assign(new Error(message), { status, code });
}

test('internal popup destinations are explicitly allowlisted by audience kind', () => {
  assert.equal(ADMIN_POPUP_TARGETS.Notifications, 'all');
  assert.equal(ADMIN_POPUP_TARGETS.ClientOrders, 'client');
  assert.equal(ADMIN_POPUP_TARGETS.SellerKyc, 'seller');
  assert.equal(ADMIN_POPUP_TARGETS.ExternalUrl, 'external');
  assert.equal(ADMIN_POPUP_TARGETS.AdminPanel, undefined);
});

test('only credential-free HTTPS URLs are accepted for external popup actions', () => {
  assert.equal(isValidAdminPopupUrl('https://myteko.africa/a-propos.html'), true);
  assert.equal(isValidAdminPopupUrl('https://wa.me/22890000000'), true);
  assert.equal(isValidAdminPopupUrl('http://myteko.africa'), false);
  assert.equal(isValidAdminPopupUrl('javascript:alert(1)'), false);
  assert.equal(isValidAdminPopupUrl('https://user:pass@myteko.africa/path'), false);
  assert.equal(isValidAdminPopupUrl(`https://myteko.africa/${'x'.repeat(2050)}`), false);
});

test('external popup target requires a valid URL and persists the normalized action', () => {
  assert.deepEqual(normalizeAdminNotificationPopupInput({
    imageKey: 'icon_bell',
    buttonLabel: '  Voir le site  ',
    buttonTarget: 'ExternalUrl',
    buttonUrl: 'https://myteko.africa/a-propos.html',
  }, 'all', fail), {
    imageKey: 'icon_bell',
    buttonLabel: 'Voir le site',
    buttonTarget: 'ExternalUrl',
    buttonUrl: 'https://myteko.africa/a-propos.html',
  });

  assert.throws(
    () => normalizeAdminNotificationPopupInput({
      imageKey: 'community',
      buttonLabel: 'Continuer',
      buttonTarget: 'ExternalUrl',
      buttonUrl: 'http://myteko.africa',
    }, 'all', fail),
    (error) => error.code === 'INVALID_BROADCAST_BUTTON_URL',
  );
});

test('role-specific popup routes are restricted to their matching audience', () => {
  assert.equal(normalizeAdminNotificationPopupInput({
    imageKey: 'seller',
    buttonLabel: 'Voir mon KYC',
    buttonTarget: 'SellerKyc',
  }, 'Vendeur', fail).buttonTarget, 'SellerKyc');
  assert.throws(
    () => normalizeAdminNotificationPopupInput({
      imageKey: 'community',
      buttonLabel: 'Mes commandes',
      buttonTarget: 'ClientOrders',
    }, 'all', fail),
    (error) => error.code === 'INVALID_BROADCAST_BUTTON_TARGET',
  );
  assert.throws(
    () => normalizeAdminNotificationPopupInput({
      imageKey: 'community',
      buttonLabel: 'Voir mon KYC',
      buttonTarget: 'SellerKyc',
    }, 'Client', fail),
    (error) => error.code === 'INVALID_BROADCAST_BUTTON_TARGET',
  );
});

test('popup buttons without labels cannot smuggle a URL or route', () => {
  assert.throws(
    () => normalizeAdminNotificationPopupInput({
      imageKey: 'icon_gift',
      buttonTarget: 'ExternalUrl',
      buttonUrl: 'https://myteko.africa',
    }, 'all', fail),
    (error) => error.code === 'INVALID_BROADCAST_BUTTON_TARGET',
  );
});
