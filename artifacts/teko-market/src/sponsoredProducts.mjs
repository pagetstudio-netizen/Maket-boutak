import { isShopPublic } from './sellerShops.mjs';
import { isSponsoredCampaignActive } from './sponsoredShops.mjs';

export function getSponsoredProducts({
  campaigns = [],
  demoProducts = [],
  sellerShops = [],
  currentShop = null,
  sellerProducts = [],
  now = Date.now(),
} = {}) {
  const shops = [...sellerShops];
  if (currentShop && !shops.some((shop) => String(shop.id) === String(currentShop.id))) {
    shops.push(currentShop);
  }
  const shopsById = new Map(shops.map((shop) => [String(shop.id), shop]));
  const entries = [
    ...demoProducts.map((product) => ({
      product,
      isSellerProduct: false,
      shopId: product.shopId || product.seller,
    })),
    ...sellerProducts.map((product) => ({
      product,
      isSellerProduct: true,
      shopId: product.shopId || currentShop?.id,
    })),
  ];
  const productsById = new Map(entries.map((entry) => [String(entry.product.id), entry]));
  const sponsored = new Map();

  const addProduct = (entry, campaignShopId) => {
    if (!entry) return;
    const shopId = String(campaignShopId || entry.shopId || '');
    if (campaignShopId && entry.shopId && String(campaignShopId) !== String(entry.shopId)) return;
    if (entry.isSellerProduct) {
      const shop = shopsById.get(shopId);
      if (!shop || !isShopPublic(shop) || entry.product.status !== 'published') return;
    }
    const id = String(entry.product.id);
    sponsored.set(id, { ...entry.product, sponsored: true });
  };

  for (const entry of entries) {
    if (!entry.isSellerProduct && entry.product.sponsored === true) addProduct(entry);
  }

  for (const campaign of campaigns) {
    if (!isSponsoredCampaignActive(campaign, now)) continue;
    const targetType = campaign.targetType || 'product';
    if (targetType !== 'product') continue;
    const productId = campaign.productId || campaign.id;
    addProduct(productsById.get(String(productId)), campaign.shopId);
  }

  return [...sponsored.values()];
}
