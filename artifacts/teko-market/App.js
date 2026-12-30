import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, AppState, Linking, Platform, View, Text, Image, Animated } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { StatusBar } from 'expo-status-bar';
import { Asset } from 'expo-asset';
import { createNavigationContainerRef, NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { initialWindowMetrics, SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { ErrorBoundary } from './components/ErrorBoundary';
import { CartProvider, useCart } from './src/cart';
import { reportClientRenderError } from './src/tekoApi';
import { colors } from './src/theme';
import { BackButton } from './src/components/BackButton';
import NetworkBoundary from './src/components/NetworkBoundary';
import AppUpdateGate from './src/components/AppUpdateGate';
import AdminNotificationPopup from './src/components/AdminNotificationPopup';
import { primeAppUpdatePolicy } from './src/appUpdateManager.mjs';
import { getAuthStartRoute } from './src/authStartRoute.mjs';
import { registerAuthRedirectHandler } from './src/authNavigation.mjs';
import { ClientTabScrollProvider } from './src/clientTabScroll';
import ClientTabBar from './src/ClientTabBar';
import { startupImageSources } from './src/startupImages';
import { requestFirstLaunchNotificationPermission } from './src/localNotifications';
import LocationPermissionGate from './src/components/LocationPermissionGate';
import {
  addRemotePushResponseListener,
  clearLastRemotePushResponse,
  getLastRemotePushResponse,
} from './src/remotePushNotifications';
import { getNotificationDestination } from './src/notificationNavigation.mjs';
import { syncAppVisualIdentity } from './src/appVisualIdentity.mjs';
import { clearImagePickerRequest, readImagePickerRequest } from './src/imagePickerRecovery.mjs';
import HomeScreen from './src/screens/HomeScreen';
import MarketScreen from './src/screens/MarketScreen';
import CartScreen from './src/screens/CartScreen';
import TrackingScreen from './src/screens/TrackingScreen';
import SellerScreen from './src/screens/SellerScreen';
import CourierScreen from './src/screens/CourierScreen';
import CategoryScreen from './src/screens/CategoryScreen';
import ProductScreen from './src/screens/ProductScreen';
import SellerProfileScreen from './src/screens/SellerProfileScreen';
import { SellerKyc, SellerShop, SellerProducts, SellerProductForm, SellerAds, SellerCodes, SellerCert, SellerReviews } from './src/screens/SellerScreens';
import { SellerTools, SellerTransactions, SellerWallet, SellerOrderDetailScreen } from './src/screens/SellerFinanceScreens';
import SellerAnalyticsScreen from './src/screens/SellerAnalyticsScreen';
import { SellerWithdrawalAccount } from './src/screens/SellerWithdrawalScreens';
import { ClientTransactionsScreen } from './src/screens/ClientTransactionsScreen';
import { SellerPersonalInfoScreen, SellerShopDetailsScreen } from './src/screens/SellerManagementScreens';
import SellerStorageScreen from './src/screens/SellerStorageScreen';
import CheckoutScreen from './src/screens/CheckoutScreen';
import DeliveryAddressesScreen from './src/screens/DeliveryAddressesScreen';
import { LoginScreen, RegisterScreen, ForgotScreen, GoogleCompleteScreen } from './src/screens/AuthScreens';
import RoleScreen from './src/screens/RoleScreen';
import SupportScreen from './src/screens/SupportScreen';
import ContactScreen from './src/screens/ContactScreen';
import ReferralWalletScreen from './src/screens/ReferralWalletScreen';
import LoyaltyWheelScreen from './src/screens/LoyaltyWheelScreen';
import NegotiationChatScreen from './src/screens/NegotiationChatScreen';
import NegotiationsInboxScreen from './src/screens/NegotiationsInboxScreen';
import { FavoritesScreen, OrdersScreen, NotificationsScreen, SettingsScreen, ChangePasswordScreen, ProfileEditScreen, LegalInfoScreen, ProfileScreen } from './src/screens/InfoScreens';
import CustomerAuthRequiredScreen from './src/screens/CustomerAuthRequiredScreen';
import OnboardingScreen from './src/screens/OnboardingScreen';
import ConnectedDevicesScreen from './src/screens/ConnectedDevicesScreen';

const Stack = createNativeStackNavigator();
const Tab = createBottomTabNavigator();
const navigationRef = createNavigationContainerRef();

function ReferralWalletRoute(props) {
  return (
    <ErrorBoundary onError={(error, stack) => reportClientRenderError(error, stack, 'referral-wallet')}>
      <ReferralWalletScreen {...props} />
    </ErrorBoundary>
  );
}

function LoyaltyWheelRoute(props) {
  return (
    <ErrorBoundary onError={(error, stack) => reportClientRenderError(error, stack, 'loyalty-wheel')}>
      <LoyaltyWheelScreen {...props} />
    </ErrorBoundary>
  );
}

function CustomerProtectedRoute({ component: Component, target, ...props }) {
  const { user } = useCart();
  return user?.id
    ? <Component {...props} />
    : <CustomerAuthRequiredScreen {...props} target={target} />;
}

const CustomerCartStackRoute = (props) => <CustomerProtectedRoute {...props} component={CartScreen} target="Panier" />;
const CustomerFavoritesRoute = (props) => <CustomerProtectedRoute {...props} component={FavoritesScreen} target="Favoris" />;
const CustomerCheckoutRoute = (props) => <CustomerProtectedRoute {...props} component={CheckoutScreen} target="Checkout" />;
const CustomerAddressesRoute = (props) => <CustomerProtectedRoute {...props} component={DeliveryAddressesScreen} target="DeliveryAddresses" />;
const CustomerTrackingRoute = (props) => <CustomerProtectedRoute {...props} component={TrackingScreen} target="Tracking" />;
const CustomerNotificationsRoute = (props) => <CustomerProtectedRoute {...props} component={NotificationsScreen} target="Notifications" />;
const CustomerTransactionsRoute = (props) => <CustomerProtectedRoute {...props} component={ClientTransactionsScreen} target="ClientTransactions" />;
const CustomerConnectedDevicesRoute = (props) => <CustomerProtectedRoute {...props} component={ConnectedDevicesScreen} target="ConnectedDevices" />;
const CustomerSettingsRoute = (props) => <CustomerProtectedRoute {...props} component={SettingsScreen} target="Settings" />;
const CustomerChangePasswordRoute = (props) => <CustomerProtectedRoute {...props} component={ChangePasswordScreen} target="ChangePassword" />;
const CustomerProfileEditRoute = (props) => <CustomerProtectedRoute {...props} component={ProfileEditScreen} target="ProfileEdit" />;
const CustomerReferralWalletRoute = (props) => <CustomerProtectedRoute {...props} component={ReferralWalletRoute} target="ReferralWallet" />;
const CustomerLoyaltyWheelRoute = (props) => <CustomerProtectedRoute {...props} component={LoyaltyWheelRoute} target="LoyaltyWheel" />;
const CustomerNegotiationsInboxRoute = (props) => <CustomerProtectedRoute {...props} component={NegotiationsInboxScreen} target="NegotiationsInbox" />;
const CustomerNegotiationChatRoute = (props) => <CustomerProtectedRoute {...props} component={NegotiationChatScreen} target="NegotiationChat" />;

function CustomerOrdersTab(props) {
  const { user } = useCart();
  return user?.id
    ? <OrdersScreen {...props} />
    : <CustomerAuthRequiredScreen {...props} target="Commandes" />;
}

function CustomerAccountTab(props) {
  const { user } = useCart();
  return user?.id
    ? <ProfileScreen {...props} />
    : <CustomerAuthRequiredScreen {...props} target="Profil" />;
}

function CustomerCartTab(props) {
  const { user } = useCart();
  return user?.id
    ? <CartScreen {...props} isTabScreen />
    : <CustomerAuthRequiredScreen {...props} target="Panier" />;
}

function ClientTabs() {
  const insets = useSafeAreaInsets();
  const [scrolling, setScrolling] = useState(false);
  const scrollEndTimer = useRef(null);
  const reportScroll = useCallback(() => {
    setScrolling(true);
    clearTimeout(scrollEndTimer.current);
    scrollEndTimer.current = setTimeout(() => setScrolling(false), 550);
  }, []);
  useEffect(() => () => clearTimeout(scrollEndTimer.current), []);
  const contentUnderSystemBar = { sceneStyle: { paddingBottom: 0 } };
  return (
    <ClientTabScrollProvider value={reportScroll}>
      <Tab.Navigator
        initialRouteName="Accueil"
        detachInactiveScreens={Platform.OS !== 'web'}
        screenOptions={{
          headerShown: false,
          sceneStyle: { paddingBottom: 82 + insets.bottom, backgroundColor: colors.canvas },
        }}
        tabBar={(props) => (
          <ClientTabBar
            {...props}
            insets={insets}
            compact={scrolling}
          />
        )}
      >
      <Tab.Screen name="Accueil" component={HomeScreen} options={contentUnderSystemBar} />
      <Tab.Screen name="Market" component={MarketScreen} options={contentUnderSystemBar} />
      <Tab.Screen name="Commandes" component={CustomerOrdersTab} />
      <Tab.Screen
        name="Panier"
        component={CustomerCartTab}
        options={{
          ...contentUnderSystemBar,
          tabBarLabel: 'Panier',
          tabBarAccessibilityLabel: 'Panier',
          title: 'Panier',
        }}
      />
      <Tab.Screen name="Profil" component={CustomerAccountTab} options={contentUnderSystemBar} />
      </Tab.Navigator>
    </ClientTabScrollProvider>
  );
}

const T = (title) => ({ title });
const NH = { headerShown: false };
const linking = {
  prefixes: ['teko://', 'tg.teko.app://', 'https://share.myteko.africa'],
  config: {
    screens: {
      SellerProfile: 'boutique/:id',
    },
  },
};

const MIN_SPLASH_DURATION_MS = 1000;

function Splash({ sessionChecked, onDone }) {
  const progress = useRef(new Animated.Value(0)).current;
  const [progressValue, setProgressValue] = useState(0);
  const [progressWidth, setProgressWidth] = useState(0);
  const [assetsLoaded, setAssetsLoaded] = useState(false);

  useEffect(() => {
    const startedAt = Date.now();
    const totalTasks = startupImageSources.length + 2;
    let completed = 0;
    let failed = 0;
    let cancelled = false;
    let completionTimer;

    const advanceProgress = () => {
      completed += 1;
      if (!cancelled) setProgressValue(Math.min(0.95, completed / totalTasks));
    };

    const imageTasks = startupImageSources.map(async (source) => {
      try {
        await Asset.fromModule(source).downloadAsync();
      } catch (error) {
        failed += 1;
      } finally {
        advanceProgress();
      }
    });

    const updateTask = primeAppUpdatePolicy().finally(advanceProgress);

    Promise.all([...imageTasks, updateTask]).then(() => {
      if (failed) console.warn(`TEKO n’a pas pu précharger ${failed} image(s).`);
      const remaining = Math.max(0, MIN_SPLASH_DURATION_MS - (Date.now() - startedAt));
      completionTimer = setTimeout(() => {
        if (!cancelled) {
          setAssetsLoaded(true);
        }
      }, remaining);
    });

    return () => {
      cancelled = true;
      clearTimeout(completionTimer);
    };
  }, []);

  useEffect(() => {
    if (assetsLoaded && sessionChecked) {
      setProgressValue(1);
    }
  }, [assetsLoaded, sessionChecked]);

  useEffect(() => {
    const animation = Animated.timing(progress, {
      toValue: progressValue,
      duration: 160,
      useNativeDriver: false,
    });
    animation.start();
    return () => animation.stop();
  }, [progress, progressValue]);

  useEffect(() => {
    if (!assetsLoaded || !sessionChecked) return undefined;
    const openingTimer = setTimeout(onDone, 220);
    return () => clearTimeout(openingTimer);
  }, [assetsLoaded, sessionChecked, onDone]);

  const fillWidth = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [0, progressWidth],
  });

  return (
    <View style={splashStyles.screen}>
      <View style={splashStyles.brand}>
        <Image
          source={require('./assets/icon.png')}
          style={splashStyles.logo}
          resizeMode="contain"
          accessibilityLabel="Logo de TEKO"
        />
      </View>
      <View style={splashStyles.loading}>
        <View
          style={splashStyles.progressTrack}
          onLayout={(event) => setProgressWidth(event.nativeEvent.layout.width)}
          accessibilityRole="progressbar"
          accessibilityLabel="Chargement des images de TEKO"
          accessibilityValue={{ min: 0, max: 100, now: Math.round(progressValue * 100) }}
        >
          <Animated.View style={[splashStyles.progressFill, { width: fillWidth }]} />
        </View>
      </View>
    </View>
  );
}

