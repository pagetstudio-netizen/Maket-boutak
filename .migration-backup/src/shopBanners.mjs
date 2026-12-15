export function getShopBannerUri(shop = {}) {
  const banner = shop?.banner;
  return (typeof banner === 'string' ? banner : banner?.uri || banner?.image)
    || shop?.bannerUri
    || shop?.coverPhoto
    || '';
}
