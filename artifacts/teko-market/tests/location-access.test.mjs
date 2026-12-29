import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
const app = read('../App.js');
const authStartRoute = read('../src/authStartRoute.mjs');
const gate = read('../src/components/LocationPermissionGate.js');
const locationHelper = read('../src/currentLocation.js');
const cart = read('../src/cart.js');
const appConfig = read('../app.json');
const privacy = read('../src/screens/InfoScreens.js');
const api = read('../../api-server/teko-api/teko-api-server.js');
const schema = read('../../api-server/teko-api/teko-api-schema.sql');
const adminRoutes = read('../../api-server/teko-api/teko-admin-routes.js');
const telegram = read('../../api-server/teko-api/teko-telegram.js');

test('onboarding precedes the native prompt and permission can be skipped after refusal', () => {
  assert.match(authStartRoute, /if \(!user\) return 'Onboarding'/);
  assert.match(app, /startFromUserGesture\(\)/);
  assert.match(app, /<LocationPermissionGate[\s\S]*enabled=\{locationFlowEnabled\}/);
  assert.match(app, /linking=\{linking\}/);
  assert.match(app, /!pendingPushResponse \|\| !locationFlowResolved/);
  assert.match(app, /onLocationSkipped=\{handleLocationSkipped\}/);
  assert.match(gate, /getForegroundPermissionsAsync/);
  assert.match(gate, /requestForegroundPermissionsAsync/);
  assert.match(gate, /const showGate = enabled[\s\S]*dismissalLoaded[\s\S]*!continuedWithoutLocation[\s\S]*\['needs-action', 'denied', 'error', 'services-disabled'\]\.includes\(status\)/);
  assert.match(gate, /Modal[\s\S]*visible=\{showGate\}/);
  assert.match(gate, /onLocationBlockedRef\.current\?\.\(\)/);
  assert.match(gate, /Linking\.openSettings\(\)/);
  assert.match(gate, /else if \(status === 'error' && permissionGranted\) \{\s*void openSettings\(\);/);
  assert.match(gate, /nextState === 'active'\) void checkPermission\(\)/);
  assert.match(gate, /Autoriser votre localisation/);
  assert.match(gate, /Cette application utilise votre position pour afficher les boutiques près de chez vous et permettre aux vendeurs de gérer la livraison de vos commandes\. De plus, elle détecte automatiquement votre zone pour vous offrir une expérience optimale\./);
  assert.match(gate, /Autoriser la localisation/);
  assert.match(gate, /Continuer sans autorisation/);
  assert.match(gate, /hasContinuedWithoutLocation/);
  assert.match(gate, /markContinuedWithoutLocation/);
  assert.match(gate, /Browser settings cannot be opened from a webpage/);
  assert.match(gate, /browser-location-help/);
  assert.match(gate, /Réessayer/);
  assert.match(gate, /enableNetworkProviderAsync/);
  assert.match(gate, /Activer le GPS/);
  assert.match(gate, /Localisation désactivée/);
  assert.match(gate, /TEKO n’a pas pu obtenir la position de votre téléphone/);
  assert.match(locationHelper, /getBrowserLocationPermissionState/);
  assert.match(locationHelper, /navigator\.geolocation\.getCurrentPosition/);
  assert.doesNotMatch(gate, /Recherche de votre position|L’autorisation est nécessaire|TEKO ne suit pas/);
  assert.doesNotMatch(gate, /requestBackgroundPermissionsAsync|watchPositionAsync/);
});

test('native system permission uses the supplied explanation before any custom refusal page', () => {
  assert.match(appConfig, /locationWhenInUsePermission/);
  assert.match(appConfig, /Cette application utilise votre position pour afficher les boutiques près de chez vous/);
  assert.match(privacy, /La position actuelle du compte est accessible uniquement aux administrateurs TEKO disposant de l’autorisation de sécurité/);
});

test('login and registration continue without GPS and include it when permission is already granted', () => {
  assert.match(locationHelper, /getCurrentPositionAsync/);
  assert.match(locationHelper, /hasServicesEnabledAsync/);
  assert.match(locationHelper, /getLastKnownPositionAsync/);
  assert.match(locationHelper, /reverseGeocodeAsync/);
  assert.match(locationHelper, /getOptionalCurrentLocationPayload/);
  assert.match(cart, /body: \{ email: normalizedEmail, password: String\(pass \|\| ''\), device, location \}/);
  assert.match(cart, /referralCode: String\(account\.referralCode \|\| ''\)\.trim\(\),\s+device,\s+location,/);
  assert.match(cart, /referralCode: String\(profile\.referralCode \|\| ''\)\.trim\(\),\s+device,\s+location,/);
  assert.match(app, /updateCurrentLocation\(currentLocation, \{ registerDevice: true \}\)/);
  assert.equal((api.match(/const currentLocation = normalizeCurrentLocation\(body\.location\)/g) || []).length, 3);
  assert.doesNotMatch(api, /requireCurrentLocation|LOCATION_REQUIRED/);
  assert.match(cart, /updateCurrentLocation = useCallback/);
});

test('the API overwrites one current account position and limits precise access to security roles', () => {
  assert.match(api, /persistCurrentLocation\(client, account\.id, currentLocation\)/);
  assert.match(api, /persistCurrentLocation\(pool, user\.id, body\.location\)/);
  assert.match(api, /currentLocation: publicCurrentLocation\(row\)/);
  assert.match(api, /function publicCurrentLocation\(row\)/);
  assert.match(schema, /current_location_latitude double precision/);
  assert.match(schema, /current_location_consent_at timestamptz/);
  assert.doesNotMatch(schema, /teko_location_history/);
  assert.match(adminRoutes, /includeLocation: hasAdminPermission\(user, 'security\.read'\)/);
});

test('security alerts use IP estimates and only city or region from the reported device', () => {
  assert.match(telegram, /Lieu estimé via IP/);
  assert.match(telegram, /Ville\/région déclarée par l’appareil \(non vérifiée\)/);
  assert.doesNotMatch(telegram, /latitude|longitude/);
});
