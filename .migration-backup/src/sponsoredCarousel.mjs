export const SPONSORED_CAROUSEL_BATCH_SIZE = 3;

export function chunkSponsoredItems(items = [], batchSize = SPONSORED_CAROUSEL_BATCH_SIZE) {
  const size = Math.max(1, Math.floor(Number(batchSize)) || SPONSORED_CAROUSEL_BATCH_SIZE);
  const batches = [];
  for (let start = 0; start < items.length; start += size) {
    batches.push(items.slice(start, start + size));
  }
  return batches;
}

export function getSponsoredCarouselNavigation(offset, maxOffset, step) {
  const maximum = Math.max(0, Number(maxOffset) || 0);
  const current = Math.min(maximum, Math.max(0, Number(offset) || 0));
  const scrollStep = Math.max(1, Number(step) || 1);
  const canScroll = maximum > 4;
  const endTolerance = Math.min(8, maximum / 2);
  const atEnd = canScroll && current >= maximum - endTolerance;

  return {
    visible: canScroll,
    side: atEnd ? 'left' : 'right',
    direction: atEnd ? 'back' : 'forward',
    target: !canScroll
      ? 0
      : atEnd
        ? Math.max(0, current - scrollStep)
        : Math.min(maximum, current + scrollStep),
  };
}
