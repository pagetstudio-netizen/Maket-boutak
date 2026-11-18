import React, { useMemo, useState } from 'react';
import {
  Pressable,
  Platform,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import Svg, {
  Circle,
  Defs,
  Line,
  LinearGradient,
  Path,
  Rect,
  Stop,
  Text as SvgText,
} from 'react-native-svg';
import { colors } from '../theme';
import { fcfa } from '../demo';
import { useCart } from '../cart';
import { getShopProducts } from '../sellerShops.mjs';
import { getSellerOrders } from './SellerFinanceScreens';
import { getSellerAnalytics, getSellerAnalyticsRange, parseAnalyticsDate } from '../sellerAnalytics.mjs';
import { SellerPage } from './SellerShared';

const periodOptions = [
  ['today', 'Aujourd’hui'],
  ['7days', '7 jours'],
  ['30days', '30 jours'],
  ['90days', '90 jours'],
  ['custom', 'Personnalisée'],
];

const orderFilterOptions = [
  ['all', 'Toutes les commandes'],
  ['paid', 'Paiements vérifiés'],
  ['pending', 'En attente'],
  ['cancelled', 'Annulées'],
];

function periodLabel(period, range) {
  if (period === 'today') return 'Aujourd’hui';
  if (period === '30days') return '30 jours';
  if (period === '90days') return '90 jours';
  if (period === 'custom' && range?.valid) {
    const start = range.start.toLocaleDateString('fr-FR', { day: '2-digit', month: 'short' });
    const end = range.end.toLocaleDateString('fr-FR', { day: '2-digit', month: 'short' });
    return `${start} – ${end}`;
  }
  return '7 jours';
}

function dateInputValue(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function compactXof(value) {
  const amount = Number(value) || 0;
  if (amount >= 1_000_000) return `${(amount / 1_000_000).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} M`;
  if (amount >= 10_000) return `${Math.round(amount / 1_000)} k`;
  if (amount >= 1_000) return `${(amount / 1_000).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} k`;
  return String(Math.round(amount));
}

function chartPointLabel(point, unit) {
  const date = point.date;
  if (unit === 'day') return date.toLocaleDateString('fr-FR', { weekday: 'short' }).replace('.', '');
  if (unit === 'week') return date.toLocaleDateString('fr-FR', { day: '2-digit', month: 'short' }).replace('.', '');
  return date.toLocaleDateString('fr-FR', { month: 'short' }).replace('.', '');
}

function smoothLinePath(points) {
  if (!points.length) return '';
  let path = `M ${points[0].x} ${points[0].y}`;
  for (let index = 0; index < points.length - 1; index += 1) {
    const current = points[index];
    const next = points[index + 1];
    const distance = next.x - current.x;
    path += ` C ${current.x + distance * 0.42} ${current.y} ${current.x + distance * 0.58} ${next.y} ${next.x} ${next.y}`;
  }
  return path;
}

function csvCell(value) {
  let text = String(value ?? '');
  if (/^[=+\-@]/.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
}

function makeOrdersCsv(orders) {
  const rows = [[
    'Date',
    'Référence',
    'Produit',
    'Quantité',
    'Prix unitaire FCFA',
    'Montant produits FCFA',
    'État de la commande',
    'Paiement',
  ]];
  orders.forEach((order) => (order.sellerItems || []).forEach((item) => {
    const quantity = Number(item.q) || 1;
    const price = Number(item.p?.price) || 0;
    const date = parseAnalyticsDate(order.createdAt || order.date)?.toLocaleDateString('fr-FR') || order.date || '';
    rows.push([
      date,
      order.id,
      item.p?.name || 'Produit',
      quantity,
      price,
      price * quantity,
      order.status || 'Enregistrée',
      order.paymentStatus || order.payment?.status || 'Non vérifié',
    ]);
  }));
  return `\uFEFF${rows.map((row) => row.map(csvCell).join(';')).join('\r\n')}`;
}

function RevenueChart({ points, unit, revenue }) {
  const [chartWidth, setChartWidth] = useState(330);
  const chartHeight = 232;
  const left = 45;
  const right = 12;
  const top = 25;
  const bottom = 192;
  const plotWidth = Math.max(1, chartWidth - left - right);
  const plotHeight = bottom - top;
  const maximum = Math.max(1, ...points.map((point) => Number(point.value) || 0));
  const plotted = points.map((point, index) => ({
    ...point,
    x: left + (points.length <= 1 ? plotWidth / 2 : (index / (points.length - 1)) * plotWidth),
    y: bottom - ((Number(point.value) || 0) / maximum) * plotHeight,
  }));
  const linePath = smoothLinePath(plotted);
  const areaPath = plotted.length
    ? `${linePath} L ${plotted[plotted.length - 1].x} ${bottom} L ${plotted[0].x} ${bottom} Z`
    : '';
  const visibleLabelIndexes = new Set(
    Array.from({ length: Math.min(7, plotted.length) }, (_, index) => (
      plotted.length <= 7 ? index : Math.round((index * (plotted.length - 1)) / 6)
    )),
  );
  const lastPoint = plotted[plotted.length - 1];
  const markerWidth = 106;
  const markerX = lastPoint ? Math.max(left, Math.min(lastPoint.x - markerWidth + 6, chartWidth - markerWidth - 4)) : 0;
  const markerY = lastPoint ? Math.max(3, lastPoint.y - 29) : 0;

  return (
    <View
      style={s.chartCanvas}
      onLayout={(event) => {
        const measured = Math.round(event.nativeEvent.layout.width);
        if (measured > 0 && measured !== chartWidth) setChartWidth(measured);
      }}
    >
      <Svg width="100%" height={chartHeight} viewBox={`0 0 ${chartWidth} ${chartHeight}`}>
        <Defs>
          <LinearGradient id="tekoRevenueFill" x1="0%" y1="0%" x2="0%" y2="100%">
            <Stop offset="0%" stopColor="#4CCB78" stopOpacity="0.32" />
            <Stop offset="100%" stopColor="#4CCB78" stopOpacity="0.02" />
          </LinearGradient>
        </Defs>
        {[0, 0.5, 1].map((fraction) => {
          const y = bottom - fraction * plotHeight;
          return (
            <React.Fragment key={`grid-${fraction}`}>
              <Line x1={left} y1={y} x2={chartWidth - right} y2={y} stroke="#E5ECE7" strokeWidth={1} />
              <SvgText x={left - 7} y={y + 4} fill="#78857E" fontSize="10" textAnchor="end">
                {compactXof(maximum * fraction)}
              </SvgText>
            </React.Fragment>
          );
        })}
        {visibleLabelIndexes.size > 0 && [...visibleLabelIndexes].map((index) => {
          const point = plotted[index];
          return (
            <SvgText
              key={`label-${point.key}`}
              x={point.x}
              y={chartHeight - 8}
              fill="#69766F"
              fontSize="10"
              textAnchor="middle"
            >
              {chartPointLabel(point, unit)}
            </SvgText>
          );
        })}
        {!!areaPath && <Path d={areaPath} fill="url(#tekoRevenueFill)" />}
        {!!linePath && <Path d={linePath} fill="none" stroke="#1FA85A" strokeWidth={3.2} strokeLinecap="round" strokeLinejoin="round" />}
        {plotted.map((point) => (
          <Circle key={`point-${point.key}`} cx={point.x} cy={point.y} r={4.4} fill={colors.white} stroke="#1FA85A" strokeWidth={3} />
        ))}
        {!!lastPoint && (
          <>
            <Rect x={markerX} y={markerY} width={markerWidth} height={25} rx={12} fill="#138D4A" />
            <SvgText x={markerX + markerWidth / 2} y={markerY + 17} fill={colors.white} fontSize="11" fontWeight="700" textAnchor="middle">
              {`${compactXof(revenue)} FCFA`}
            </SvgText>
          </>
        )}
      </Svg>
    </View>
  );
}

function MetricCard({ icon, label, value, foot, width, unavailable = false, tone = 'forest' }) {
  const cardStyle = tone === 'visitors' ? s.visitorCard : tone === 'profit' ? s.profitCard : s.metricCard;
  const iconColor = tone === 'visitors' ? '#D97818' : tone === 'profit' ? '#7346B9' : colors.green;
  return (
    <View style={[cardStyle, { width }]}>
      <View style={s.metricCardTop}>
        <Ionicons name={icon} size={26} color={iconColor} />
      </View>
      <Text style={[s.metricValue, unavailable && s.unavailableValue, tone !== 'forest' && s.lightMetricValue]} numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </Text>
      <Text style={[s.metricLabel, tone !== 'forest' && s.lightMetricLabel]} numberOfLines={2}>{label}</Text>
      {foot ? <Text style={[s.metricFoot, tone !== 'forest' && s.lightMetricFoot]} numberOfLines={2}>{foot}</Text> : null}
    </View>
  );
}

export default function SellerAnalyticsScreen({ navigation }) {
  const { orders, sv, showActionFeedback } = useCart();
  const { width: screenWidth } = useWindowDimensions();
  const [period, setPeriod] = useState('7days');
  const [customStart, setCustomStart] = useState('');
  const [customEnd, setCustomEnd] = useState('');
  const [draftPeriod, setDraftPeriod] = useState('7days');
  const [draftStart, setDraftStart] = useState('');
  const [draftEnd, setDraftEnd] = useState('');
  const [rangeError, setRangeError] = useState('');
  const [orderFilter, setOrderFilter] = useState('all');
  const [openPanel, setOpenPanel] = useState(null);
  const [exporting, setExporting] = useState(false);
  const shopCount = Math.max(sv.shops?.length || 0, 1);
  const products = useMemo(
    () => getShopProducts(sv.products || [], sv.shop?.id, shopCount),
    [sv.products, sv.shop?.id, shopCount],
  );
  const productIds = useMemo(() => new Set(products.map((product) => String(product.id))), [products]);
  const sellerOrders = useMemo(
    () => getSellerOrders(orders || [], productIds),
    [orders, productIds],
  );
  const activeAds = useMemo(
    () => (sv.ads || []).filter((ad) => {
      const active = !ad.status || String(ad.status).toLowerCase() === 'active';
      const belongsToShop = ad.shopId
        ? String(ad.shopId) === String(sv.shop?.id)
        : productIds.has(String(ad.id));
      return active && belongsToShop;
    }),
    [sv.ads, sv.shop?.id, productIds],
  );
  const now = useMemo(() => new Date(), []);
  const range = useMemo(
    () => getSellerAnalyticsRange(period, now, customStart, customEnd),
    [period, now, customStart, customEnd],
  );
  const stats = useMemo(
    () => getSellerAnalytics({ orders: sellerOrders, products, ads: activeAds, range, orderFilter }),
    [sellerOrders, products, activeAds, range, orderFilter],
  );
  const availableWidth = Math.max(250, Math.min(screenWidth - 32, 1180));
  const columns = screenWidth >= 1050 ? 4 : 2;
  const metricGap = 10;
  const metricWidth = (availableWidth - metricGap * (columns - 1)) / columns;
  const secondaryWidth = (availableWidth - 10) / 2;
  const activePeriodLabel = periodLabel(period, range);
  const activeFilterLabel = orderFilterOptions.find(([key]) => key === orderFilter)?.[1] || 'Toutes les commandes';
  const revenueHasData = stats.revenueOrderCount > 0;

  const togglePanel = (panel) => setOpenPanel((current) => current === panel ? null : panel);

  const openPeriodPanel = () => {
    setDraftPeriod(period);
    const defaultRange = getSellerAnalyticsRange('7days', now);
    setDraftStart(customStart || dateInputValue(defaultRange.start));
    setDraftEnd(customEnd || dateInputValue(defaultRange.end));
    setRangeError('');
    setOpenPanel((current) => current === 'period' ? null : 'period');
  };

  const applyPeriod = () => {
    if (draftPeriod === 'custom') {
      const nextRange = getSellerAnalyticsRange('custom', now, draftStart, draftEnd);
      if (!nextRange.valid) {
        setRangeError(nextRange.error);
        return;
      }
      setCustomStart(draftStart);
      setCustomEnd(draftEnd);
    }
    setPeriod(draftPeriod);
    setRangeError('');
    setOpenPanel(null);
  };

  const exportOrders = async () => {
    if (!stats.filteredOrders.length || exporting) return;
    setExporting(true);
    try {
      const csv = makeOrdersCsv(stats.filteredOrders);
      const fileName = `teko-statistiques-${new Date().toISOString().slice(0, 10)}.csv`;
      if (Platform.OS === 'web') {
        const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
        const uri = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = uri;
        link.download = fileName;
        document.body.appendChild(link);
        link.click();
        link.remove();
        window.setTimeout(() => URL.revokeObjectURL(uri), 1000);
      } else {
        const directory = FileSystem.cacheDirectory || FileSystem.documentDirectory;
        if (!directory) throw new Error('Aucun dossier temporaire n’est disponible.');
        const uri = `${directory}${fileName}`;
        await FileSystem.writeAsStringAsync(uri, csv, { encoding: FileSystem.EncodingType.UTF8 });
        if (!(await Sharing.isAvailableAsync())) throw new Error('Le partage de fichiers est indisponible sur cet appareil.');
        await Sharing.shareAsync(uri, { mimeType: 'text/csv', dialogTitle: 'Statistiques TEKO' });
      }
      showActionFeedback('Export prêt', `${stats.filteredOrders.length} commande(s) ont été exportées.`, 'download-outline');
    } catch (error) {
      showActionFeedback('Export impossible', error?.message || 'Les données n’ont pas pu être exportées.', 'alert-circle-outline', 'error');
    } finally {
      setExporting(false);
    }
  };

  return (
    <SellerPage
      navigation={navigation}
      active="more"
      pageBackground={colors.white}
      safeAreaEdges={['top', 'bottom']}
      header={(
        <View style={s.fixedHeader}>
          <View style={s.header}>
            <View style={s.headerSide}>
              <Pressable
                style={s.headerBackButton}
                onPress={() => navigation.canGoBack() ? navigation.goBack() : navigation.navigate('Vendeur')}
                accessibilityRole="button"
                accessibilityLabel="Retour"
              >
                <Ionicons name="chevron-back" size={23} color="#525B56" />
              </Pressable>
            </View>
            <Text style={s.headerTitle}>Statistiques</Text>
            <View style={s.headerActions}>
              <Pressable style={s.headerIconButton} onPress={openPeriodPanel} accessibilityRole="button" accessibilityLabel="Choisir la période">
                <Ionicons name="calendar-outline" size={22} color="#525B56" />
              </Pressable>
              <Pressable style={s.headerIconButton} onPress={() => togglePanel('filters')} accessibilityRole="button" accessibilityLabel="Filtrer les commandes">
                <Ionicons name="options-outline" size={22} color="#525B56" />
              </Pressable>
              <Pressable style={s.headerIconButton} onPress={() => togglePanel('info')} accessibilityRole="button" accessibilityLabel="Plus d’options">
                <Ionicons name="settings-outline" size={22} color="#525B56" />
              </Pressable>
            </View>
          </View>
          <View style={s.quickFilters}>
            {[
              ['today', 'Aujourd’hui'],
              ['7days', '7 jours'],
              ['30days', '30 jours'],
            ].map(([key, label]) => (
              <Pressable
                key={key}
                style={s.quickFilter}
                onPress={() => { setPeriod(key); setOpenPanel(null); }}
                accessibilityRole="button"
                accessibilityState={{ selected: period === key }}
              >
                <Text style={[s.quickFilterText, period === key && s.quickFilterTextActive]}>{label}</Text>
                {period === key && <View style={s.quickFilterIndicator} />}
              </Pressable>
            ))}
            <Pressable
              style={s.quickFilterMenu}
              onPress={() => togglePanel('filters')}
              accessibilityRole="button"
              accessibilityLabel="Afficher les filtres"
            >
              <Ionicons name="list-outline" size={23} color="#525B56" />
            </Pressable>
          </View>
        </View>
      )}
    >
      <View style={[s.pageContent, { width: availableWidth }]}>
        <View style={s.intro}>
          <Text style={s.subtitle}>Suivez vos performances en temps réel</Text>
          <Text style={s.periodCaption}>{activePeriodLabel} · {activeFilterLabel}</Text>
        </View>

        {openPanel === 'period' && (
          <View style={s.inlinePanel}>
            <Text style={s.inlinePanelTitle}>Période</Text>
            <View style={s.optionGrid}>
              {periodOptions.map(([key, label]) => (
                <Pressable
                  key={key}
                  style={[s.optionPill, draftPeriod === key && s.optionPillActive]}
                  onPress={() => { setDraftPeriod(key); setRangeError(''); }}
                  accessibilityRole="button"
                  accessibilityState={{ selected: draftPeriod === key }}
                >
                  <Text style={[s.optionPillText, draftPeriod === key && s.optionPillTextActive]}>{label}</Text>
                </Pressable>
              ))}
            </View>
            {draftPeriod === 'custom' && (
              <View style={s.customDateFields}>
                <View style={s.dateField}>
                  <Text style={s.dateLabel}>Du</Text>
                  <TextInput
                    value={draftStart}
                    onChangeText={setDraftStart}
                    placeholder="AAAA-MM-JJ"
                    placeholderTextColor={colors.muted}
                    keyboardType="numbers-and-punctuation"
                    autoCapitalize="none"
                    style={s.dateInput}
                    accessibilityLabel="Date de début au format année-mois-jour"
                  />
                </View>
                <View style={s.dateField}>
                  <Text style={s.dateLabel}>Au</Text>
                  <TextInput
                    value={draftEnd}
                    onChangeText={setDraftEnd}
                    placeholder="AAAA-MM-JJ"
                    placeholderTextColor={colors.muted}
                    keyboardType="numbers-and-punctuation"
                    autoCapitalize="none"
                    style={s.dateInput}
                    accessibilityLabel="Date de fin au format année-mois-jour"
                  />
                </View>
              </View>
            )}
            {!!rangeError && <Text style={s.sheetError} accessibilityLiveRegion="polite">{rangeError}</Text>}
            <Pressable style={s.inlineApplyButton} onPress={applyPeriod} accessibilityRole="button">
              <Text style={s.inlineApplyText}>Appliquer</Text>
            </Pressable>
          </View>
        )}

        {openPanel === 'filters' && (
          <View style={s.inlinePanel}>
            <Text style={s.inlinePanelTitle}>Commandes à afficher</Text>
            <View style={s.filterOptions}>
              {orderFilterOptions.map(([key, label]) => {
                const selected = orderFilter === key;
                return (
                  <Pressable
                    key={key}
                    style={[s.filterOption, selected && s.filterOptionSelected]}
                    onPress={() => { setOrderFilter(key); setOpenPanel(null); }}
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                  >
                    <Text style={[s.filterOptionText, selected && s.filterOptionTextSelected]}>{label}</Text>
                    <Ionicons name={selected ? 'checkmark-circle' : 'ellipse-outline'} size={20} color={selected ? colors.forest : colors.muted} />
                  </Pressable>
                );
              })}
            </View>
          </View>
        )}

        {openPanel === 'info' && (
          <View style={s.inlinePanel}>
            <Text style={s.inlinePanelTitle}>À propos des statistiques</Text>
            <Text style={s.infoParagraph}>Les statistiques sont calculées à partir des produits, commandes et publicités enregistrés pour la boutique sélectionnée.</Text>
            <Text style={s.infoParagraph}>Le volume des commandes exclut les commandes annulées. Les revenus ne comptent que les paiements vérifiés.</Text>
            <Text style={s.infoParagraph}>Les visites et le bénéfice restent indisponibles tant que l’application ne collecte pas les visites et les coûts d’achat.</Text>
            <Text style={s.infoParagraph}>Le classement des pays apparaît uniquement si les commandes contiennent un pays renseigné.</Text>
            <Pressable
              style={[s.inlineApplyButton, (!stats.filteredOrders.length || exporting) && s.exportDisabled]}
              onPress={exportOrders}
              disabled={!stats.filteredOrders.length || exporting}
              accessibilityRole="button"
            >
              <Ionicons name="download-outline" size={18} color={colors.white} />
              <Text style={s.inlineApplyText}>{exporting ? 'Préparation…' : 'Télécharger les commandes CSV'}</Text>
            </Pressable>
          </View>
        )}

        <View style={s.metricsGrid}>
          <MetricCard icon="cube-outline" label="Produits" value={String(stats.productCount)} width={metricWidth} />
          <MetricCard icon="receipt-outline" label="Commandes" value={String(stats.orderCount)} width={metricWidth} />
          <MetricCard icon="stats-chart-outline" label="Volume commandes" value={fcfa(stats.orderVolume)} width={metricWidth} />
          <MetricCard icon="megaphone-outline" label="Publicités actives" value={String(stats.activeAdCount)} width={metricWidth} />
        </View>

        <View style={s.secondaryMetrics}>
          <MetricCard
            icon="people-outline"
            label="Visiteurs"
            value={stats.visitorCount == null ? '—' : String(stats.visitorCount)}
            foot={stats.visitorCount == null ? 'Donnée non collectée' : undefined}
            unavailable={stats.visitorCount == null}
            tone="visitors"
            width={secondaryWidth}
          />
          <MetricCard
            icon="trending-up-outline"
            label="Bénéfice estimé"
            value={stats.estimatedProfit == null ? '—' : fcfa(stats.estimatedProfit)}
            foot={stats.estimatedProfit == null ? 'Coût d’achat non renseigné' : undefined}
            unavailable={stats.estimatedProfit == null}
            tone="profit"
            width={secondaryWidth}
          />
        </View>

        <View style={s.chartCard}>
          <View style={s.sectionHeader}>
            <View style={s.sectionHeading}>
              <Ionicons name="stats-chart" size={22} color="#20A75A" />
              <Text style={s.sectionTitle}>Graphique des revenus</Text>
            </View>
            <Pressable style={s.periodChip} onPress={openPeriodPanel} accessibilityRole="button" accessibilityLabel={`Période : ${activePeriodLabel}`}>
              <Text style={s.periodChipText} numberOfLines={1}>{activePeriodLabel}</Text>
              <Ionicons name="chevron-down" size={15} color={colors.forest} />
            </Pressable>
          </View>
          {range.valid && revenueHasData
            ? <RevenueChart points={stats.revenueSeries} unit={stats.revenueBucketUnit} revenue={stats.revenue} />
            : (
              <View style={s.chartEmpty}>
                <View style={s.chartEmptyIcon}><Ionicons name="analytics-outline" size={23} color="#28955A" /></View>
                <Text style={s.chartEmptyTitle}>{range.valid ? 'Aucun revenu confirmé' : 'Période invalide'}</Text>
                <Text style={s.chartEmptyText}>
                  {range.valid
                    ? 'Les revenus apparaîtront après confirmation d’un paiement.'
                    : 'Choisissez une période personnalisée valide pour afficher les résultats.'}
                </Text>
              </View>
            )}
          <Text style={s.chartFootnote}>Seuls les paiements vérifiés sont comptés comme revenus.</Text>
        </View>

        <View style={s.countriesCard}>
          <View style={s.sectionHeading}>
            <Ionicons name="earth-outline" size={22} color={colors.forest} />
            <Text style={s.sectionTitle}>Top pays</Text>
          </View>
          {stats.countries.length
            ? stats.countries.map((country) => (
              <View key={country.code} style={s.countryRow}>
                {country.flag
                  ? <Text style={s.countryFlag}>{country.flag}</Text>
                  : <View style={s.countryFlagFallback}><Ionicons name="flag-outline" size={18} color={colors.forest} /></View>}
                <Text style={s.countryName} numberOfLines={1}>{country.name}</Text>
                <Text style={s.countryCount}>{country.count} commande{country.count === 1 ? '' : 's'}</Text>
              </View>
            ))
            : (
              <View style={s.countryEmpty}>
                <Ionicons name="globe-outline" size={22} color={colors.muted} />
                <Text style={s.countryEmptyText}>Aucun pays n’est renseigné dans les commandes de cette période.</Text>
              </View>
            )}
        </View>
      </View>
    </SellerPage>
  );
}

const s = StyleSheet.create({
  fixedHeader: { backgroundColor: colors.white, borderBottomWidth: 1, borderBottomColor: '#E4E6E5' },
  pageContent: { alignSelf: 'center', gap: 14, paddingBottom: 24 },
  header: { minHeight: 62, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 2 },
  headerBackButton: { width: 38, height: 42, alignItems: 'flex-start', justifyContent: 'center' },
  headerSide: { width: 106, flexDirection: 'row', alignItems: 'center' },
  headerActions: { width: 106, flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 3 },
  headerIconButton: { width: 32, height: 38, alignItems: 'center', justifyContent: 'center' },
  headerTitle: { flex: 1, color: colors.forest, fontSize: 21, fontWeight: '800', textAlign: 'center' },
  quickFilters: { minHeight: 52, flexDirection: 'row', alignItems: 'stretch', borderTopWidth: 1, borderTopColor: '#F0F1F0' },
  quickFilter: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 3, borderRightWidth: 1, borderRightColor: '#E3E5E4' },
  quickFilterText: { color: '#666B68', fontSize: 13, fontWeight: '700', textAlign: 'center' },
  quickFilterTextActive: { color: '#229E62' },
  quickFilterIndicator: { position: 'absolute', right: 0, bottom: 0, left: 0, height: 2, backgroundColor: '#229E62' },
  quickFilterMenu: { width: 40, alignItems: 'center', justifyContent: 'center' },
  intro: { gap: 3, paddingBottom: 2 },
  subtitle: { color: colors.forest, fontSize: 15, fontWeight: '800' },
  periodCaption: { color: colors.muted, fontSize: 12 },
  inlinePanel: { gap: 10, padding: 13, borderRadius: 14, borderWidth: 1, borderColor: '#E2E7E3', backgroundColor: '#F8FAF8' },
  inlinePanelTitle: { color: colors.forest, fontSize: 14, fontWeight: '900' },
  metricsGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: 10 },
  metricCard: { minHeight: 130, justifyContent: 'space-between', padding: 16, borderRadius: 22, backgroundColor: colors.forest },
  metricCardTop: { height: 29, justifyContent: 'center' },
  metricValue: { color: colors.white, fontSize: 21, fontWeight: '900' },
  unavailableValue: { color: '#58615D' },
  metricLabel: { color: '#9FB4A7', fontSize: 13, fontWeight: '600' },
  metricFoot: { color: '#B9C9BF', fontSize: 10, marginTop: 2 },
  secondaryMetrics: { flexDirection: 'row', gap: 10 },
  visitorCard: { minHeight: 146, justifyContent: 'space-between', padding: 15, borderRadius: 21, backgroundColor: '#FFF0D7', borderWidth: 1, borderColor: '#F6E4C6' },
  profitCard: { minHeight: 146, justifyContent: 'space-between', padding: 15, borderRadius: 21, backgroundColor: '#F0E9FF', borderWidth: 1, borderColor: '#E5D9FA' },
  lightMetricValue: { color: '#28342E' },
  lightMetricLabel: { color: '#4F5A53' },
  lightMetricFoot: { color: '#7D867F' },
  chartCard: { overflow: 'hidden', padding: 15, borderRadius: 21, backgroundColor: colors.white, borderWidth: 1, borderColor: '#E9EEE9' },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 7 },
  sectionHeading: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  sectionTitle: { color: colors.forest, fontSize: 16, fontWeight: '900' },
  periodChip: { maxWidth: 135, minHeight: 35, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, paddingHorizontal: 10, borderRadius: 18, backgroundColor: '#F0F3F1' },
  periodChipText: { color: colors.forest, fontSize: 11, fontWeight: '800' },
  chartCanvas: { width: '100%', minHeight: 232 },
  chartEmpty: { minHeight: 196, alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: 22 },
  chartEmptyIcon: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 15, backgroundColor: '#EAF5ED' },
  chartEmptyTitle: { color: colors.forest, fontSize: 15, fontWeight: '900', textAlign: 'center' },
  chartEmptyText: { maxWidth: 280, color: colors.muted, fontSize: 12, lineHeight: 17, textAlign: 'center' },
  chartFootnote: { color: colors.muted, fontSize: 10, lineHeight: 15, marginTop: 2 },
  countriesCard: { gap: 12, padding: 16, borderRadius: 21, backgroundColor: colors.white, borderWidth: 1, borderColor: '#E9EEE9' },
  countryRow: { minHeight: 45, flexDirection: 'row', alignItems: 'center', gap: 10, borderBottomWidth: 1, borderBottomColor: '#EFF2EF' },
  countryFlag: { width: 32, fontSize: 22, textAlign: 'center' },
  countryFlagFallback: { width: 32, height: 30, alignItems: 'center', justifyContent: 'center' },
  countryName: { flex: 1, color: colors.forest, fontSize: 13, fontWeight: '700' },
  countryCount: { color: colors.muted, fontSize: 11, fontWeight: '700' },
  countryEmpty: { minHeight: 73, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, paddingHorizontal: 10 },
  countryEmptyText: { maxWidth: 300, flex: 1, color: colors.muted, fontSize: 12, lineHeight: 17 },
  optionGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  optionPill: { minHeight: 39, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 13, borderRadius: 20, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.white },
  optionPillActive: { borderColor: colors.forest, backgroundColor: colors.forest },
  optionPillText: { color: colors.forest, fontSize: 12, fontWeight: '700' },
  optionPillTextActive: { color: colors.white },
  customDateFields: { flexDirection: 'row', gap: 10, marginBottom: 10 },
  dateField: { flex: 1, gap: 6 },
  dateLabel: { color: colors.forest, fontSize: 12, fontWeight: '800' },
  dateInput: { minHeight: 47, paddingHorizontal: 12, borderRadius: 13, borderWidth: 1, borderColor: colors.line, color: colors.forest, fontSize: 14 },
  sheetError: { color: '#B33D43', fontSize: 12 },
  inlineApplyButton: { minHeight: 42, alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: 16, borderRadius: 12, backgroundColor: colors.forest },
  exportDisabled: { opacity: 0.48 },
  inlineApplyText: { color: colors.white, fontSize: 13, fontWeight: '900' },
  filterOptions: { gap: 6 },
  filterOption: { minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 12, borderRadius: 13, backgroundColor: '#F7F9F7' },
  filterOptionSelected: { backgroundColor: '#EAF4ED' },
  filterOptionText: { color: colors.forest, fontSize: 13, fontWeight: '600' },
  filterOptionTextSelected: { fontWeight: '900' },
  infoParagraph: { color: '#526159', fontSize: 13, lineHeight: 20 },
});
