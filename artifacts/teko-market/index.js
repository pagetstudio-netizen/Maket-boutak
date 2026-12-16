import { registerRootComponent } from 'expo';
import React from 'react';
import App from './App';
import { ErrorBoundary } from './components/ErrorBoundary';

// Remplace "node_modules/expo/AppEntry.js" (supprimé dans les SDK récents).
function TekoRoot() {
  return (
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  );
}

registerRootComponent(TekoRoot);
