export function isOfflineNetworkState(state) {
  return state?.isConnected === false || state?.isInternetReachable === false;
}

export function isNetworkRequestUnavailable(error) {
  return error?.name === 'TypeError'
    || error?.code === 'API_TIMEOUT'
    || error?.code === 'NETWORK_ERROR';
}
