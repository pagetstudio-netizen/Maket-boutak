'use strict';

const MAX_PRODUCT_VARIANTS = 100;

function normalizeValues(values) {
  return [...new Set((Array.isArray(values) ? values : [])
    .map((value) => String(value || '').trim())
    .filter(Boolean))];
}

function buildProductVariantOptions(colors = [], sizes = []) {
  const colorOptions = normalizeValues(colors);
  const sizeOptions = normalizeValues(sizes);
  const pairs = colorOptions.length && sizeOptions.length
    ? colorOptions.flatMap((color) => sizeOptions.map((size) => ({ color, size })))
    : colorOptions.length
      ? colorOptions.map((color) => ({ color, size: '' }))
      : sizeOptions.map((size) => ({ color: '', size }));
  return pairs.map(({ color, size }) => ({
    key: JSON.stringify([color, size]),
    color,
    size,
    label: [color, size].filter(Boolean).join(' · '),
  }));
}

function normalizeProductVariantInventory(productData = {}, fallbackStock = null) {
  const variants = productData.variants && typeof productData.variants === 'object'
    ? productData.variants
    : {};
  const colors = normalizeValues(variants.colors);
  const sizes = normalizeValues(variants.sizes);
  const options = buildProductVariantOptions(colors, sizes);
  const inventory = Array.isArray(variants.inventory) ? variants.inventory : [];

  if (!options.length) {
    if (inventory.length) {
      return { ok: false, code: 'INVALID_PRODUCT_VARIANTS', message: 'Variant stock needs at least one color or size.' };
    }
    return {
      ok: true,
      stock: fallbackStock,
      data: { ...productData, variants: { ...variants, colors, sizes, inventory: [] } },
    };
  }
  if (options.length > MAX_PRODUCT_VARIANTS || inventory.length !== options.length) {
    return { ok: false, code: 'INVALID_PRODUCT_VARIANTS', message: 'Every product variant needs an individual stock value.' };
  }

  const byKey = new Map();
  for (const item of inventory) {
    if (!item || typeof item.key !== 'string' || byKey.has(item.key)) {
      return { ok: false, code: 'INVALID_PRODUCT_VARIANTS', message: 'Product variant keys must be unique and valid.' };
    }
    byKey.set(item.key, item);
  }

  let stock = 0;
  const normalizedInventory = [];
  for (const option of options) {
    const item = byKey.get(option.key);
    const quantity = Number(item?.stock);
    if (!item || !Number.isSafeInteger(quantity) || quantity < 0) {
      return { ok: false, code: 'INVALID_PRODUCT_VARIANTS', message: 'Every product variant needs a non-negative integer stock.' };
    }
    stock += quantity;
    if (!Number.isSafeInteger(stock) || stock > 2147483647) {
      return { ok: false, code: 'INVALID_PRODUCT_VARIANTS', message: 'The combined product stock is too large.' };
    }
    normalizedInventory.push({ ...option, stock: quantity });
  }
  if (byKey.size !== options.length) {
    return { ok: false, code: 'INVALID_PRODUCT_VARIANTS', message: 'The variant stock list does not match the product options.' };
  }
  return {
    ok: true,
    stock,
    data: { ...productData, variants: { ...variants, colors, sizes, inventory: normalizedInventory } },
  };
}

function getProductVariant(productData, variantKey) {
  const inventory = productData?.variants?.inventory;
  if (!Array.isArray(inventory)) return null;
  return inventory.find((variant) => variant?.key === variantKey) || null;
}

module.exports = {
  MAX_PRODUCT_VARIANTS,
  buildProductVariantOptions,
  normalizeProductVariantInventory,
  getProductVariant,
};
