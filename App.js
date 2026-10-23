import React from 'react';
import { StatusBar } from 'expo-status-bar';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { Ionicons } from '@expo/vector-icons';
import { CartProvider, useCart } from './src/cart';
import { colors } from './src/theme';
import RoleScreen from './src/screens/RoleScreen';
import HomeScreen from './src/screens/HomeScreen';
import CartScreen from './src/screens/CartScreen';
import TrackingScreen from './src/screens/TrackingScreen';
import SellerScreen from './src/screens/SellerScreen';
import CourierScreen from './src/screens/CourierScreen';
import CategoryScreen from './src/screens/CategoryScreen';
import ProductScreen from './src/screens/ProductScreen';
import SellerProfileScreen from './src/screens/SellerProfileScreen';
import CertificationScreen from './src/screens/CertificationScreen';
import CheckoutScreen from './src/screens/CheckoutScreen';
import { LoginScreen, RegisterScreen, ForgotScreen } from './src/screens/AuthScreens';
import { FavoritesScreen, OrdersScreen, NotificationsScreen, SupportScreen, SettingsScreen, ProfileScreen } from './src/screens/InfoScreens';

const Stack = createNativeStackNavigator();
const Tab = createBottomTabNavigator();
const icons = { Accueil: 'home-outline', Favoris: 'heart-outline', Panier: 'cart-outline', Commandes: 'receipt-outline', Profil: 'person-outline' };

function ClientTabs() {
  const { count } = useCart();
  return (
    <Tab.Navigator screenOptions={({ route }) => ({
      headerShown: false, tabBarStyle: { backgroundColor: colors.black },
      tabBarActiveTintColor: colors.green, tabBarInactiveTintColor: colors.white,
      tabBarIcon: ({ color, size }) => <Ionicons name={icons[route.name]} size={size} color={color} />,
    })}>
      <Tab.Screen name="Accueil" component={HomeScreen} />
      <Tab.Screen name="Favoris" component={FavoritesScreen} />
      <Tab.Screen name="Panier" component={CartScreen} options={{ tabBarBadge: count || undefined, tabBarBadgeStyle: { backgroundColor: colors.green, color: colors.black } }} />
      <Tab.Screen name="Commandes" component={OrdersScreen} />
      <Tab.Screen name="Profil" component={ProfileScreen} />
    </Tab.Navigator>
  );
}

const T = (title) => ({ title });
export default function App() {
  return (
    <CartProvider>
      <NavigationContainer>
        <StatusBar style="auto" />
        <Stack.Navigator>
          <Stack.Screen name="Role" component={RoleScreen} options={{ headerShown: false }} />
          <Stack.Screen name="Login" component={LoginScreen} options={T('Connexion')} />
          <Stack.Screen name="Register" component={RegisterScreen} options={T('Inscription')} />
          <Stack.Screen name="Forgot" component={ForgotScreen} options={T('Mot de passe')} />
          <Stack.Screen name="Client" component={ClientTabs} options={{ headerShown: false }} />
          <Stack.Screen name="Category" component={CategoryScreen} options={T('Produits')} />
          <Stack.Screen name="Product" component={ProductScreen} options={T('Détail du produit')} />
          <Stack.Screen name="SellerProfile" component={SellerProfileScreen} options={T('Boutique')} />
          <Stack.Screen name="Certification" component={CertificationScreen} options={T('Certification')} />
          <Stack.Screen name="Checkout" component={CheckoutScreen} options={T('Commande')} />
          <Stack.Screen name="Tracking" component={TrackingScreen} options={T('Suivi de livraison')} />
          <Stack.Screen name="Notifications" component={NotificationsScreen} options={T('Notifications')} />
          <Stack.Screen name="Support" component={SupportScreen} options={T('Assistance')} />
          <Stack.Screen name="Settings" component={SettingsScreen} options={T('Paramètres')} />
          <Stack.Screen name="Vendeur" component={SellerScreen} options={T('Ma boutique')} />
          <Stack.Screen name="Livreur" component={CourierScreen} options={T('Espace livreur')} />
        </Stack.Navigator>
      </NavigationContainer>
    </CartProvider>
  );
}
