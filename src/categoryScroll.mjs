export function isCategoryScrollAtEnd(offset, maxOffset, itemWidth) {
  return maxOffset > 0 && itemWidth > 0 && offset >= maxOffset - itemWidth / 2;
}

export function getNextCategoryScrollOffset(offset, itemWidth, maxOffset) {
  if (itemWidth <= 0 || maxOffset <= 0) return 0;
  const current = Math.min(maxOffset, Math.max(0, offset));
  if (isCategoryScrollAtEnd(current, maxOffset, itemWidth)) return 0;
  const currentIndex = Math.round(current / itemWidth);
  return Math.min((currentIndex + 1) * itemWidth, maxOffset);
}
