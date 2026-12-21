import React, { useMemo, useState } from 'react';
import {
  FlatList,
  Modal,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, ClipPath, Defs, G, Polygon, Rect } from 'react-native-svg';
import { Ionicons } from '@expo/vector-icons';
import { Pressable } from '../TekoPressable';
import { colors } from '../theme';
import { normalizeCountrySearch, WEST_AFRICA_COUNTRIES } from '../phoneCountry.mjs';

const flagStar = (cx, cy, outer = 5.2, inner = 2.1) => {
  const points = [];
  for (let index = 0; index < 10; index += 1) {
    const radius = index % 2 === 0 ? outer : inner;
    const angle = ((index * 36) - 90) * (Math.PI / 180);
    points.push(`${cx + Math.cos(angle) * radius},${cy + Math.sin(angle) * radius}`);
  }
  return points.join(' ');
};

function FlagArtwork({ iso2 }) {
  switch (iso2) {
    case 'TG':
      return (
        <>
          {[0, 8, 16, 24, 32].map((y, index) => <Rect key={y} x="0" y={y} width="60" height="8" fill={index % 2 ? '#FFCE00' : '#006A4E'} />)}
          <Rect x="0" y="0" width="27" height="22" fill="#D21034" />
          <Polygon points={flagStar(13.5, 11, 6.5, 2.7)} fill="#FFFFFF" />
        </>
      );
    case 'BJ':
      return <><Rect width="24" height="40" fill="#008751" /><Rect x="24" width="36" height="20" fill="#FCD116" /><Rect x="24" y="20" width="36" height="20" fill="#E8112D" /></>;
    case 'BF':
      return <><Rect width="60" height="20" fill="#EF2B2D" /><Rect y="20" width="60" height="20" fill="#009E49" /><Polygon points={flagStar(30, 20, 8, 3.4)} fill="#FCD116" /></>;
    case 'CV': {
      const stars = Array.from({ length: 10 }, (_, index) => {
        const angle = ((index * 36) - 90) * (Math.PI / 180);
        return <Polygon key={index} points={flagStar(29 + Math.cos(angle) * 10, 18 + Math.sin(angle) * 10, 2.1, 0.85)} fill="#F7D116" />;
      });
      return <><Rect width="60" height="40" fill="#003893" /><Rect y="27" width="60" height="3" fill="#FFFFFF" /><Rect y="30" width="60" height="3" fill="#CF2027" /><Rect y="33" width="60" height="3" fill="#FFFFFF" />{stars}</>;
    }
    case 'CI':
      return <><Rect width="20" height="40" fill="#F77F00" /><Rect x="20" width="20" height="40" fill="#FFFFFF" /><Rect x="40" width="20" height="40" fill="#009A44" /></>;
    case 'GM':
      return <><Rect width="60" height="13" fill="#CE1126" /><Rect y="13" width="60" height="3" fill="#FFFFFF" /><Rect y="16" width="60" height="8" fill="#0C1C8C" /><Rect y="24" width="60" height="3" fill="#FFFFFF" /><Rect y="27" width="60" height="13" fill="#3A7728" /></>;
    case 'GH':
      return <><Rect width="60" height="13.34" fill="#CE1126" /><Rect y="13.33" width="60" height="13.34" fill="#FCD116" /><Rect y="26.66" width="60" height="13.34" fill="#006B3F" /><Polygon points={flagStar(30, 20, 7, 2.9)} fill="#000000" /></>;
    case 'GN':
      return <><Rect width="20" height="40" fill="#CE1126" /><Rect x="20" width="20" height="40" fill="#FCD116" /><Rect x="40" width="20" height="40" fill="#009460" /></>;
    case 'GW':
      return <><Rect width="20" height="40" fill="#CE1126" /><Rect x="20" width="40" height="20" fill="#FCD116" /><Rect x="20" y="20" width="40" height="20" fill="#009E49" /><Polygon points={flagStar(10, 20, 6.2, 2.5)} fill="#000000" /></>;
    case 'LR':
      return <>{Array.from({ length: 11 }, (_, index) => <Rect key={index} y={index * (40 / 11)} width="60" height={40 / 11 + 0.1} fill={index % 2 ? '#FFFFFF' : '#BF0A30'} />)}<Rect width="25" height="18" fill="#002868" /><Polygon points={flagStar(12.5, 9, 5.6, 2.3)} fill="#FFFFFF" /></>;
    case 'ML':
      return <><Rect width="20" height="40" fill="#14B53A" /><Rect x="20" width="20" height="40" fill="#FCD116" /><Rect x="40" width="20" height="40" fill="#CE1126" /></>;
    case 'MR':
      return <><Rect width="60" height="40" fill="#006233" /><Rect width="60" height="4" fill="#D01C1F" /><Rect y="36" width="60" height="4" fill="#D01C1F" /><Circle cx="30" cy="18" r="8.2" fill="#FCD116" /><Circle cx="30" cy="14.5" r="7.2" fill="#006233" /><Polygon points={flagStar(30, 17, 4.2, 1.7)} fill="#FCD116" /></>;
    case 'NE':
      return <><Rect width="60" height="13.34" fill="#E05206" /><Rect y="13.33" width="60" height="13.34" fill="#FFFFFF" /><Rect y="26.66" width="60" height="13.34" fill="#0DB02B" /><Circle cx="30" cy="20" r="6.5" fill="#E05206" /></>;
    case 'NG':
      return <><Rect width="20" height="40" fill="#008751" /><Rect x="20" width="20" height="40" fill="#FFFFFF" /><Rect x="40" width="20" height="40" fill="#008751" /></>;
    case 'SN':
      return <><Rect width="20" height="40" fill="#00853F" /><Rect x="20" width="20" height="40" fill="#FDEF42" /><Rect x="40" width="20" height="40" fill="#E31B23" /><Polygon points={flagStar(30, 20, 6.2, 2.5)} fill="#00853F" /></>;
    case 'SL':
      return <><Rect width="60" height="13.34" fill="#1EB53A" /><Rect y="13.33" width="60" height="13.34" fill="#FFFFFF" /><Rect y="26.66" width="60" height="13.34" fill="#0072C6" /></>;
    default:
      return <Rect width="60" height="40" fill="#E8EBE9" />;
  }
}

