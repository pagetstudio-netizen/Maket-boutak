export function isOfflineNetworkState(state) {
  return state?.isConnected === false || state?.isInternetReachable === false;
}

export function isNetworkRequestUnavailable(error) {
  if (error?.name === 'TypeError' || error?.code === 'API_TIMEOUT' || error?.code === 'NETWORK_ERROR') {
    return true;
  }

  const messages = [error?.message, error?.cause?.message]
    .filter((message) => typeof message === 'string')
    .join(' ')
    .toLowerCase();

  return /\b(fetch failed|network request failed|request (?:has been )?cancelled|request (?:has been )?canceled|no internet connection|internet connection.*offline)\b/.test(messages);
}
