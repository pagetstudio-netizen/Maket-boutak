import { ads, products } from './demo';
import { icons } from './icons';
import { discoveryCategories } from './marketDiscoveryCategories';
import { homeCategoryImages } from './homeCategoryImages';
import { defaultShopBanner } from './components/ShopBanner';

export const startupImageSources = Array.from(new Set([
  require('../assets/onboarding/market-merchant-photo.jpg'),
  require('../assets/optimized/market-vendor-photo.webp'),
  require('../assets/icon.png'),
  require('../assets/teko-logo.png'),
  defaultShopBanner,
  ...discoveryCategories.map((category) => category.image),
  ...Object.values(homeCategoryImages),
  ...Object.values(icons),
  ...products.map((product) => product.image),
  ...ads.map((ad) => ad.img),
].filter(Boolean)));
