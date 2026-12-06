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
