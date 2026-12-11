export function canPrepareShopCertification({
  shop,
  productCount = 0,
  hasVerifiedKyc = false,
  hasPreparedRequest = false,
} = {}) {
  return Boolean(
    shop
    && productCount >= 3
    && hasVerifiedKyc
    && !hasPreparedRequest,
  );
}
