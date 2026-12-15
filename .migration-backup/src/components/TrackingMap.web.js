import React from 'react';
import { trackingApiBase } from '../trackingApi';

export default function TrackingMap({ customerToken }) {
  const src = `${trackingApiBase}/map?token=${encodeURIComponent(customerToken)}`;
  return (
    <iframe
      title="Carte de suivi de livraison"
      src={src}
      allow="fullscreen"
      style={{ width: '100%', height: '100%', border: 0, display: 'block' }}
    />
  );
}
