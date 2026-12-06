export function isOfflineNetworkState(state) {
  return state?.isConnected === false || state?.isInternetReachable === false;
}
