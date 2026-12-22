export function isOfflineNetworkState(state) {
  // The OS reachability probe can briefly report false on an active connection.
  // Do not block the whole app for that signal; API requests handle service failures.
  return state?.isConnected === false;
}
