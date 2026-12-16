import { tekoApi } from './tekoApi';
import { buildShopShareUrl } from './shareLinkUrls.mjs';

export { buildShopShareUrl };

export async function getShopShareUrl(shopId) {
  const response = await tekoApi('/v1/share/config', { auth: false });
  if (response.enabled !== true) {
    throw new Error('Le partage des boutiques n’est pas encore activé.');
  }
  return buildShopShareUrl(shopId, response.shareDomain);
}

export async function getPublicShareShop(shopId) {
  return tekoApi(`/v1/share/shops/${encodeURIComponent(String(shopId || ''))}`, { auth: false });
}

export async function recordShopShareEvent(shopId, eventType, platform) {
  return tekoApi('/v1/share/events', {
    method: 'POST',
    auth: false,
    body: { shopId, eventType, platform },
  });
}
