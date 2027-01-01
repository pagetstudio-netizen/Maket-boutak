import React, { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import * as Network from 'expo-network';
import { isOfflineNetworkState } from '../networkStatus.mjs';
import OfflineScreen from './OfflineScreen';

export default function NetworkBoundary({ children, onConnectionAvailable }) {
  const [offline, setOffline] = useState(false);
  const [retrying, setRetrying] = useState(false);
  const offlineRef = useRef(false);

  const updateFromNetworkState = useCallback((state) => {
    const nextOffline = isOfflineNetworkState(state);
    if (!nextOffline) {
      const wasOffline = offlineRef.current;
      offlineRef.current = false;
      setOffline(false);
      if (wasOffline) onConnectionAvailable?.();
      return;
    }

    // A known unreachable Internet connection must take priority over the
    // version gate; otherwise its failed request can replace the offline page.
    offlineRef.current = true;
    setOffline(true);
  }, [onConnectionAvailable]);

  useEffect(() => {
    let mounted = true;
    let networkEventSequence = 0;
    const subscription = Network.addNetworkStateListener((state) => {
      networkEventSequence += 1;
      if (mounted) updateFromNetworkState(state);
    });

    Network.getNetworkStateAsync()
      .then((state) => {
        if (mounted && networkEventSequence === 0) updateFromNetworkState(state);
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
