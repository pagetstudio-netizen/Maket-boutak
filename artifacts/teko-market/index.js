import { registerRootComponent } from 'expo';
import React from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { KeyboardProvider } from 'react-native-keyboard-controller';
import App from './App';
import { ErrorBoundary } from './components/ErrorBoundary';
import { reportClientRenderError } from './src/tekoApi';

// Remplace "node_modules/expo/AppEntry.js" (supprimé dans les SDK récents).
function TekoRoot() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <KeyboardProvider>
        <ErrorBoundary onError={reportClientRenderError}>
          <App />
        </ErrorBoundary>
      </KeyboardProvider>
    </GestureHandlerRootView>
  );
}

registerRootComponent(TekoRoot);
