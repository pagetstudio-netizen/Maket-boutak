import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, Image, RefreshControl, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Pressable } from '../TekoPressable';
import { useCart } from '../cart';
import { tekoApi } from '../tekoApi';
import { colors } from '../theme';
import { BackButton } from '../components/BackButton';
import { goBackOrNavigate } from '../navigation.mjs';
import { fcfa } from '../demo';
import { getImageUri } from '../imageSource.mjs';

export default function NegotiationsInboxScreen({ navigation, route }) {
  const { user } = useCart();
  const [conversations, setConversations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [search, setSearch] = useState('');

  const load = useCallback(async ({ silent = false } = {}) => {
    if (!user?.id) {
      setLoading(false);
      return;
    }
    if (!silent) setLoading(true);
    try {
      const response = await tekoApi('/v1/negotiations');
      setConversations(Array.isArray(response?.conversations) ? response.conversations : []);
    } catch {
      // Keep current list on transient failure
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [user?.id]);

  useEffect(() => {
    void load();
    const unsubscribe = navigation.addListener('focus', () => void load({ silent: true }));
    return unsubscribe;
  }, [load, navigation]);

  const isSeller = route?.params?.audience === 'seller' || user?.role === 'Vendeur';
  const filteredConversations = useMemo(() => {
    const query = normalizeSearch(search);
    if (!query) return conversations;
    return conversations.filter((item) => normalizeSearch([
      item.buyerName,
      item.shop?.name,
      item.product?.name,
      item.lastMessage?.body,
    ].filter(Boolean).join(' ')).includes(query));
  }, [conversations, search]);

  if (!user) {
    return (
      <SafeAreaView style={s.screen} edges={['top', 'bottom']}>
        <TopBar onBack={() => goBackOrNavigate(navigation, 'Client')} />
        <View style={s.empty}>
          <Ionicons name="chatbubbles-outline" size={38} color={colors.forest} />
          <Text style={s.emptyTitle}>Connectez-vous pour voir vos discussions</Text>
          <Pressable onPress={() => navigation.navigate('Login')} style={s.primaryBtn}>
            <Text style={s.primaryBtnText}>Se connecter</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={s.screen} edges={['top', 'bottom']}>
      <TopBar onBack={() => goBackOrNavigate(navigation, isSeller ? 'Vendeur' : 'Client')} isSeller={isSeller} />
      <View style={s.content}>
        <View style={s.searchBox}>
          <Ionicons name="search-outline" size={19} color={colors.muted} />
          <TextInput
            value={search}
            onChangeText={setSearch}
            style={s.searchInput}
            placeholder="Rechercher une discussion"
            placeholderTextColor={colors.muted}
            returnKeyType="search"
            accessibilityLabel="Rechercher dans les discussions"
            testID="negotiations-search"
          />
          {!!search && (
            <Pressable
              onPress={() => setSearch('')}
              accessibilityRole="button"
              accessibilityLabel="Effacer la recherche"
            >
              <Ionicons name="close-circle" size={19} color={colors.muted} />
            </Pressable>
          )}
        </View>
        {loading ? (
          <View style={s.empty}>
            <ActivityIndicator size="large" color={colors.forest} />
          </View>
        ) : (
          <FlatList
            data={filteredConversations}
            keyExtractor={(item) => item.id}
            contentContainerStyle={s.list}
            scrollEnabled={filteredConversations.length > 0}
            keyboardDismissMode="interactive"
            keyboardShouldPersistTaps="handled"
            refreshControl={
              <RefreshControl
                refreshing={refreshing}
                onRefresh={() => { setRefreshing(true); void load({ silent: true }); }}
                colors={[colors.forest]}
                tintColor={colors.forest}
              />
            }
            ListEmptyComponent={(
              <View style={s.empty}>
                <Ionicons name="chatbubbles-outline" size={38} color={colors.muted} />
                <Text style={s.emptyTitle}>
                  {conversations.length > 0
                    ? 'Aucun résultat'
                    : isSeller ? 'Aucun message client pour le moment' : 'Aucune discussion en cours'}
                </Text>
                <Text style={s.emptySub}>
                  {conversations.length > 0
                    ? 'Essayez un autre nom, produit ou message.'
                    : isSeller
                      ? 'Quand vos clients cliquent sur « Négocier le prix », leurs messages s’affichent ici.'
                      : 'Quand vous cliquez sur « Négocier le prix » sur un produit, votre échange avec le vendeur apparaît ici.'}
                </Text>
              </View>
            )}
            renderItem={({ item }) => {
              const isSellerConversation = item.role === 'seller';
              const title = isSellerConversation ? item.buyerName : item.shop?.name;
              const productImageUri = getImageUri(item.product?.image);
              return (
                <Pressable
                  onPress={() => navigation.navigate('NegotiationChat', { conversationId: item.id })}
                  style={s.card}
                  accessibilityRole="button"
                >
                  <View style={s.thumb}>
                    {productImageUri ? (
                      <Image source={{ uri: productImageUri }} style={s.thumbImg} resizeMode="cover" />
                    ) : (
                      <Ionicons name="cube-outline" size={22} color={colors.forest} />
                    )}
                  </View>
                  <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                    <View style={s.cardTop}>
                      <Text style={s.counterparty} numberOfLines={1}>{title || 'Discussion TEKO'}</Text>
                      <Text style={s.roleBadge}>{isSellerConversation ? 'Client' : 'Vendeur'}</Text>
                    </View>
                    <Text style={s.productName} numberOfLines={1}>{item.product?.name} · {fcfa(item.product?.price || 0)}</Text>
                    <Text style={s.preview} numberOfLines={1}>
                      {item.lastMessage?.body || 'Discussion ouverte'}
                    </Text>
                    {item.activeOffer && (
                      <View style={s.offerPill}>
                        <Ionicons name="pricetag-outline" size={12} color={colors.forest} />
                        <Text style={s.offerPillText}>
                          {item.activeOffer.status === 'accepted'
                            ? `Prix validé : ${fcfa(item.activeOffer.proposedPrice)}`
                            : `Offre : ${fcfa(item.activeOffer.proposedPrice)}`}
                        </Text>
                      </View>
                    )}
                  </View>
                  <Ionicons name="chevron-forward" size={18} color={colors.muted} />
                </Pressable>
              );
            }}
          />
        )}
      </View>
    </SafeAreaView>
  );
}

function normalizeSearch(value) {
  return String(value || '').trim().toLocaleLowerCase('fr').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

function TopBar({ onBack, isSeller }) {
  return (
    <View style={s.topBar}>
      <BackButton onPress={onBack} style={s.backBtn} color={colors.black} />
      <Text style={s.topTitle}>{isSeller ? 'Messages & négociations' : 'Mes discussions'}</Text>
      <View style={s.backBtn} />
    </View>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.canvas },
  content: { flex: 1 },
  topBar: {
    minHeight: 62,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.white,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
  },
  backBtn: { width: 38, height: 38, alignItems: 'center', justifyContent: 'center' },
  topTitle: { color: colors.black, fontSize: 16, fontWeight: '800' },
  list: { padding: 14, gap: 10, flexGrow: 1 },
  searchBox: { minHeight: 46, flexDirection: 'row', alignItems: 'center', gap: 9, marginHorizontal: 14, marginTop: 12, marginBottom: 2, paddingHorizontal: 12, borderRadius: 14, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.white },
  searchInput: { flex: 1, minWidth: 0, paddingVertical: 9, color: colors.black, fontSize: 13 },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
    borderRadius: 16,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.line,
  },
  thumb: {
    width: 52,
    height: 52,
    borderRadius: 12,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  thumbImg: { width: 52, height: 52 },
  cardTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  counterparty: { flex: 1, color: colors.black, fontSize: 14, fontWeight: '800' },
  roleBadge: { color: colors.muted, fontSize: 11, fontWeight: '700' },
  productName: { color: colors.forest, fontSize: 12, fontWeight: '700' },
  preview: { color: colors.muted, fontSize: 12 },
  offerPill: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.softGreen,
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 3,
    marginTop: 3,
  },
  offerPillText: { color: colors.forest, fontSize: 11, fontWeight: '800' },
  empty: { flex: 1, padding: 28, alignItems: 'center', justifyContent: 'center', gap: 10 },
  emptyTitle: { color: colors.black, fontSize: 17, fontWeight: '800', textAlign: 'center' },
  emptySub: { color: colors.muted, fontSize: 13, lineHeight: 19, textAlign: 'center' },
  primaryBtn: { minHeight: 46, paddingHorizontal: 24, borderRadius: 23, backgroundColor: colors.green, alignItems: 'center', justifyContent: 'center', marginTop: 6 },
  primaryBtnText: { color: colors.forest, fontSize: 14, fontWeight: '900' },
});
