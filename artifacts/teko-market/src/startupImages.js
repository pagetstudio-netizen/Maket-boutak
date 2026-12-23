import { ads, products } from './demo';
import { icons } from './icons';
import { defaultShopBanner } from './components/ShopBanner';

export const startupImageSources = Array.from(new Set([
  require('../assets/onboarding/market-merchant-photo.jpg'),
  require('../assets/onboarding/merchant-illustration.png'),
  require('../assets/icon.png'),
  require('../assets/teko-logo.png'),
  defaultShopBanner,
  ...Object.values(icons),
  ...products.map((product) => product.image),
  ...ads.map((ad) => ad.img),
].filter(Boolean)));
