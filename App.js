import React, { useCallback, useEffect, useRef, useState } from 'react';
import { View, Text, Image, Animated } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { initialWindowMetrics, SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { CartProvider, useCart } from './src/cart';
import { colors } from './src/theme';
import { ClientTabScrollProvider } from './src/clientTabScroll';
import RoleScreen from './src/screens/RoleScreen';
import HomeScreen from './src/screens/HomeScreen';
import CartScreen from './src/screens/CartScreen';
import TrackingScreen from './src/screens/TrackingScreen';
import SellerScreen from './src/screens/SellerScreen';
import CourierScreen from './src/screens/CourierScreen';
import CategoryScreen from './src/screens/CategoryScreen';
import ProductScreen from './src/screens/ProductScreen';
import SellerProfileScreen from './src/screens/SellerProfileScreen';
import { SellerKyc, SellerShop, SellerProducts, SellerProductForm, SellerAds, SellerCodes, SellerCert, SellerReviews } from './src/screens/SellerScreens';
import { SellerTools, SellerTransactions, SellerWallet } from './src/screens/SellerFinanceScreens';
import SellerAnalyticsScreen from './src/screens/SellerAnalyticsScreen';
import { SellerWithdrawal, SellerWithdrawalAccount } from './src/screens/SellerWithdrawalScreens';
import { SellerLocationsScreen, SellerPersonalInfoScreen, SellerShopDetailsScreen } from './src/screens/SellerManagementScreens';
import SellerStorageScreen from './src/screens/SellerStorageScreen';
import CheckoutScreen from './src/screens/CheckoutScreen';
import { LoginScreen, RegisterScreen, ForgotScreen } from './src/screens/AuthScreens';
import SupportScreen from './src/screens/SupportScreen';
import InviteScreen from './src/screens/InviteScreen';
import ContactScreen from './src/screens/ContactScreen';
import ReferralWalletScreen from './src/screens/ReferralWalletScreen';
import { FavoritesScreen, OrdersScreen, NotificationsScreen, SettingsScreen, ChangePasswordScreen, ProfileEditScreen, LegalInfoScreen, ProfileScreen } from './src/screens/InfoScreens';

const Stack = createNativeStackNavigator();
const Tab = createBottomTabNavigator();
const icons = { Accueil: 'home-outline', Panier: 'cart-outline', Commandes: 'receipt-outline', Profil: 'person-outline' };

function ClientTabs() {
  const { count } = useCart();
  const insets = useSafeAreaInsets();
  const [scrolling, setScrolling] = useState(false);
  const scrollEndTimer = useRef(null);
  const reportScroll = useCallback(() => {
    setScrolling(true);
    clearTimeout(scrollEndTimer.current);
    scrollEndTimer.current = setTimeout(() => setScrolling(false), 550);
  }, []);
  useEffect(() => () => clearTimeout(scrollEndTimer.current), []);
  return (
    <ClientTabScrollProvider value={reportScroll}>
      <Tab.Navigator screenOptions={({ route }) => ({
      headerShown: false,
      tabBarStyle: {
        position: 'absolute',
        left: scrolling ? 42 : 22,
        right: scrolling ? 42 : 22,
        bottom: Math.max(14, insets.bottom + 10) + (scrolling ? 13 : 0),
        height: scrolling ? 40 : 66,
        paddingTop: scrolling ? 1 : 7,
        paddingBottom: scrolling ? 1 : 7,
        borderTopWidth: 0,
        borderRadius: 26,
        borderWidth: 1,
        borderColor: '#E8E9E3',
        backgroundColor: '#F5F5EF',
        elevation: 12,
        shadowColor: colors.black,
        shadowOpacity: 0.14,
        shadowRadius: 14,
        shadowOffset: { width: 0, height: 5 },
      },
      tabBarActiveTintColor: colors.black,
      tabBarInactiveTintColor: colors.black,
      tabBarLabel: ({ focused }) => focused ? null : (
        <Text style={{ color: colors.black, fontSize: scrolling ? 8 : 10, fontWeight: '700' }}>
          {route.name}
        </Text>
      ),
      tabBarAccessibilityLabel: route.name,
      tabBarLabelStyle: { color: colors.black },
      tabBarItemStyle: { paddingVertical: scrolling ? 0 : 1 },
      tabBarIcon: ({ focused }) => (
        <View style={{
          width: focused ? (scrolling ? 24 : 38) : (scrolling ? 18 : 32),
          height: focused ? (scrolling ? 24 : 38) : (scrolling ? 18 : 32),
          borderRadius: 12,
          backgroundColor: focused ? '#DDF2BE' : 'transparent',
          alignItems: 'center',
          justifyContent: 'center',
        }}>
          <Ionicons name={icons[route.name]} size={focused ? (scrolling ? 20 : 27) : (scrolling ? 15 : 21)} color={colors.black} />
        </View>
      ),
    })}
    sceneContainerStyle={{ paddingBottom: 82 + insets.bottom }}
    tabBarHideOnKeyboard>
      <Tab.Screen name="Accueil" component={HomeScreen} />
      <Tab.Screen name="Panier" component={CartScreen} options={{ tabBarBadge: count || undefined, tabBarBadgeStyle: { backgroundColor: colors.green, color: colors.black } }} />
      <Tab.Screen name="Commandes" component={OrdersScreen} />
      <Tab.Screen name="Profil" component={ProfileScreen} />
      </Tab.Navigator>
    </ClientTabScrollProvider>
  );
}

const T = (title) => ({ title });
const NH = { headerShown: false };
const linking = {
  prefixes: ['teko://'],
  config: {
    screens: {
      SellerProfile: 'boutique/:id',
    },
  },
};

// Écran de démarrage animé : la marketplace s'affiche ensuite directement.
function Splash({ onDone }) {
  const a = useRef(new Animated.Value(0)).current;
  useEffect(() => { Animated.timing(a, { toValue: 1, duration: 900, useNativeDriver: true }).start(); const id = setTimeout(onDone, 1900); return () => clearTimeout(id); }, []);
  return (
    <View style={{ flex: 1, backgroundColor: colors.white, alignItems: 'center', justifyContent: 'center' }}>
      <Animated.View style={{ alignItems: 'center', opacity: a, transform: [{ scale: a.interpolate({ inputRange: [0, 1], outputRange: [0.8, 1] }) }] }}>
        <Image
          source={require('./assets/teko-logo.png')}
          style={{ width: 300, height: 150 }}
          resizeMode="contain"
          accessibilityLabel="Logo TEKO"
        />
        <Text style={{ color: colors.forest, marginTop: 8 }}>La marketplace du Togo</Text>
      </Animated.View>
    </View>
  );
}
export default function App() {
  const [ready, setReady] = useState(false);
  if (!ready) return <><StatusBar style="light" /><Splash onDone={() => setReady(true)} /></>;
  return (
    <SafeAreaProvider initialMetrics={initialWindowMetrics}>
      <CartProvider>
        <NavigationContainer linking={linking}>
          <StatusBar style="auto" />
          <Stack.Navigator initialRouteName="Client">
          <Stack.Screen name="Role" component={RoleScreen} options={{ headerShown: false }} />
          <Stack.Screen name="Login" component={LoginScreen} options={NH} />
          <Stack.Screen name="Register" component={RegisterScreen} options={NH} />
          <Stack.Screen name="Forgot" component={ForgotScreen} options={NH} />
          <Stack.Screen name="Client" component={ClientTabs} options={{ headerShown: false }} />
          <Stack.Screen name="Favoris" component={FavoritesScreen} options={T('Mes favoris')} />
          <Stack.Screen name="Category" component={CategoryScreen} options={T('Produits')} />
          <Stack.Screen name="Product" component={ProductScreen} options={T('Détail du produit')} />
          <Stack.Screen name="SellerProfile" component={SellerProfileScreen} options={T('Boutique')} />
          <Stack.Screen name="Certification" component={SellerCert} options={T('Certification')} />
          <Stack.Screen name="Checkout" component={CheckoutScreen} options={T('Commande')} />
          <Stack.Screen name="Tracking" component={TrackingScreen} options={T('Suivi de livraison')} />
          <Stack.Screen name="Notifications" component={NotificationsScreen} options={T('Notifications')} />
          <Stack.Screen name="Support" component={SupportScreen} options={T('Assistance')} />
          <Stack.Screen name="Settings" component={SettingsScreen} options={NH} />
          <Stack.Screen name="ChangePassword" component={ChangePasswordScreen} options={NH} />
          <Stack.Screen name="ProfileEdit" component={ProfileEditScreen} options={T('Modifier mon profil')} />
          <Stack.Screen name="LegalInfo" component={LegalInfoScreen} options={({ route }) => T(route.params?.type === 'terms' ? 'Conditions d’utilisation' : 'À propos de TEKO')} />
          <Stack.Screen
            name="Invite"
            component={InviteScreen}
            options={{ presentation: 'transparentModal', headerShown: false, animation: 'fade', contentStyle: { backgroundColor: 'transparent' } }}
          />
          <Stack.Screen name="ReferralWallet" component={ReferralWalletScreen} options={NH} />
          <Stack.Screen name="Contact" component={ContactScreen} options={T('Contact')} />
          <Stack.Screen name="Vendeur" component={SellerScreen} options={{ headerShown: false }} />
          <Stack.Screen name="SellerKyc" component={SellerKyc} options={NH} />
          <Stack.Screen name="SellerShop" component={SellerShop} options={T('Ma boutique')} />
          <Stack.Screen name="SellerShopDetails" component={SellerShopDetailsScreen} options={T('Compléter ma boutique')} />
          <Stack.Screen name="SellerLocations" component={SellerLocationsScreen} options={T('Localisations')} />
          <Stack.Screen name="SellerStorage" component={SellerStorageScreen} options={T('Stockage et médias')} />
          <Stack.Screen name="SellerPersonalInfo" component={SellerPersonalInfoScreen} options={T('Informations personnelles')} />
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
          <Stack.Screen name="SellerWallet" component={SellerWallet} options={NH} />
          <Stack.Screen name="SellerWithdrawal" component={SellerWithdrawal} options={NH} />
          <Stack.Screen name="SellerWithdrawalAccount" component={SellerWithdrawalAccount} options={NH} />
          <Stack.Screen name="SellerAnalytics" component={SellerAnalyticsScreen} options={NH} />
          <Stack.Screen name="SellerTools" component={SellerTools} options={T('Menu vendeur')} />
          <Stack.Screen name="Livreur" component={CourierScreen} options={T('Espace livreur')} />
          </Stack.Navigator>
        </NavigationContainer>
      </CartProvider>
    </SafeAreaProvider>
  );
}
