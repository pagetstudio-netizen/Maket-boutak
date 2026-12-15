import React from 'react';
import { StyleSheet } from 'react-native';
import { WebView } from 'react-native-webview';
import { trackingApiBase } from '../trackingApi';

export default function TrackingMap({ customerToken }) {
  return (
    <WebView
      source={{ uri: `${trackingApiBase}/map?token=${encodeURIComponent(customerToken)}` }}
      style={s.map}
      originWhitelist={['*']}
      javaScriptEnabled
      domStorageEnabled
      allowsBackForwardNavigationGestures={false}
    />
  );
}

const s = StyleSheet.create({ map: { flex: 1, backgroundColor: '#F7F9FB' } });
