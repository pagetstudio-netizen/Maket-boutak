import { cartLineKey } from './productVariants.mjs';

export function filterCartItemsByLineKeys(items = [], selectedLineKeys) {
  if (!Array.isArray(selectedLineKeys)) return items;
  const selected = new Set(selectedLineKeys.map(String));
  return items.filter((item) => selected.has(
    cartLineKey(item.p.id, item.variantKey || item.variant?.key || ''),
  ));
}

export function removeOrderedCartQuantities(currentItems = [], orderedItems = []) {
  const orderedByLine = new Map();
  for (const item of orderedItems) {
    const key = cartLineKey(item.p.id, item.variantKey || item.variant?.key || '');
    orderedByLine.set(key, (orderedByLine.get(key) || 0) + Math.max(0, Number(item.q) || 0));
  }

  return currentItems.flatMap((item) => {
    const key = cartLineKey(item.p.id, item.variantKey || item.variant?.key || '');
    const orderedQuantity = orderedByLine.get(key);
    if (!orderedQuantity) return [item];
    const remainingQuantity = (Number(item.q) || 0) - orderedQuantity;
    return remainingQuantity > 0 ? [{ ...item, q: remainingQuantity }] : [];
  });
}
