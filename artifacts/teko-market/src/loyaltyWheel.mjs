export const DEFAULT_LOYALTY_WHEEL_SEGMENTS = Object.freeze([
  Object.freeze({ id: 'seg-10', label: '+10', coins: 10, weight: 30, color: '#19352B', textColor: '#FFFFFF' }),
  Object.freeze({ id: 'seg-25', label: '+25', coins: 25, weight: 28, color: '#B9F36A', textColor: '#19352B' }),
  Object.freeze({ id: 'seg-50', label: '+50', coins: 50, weight: 20, color: '#EAF4D9', textColor: '#19352B' }),
  Object.freeze({ id: 'seg-75', label: '+75', coins: 75, weight: 12, color: '#19352B', textColor: '#FFFFFF' }),
  Object.freeze({ id: 'seg-100', label: '+100', coins: 100, weight: 7, color: '#B9F36A', textColor: '#19352B' }),
  Object.freeze({ id: 'seg-150', label: '+150', coins: 150, weight: 3, color: '#F2BD53', textColor: '#19352B' }),
]);

export const DEFAULT_LOYALTY_WHEEL_STATE = Object.freeze({
  config: {
    configurationVersion: 1,
    enabled: true,
    segments: DEFAULT_LOYALTY_WHEEL_SEGMENTS,
  },
  availableSpinsCount: 0,
  availableSpins: [],
  history: [],
  totalCoinsWon: 0,
});

export const MAX_REFERRAL_CONVERSION_COINS = 1_000_000;

/**
 * Estimates the F CFA equivalent of Teko coins using the active conversion rate.
 */
export function estimateTekoCoinsXof(coins, conversionCoins = 75, conversionXof = 105) {
  const safeCoins = Math.max(0, Number(coins) || 0);
  const safeRateCoins = Math.max(1, Number(conversionCoins) || 75);
  const safeRateXof = Math.max(1, Number(conversionXof) || 105);
  return Math.floor((safeCoins * safeRateXof) / safeRateCoins);
}

/**
 * Computes the next cumulative clockwise rotation angle (in degrees) so that
 * `segmentIndex` stops centered under the top pointer (12 o'clock).
 * Segment 0 is drawn centered at 12 o'clock (-90° in SVG coordinates).
 */
export function computeTargetWheelRotation(currentDegrees, segmentIndex, segmentCount, extraTurns = 5) {
  const count = Math.max(2, Number(segmentCount) || 6);
  const sliceAngle = 360 / count;
  const safeIndex = ((Number(segmentIndex) % count) + count) % count;
  // Segment i center sits at i * sliceAngle clockwise from 12 o'clock.
  // Rotating the wheel clockwise by (360 - i * sliceAngle) brings segment i to 12 o'clock.
  const desiredMod = (360 - (safeIndex * sliceAngle)) % 360;
  const currentMod = ((Number(currentDegrees) % 360) + 360) % 360;
  const delta = (desiredMod - currentMod + 360) % 360;
  return Number(currentDegrees || 0) + (Math.max(1, extraTurns) * 360) + delta;
}
