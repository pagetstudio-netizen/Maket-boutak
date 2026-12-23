export function buildProductVariantOptions(colors = [], sizes = []) {
  const colorOptions = [...new Set((Array.isArray(colors) ? colors : [])
    .map((value) => String(value || '').trim())
    .filter(Boolean))];
  const sizeOptions = [...new Set((Array.isArray(sizes) ? sizes : [])
    .map((value) => String(value || '').trim())
    .filter(Boolean))];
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

export function getProductVariantOptions(product) {
  const inventory = product?.variants?.inventory;
  if (!Array.isArray(inventory)) return [];
  return inventory
    .filter((variant) => variant && typeof variant.key === 'string')
    .map((variant) => ({
      key: variant.key,
      color: String(variant.color || ''),
      size: String(variant.size || ''),
      label: String(variant.label || [variant.color, variant.size].filter(Boolean).join(' · ')),
      stock: Math.max(0, Number(variant.stock) || 0),
    }));
}

export function cartLineKey(productId, variantKey = '') {
  return `${String(productId || '')}::${String(variantKey || '')}`;
}
