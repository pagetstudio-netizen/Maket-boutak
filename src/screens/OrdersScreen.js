import React, { useMemo, useState } from 'react';
import { FlatList, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { colors } from '../theme';
import { useCart } from '../cart';
import { fcfa } from '../demo';
import { Btn, Img } from '../ui';

const filters = ['Toutes', 'En cours', 'Livrées'];
const statusIconColors = {
  confirmed: colors.forest,
  preparing: '#8C702C',
  route: '#8C702C',
  delivered: '#387A4C',
  cancelled: '#A13D3D',
};

function statusTone(status) {
  const value = String(status || '').toLocaleLowerCase('fr');
  if (value.includes('livr')) return 'delivered';
  if (value.includes('annul')) return 'cancelled';
  if (value.includes('route') || value.includes('prise en charge')) return 'route';
  if (value.includes('prépar')) return 'preparing';
  return 'confirmed';
}

function StatusBadge({ status }) {
  const tone = statusTone(status);
  const icon = tone === 'delivered' ? 'checkmark-circle' : tone === 'route' ? 'bicycle-outline' : tone === 'cancelled' ? 'close-circle-outline' : 'time-outline';
  return (
    <View style={[s.statusBadge, s[`status_${tone}`]]}>
      <Ionicons name={icon} size={13} color={statusIconColors[tone]} />
      <Text style={[s.statusText, s[`statusText_${tone}`]]} numberOfLines={1}>{status || 'Confirmée'}</Text>
    </View>
  );
}

function OrderCard({ order, onTrack }) {
  const items = Array.isArray(order.items) ? order.items : [];
  const itemCount = items.reduce((count, item) => count + (Number(item.q) || 1), 0);
  const previewItems = items.slice(0, 2);
  const hiddenItems = Math.max(0, items.length - previewItems.length);

  return (
    <View style={s.card}>
      <View style={s.cardHeader}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={s.overline}>COMMANDE</Text>
          <Text style={s.orderId}>{order.id}</Text>
        </View>
        <StatusBadge status={order.status} />
      </View>

      <View style={s.metaRow}>
        <Ionicons name="calendar-outline" size={14} color={colors.muted} />
        <Text style={s.metaText}>{order.date || 'Date non renseignée'}</Text>
        <View style={s.metaDot} />
        <Text style={s.metaText}>{itemCount} article{itemCount === 1 ? '' : 's'}</Text>
      </View>

      {previewItems.map((item, index) => (
        <View key={`${order.id}-${item.p?.id || item.p?.name || index}`} style={s.productRow}>
          <Img
            uri={item.p?.image}
            icon={item.p?.icon || 'cube-outline'}
            n={index}
            size={18}
            style={s.thumb}
          />
          <View style={s.productCopy}>
            <Text style={s.productName} numberOfLines={1}>{item.p?.name || 'Article'}</Text>
            <Text style={s.productMeta}>{Number(item.q) || 1} × {fcfa(item.p?.price || 0)}</Text>
          </View>
        </View>
      ))}
      {hiddenItems > 0 && (
        <Text style={s.moreItems}>et {hiddenItems} autre{hiddenItems === 1 ? '' : 's'} article{hiddenItems === 1 ? '' : 's'}</Text>
      )}

      <View style={s.cardFooter}>
        {order.deliveryRequired && order.address ? (
          <View style={s.addressRow}>
            <Ionicons name="location-outline" size={15} color={colors.muted} />
            <Text style={s.addressText} numberOfLines={1}>{order.address}</Text>
          </View>
        ) : <View />}
        <View style={s.totalBlock}>
          <Text style={s.totalLabel}>Total</Text>
          <Text style={s.totalValue}>{fcfa(order.total || 0)}</Text>
        </View>
      </View>

      {order.deliveryRequired && <Pressable
        style={s.trackButton}
        onPress={() => onTrack(order)}
        accessibilityRole="button"
        accessibilityLabel={`${statusTone(order.status) === 'delivered' ? 'Voir' : 'Suivre'} la commande ${order.id}`}>
        <Text style={s.trackButtonText}>{statusTone(order.status) === 'delivered' ? 'Voir le suivi' : 'Suivre ma commande'}</Text>
        <Ionicons name="arrow-forward" size={17} color={colors.forest} />
      </Pressable>}
    </View>
  );
}

function EmptyState({ hasOrders, onDiscover, onReset }) {
  return (
    <View style={s.emptyState}>
      <View style={s.emptyIcon}>
        <Ionicons name={hasOrders ? 'search-outline' : 'bag-handle-outline'} size={30} color={colors.forest} />
      </View>
      <Text style={s.emptyTitle}>{hasOrders ? 'Aucun résultat' : 'Aucune commande pour le moment'}</Text>
      <Text style={s.emptyDescription}>
        {hasOrders
          ? 'Essayez un autre numéro de commande ou un nom de produit.'
          : 'Vos achats et leur suivi apparaîtront ici après votre première commande.'}
      </Text>
      {hasOrders
        ? <Pressable style={s.resetButton} onPress={onReset} accessibilityRole="button"><Text style={s.resetText}>Effacer les filtres</Text></Pressable>
        : <Btn t="Découvrir les produits" icon="arrow-forward" onPress={onDiscover} />}
    </View>
  );
}

export function OrdersScreen({ navigation }) {
  const { orders } = useCart();
  const [search, setSearch] = useState('');
  const [activeFilter, setActiveFilter] = useState('Toutes');

  const filteredOrders = useMemo(() => {
    const term = search.trim().toLocaleLowerCase('fr');
    return orders.filter((order) => {
      const items = Array.isArray(order.items) ? order.items : [];
      const matchesSearch = !term || [
        order.id,
        order.status,
        order.address,
        ...items.map(({ p }) => p?.name),
      ].filter(Boolean).some((value) => String(value).toLocaleLowerCase('fr').includes(term));
      const tone = statusTone(order.status);
      const matchesFilter = activeFilter === 'Toutes'
        || (activeFilter === 'Livrées' ? tone === 'delivered' : tone !== 'delivered' && tone !== 'cancelled');
      return matchesSearch && matchesFilter;
    });
  }, [activeFilter, orders, search]);

  const activeCount = orders.filter((order) => !['delivered', 'cancelled'].includes(statusTone(order.status))).length;
  const resetFilters = () => { setSearch(''); setActiveFilter('Toutes'); };

  return (
    <SafeAreaView edges={['top']} style={s.root}>
      <View style={s.header}>
        <View style={{ flex: 1 }}>
        <Text style={s.eyebrow}>MES ACHATS</Text>
          <Text style={s.title}>Mes commandes</Text>
          <Text style={s.subtitle}>
            {orders.length
              ? `${orders.length} commande${orders.length === 1 ? '' : 's'} · ${activeCount} en cours`
              : 'Retrouvez ici vos commandes et leur état.'}
          </Text>
        </View>
        <View style={s.countBadge}>
          <Ionicons name="receipt-outline" size={17} color={colors.green} />
          <Text style={s.countText}>{orders.length}</Text>
        </View>
      </View>

      {orders.length === 0 ? (
        <EmptyState hasOrders={false} onDiscover={() => navigation.navigate('Category', {})} />
      ) : (
        <>
          <View style={s.tools}>
            <View style={s.searchBox}>
              <Ionicons name="search-outline" size={19} color={colors.muted} />
              <TextInput
                value={search}
                onChangeText={setSearch}
                style={s.searchInput}
                placeholder="N° de commande ou article"
                placeholderTextColor={colors.muted}
                returnKeyType="search"
                autoCorrect={false}
                accessibilityLabel="Rechercher dans mes commandes"
              />
              {!!search && (
                <Pressable onPress={() => setSearch('')} accessibilityRole="button" accessibilityLabel="Effacer la recherche">
                  <Ionicons name="close-circle" size={19} color={colors.muted} />
                </Pressable>
              )}
            </View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.filterRow}>
              {filters.map((filter) => (
                <Pressable
                  key={filter}
                  style={[s.filterChip, activeFilter === filter && s.filterChipActive]}
                  onPress={() => setActiveFilter(filter)}
                  accessibilityRole="button"
                  accessibilityState={{ selected: activeFilter === filter }}>
                  <Text style={[s.filterText, activeFilter === filter && s.filterTextActive]}>{filter}</Text>
                  {filter === 'Toutes' && <Text style={[s.filterCount, activeFilter === filter && s.filterCountActive]}>{orders.length}</Text>}
                </Pressable>
              ))}
            </ScrollView>
          </View>

          <View style={s.listHeader}>
            <Text style={s.listTitle}>{activeFilter === 'Toutes' ? 'Récemment' : activeFilter}</Text>
            <Text style={s.resultCount}>{filteredOrders.length} résultat{filteredOrders.length === 1 ? '' : 's'}</Text>
          </View>

          <FlatList
            data={filteredOrders}
            keyExtractor={(order, index) => `${order.id}-${index}`}
            renderItem={({ item }) => (
              <OrderCard
                order={item}
                onTrack={(selected) => navigation.navigate('Tracking', { orderId: selected.id })}
              />
            )}
            ListEmptyComponent={<EmptyState hasOrders onReset={resetFilters} />}
            contentContainerStyle={s.listContent}
            showsVerticalScrollIndicator={false}
          />
        </>
      )}
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.canvas },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, paddingHorizontal: 18, paddingTop: 12, paddingBottom: 17 },
  eyebrow: { color: colors.muted, fontSize: 10, fontWeight: '800', letterSpacing: 1.1 },
  title: { color: colors.forest, fontSize: 28, fontWeight: '900', marginTop: 4 },
  subtitle: { color: colors.muted, fontSize: 12, lineHeight: 17, marginTop: 5 },
  countBadge: { minWidth: 48, height: 42, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingHorizontal: 10, borderRadius: 14, backgroundColor: colors.forest },
  countText: { color: colors.white, fontSize: 14, fontWeight: '800' },
  tools: { paddingHorizontal: 16, paddingBottom: 8 },
  searchBox: { height: 46, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 13, borderRadius: 14, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.white },
  searchInput: { flex: 1, minWidth: 0, paddingVertical: 0, color: colors.forest, fontSize: 14 },
  filterRow: { gap: 8, paddingVertical: 12 },
  filterChip: { minHeight: 34, flexDirection: 'row', alignItems: 'center', gap: 7, paddingHorizontal: 13, borderRadius: 18, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line },
  filterChipActive: { backgroundColor: colors.softGreen, borderColor: colors.softGreen },
  filterText: { color: colors.muted, fontSize: 12, fontWeight: '700' },
  filterTextActive: { color: colors.forest },
  filterCount: { color: colors.muted, fontSize: 10, fontWeight: '800' },
  filterCountActive: { color: colors.forest },
  listHeader: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', paddingHorizontal: 18, paddingTop: 2, paddingBottom: 10 },
  listTitle: { color: colors.forest, fontSize: 18, fontWeight: '800' },
  resultCount: { color: colors.muted, fontSize: 11 },
  listContent: { paddingHorizontal: 16, paddingBottom: 24, flexGrow: 1 },
  card: { marginBottom: 12, padding: 15, gap: 11, borderRadius: 18, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.white },
  cardHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  overline: { color: colors.muted, fontSize: 9, fontWeight: '800', letterSpacing: 1 },
  orderId: { color: colors.forest, fontSize: 16, fontWeight: '900', marginTop: 3 },
  statusBadge: { minHeight: 28, flexDirection: 'row', alignItems: 'center', gap: 5, maxWidth: 145, paddingHorizontal: 9, borderRadius: 15 },
  status_confirmed: { backgroundColor: colors.softGreen },
  status_preparing: { backgroundColor: '#F5EEDC' },
  status_route: { backgroundColor: '#F5EEDC' },
  status_delivered: { backgroundColor: '#E6F1E8' },
  status_cancelled: { backgroundColor: '#FCE8E8' },
  statusText: { fontSize: 11, fontWeight: '800' },
  statusText_confirmed: { color: colors.forest },
  statusText_preparing: { color: '#806624' },
  statusText_route: { color: '#806624' },
  statusText_delivered: { color: '#387A4C' },
  statusText_cancelled: { color: '#A13D3D' },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  metaText: { color: colors.muted, fontSize: 11 },
  metaDot: { width: 3, height: 3, borderRadius: 2, backgroundColor: colors.muted, marginHorizontal: 1 },
  productRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  thumb: { width: 44, height: 44, borderRadius: 11 },
  productCopy: { flex: 1, minWidth: 0, gap: 3 },
  productName: { color: colors.forest, fontSize: 12, fontWeight: '700' },
  productMeta: { color: colors.muted, fontSize: 10 },
  moreItems: { color: colors.muted, fontSize: 11, marginLeft: 54, marginTop: -5 },
  cardFooter: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, paddingTop: 10, borderTopWidth: 1, borderTopColor: colors.line },
  addressRow: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 5 },
  addressText: { flex: 1, color: colors.muted, fontSize: 10 },
  totalBlock: { alignItems: 'flex-end', gap: 2 },
  totalLabel: { color: colors.muted, fontSize: 9 },
  totalValue: { color: colors.forest, fontSize: 12, fontWeight: '900' },
  trackButton: { minHeight: 42, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 12, borderRadius: 12, backgroundColor: colors.softGreen },
  trackButtonText: { color: colors.forest, fontSize: 12, fontWeight: '800' },
  emptyState: { flex: 1, minHeight: 290, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 26, paddingVertical: 32 },
  emptyIcon: { width: 64, height: 64, alignItems: 'center', justifyContent: 'center', borderRadius: 20, backgroundColor: colors.softGreen, marginBottom: 15 },
  emptyTitle: { color: colors.forest, fontSize: 19, fontWeight: '900', textAlign: 'center' },
  emptyDescription: { color: colors.muted, fontSize: 13, lineHeight: 19, textAlign: 'center', marginTop: 7, marginBottom: 18 },
  resetButton: { minHeight: 40, justifyContent: 'center', paddingHorizontal: 14, borderRadius: 12, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.white },
  resetText: { color: colors.forest, fontSize: 12, fontWeight: '800' },
});
