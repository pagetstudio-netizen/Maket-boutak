# TEKO — Marketplace du Togo (React Native / Expo)

## Lancer
1. Installer Node.js 18+
2. `npm install` puis `npx expo install --fix` (aligne les versions)
3. `npx expo start` → scanner le QR code avec l'app **Expo Go** (Android/iOS)

## Feuille de route
1. Interface (fait) — données de démo, aucun paiement ni GPS simulé.
2. Auth Supabase (`@supabase/supabase-js`) + table `profiles` (rôles), règles RLS.
3. Catalogue, boutiques, commandes, photos (Supabase Storage).
4. Paiements Mobile Money (T-Money, Flooz) via agrégateur agréé, appelés depuis une Edge Function.
5. GPS livreur (`expo-location`) + Supabase Realtime + carte (`react-native-maps`).
6. Notifications (`expo-notifications`).
7. Administration web sécurisée (utilisateurs, produits, commandes, paiements, litiges).
