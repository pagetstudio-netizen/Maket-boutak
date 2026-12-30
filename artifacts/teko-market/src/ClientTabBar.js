import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Keyboard, Platform, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Pressable } from './TekoPressable';
import { colors } from './theme';

const icons = {
  Accueil: 'home',
  Market: 'storefront',
  Commandes: 'receipt',
  Panier: 'cart',
  Profil: 'person',
};

export default function ClientTabBar({ state, descriptors, navigation, insets, compact }) {
  const [keyboardVisible, setKeyboardVisible] = useState(false);
  const scale = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const showSubscription = Keyboard.addListener(showEvent, () => setKeyboardVisible(true));
    const hideSubscription = Keyboard.addListener(hideEvent, () => setKeyboardVisible(false));
    return () => {
      showSubscription.remove();
      hideSubscription.remove();
    };
  }, []);

  useEffect(() => {
    const animation = Animated.timing(scale, {
      toValue: compact ? 0.74 : 1,
      duration: 280,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: Platform.OS !== 'web',
    });
    animation.start();
    return () => animation.stop();
  }, [compact, scale]);

  if (keyboardVisible) return null;
  const bottomOffset = Platform.OS === 'ios'
    ? Math.max(22, insets.bottom + 18)
    : Math.max(14, insets.bottom + 10);

  return (
    <View
      pointerEvents="box-none"
      style={[styles.positioner, { bottom: bottomOffset }]}
    >
      <Animated.View style={[styles.capsule, { transform: [{ scale }] }]}>
        {state.routes.map((route, index) => {
          const focused = state.index === index;
          const options = descriptors[route.key]?.options || {};
          const label = options.tabBarLabel ?? options.title ?? route.name;
          const labelText = typeof label === 'string' ? label : route.name;
          const badge = options.tabBarBadge;

          const onPress = () => {
            const event = navigation.emit({
              type: 'tabPress',
              target: route.key,
              canPreventDefault: true,
            });
            if (!focused && !event.defaultPrevented) {
              navigation.navigate(route.name, route.params);
            }
          };
          const onLongPress = () => navigation.emit({ type: 'tabLongPress', target: route.key });

          return (
            <Pressable
              key={route.key}
              feedback={false}
              style={styles.item}
              onPress={onPress}
              onLongPress={onLongPress}
              accessibilityRole="button"
              accessibilityLabel={options.tabBarAccessibilityLabel || labelText}
              accessibilityState={focused ? { selected: true } : {}}
              testID={options.tabBarButtonTestID}
            >
              <View style={[styles.iconWrap, focused && styles.activeIcon]}>
                <Ionicons
                  name={icons[route.name] || 'ellipse-outline'}
                  size={focused ? 27 : 22}
                  color={colors.black}
                />
              </View>
              <Text
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.88}
                style={[styles.label, focused && styles.activeLabel]}
              >
                {labelText}
              </Text>
              {badge !== undefined && badge !== null && badge !== false && (
                <View style={styles.badge}>
                  <Text numberOfLines={1} style={styles.badgeText}>{badge}</Text>
                </View>
              )}
            </Pressable>
          );
        })}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  positioner: {
    position: 'absolute',
    left: 22,
    right: 22,
    alignItems: 'center',
  },
  capsule: {
    width: '100%',
    height: 66,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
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
  item: {
    position: 'relative',
    flex: 1,
    minWidth: 0,
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  iconWrap: {
    width: 32,
    height: 32,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  activeIcon: {
    width: 38,
    height: 38,
    borderRadius: 15,
    backgroundColor: '#DDF2BE',
  },
  label: {
    maxWidth: '100%',
    color: colors.black,
    fontSize: 10,
    fontWeight: '700',
    lineHeight: 14,
    textAlign: 'center',
  },
  activeLabel: {
    color: colors.forest,
    fontWeight: '900',
  },
  badge: {
    position: 'absolute',
    top: 7,
    right: 7,
    minWidth: 17,
    height: 17,
    paddingHorizontal: 4,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#F5F5EF',
    backgroundColor: colors.green,
  },
  badgeText: {
    color: colors.black,
    fontSize: 9,
    fontWeight: '800',
  },
});