export function CountryFlag({ iso2, size = 32, circular = false }) {
  if (circular) {
    return (
      <Svg width={size} height={size} viewBox="0 0 40 40" accessibilityLabel={`Drapeau ${iso2}`}>
        <Defs>
          <ClipPath id={`flag-circle-${iso2}`}>
            <Circle cx="20" cy="20" r="19.5" />
          </ClipPath>
        </Defs>
        <G clipPath={`url(#flag-circle-${iso2})`}>
          <G transform="scale(0.6667, 1)">
            <FlagArtwork iso2={iso2} />
          </G>
        </G>
        <Circle cx="20" cy="20" r="19.5" fill="none" stroke="#000000" strokeOpacity="0.14" strokeWidth="1" />
      </Svg>
    );
  }
  return (
    <Svg width={size} height={size * (2 / 3)} viewBox="0 0 60 40" accessibilityLabel={`Drapeau ${iso2}`}>
      <Defs><ClipPath id={`flag-${iso2}`}><Rect width="60" height="40" rx="4" /></ClipPath></Defs>
      <G clipPath={`url(#flag-${iso2})`}><FlagArtwork iso2={iso2} /></G>
      <Rect x="0.5" y="0.5" width="59" height="39" rx="4" fill="none" stroke="#000000" strokeOpacity="0.12" />
    </Svg>
  );
}

