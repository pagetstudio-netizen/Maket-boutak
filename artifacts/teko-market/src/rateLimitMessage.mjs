export function getRateLimitMessage(error = {}) {
  if (Number(error?.status) !== 429 && error?.code !== 'RATE_LIMITED') return null;
  const seconds = Math.ceil(Number(error?.retryAfterSeconds));
  if (!Number.isSafeInteger(seconds) || seconds < 1) {
    return 'Trop de requêtes, veuillez réessayer dans quelques instants.';
  }
  return `Trop de requêtes, veuillez réessayer dans ${seconds} seconde${seconds === 1 ? '' : 's'}.`;
}