const splashStyles = {
  screen: { flex: 1, backgroundColor: colors.white, alignItems: 'center', justifyContent: 'center' },
  brand: { alignItems: 'center' },
  logo: { width: 144, height: 144 },
  loading: { position: 'absolute', left: 28, right: 28, bottom: 48, gap: 10 },
  progressTrack: { height: 5, overflow: 'hidden', borderRadius: 3, backgroundColor: '#E7E9E7' },
  progressFill: { height: '100%', borderRadius: 3, backgroundColor: colors.green },
};
function AppNavigation({ onboardingCompleted, onOnboardingCompleted }) {
  const {
    user,
    updateSettings,
    registerPushDevice,
    updateCurrentLocation,
    claimNextNotificationPopup,
    notifs,
  } = useCart();
  useEffect(() => registerAuthRedirectHandler((params) => {
    if (navigationRef.isReady()) navigationRef.navigate('Login', params);
  }), []);
  const initialRouteName = getAuthStartRoute(user);
  const sessionKey = user?.id ? `user-${user.id}` : 'anonymous';
  const locationGateRef = useRef(null);
  const locationFlowEnabled = Boolean(onboardingCompleted || user?.id);
  const [locationReady, setLocationReady] = useState(false);
  const [locationFlowResolved, setLocationFlowResolved] = useState(false);
  const [currentLocation, setCurrentLocation] = useState(null);
  const [pushPermissionGranted, setPushPermissionGranted] = useState(false);
  const [readySessionKey, setReadySessionKey] = useState(null);
  const [pendingPushResponse, setPendingPushResponse] = useState(null);
  const [pendingImageRecovery, setPendingImageRecovery] = useState(null);
  const handledPushResponseId = useRef(null);
  const imageRecoveryInProgress = useRef(false);
  const handleLocationReady = useCallback((location) => {
    setCurrentLocation(location);
    setLocationReady(true);
    setLocationFlowResolved(true);
  }, []);
  const handleLocationBlocked = useCallback(() => {
    setLocationReady(false);
  }, []);
  const handleLocationSkipped = useCallback(() => {
    setLocationFlowResolved(true);
  }, []);
  const completeOnboarding = useCallback(async (destination, navigation) => {
    const permissionRequest = locationGateRef.current?.startFromUserGesture();
    onOnboardingCompleted();
    navigation.replace(destination);
    void permissionRequest;
  }, [onOnboardingCompleted]);

  useEffect(() => {
    if (!locationReady || !user?.id || !currentLocation) return undefined;
    void updateCurrentLocation(currentLocation, { registerDevice: true }).catch(() => {
      // Location access remains device-controlled; a temporary API outage must not trap the marketplace.
    });
    return undefined;
  }, [currentLocation, locationReady, updateCurrentLocation, user?.id]);

  useEffect(() => {
    if (!locationFlowResolved || readySessionKey !== sessionKey) return undefined;
    let active = true;
    requestFirstLaunchNotificationPermission()
      .then((permission) => {
        if (active) setPushPermissionGranted(Boolean(permission.granted));
        if (
          active
          && user?.id
          && !permission.granted
          && !permission.deferred
          && !permission.unavailable
        ) {
          updateSettings({ notifications: false, promotions: false }, { silent: true });
        }
      })
      .catch(() => {});
    return () => { active = false; };
  }, [locationFlowResolved, readySessionKey, sessionKey, user?.id, updateSettings]);
  useEffect(() => {
    if (user?.id && pushPermissionGranted) void registerPushDevice();
  }, [user?.id, pushPermissionGranted, registerPushDevice]);
  const recoverPendingImagePicker = useCallback(async () => {
    if (Platform.OS !== 'android' || !navigationRef.isReady() || imageRecoveryInProgress.current) return;
    imageRecoveryInProgress.current = true;
    try {
      const result = await ImagePicker.getPendingResultAsync();
      if (!result) return;
      const request = await readImagePickerRequest();
      if (!request) return;
      await clearImagePickerRequest();
      if (!('assets' in result) || result.canceled || !Array.isArray(result.assets) || result.assets.length === 0) return;
      const assets = result.assets
        .filter((asset) => typeof asset?.uri === 'string' && asset.uri.length > 0)
        .map((asset) => ({
          uri: asset.uri,
          mimeType: asset.mimeType || null,
          fileName: asset.fileName || null,
          fileSize: Number.isFinite(asset.fileSize) ? asset.fileSize : null,
        }));
      if (assets.length) setPendingImageRecovery({ request, assets });
    } catch {
      await clearImagePickerRequest();
    } finally {
      imageRecoveryInProgress.current = false;
    }
  }, []);
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void recoverPendingImagePicker();
    });
    return () => subscription.remove();
  }, [recoverPendingImagePicker]);
  const handlePushResponse = useCallback((response) => {
    if (!response) return;
    const responseId = response.notification?.request?.identifier || null;
    if (responseId && responseId === handledPushResponseId.current) return;
    if (responseId) handledPushResponseId.current = responseId;
    setPendingPushResponse({
      id: responseId,
      data: response.notification?.request?.content?.data || {},
    });
    void clearLastRemotePushResponse().catch(() => {});
  }, []);
  const navigateFromAdminPopup = useCallback((destination) => {
    if (!destination) return;
    if (destination.type === 'external') {
      void Linking.openURL(destination.url).catch(() => {
        Alert.alert('Lien indisponible', 'Ce lien ne peut pas être ouvert sur cet appareil.');
      });
      return;
    }
    if (navigationRef.isReady()) {
      navigationRef.navigate(destination.routeName, destination.params);
    }
  }, []);
  useEffect(() => {
    const subscription = addRemotePushResponseListener(handlePushResponse);
    void getLastRemotePushResponse().then(handlePushResponse).catch(() => {});
    return () => subscription.remove();
  }, [handlePushResponse]);
  useEffect(() => {
    if (!pendingPushResponse || !locationFlowResolved || readySessionKey !== sessionKey || !navigationRef.isReady()) return;
    if (!user?.id) {
      navigationRef.navigate('Login');
      return;
    }
    const destination = getNotificationDestination(pendingPushResponse.data, user);
    navigationRef.navigate(destination.routeName, destination.params);
    setPendingPushResponse(null);
  }, [locationFlowResolved, pendingPushResponse, readySessionKey, sessionKey, user]);
  useEffect(() => {
    if (!pendingImageRecovery || readySessionKey !== sessionKey || !navigationRef.isReady()) return;
    if (!user?.id) {
      setPendingImageRecovery(null);
      return;
    }
    navigationRef.navigate(pendingImageRecovery.request.screen, {
      ...(pendingImageRecovery.request.params || {}),
      imagePickerRecovery: {
        assets: pendingImageRecovery.assets,
        field: pendingImageRecovery.request.field || null,
      },
    });
    setPendingImageRecovery(null);
  }, [pendingImageRecovery, readySessionKey, sessionKey, user?.id]);
  return (
    <>
      <NavigationContainer
          key={sessionKey}
          ref={navigationRef}
          onReady={() => {
            setReadySessionKey(sessionKey);
            void recoverPendingImagePicker();
          }}
          linking={linking}
        >
          <StatusBar style="auto" />
          <Stack.Navigator
            initialRouteName={initialRouteName}
            screenOptions={({ navigation, route }) => ({
              headerBackVisible: false,
              headerTitleAlign: 'center',
              headerLeft: ({ canGoBack }) => {
                if (!canGoBack || ['SellerTransactions', 'SellerAnalytics'].includes(route.name)) return null;
                return <BackButton onPress={() => navigation.goBack()} />;
              },
            })}
          >
          <Stack.Screen name="Onboarding" options={NH}>
            {(screenProps) => (
              <OnboardingScreen
                {...screenProps}
                onComplete={(destination) => completeOnboarding(destination, screenProps.navigation)}
              />
            )}
          </Stack.Screen>
          <Stack.Screen name="Login" component={LoginScreen} options={NH} />
          <Stack.Screen name="Role" component={RoleScreen} options={NH} />
          <Stack.Screen name="Register" component={RegisterScreen} options={NH} />
          <Stack.Screen name="GoogleComplete" component={GoogleCompleteScreen} options={NH} />
          <Stack.Screen name="Forgot" component={ForgotScreen} options={NH} />
          <Stack.Screen name="Client" component={ClientTabs} options={{ headerShown: false }} />
          <Stack.Screen name="Cart" component={CustomerCartStackRoute} options={NH} />
          <Stack.Screen name="Favoris" component={CustomerFavoritesRoute} options={NH} />
          <Stack.Screen name="Category" component={CategoryScreen} options={T('Produits')} />
          <Stack.Screen name="Product" component={ProductScreen} options={T('Détail du produit')} />
          <Stack.Screen name="SellerProfile" component={SellerProfileScreen} options={T('Boutique')} />
          <Stack.Screen name="Certification" component={SellerCert} options={T('Certification')} />
          <Stack.Screen name="Checkout" component={CustomerCheckoutRoute} options={NH} />
          <Stack.Screen name="DeliveryAddresses" component={CustomerAddressesRoute} options={NH} />
          <Stack.Screen name="Tracking" component={CustomerTrackingRoute} options={T('Suivi de livraison')} />
          <Stack.Screen name="Notifications" component={CustomerNotificationsRoute} options={T('Notifications')} />
          <Stack.Screen name="ClientTransactions" component={CustomerTransactionsRoute} options={NH} />
          <Stack.Screen name="ConnectedDevices" component={CustomerConnectedDevicesRoute} options={NH} />
          <Stack.Screen name="Support" component={SupportScreen} options={T('Assistance')} />
          <Stack.Screen name="Settings" component={CustomerSettingsRoute} options={NH} />
          <Stack.Screen name="ChangePassword" component={CustomerChangePasswordRoute} options={NH} />
          <Stack.Screen name="ProfileEdit" component={CustomerProfileEditRoute} options={NH} />
          <Stack.Screen name="LegalInfo" component={LegalInfoScreen} options={({ route }) => T(route.params?.type === 'terms' ? 'Conditions d’utilisation' : route.params?.type === 'privacy' ? 'Politique de confidentialité' : 'À propos de TEKO')} />
          <Stack.Screen name="ReferralWallet" component={CustomerReferralWalletRoute} options={NH} />
          <Stack.Screen name="LoyaltyWheel" component={CustomerLoyaltyWheelRoute} options={NH} />
          <Stack.Screen name="NegotiationsInbox" component={CustomerNegotiationsInboxRoute} options={NH} />
          <Stack.Screen name="NegotiationChat" component={CustomerNegotiationChatRoute} options={NH} />
          <Stack.Screen name="Contact" component={ContactScreen} options={T('Aide et Assistance')} />
          <Stack.Screen name="Vendeur" component={SellerScreen} options={{ headerShown: false }} />
          <Stack.Screen name="SellerKyc" component={SellerKyc} options={NH} />
          <Stack.Screen name="SellerShop" component={SellerShop} options={T('Ma boutique')} />
          <Stack.Screen name="SellerShopDetails" component={SellerShopDetailsScreen} options={T('Compléter ma boutique')} />
          <Stack.Screen name="SellerLocations" component={SellerShop} initialParams={{ initialStep: 4 }} options={T('Ma boutique')} />
          <Stack.Screen name="SellerStorage" component={SellerStorageScreen} options={T('Stockage et médias')} />
          <Stack.Screen name="SellerPersonalInfo" component={SellerPersonalInfoScreen} options={NH} />
          <Stack.Screen name="SellerProducts" component={SellerProducts} options={T('Mes produits')} />
          <Stack.Screen
            name="SellerProductForm"
            component={SellerProductForm}
            options={{ headerShown: false }}
          />
          <Stack.Screen name="SellerAds" component={SellerAds} options={T('TEKO Ads')} />
          <Stack.Screen name="SellerCodes" component={SellerCodes} options={T('Codes de réduction')} />
          <Stack.Screen name="SellerReviews" component={SellerReviews} options={T('Avis clients')} />
          <Stack.Screen name="SellerTransactions" component={SellerTransactions} options={NH} />
          <Stack.Screen name="SellerOrderDetail" component={SellerOrderDetailScreen} options={NH} />
          <Stack.Screen name="SellerWallet" component={SellerWallet} options={NH} />
          <Stack.Screen name="SellerWithdrawalAccount" component={SellerWithdrawalAccount} options={NH} />
          <Stack.Screen name="SellerAnalytics" component={SellerAnalyticsScreen} options={NH} />
          <Stack.Screen name="SellerTools" component={SellerTools} options={T('Menu vendeur')} />
          <Stack.Screen name="Livreur" component={CourierScreen} options={T('Espace livreur')} />
          </Stack.Navigator>
      </NavigationContainer>
      <AdminNotificationPopup
        userId={user?.id}
        userRole={user?.role}
        ready={Boolean(user?.id && locationFlowResolved && readySessionKey === sessionKey)}
        triggerKey={notifs[0]?.id || ''}
        onClaim={claimNextNotificationPopup}
        onNavigate={navigateFromAdminPopup}
      />
      <LocationPermissionGate
        ref={locationGateRef}
        enabled={locationFlowEnabled}
        onLocationReady={handleLocationReady}
        onLocationBlocked={handleLocationBlocked}
        onLocationSkipped={handleLocationSkipped}
      />
    </>
  );
}