export function WestAfricaCountryPickerModal({ visible, selectedCountry, onSelect, onClose }) {
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const [query, setQuery] = useState('');
  const countries = useMemo(() => {
    const normalized = normalizeCountrySearch(query);
    const filtered = normalized
      ? WEST_AFRICA_COUNTRIES.filter((country) => (
        normalizeCountrySearch(`${country.name} ${country.iso2} ${country.dialCode}`).includes(normalized)
      ))
      : WEST_AFRICA_COUNTRIES;
    const selected = filtered.find((country) => country.iso2 === selectedCountry?.iso2);
    return selected
      ? [selected, ...filtered.filter((country) => country.iso2 !== selected.iso2)]
      : filtered;
  }, [query, selectedCountry?.iso2]);

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <View style={pickerStyles.overlay}>
        <Pressable style={pickerStyles.scrim} onPress={onClose} accessibilityRole="button" accessibilityLabel="Fermer la sélection du pays" />
        <SafeAreaView edges={['bottom']} style={[pickerStyles.sheet, { maxHeight: Math.min(height * 0.82, 700), paddingBottom: Math.max(insets.bottom, 12) }]}>
          <View style={pickerStyles.handle} />
          <View style={pickerStyles.header}>
            <View style={pickerStyles.headingCopy}>
              <Text style={pickerStyles.title}>Choisir un pays</Text>
              <Text style={pickerStyles.subtitle}>Inscription régionale · services disponibles au Togo</Text>
            </View>
            <Pressable onPress={onClose} style={pickerStyles.closeButton} accessibilityRole="button" accessibilityLabel="Fermer">
              <Ionicons name="close" size={20} color={colors.forest} />
            </Pressable>
          </View>
          <View style={pickerStyles.search}>
            <Ionicons name="search-outline" size={18} color={colors.muted} />
            <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder="Rechercher un pays ou un indicatif"
              placeholderTextColor={colors.muted}
              style={pickerStyles.searchInput}
              autoCapitalize="none"
              autoCorrect={false}
              accessibilityLabel="Rechercher un pays"
              testID="country-search"
            />
            {!!query && (
              <Pressable onPress={() => setQuery('')} accessibilityRole="button" accessibilityLabel="Effacer la recherche">
                <Ionicons name="close-circle" size={18} color={colors.muted} />
              </Pressable>
            )}
          </View>
          <FlatList
            data={countries}
            keyExtractor={(item) => item.iso2}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
            contentContainerStyle={pickerStyles.countryList}
            ListEmptyComponent={<Text style={pickerStyles.empty}>Aucun pays trouvé.</Text>}
            renderItem={({ item }) => {
              const selected = item.iso2 === selectedCountry?.iso2;
              return (
                <Pressable
                  onPress={() => { onSelect(item); setQuery(''); }}
                  style={[pickerStyles.countryRow, selected && pickerStyles.countryRowSelected]}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  accessibilityLabel={`${item.name}, indicatif ${item.dialCode}`}
                  testID={`country-option-${item.iso2}`}
                >
                  <CountryFlag iso2={item.iso2} size={34} circular />
                  <Text style={[pickerStyles.countryName, selected && pickerStyles.countryNameSelected]}>{item.name}</Text>
                  <Text style={pickerStyles.dialCode}>{item.dialCode}</Text>
                  {selected && <Ionicons name="checkmark-circle" size={19} color={colors.forest} />}
                </Pressable>
              );
            }}
          />
        </SafeAreaView>
      </View>
    </Modal>
  );
}

const pickerStyles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(10, 17, 13, 0.44)' },
  scrim: { ...StyleSheet.absoluteFillObject },
  sheet: { overflow: 'hidden', paddingHorizontal: 18, paddingTop: 9, borderTopLeftRadius: 26, borderTopRightRadius: 26, backgroundColor: colors.white },
  handle: { alignSelf: 'center', width: 42, height: 4, marginBottom: 15, borderRadius: 4, backgroundColor: '#D9DEDA' },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 15 },
  headingCopy: { flex: 1, gap: 3 },
  title: { color: colors.forest, fontSize: 19, fontWeight: '800' },
  subtitle: { color: colors.muted, fontSize: 12 },
  closeButton: { width: 38, height: 38, alignItems: 'center', justifyContent: 'center', borderRadius: 19, backgroundColor: colors.surface },
  search: { height: 46, flexDirection: 'row', alignItems: 'center', gap: 9, marginBottom: 10, paddingHorizontal: 12, borderRadius: 13, backgroundColor: colors.surface },
  searchInput: { flex: 1, height: 44, color: colors.forest, fontSize: 13 },
  countryList: { paddingBottom: 12 },
  countryRow: { minHeight: 55, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 10, borderRadius: 12 },
  countryRowSelected: { backgroundColor: colors.softGreen },
  countryName: { flex: 1, color: colors.forest, fontSize: 14, fontWeight: '600' },
  countryNameSelected: { fontWeight: '800' },
  dialCode: { color: colors.muted, fontSize: 13, fontWeight: '700' },
  empty: { paddingVertical: 24, color: colors.muted, textAlign: 'center', fontSize: 13 },
});
