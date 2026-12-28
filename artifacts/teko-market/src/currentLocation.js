import * as Location from 'expo-location';
import { Platform } from 'react-native';

export async function getBrowserLocationPermissionState() {
  if (Platform.OS !== 'web' || typeof navigator === 'undefined' || !navigator.permissions?.query) {
    return null;
  }

  try {
    const permission = await navigator.permissions.query({ name: 'geolocation' });
    return permission.state;
  } catch {
    return null;
  }
}

function getBrowserCurrentPosition() {
  return new Promise((resolve, reject) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      const error = new Error('La géolocalisation du navigateur n’est pas disponible.');
      error.code = 'LOCATION_UNAVAILABLE';
      reject(error);
      return;
    }

    navigator.geolocation.getCurrentPosition(
      resolve,
      (browserError) => {
        const error = new Error(browserError.message || 'Le navigateur n’a pas fourni la position.');
        error.code = browserError.code === 1 ? 'LOCATION_PERMISSION_REQUIRED' : 'LOCATION_UNAVAILABLE';
        error.browserCode = browserError.code;
        reject(error);
      },
      { enableHighAccuracy: false, maximumAge: 60_000, timeout: 15_000 },
    );
  });
}

export async function getCurrentLocationPayload() {
  let position;
  if (Platform.OS === 'web') {
    position = await getBrowserCurrentPosition();
  } else {
    const permission = await Location.getForegroundPermissionsAsync();
    if (!permission.granted) {
      const error = new Error('Autorisez la localisation pour continuer sur TEKO Market.');
      error.code = 'LOCATION_PERMISSION_REQUIRED';
      throw error;
    }
    let servicesEnabled = null;
    try {
      servicesEnabled = await Location.hasServicesEnabledAsync();
    } catch {
      // If Android cannot report provider state, still try to obtain a fix below.
    }
    if (servicesEnabled === false) {
      const error = new Error('Activez la localisation du téléphone pour obtenir votre position.');
      error.code = 'LOCATION_SERVICES_DISABLED';
      throw error;
    }
    try {
      position = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });
    } catch (currentError) {
      const latestPermission = await Location.getForegroundPermissionsAsync().catch(() => null);
      if (!latestPermission?.granted) {
        const error = new Error('Autorisez la localisation pour continuer sur TEKO Market.');
        error.code = 'LOCATION_PERMISSION_REQUIRED';
        throw error;
      }
      const lastKnown = await Location.getLastKnownPositionAsync({
        maxAge: 30_000,
        requiredAccuracy: 500,
      }).catch(() => null);
      if (!lastKnown) throw currentError;
      position = lastKnown;
    }
  }
  const coordinates = position?.coords;
  if (
    !Number.isFinite(coordinates?.latitude)
    || !Number.isFinite(coordinates?.longitude)
    || coordinates.latitude < -90
    || coordinates.latitude > 90
    || coordinates.longitude < -180
    || coordinates.longitude > 180
  ) {
    const error = new Error('La position actuelle est indisponible.');
    error.code = 'LOCATION_UNAVAILABLE';
    throw error;
  }

  let address = null;
  if (Platform.OS !== 'web') {
    try {
      const results = await Location.reverseGeocodeAsync({
        latitude: coordinates.latitude,
        longitude: coordinates.longitude,
      });
      address = results?.[0] || null;
    } catch {
      // Coordinates remain usable if the optional city/region lookup is unavailable.
    }
  }

  return {
    latitude: coordinates.latitude,
    longitude: coordinates.longitude,
    accuracyMeters: Number.isFinite(coordinates.accuracy) ? coordinates.accuracy : null,
    city: address?.city || address?.district || null,
    region: address?.region || null,
    country: address?.country || null,
  };
}

export async function getOptionalCurrentLocationPayload() {
  if (Platform.OS === 'web') {
    const permissionState = await getBrowserLocationPermissionState();
    if (permissionState !== 'granted') return null;
  }

  try {
    return await getCurrentLocationPayload();
  } catch {
    return null;
  }
}
