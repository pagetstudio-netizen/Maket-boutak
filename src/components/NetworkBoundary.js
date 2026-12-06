import React, { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import * as Network from 'expo-network';
import { isOfflineNetworkState } from '../networkStatus.mjs';
import OfflineScreen from './OfflineScreen';

export default function NetworkBoundary({ children }) {
  const [offline, setOffline] = useState(false);
  const [retrying, setRetrying] = useState(false);

  const updateFromNetworkState = useCallback((state) => {
    setOffline(isOfflineNetworkState(state));
  }, []);

  useEffect(() => {
    let mounted = true;
    const subscription = Network.addNetworkStateListener((state) => {
      if (mounted) updateFromNetworkState(state);
    });

    Network.getNetworkStateAsync()
      .then((state) => {
        if (mounted) updateFromNetworkState(state);
      })
      .catch(() => {});

    return () => {
      mounted = false;
      subscription.remove();
    };
  }, [updateFromNetworkState]);

  const retryConnection = async () => {
    setRetrying(true);
    try {
      updateFromNetworkState(await Network.getNetworkStateAsync());
    } catch {
      // Keep the offline page open when the connection check cannot complete.
    } finally {
      setRetrying(false);
    }
  };

  return (
    <View style={styles.root}>
      {children}
      {offline && (
        <View style={styles.overlay} accessibilityViewIsModal>
          <OfflineScreen onRetry={retryConnection} retrying={retrying} />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  overlay: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 1000,
    elevation: 1000,
    backgroundColor: '#F7F9FB',
  },
});
