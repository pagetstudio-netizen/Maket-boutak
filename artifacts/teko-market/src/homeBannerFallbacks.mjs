export const OFFICIAL_HOME_BANNER_FALLBACKS = Object.freeze([
  {
    id: 'banner-teko-official-mode-v1',
    title: 'Mode & Pagnes',
    description: "Jusqu’à -30 % · Voir la collection",
    imageKey: 'mode',
    clickable: true,
    actionType: 'category',
    actionTarget: 'Mode',
    isBundledFallback: true,
  },
  {
    id: 'banner-teko-official-electronics-v1',
    title: 'Électronique',
    description: 'Livraison en 24 h à Lomé · Découvrir',
    imageKey: 'electronics',
    clickable: true,
    actionType: 'category',
    actionTarget: 'Électronique',
    isBundledFallback: true,
  },
  {
    id: 'banner-teko-official-certified-v1',
    title: 'Vendeurs certifiés',
    description: 'Achetez en toute confiance · Explorer',
    imageKey: 'certified',
    clickable: true,
    actionType: 'page',
    actionTarget: 'Market',
    isBundledFallback: true,
  },
]);

export function chooseHomeBannersAfterRefresh(result, currentBanners) {
  if (Array.isArray(result?.items)) return result.items;
  return currentBanners?.length ? currentBanners : OFFICIAL_HOME_BANNER_FALLBACKS;
}