export default function App() {
  useEffect(() => {
    void syncAppVisualIdentity();
    const interval = setInterval(() => void syncAppVisualIdentity(), 30 * 60 * 1000);
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void syncAppVisualIdentity();
    });
    return () => {
      clearInterval(interval);
      subscription.remove();
    };
  }, []);
  return (
    <SafeAreaProvider initialMetrics={initialWindowMetrics}>
      <CartProvider>
        <AppContent />
      </CartProvider>
    </SafeAreaProvider>
  );
}

function AppContent() {
  const { sessionChecked, user, restoreSession } = useCart();
  const [ready, setReady] = useState(false);
  const [onboardingCompleted, setOnboardingCompleted] = useState(false);
  const [networkRetryCount, setNetworkRetryCount] = useState(0);
  const handleOnboardingCompleted = useCallback(() => {
    setOnboardingCompleted(true);
  }, []);
  const handleConnectionAvailable = useCallback(() => {
    setNetworkRetryCount((count) => count + 1);
  }, []);
  useEffect(() => {
    if (networkRetryCount > 0 && sessionChecked && !user?.id) void restoreSession();
  }, [networkRetryCount, sessionChecked, user?.id, restoreSession]);
  return (
    <NetworkBoundary onConnectionAvailable={handleConnectionAvailable}>
      {!ready ? (
        <>
          <StatusBar style="light" />
          <Splash
            sessionChecked={sessionChecked}
            onDone={() => setReady(true)}
          />
        </>
      ) : (
        <AppUpdateGate networkRetryCount={networkRetryCount}>
          <AppNavigation
            onboardingCompleted={onboardingCompleted}
            onOnboardingCompleted={handleOnboardingCompleted}
          />
        </AppUpdateGate>
      )}
    </NetworkBoundary>
  );
}
