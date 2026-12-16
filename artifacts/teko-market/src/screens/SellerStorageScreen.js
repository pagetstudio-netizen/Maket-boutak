import React, { useCallback, useEffect, useState } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as FileSystem from 'expo-file-system/legacy';
import { colors } from '../theme';
import { useCart } from '../cart';
import { Btn, confirmAction, EmptyStateIllustration } from '../ui';
import { SellerNotice, SellerPage, SellerSectionTitle } from './SellerShared';

const IMAGE_FILE = /\.(avif|gif|heic|jpe?g|png|webp)$/i;

function uriKey(uri) {
  return String(uri || '').split('?')[0];
}

function formatBytes(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 Ko';
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} Ko`;
  return `${(bytes / (1024 * 1024)).toFixed(1).replace('.', ',')} Mo`;
}

async function scanImages(directory, depth = 0) {
  if (!directory || depth > 8) return [];
  const entries = await FileSystem.readDirectoryAsync(directory);
  const result = [];
  for (const entry of entries) {
    const uri = `${directory.replace(/\/?$/, '/')}${entry}`;
    const info = await FileSystem.getInfoAsync(uri);
    if (!info.exists) continue;
    if (info.isDirectory) {
      result.push(...await scanImages(uri, depth + 1));
    } else if (IMAGE_FILE.test(entry)) {
      result.push({ uri, size: Number(info.size) || 0 });
    }
  }
  return result;
}

function productImageUris(products) {
  return [...new Set((products || []).flatMap((product) => [
    ...(Array.isArray(product.images) ? product.images : []),
    ...(Array.isArray(product.gallery) ? product.gallery : []),
    product.image,
  ]).map((uri) => typeof uri === 'string' ? uri : uri?.uri).filter(Boolean))];
}

export default function SellerStorageScreen({ navigation }) {
  const { sv, showActionFeedback } = useCart();
  const [files, setFiles] = useState([]);
  const [loading, setLoading] = useState(true);
  const [cleaning, setCleaning] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const productUris = productImageUris(sv.products);
  const protectedUris = new Set(productUris.map(uriKey));
  const cachedProductImages = files.filter((file) => protectedUris.has(uriKey(file.uri)));
  const unusedImages = files.filter((file) => !protectedUris.has(uriKey(file.uri)));
  const totalBytes = files.reduce((sum, file) => sum + file.size, 0);

  const refresh = useCallback(async () => {
    if (Platform.OS === 'web') {
      setLoading(false);
      setFiles([]);
      return;
    }
    const directory = FileSystem.cacheDirectory;
    if (!directory) {
      setError('Le cache local n’est pas accessible sur cet appareil.');
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
    try {
      setFiles(await scanImages(directory));
    } catch {
      setError('Impossible de lire le cache d’images de l’appareil.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const cleanUnusedImages = () => confirmAction({
    title: 'Nettoyer les images temporaires ?',
    message: 'Seules les images du cache non utilisées par vos produits seront supprimées. Les photos liées aux produits sont conservées.',
    confirmLabel: 'Nettoyer',
    icon: 'trash-outline',
    onConfirm: async () => {
      setCleaning(true);
      setMessage('');
      setError('');
      let removed = 0;
      try {
        for (const file of unusedImages) {
          await FileSystem.deleteAsync(file.uri, { idempotent: true });
          removed += 1;
        }
        await refresh();
        const result = `${removed} image${removed === 1 ? '' : 's'} temporaire${removed === 1 ? '' : 's'} supprimée${removed === 1 ? '' : 's'}.`;
        setMessage(result);
        showActionFeedback('Nettoyage terminé', result, 'trash-outline', 'warning');
      } catch {
        setError('Le nettoyage a été interrompu. Actualisez le relevé et réessayez.');
        showActionFeedback('Nettoyage interrompu', 'Actualisez le relevé et réessayez.', 'alert-circle-outline', 'error');
      } finally {
        setCleaning(false);
      }
    },
  });

  return (
    <SellerPage navigation={navigation} active="more">
      <View style={s.header}>
        <Text style={s.eyebrow}>FICHIERS DE LA BOUTIQUE</Text>
        <Text style={s.title}>Stockage et médias</Text>
        <Text style={s.subtitle}>Consultez les photos locales et nettoyez uniquement les images temporaires inutilisées.</Text>
      </View>

      <View style={s.summaryCard}>
        <View style={s.summaryTop}>
          <View style={s.summaryIcon}><Ionicons name="images-outline" size={23} color="#F0B36D" /></View>
          <View style={{ flex: 1 }}>
            <Text style={s.summaryLabel}>Cache d’images</Text>
            <Text style={s.summaryValue}>{Platform.OS === 'web' ? 'Géré par le navigateur' : loading ? 'Calcul…' : error ? 'Indisponible' : formatBytes(totalBytes)}</Text>
          </View>
        </View>
        <View style={s.metrics}>
          <View style={s.metric}><Text style={s.metricValue}>{productUris.length}</Text><Text style={s.metricLabel}>Photos liées aux produits</Text></View>
          <View style={s.metric}><Text style={s.metricValue}>{loading ? '…' : files.length}</Text><Text style={s.metricLabel}>Images en cache</Text></View>
          <View style={s.metric}><Text style={s.metricValue}>{loading ? '…' : cachedProductImages.length}</Text><Text style={s.metricLabel}>Protégées des produits</Text></View>
        </View>
      </View>

      <SellerSectionTitle>Fichiers en cache</SellerSectionTitle>
      {Platform.OS === 'web' ? (
        <SellerNotice title="Cache du navigateur">
          Le navigateur contrôle lui-même son cache. Pour gérer les fichiers de l’application mobile, ouvrez TEKO sur votre téléphone.
        </SellerNotice>
      ) : (
        <>
          <View style={s.fileCard}>
            <View style={s.fileIcon}><Ionicons name="image-outline" size={20} color={colors.forest} /></View>
            <View style={{ flex: 1 }}>
              <Text style={s.fileTitle}>Images temporaires non liées</Text>
              <Text style={s.fileSub}>{loading ? 'Lecture du cache…' : `${unusedImages.length} fichier${unusedImages.length === 1 ? '' : 's'} · ${formatBytes(unusedImages.reduce((sum, file) => sum + file.size, 0))}`}</Text>
            </View>
            <Ionicons name="ellipsis-horizontal" size={20} color={colors.muted} />
          </View>
          <View style={s.fileCard}>
          <View style={[s.fileIcon, { backgroundColor: '#E2EEF0' }]}><Ionicons name="shield-checkmark-outline" size={20} color="#477A86" /></View>
            <View style={{ flex: 1 }}>
              <Text style={s.fileTitle}>Images référencées par les produits</Text>
              <Text style={s.fileSub}>{cachedProductImages.length} image{cachedProductImages.length === 1 ? '' : 's'} trouvée{cachedProductImages.length === 1 ? '' : 's'} dans le cache · conservées</Text>
            </View>
          </View>
          <Btn
            light
            tone="red"
            t={cleaning ? 'Nettoyage…' : 'Nettoyer les images inutilisées'}
            icon="trash-outline"
            onPress={() => {
              if (!loading && !cleaning && unusedImages.length > 0) cleanUnusedImages();
            }}
            style={{ opacity: loading || cleaning || unusedImages.length === 0 ? 0.55 : 1 }}
          />
          {!loading && unusedImages.length === 0 && !error && <View style={s.emptyImages}><EmptyStateIllustration variant="default" width={120} height={88} /><Text style={s.helper}>Aucune image temporaire inutilisée à supprimer.</Text></View>}
        </>
      )}

      {!!error && <Text style={s.error} accessibilityRole="alert">{error}</Text>}
      {!!message && <Text style={s.success} accessibilityLiveRegion="polite">{message}</Text>}
      <Btn light tone="blue" t={loading ? 'Actualisation…' : 'Actualiser le relevé'} icon="refresh-outline" onPress={refresh} style={{ opacity: loading ? 0.6 : 1 }} />
      <SellerNotice title="Images des produits protégées">
        Le nettoyage ne touche pas aux photos actuellement utilisées par les produits. Les fichiers présents uniquement sur votre téléphone ne sont pas transmis.
      </SellerNotice>
    </SellerPage>
  );
}

const s = StyleSheet.create({
  emptyImages: { alignItems: 'center', gap: 4, paddingTop: 8 },
  header: { gap: 4, paddingTop: 2 },
  eyebrow: { color: colors.muted, fontSize: 9, fontWeight: '900', letterSpacing: 1 },
  title: { color: colors.forest, fontSize: 23, fontWeight: '900' },
  subtitle: { color: colors.muted, fontSize: 12, lineHeight: 18 },
  summaryCard: { padding: 15, borderRadius: 18, backgroundColor: colors.forest, gap: 14 },
  summaryTop: { flexDirection: 'row', alignItems: 'center', gap: 11 },
  summaryIcon: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 14, backgroundColor: '#5B4433' },
  summaryLabel: { color: '#D9E4DC', fontSize: 11, fontWeight: '700' },
  summaryValue: { marginTop: 3, color: '#F0B36D', fontSize: 20, fontWeight: '900' },
  metrics: { flexDirection: 'row', borderTopWidth: 1, borderTopColor: '#3A594A', paddingTop: 12 },
  metric: { flex: 1, gap: 4, paddingHorizontal: 7 },
  metricValue: { color: colors.white, fontSize: 16, fontWeight: '900' },
  metricLabel: { color: '#D9E4DC', fontSize: 9, lineHeight: 13 },
  fileCard: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: 15, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line },
  fileIcon: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center', borderRadius: 13, backgroundColor: '#FBE8D9' },
  fileTitle: { color: colors.forest, fontSize: 12, fontWeight: '800' },
  fileSub: { color: colors.muted, fontSize: 10, lineHeight: 14, marginTop: 3 },
  helper: { color: colors.muted, fontSize: 11, lineHeight: 16, textAlign: 'center' },
  error: { color: '#A33B3B', fontSize: 12, lineHeight: 17 },
  success: { color: '#167348', fontSize: 12, fontWeight: '700', lineHeight: 17 },
});
