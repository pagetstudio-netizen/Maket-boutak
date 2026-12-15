export function getShopRatingSummary({ products = [], productReviews = [] } = {}) {
  const productIds = new Set(products.map((product) => String(product?.id ?? '')).filter(Boolean));
  if (!productIds.size) return { rating: null, reviewCount: 0 };

  const seenOrders = new Set();
  let total = 0;
  let reviewCount = 0;

  for (const review of productReviews) {
    if (review?.verifiedPurchase !== true || !review.orderId || !review.productId) continue;
    if (review.isHidden === true || review.is_hidden === true) continue;
    const productId = String(review.productId);
    const rating = Number(review.rating);
    if (!productIds.has(productId) || !Number.isInteger(rating) || rating < 1 || rating > 5) continue;

    const uniqueKey = `${String(review.orderId)}:${productId}`;
    if (seenOrders.has(uniqueKey)) continue;
    seenOrders.add(uniqueKey);
    total += rating;
    reviewCount += 1;
  }

  return {
    rating: reviewCount ? Number((total / reviewCount).toFixed(1)) : null,
    reviewCount,
  };
}
