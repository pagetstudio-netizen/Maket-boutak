export function buildShopShareUrl(shopId, shareDomain) {
  const id = String(shopId || '').trim();
  const domain = String(shareDomain || '').trim().toLowerCase();
  if (!id || !/^[A-Za-z0-9_-]{1,100}$/.test(id)) {
    throw new Error('Cette boutique ne possède pas encore un identifiant de partage valide.');
  }
  if (!/^[a-z0-9.-]+$/.test(domain) || !domain.includes('.')) {
    throw new Error('Le domaine de partage TEKO n’est pas configuré.');
  }
  return `https://${domain}/boutique/${encodeURIComponent(id)}?source=share`;
}
