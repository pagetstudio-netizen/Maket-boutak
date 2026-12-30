import { isShopPublic } from './sellerShops.mjs';
import { getShopRatingSummary } from './shopRating.mjs';

const DAY_MS = 24 * 60 * 60 * 1000;

export function isSponsoredCampaignActive(campaign, now = Date.now()) {
  if (campaign.status && String(campaign.status).toLowerCase() !== 'active') return false;
  const startedAt = Date.parse(campaign.startedAt || campaign.createdAt || '');
  const days = Number(campaign.days);
  if (Number.isFinite(startedAt) && startedAt > 0 && Number.isFinite(days) && days > 0) {
    return now <= startedAt + days * DAY_MS;
  }
  return true;
}

export function getSponsoredShopCards({
  campaigns = [],
  demoProducts = [],
  demoSellers = [],
  sellerShops = [],
  currentShop = null,
  sellerProducts = [],
  productReviews = [],
  now = Date.now(),
} = {}) {
  const shopsById = new Map(demoSellers.map((shop) => [String(shop.id), { shop, isSellerShop: false }]));
  const ownShops = [...sellerShops];
  if (currentShop && !ownShops.some((shop) => String(shop.id) === String(currentShop.id))) {
    ownShops.push(currentShop);
  }
  ownShops.forEach((shop) => shopsById.set(String(shop.id), { shop, isSellerShop: true }));

  const availableProducts = [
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
  const productsById = new Map(availableProducts.map((entry) => [String(entry.product.id), entry]));
  const grouped = new Map();

  const getGroup = (shopId, shopRecord) => grouped.get(shopId) || {
    shopId,
    shop: shopRecord.shop,
    isSellerShop: shopRecord.isSellerShop,
    featuredProductIds: [],
    isShopSponsored: false,
  };

  const addCampaign = (entry, campaign) => {
    const shopId = String(campaign.shopId || entry.shopId || '');
    if (campaign.shopId && entry.shopId && String(campaign.shopId) !== String(entry.shopId)) return;
    const shopRecord = shopsById.get(shopId);
    if (!shopId || !shopRecord) return;
    if (shopRecord.isSellerShop && !isShopPublic(shopRecord.shop)) return;
    if (entry.isSellerProduct && entry.product.status !== 'published') return;

    const group = getGroup(shopId, shopRecord);
    const productId = String(entry.product.id);
    if (!group.featuredProductIds.includes(productId)) group.featuredProductIds.push(productId);
    grouped.set(shopId, group);
  };

  for (const entry of availableProducts) {
    if (entry.product.sponsored) {
      addCampaign(entry, { shopId: entry.shopId });
    }
  }

  for (const campaign of campaigns) {
    if (!isSponsoredCampaignActive(campaign, now)) continue;
    const targetType = campaign.targetType || 'product';
    if (targetType !== 'shop') continue;
    const shopId = String(campaign.shopId || '');
    const shopRecord = shopsById.get(shopId);
    if (!shopId || !shopRecord || (shopRecord.isSellerShop && !isShopPublic(shopRecord.shop))) continue;
    for (const entry of availableProducts) {
      if (String(entry.shopId || '') === shopId && (!entry.isSellerProduct || entry.product.status === 'published')) {
        addCampaign(entry, { shopId });
      }
    }
    const group = grouped.get(shopId);
    if (group) group.isShopSponsored = true;
  }

  for (const campaign of campaigns) {
    if (!isSponsoredCampaignActive(campaign, now)) continue;
    const productId = campaign.productId || campaign.id;
    const targetType = campaign.targetType || 'product';
    if (targetType !== 'product') continue;
    const entry = productsById.get(String(productId));
    if (entry) addCampaign(entry, campaign);
  }

  return [...grouped.values()].map((group) => {
    const shopProducts = availableProducts
      .filter((entry) => entry.shopId && String(entry.shopId) === group.shopId)
      .filter((entry) => !entry.isSellerProduct || entry.product.status === 'published')
      .sort((a, b) => (
        Number(group.featuredProductIds.includes(String(b.product.id)))
        - Number(group.featuredProductIds.includes(String(a.product.id)))
      ))
      .slice(0, 3)
      .map((entry) => entry.product);
    const ratingProducts = availableProducts
      .filter((entry) => entry.shopId && String(entry.shopId) === group.shopId)
      .map((entry) => entry.product);
    const rating = getShopRatingSummary({ products: ratingProducts, productReviews });

    return {
      ...group,
      shop: { ...group.shop, rating: rating.rating, reviewCount: rating.reviewCount },
      products: shopProducts,
    };
  }).filter((group) => group.products.length > 0);
}
