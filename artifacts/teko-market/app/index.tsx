import React, { useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { syncAppVisualIdentity } from '../src/appVisualIdentity.mjs';

export default function TekoMarketEntry() {
  const [AppComponent, setAppComponent] = useState<React.ComponentType | null>(null);
  useEffect(() => {
    let mounted = true;
    const loadApp = async () => {
      await Promise.race([
        syncAppVisualIdentity(),
        new Promise((resolve) => setTimeout(resolve, 4500)),
      ]);
      const appModule = await import('../App');
      if (mounted) setAppComponent(() => appModule.default);
    };
    void loadApp().catch(async () => {
      const appModule = await import('../App');
      if (mounted) setAppComponent(() => appModule.default);
    });
    return () => {
      mounted = false;
    };
  }, []);
  if (!AppComponent) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#F7F9FB' }}>
        <ActivityIndicator color="#19352B" />
      </View>
    );
  }
  return <AppComponent />;
}
