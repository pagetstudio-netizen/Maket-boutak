'use strict';

function normalizeDeliveryArea(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase('fr')
    .trim();
}

function deliveryAreaMatches(left, right) {
  const normalizedLeft = normalizeDeliveryArea(left);
  const normalizedRight = normalizeDeliveryArea(right);
  return Boolean(
    normalizedLeft
    && normalizedRight
    && (normalizedLeft.includes(normalizedRight) || normalizedRight.includes(normalizedLeft)),
  );
}

function configuredShopDeliveryAreas(shopData = {}) {
  const source = [
    ...(Array.isArray(shopData.deliveryAreas) ? shopData.deliveryAreas : []),
    ...(Array.isArray(shopData.deliveryRates) ? shopData.deliveryRates.map((rate) => rate?.area) : []),
  ];
  const seen = new Set();
  return source
    .filter((area) => typeof area === 'string' && area.trim())
    .map((area) => area.trim())
    .filter((area) => {
      const key = normalizeDeliveryArea(area);
      if (!key || seen.has(key)) return false;
      seen.add(key);
      return true;
    });
}

function deliveryAreaError(code, message) {
  const error = new Error(message);
  error.status = 400;
  error.code = code;
  return error;
}

function validateProductDeliveryAreas(value, shopData = {}) {
  const configuredAreas = configuredShopDeliveryAreas(shopData);
  const submittedAreas = value === undefined ? configuredAreas : value;
  if (!Array.isArray(submittedAreas) || submittedAreas.length > 100) {
    throw deliveryAreaError('INVALID_PRODUCT_DELIVERY_AREAS', 'Choose delivery areas configured for this shop.');
  }

  const selectedAreas = [];
  const seen = new Set();
  for (const rawArea of submittedAreas) {
    if (typeof rawArea !== 'string') {
      throw deliveryAreaError('INVALID_PRODUCT_DELIVERY_AREAS', 'Choose delivery areas configured for this shop.');
    }
    const key = normalizeDeliveryArea(rawArea);
    const configuredArea = configuredAreas.find((area) => normalizeDeliveryArea(area) === key);
    if (!configuredArea || seen.has(key)) {
      throw deliveryAreaError('INVALID_PRODUCT_DELIVERY_AREAS', 'Choose delivery areas configured for this shop.');
    }
    seen.add(key);
    selectedAreas.push(configuredArea);
  }

  if (configuredAreas.length && !selectedAreas.length) {
    throw deliveryAreaError('PRODUCT_DELIVERY_AREAS_REQUIRED', 'Select at least one configured delivery area for this product.');
  }
  return selectedAreas;
}

function productAllowsDeliveryArea(productData = {}, requestedArea) {
  if (!Array.isArray(productData.deliveryAreas) || !productData.deliveryAreas.length) return true;
  return productData.deliveryAreas.some((area) => deliveryAreaMatches(area, requestedArea));
}

module.exports = {
  configuredShopDeliveryAreas,
  productAllowsDeliveryArea,
  validateProductDeliveryAreas,
};
