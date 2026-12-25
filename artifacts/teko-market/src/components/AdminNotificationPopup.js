import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AppState,
  Image,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Pressable } from '../TekoPressable';
import { getAdminPopupDestination } from '../notificationNavigation.mjs';

const VISUALS = {
  community: { source: require('../../assets/notification-campaign/community.jpg'), kind: 'art' },
  seller: { source: require('../../assets/notification-campaign/seller.jpg'), kind: 'art' },
  marketplace: { source: require('../../assets/notification-campaign/marketplace.jpg'), kind: 'art' },
  icon_bell: { source: require('../../assets/notification-campaign/icon-bell.png'), kind: 'icon' },
  icon_megaphone: { source: require('../../assets/notification-campaign/icon-megaphone.png'), kind: 'icon' },
  icon_gift: { source: require('../../assets/notification-campaign/icon-gift.png'), kind: 'icon' },
};

export default function AdminNotificationPopup({
  userId,
  userRole,
  ready,
  triggerKey,
  onClaim,
  onNavigate,
}) {
  const [active, setActive] = useState(null);
  const activeRef = useRef(null);
  const claimedThisSession = useRef(new Set());
  const claimingGeneration = useRef(null);
  const generation = useRef(0);
  const previousUserId = useRef(userId);

  useEffect(() => {
    if (previousUserId.current === userId) return;
    previousUserId.current = userId;
    generation.current += 1;
    claimedThisSession.current.clear();
    claimingGeneration.current = null;
    activeRef.current = null;
    setActive(null);
  }, [userId]);

  const claimNext = useCallback(async () => {
    if (!userId || !ready || activeRef.current || claimingGeneration.current === generation.current) return;
    const requestGeneration = generation.current;
    claimingGeneration.current = requestGeneration;
    try {
      const notification = await onClaim([...claimedThisSession.current]);
      if (
        requestGeneration !== generation.current
        || !notification?.id
        || !VISUALS[notification.popup?.imageKey]
      ) return;
      claimedThisSession.current.add(String(notification.id));
      activeRef.current = notification;
      setActive(notification);
    } catch {
      // A temporary popup request failure must not block the marketplace.
    } finally {
      if (claimingGeneration.current === requestGeneration) claimingGeneration.current = null;
    }
  }, [onClaim, ready, userId]);

  useEffect(() => {
    if (ready && userId) void claimNext();
  }, [claimNext, ready, triggerKey, userId]);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void claimNext();
    });
    return () => subscription.remove();
  }, [claimNext]);

  const dismiss = useCallback(() => {
    activeRef.current = null;
    setActive(null);
  }, []);

  const visual = active?.popup?.imageKey ? VISUALS[active.popup.imageKey] : null;
  const buttonTarget = typeof active?.popup?.buttonTarget === 'string'
    ? active.popup.buttonTarget
    : null;
  const buttonLabel = typeof active?.popup?.buttonLabel === 'string'
    ? active.popup.buttonLabel.trim()
    : '';
  const buttonDestination = getAdminPopupDestination(
    buttonTarget,
    active?.popup?.buttonUrl,
    { role: userRole },
  );
  const showButton = Boolean(buttonDestination && buttonLabel);

  const handleButtonPress = useCallback(() => {
    if (showButton) onNavigate(buttonDestination);
    dismiss();
  }, [buttonDestination, dismiss, onNavigate, showButton]);

  return (
    <Modal
      visible={Boolean(active && visual)}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={dismiss}
    >
      <View style={styles.overlay}>
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={dismiss}
          feedback={false}
          accessible
          accessibilityRole="button"
          accessibilityLabel="Fermer la notification"
        />
        <View style={styles.sheet} accessibilityViewIsModal>
          <ScrollView
            bounces={false}
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.content}
          >
            <View style={[styles.visualFrame, visual?.kind === 'icon' && styles.iconFrame]}>
              {visual && (
                <Image
                  source={visual.source}
                  style={visual.kind === 'icon' ? styles.iconImage : styles.artImage}
                  resizeMode={visual.kind === 'icon' ? 'contain' : 'cover'}
                  accessibilityLabel={visual.kind === 'icon' ? 'Visuel de notification' : 'Illustration de notification'}
                />
              )}
              <Pressable
                style={styles.closeButton}
                onPress={dismiss}
                accessibilityRole="button"
                accessibilityLabel="Fermer"
                hitSlop={8}
              >
                <Text style={styles.closeText}>×</Text>
              </Pressable>
            </View>

            <View style={styles.brandRow}>
              <View style={styles.brandMark}><Text style={styles.brandLetter}>T</Text></View>
              <Text style={styles.brandName}>TEKO</Text>
              <View style={styles.brandDot} />
              <Text style={styles.brandTime}>À l’instant</Text>
            </View>

            <Text style={styles.title}>{active?.title || ''}</Text>
            <Text style={styles.message}>{active?.body || ''}</Text>

            {showButton ? (
              <Pressable
                style={({ pressed }) => [styles.actionButton, pressed && styles.actionButtonPressed]}
                onPress={handleButtonPress}
                accessibilityRole="button"
                accessibilityLabel={buttonLabel}
                testID="button-admin-notification-action"
              >
                <Text style={styles.actionButtonText}>{buttonLabel}</Text>
              </Pressable>
            ) : (
              <Pressable
                style={({ pressed }) => [styles.dismissButton, pressed && styles.dismissButtonPressed]}
                onPress={dismiss}
                accessibilityRole="button"
              >
                <Text style={styles.dismissButtonText}>Fermer</Text>
              </Pressable>
            )}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'flex-end',
    paddingHorizontal: 12,
    paddingTop: 30,
    paddingBottom: 26,
    backgroundColor: 'rgba(10, 24, 18, 0.62)',
  },
  sheet: {
    width: '100%',
    maxWidth: 460,
    maxHeight: '88%',
    overflow: 'hidden',
    borderRadius: 27,
    backgroundColor: '#FFFEFA',
    shadowColor: '#07150D',
    shadowOffset: { width: 0, height: 16 },
    shadowOpacity: 0.24,
    shadowRadius: 28,
    elevation: 18,
  },
  content: {
    paddingBottom: 22,
  },
  visualFrame: {
    height: 198,
    overflow: 'hidden',
    backgroundColor: '#F1EEE4',
  },
  iconFrame: {
    height: 166,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#F4F6E9',
  },
  artImage: {
    width: '100%',
    height: '100%',
  },
  iconImage: {
    width: 148,
    height: 148,
  },
  closeButton: {
    position: 'absolute',
    top: 12,
    right: 12,
    width: 34,
    height: 34,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 17,
    backgroundColor: 'rgba(255,255,255,0.94)',
  },
  closeText: {
    marginTop: -2,
    color: '#284438',
    fontSize: 24,
    fontWeight: '500',
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingHorizontal: 20,
    marginTop: 18,
    marginBottom: 10,
  },
  brandMark: {
    width: 21,
    height: 21,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 7,
    backgroundColor: '#178947',
  },
  brandLetter: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '800',
  },
  brandName: {
    color: '#315D41',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1.4,
  },
  brandDot: {
    width: 4,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#AEB8AB',
  },
  brandTime: {
    color: '#89958A',
    fontSize: 10,
  },
  title: {
    paddingHorizontal: 20,
    color: '#183B2D',
    fontSize: 22,
    lineHeight: 28,
    fontWeight: '800',
    letterSpacing: -0.45,
  },
  message: {
    paddingHorizontal: 20,
    marginTop: 8,
    color: '#506256',
    fontSize: 15,
    lineHeight: 22,
  },
  actionButton: {
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    marginHorizontal: 20,
    marginTop: 20,
    paddingHorizontal: 16,
    borderRadius: 12,
    backgroundColor: '#168746',
  },
  actionButtonPressed: {
    backgroundColor: '#0F6938',
    transform: [{ scale: 0.99 }],
  },
  actionButtonText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
  },
  dismissButton: {
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    marginHorizontal: 20,
    marginTop: 17,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: '#E6EBE2',
  },
  dismissButtonPressed: {
    opacity: 0.65,
  },
  dismissButtonText: {
    color: '#627568',
    fontSize: 13,
    fontWeight: '600',
  },
});
