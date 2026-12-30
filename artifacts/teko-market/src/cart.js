import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { AppState, Platform, View } from 'react-native';
import { ACTION_TOAST_DURATION_MS, isRepeatedActionResult, registerActionFeedbackHandler } from './actionFeedback';
import ActionFeedbackModal from './ActionFeedbackModal';
import ActionFeedbackToast from './ActionFeedbackToast';
import { canConfirmReceipt, getBuyerIdentity, getEligibleReviewOrder } from './productReviews.mjs';
import {
  buildSellerCancellationPatch,
  getNextSellerOrderStatus,
} from './orderLifecycle.mjs';
import { getShopProducts } from './sellerShops.mjs';
import { canPublishSellerProduct, canPublishSellerShop } from './sellerKyc.mjs';
import { getSellerWalletSummary } from './sellerLedger.mjs';
import { getCustomerRefundStatusMessage } from './customerPaymentHistory.mjs';
import { getShopVisibilityFailureMessage } from './shopVisibilityErrors.mjs';
import { calculateSellerWithdrawalAmounts, prepareWithdrawalAccount, validateSellerWithdrawal } from './sellerWithdrawal.mjs';
import { addRemotePushReceivedListener, getExpoPushToken, presentDevicePushNotification } from './remotePushNotifications';
import {
  getReferralWalletSummary,
  isValidReferralCode,
  normalizeReferralCode,
  DEFAULT_REFERRAL_PROGRAM_CONFIG,
} from './referrals.mjs';
import { DEFAULT_LOYALTY_WHEEL_STATE } from './loyaltyWheel.mjs';
import {
  clearApiSessionToken,
  reportDeliveryAddressSaveMismatch,
  setApiSessionToken,
  tekoApi,
  tekoApiUpload,
} from './tekoApi';
import { getDeviceRegistrationPayload } from './deviceSecurity.mjs';
import { getOptionalCurrentLocationPayload } from './currentLocation';
import { getLoginErrorMessage } from './authErrorMessages.mjs';
import { redirectToLogin } from './authNavigation.mjs';
import { getRateLimitMessage } from './rateLimitMessage.mjs';
import { getGoogleAuthErrorMessage } from './googleAuthErrors.mjs';
import { cartLineKey } from './productVariants.mjs';
import { filterCartItemsByLineKeys, removeOrderedCartQuantities } from './cartSelection.mjs';
import { createSubmissionId } from './submissionId.mjs';
import { deliveryAddressListsMatch } from './deliveryAddresses.mjs';
const Ctx = createContext(null);
const DEFAULT_PLATFORM_CONTROLS = {
  services: {
    registrations: { enabled: true, reason: '' },
    logins: { enabled: true, reason: '' },
    purchases: { enabled: true, reason: '' },
    payments: { enabled: true, reason: '' },
    sellerWithdrawals: { enabled: true, reason: '' },
    referrals: { enabled: true, reason: '' },
  },
};
const mapBackendNotifications = (items) => (Array.isArray(items) ? items : []).map((item) => ({
  ...item,
  t: item.title,
  m: item.body,
  icon: item.data?.icon || 'notifications-outline',
  read: Boolean(item.read_at),
  createdAt: item.created_at || item.createdAt,
  source: 'server',
}));
const normalizeOrdersForAccount = (orders, accountId) => (
  Array.isArray(orders)
    ? orders.map((order) => ({
      ...order,
      items: (Array.isArray(order.items) ? order.items : []).map((item) => ({
        ...item,
        p: {
          ...(item.p || {}),
          seller: String(item.p?.sellerId || '') === accountId ? 'me' : item.p?.seller,
        },
      })),
    }))
    : []
);
const hideExpiredCertification = (shop, now = Date.now()) => {
  const expiresAt = Date.parse(shop?.certificationExpiresAt);
  return shop?.cert && Number.isFinite(expiresAt) && expiresAt <= now
    ? { ...shop, cert: false }
    : shop;
};
export const useCart = () => useContext(Ctx);
const toAppUser = (user) => user ? {
  ...user,
  ...(user.profile || {}),
  name: user.name || user.fullName || user.full_name || '',
  avatar: user.profile?.avatar || user.avatar || null,
} : null;

export const ORDER_REPORT_REASONS = [
  'Produit non reçu',
  'Produit différent du catalogue',
  'Produit différent de sa description',
  'Article endommagé ou défectueux',
  'Autre problème avec la commande',
];

  // L’API Plesk est la source de vérité; ces états ne servent qu’au rendu pendant les requêtes.
export function CartProvider({ children }) {
  const [items, setItems] = useState([]);
  const [favs, setFavs] = useState([]);
  const [followedShops, setFollowedShops] = useState([]);
  const [orders, setOrders] = useState([]);
  const [paymentAttempts, setPaymentAttempts] = useState([]);
  const ordersRefreshInFlightRef = useRef(null);
  const completedPaymentCartSyncRef = useRef(new Set());
  const [productReviews, setProductReviews] = useState([]);
  const [referralTransactions, setReferralTransactions] = useState([]);
  const [loyaltyWheel, setLoyaltyWheel] = useState(DEFAULT_LOYALTY_WHEEL_STATE);
  const [orderReports, setOrderReports] = useState([]);
  const [user, setUser] = useState(null);
  const userIdRef = useRef('');
  userIdRef.current = String(user?.id || '');
  const [pendingGoogleRegistration, setPendingGoogleRegistration] = useState(null);
  const [sessionChecked, setSessionChecked] = useState(false);
  const [apiStatus, setApiStatus] = useState('checking');
  const [catalog, setCatalog] = useState({ shops: [], products: [], ads: [] });
  const [recentlyViewedIds, setRecentlyViewedIds] = useState([]);
  const recordProductView = useCallback((productId) => {
    const id = String(productId || '').trim();
    if (!id) return;
    setRecentlyViewedIds((current) => [id, ...current.filter((item) => item !== id)].slice(0, 10));
  }, []);
  const refreshCatalog = useCallback(async () => {
    try {
      const [health, publicCatalog] = await Promise.all([
        tekoApi('/health', { auth: false }),
        tekoApi('/v1/catalog', { auth: false }),
      ]);
      if (!health.ok || health.database !== 'connected') throw new Error('API_DATABASE_UNAVAILABLE');
      setCatalog({
        shops: Array.isArray(publicCatalog.shops) ? publicCatalog.shops.map((shop) => hideExpiredCertification(shop)) : [],
        products: Array.isArray(publicCatalog.products) ? publicCatalog.products : [],
        ads: Array.isArray(publicCatalog.ads) ? publicCatalog.ads : [],
      });
      setApiStatus('connected');
      return true;
    } catch {
      setApiStatus('unavailable');
      return false;
    }
  }, []);
  const [paymentConfig, setPaymentConfig] = useState(null);
  const [selectedPaymentMethod, setSelectedPaymentMethod] = useState('');
  const [paymentConfigLoading, setPaymentConfigLoading] = useState(true);
  const [paymentConfigError, setPaymentConfigError] = useState(false);
  const paymentConfigFetchedAt = useRef(0);
  const [sellerAdsPricing, setSellerAdsPricing] = useState(null);
  const [sellerAdsPricingLoading, setSellerAdsPricingLoading] = useState(false);
  const [sellerAdsPricingError, setSellerAdsPricingError] = useState(false);
  const [referralProgramConfig, setReferralProgramConfig] = useState(DEFAULT_REFERRAL_PROGRAM_CONFIG);
  const referralProgramConfigFetchedAt = useRef(0);
  const [platformControls, setPlatformControls] = useState(DEFAULT_PLATFORM_CONTROLS);
  const [platformControlsError, setPlatformControlsError] = useState(false);
  const platformControlsFetchedAt = useRef(0);
  const [settings, setSettings] = useState({ notifications: true, promotions: true });
  const [actionDialog, setActionDialog] = useState(null);
  const [actionToast, setActionToast] = useState(null);
  const toastTimer = useRef(null);
  const unpaidOrderReminderSentRef = useRef('');
  const toastSequence = useRef(0);
  const referralActionLock = useRef(false);
  const loginPromiseRef = useRef(null);
  const sessionRestoreInFlightRef = useRef(null);
  const sellerAdInFlightRef = useRef(new Set());
  const sellerAdRequestIdsRef = useRef(new Map());
  const referralWithdrawalRequestIdsRef = useRef(new Map());
  const [notifs, setNotifs] = useState([]);
  const [registeredPushToken, setRegisteredPushToken] = useState(null);
  const [sv, setSv] = useState({
    shop: null,
    shops: [],
    activeShopId: null,
    products: [],
    digitalAssets: [],
    ads: [],
    codes: [],
    sellerCodes: [],
    withdrawals: [],
    withdrawalAccounts: [],
  });
  const [sellerProductPagination, setSellerProductPagination] = useState({ nextCursor: null, hasMore: false });
  // Seul le statut confirmé par l’administrateur et renvoyé par l’API peut valider le KYC.
  const hasVerifiedKyc = user?.kycStatus === 'approved' || sv.shop?.kycStatus === 'approved';
  const updSv = (p) => setSv((s) => ({ ...s, ...p }));
  const refreshPaymentConfig = useCallback(async () => {
    setPaymentConfigLoading(true);
    try {
      const config = await tekoApi('/v1/payment-config');
      if (!config || !Array.isArray(config.countries)) throw new Error('INVALID_PAYMENT_CONFIG');
      setPaymentConfig(config);
      setPaymentConfigError(false);
      paymentConfigFetchedAt.current = Date.now();
      return config;
    } catch {
      setPaymentConfigError(true);
      return null;
    } finally {
      setPaymentConfigLoading(false);
    }
  }, []);
  const refreshSellerAdsPricing = useCallback(async () => {
    setSellerAdsPricingLoading(true);
    try {
      const response = await tekoApi('/v1/seller/ads/pricing');
      const config = response?.config;
      if (!config || !Array.isArray(config.plans) || !config.plans.length) {
        throw new Error('INVALID_SELLER_ADS_PRICING');
      }
      setSellerAdsPricing(config);
      setSellerAdsPricingError(false);
      return config;
    } catch {
      setSellerAdsPricingError(true);
      return null;
    } finally {
      setSellerAdsPricingLoading(false);
    }
  }, []);
  const refreshPlatformControls = useCallback(async () => {
    try {
      const controls = await tekoApi('/v1/platform-controls');
      if (!controls || typeof controls.services !== 'object') throw new Error('INVALID_PLATFORM_CONTROLS');
      setPlatformControls(controls);
      setPlatformControlsError(false);
      platformControlsFetchedAt.current = Date.now();
      return controls;
    } catch {
      setPlatformControlsError(true);
      return null;
    }
  }, []);
  const refreshReferralProgramConfig = useCallback(async () => {
    try {
      const config = await tekoApi('/v1/referrals/config');
      const next = {
        configurationVersion: Number(config?.configurationVersion),
        rewardCoins: Number(config?.rewardCoins),
        conversionCoins: Number(config?.conversionCoins),
        conversionXof: Number(config?.conversionXof),
      };
      if (!Object.values(next).every((value) => Number.isSafeInteger(value) && value > 0)) {
        throw new Error('INVALID_REFERRAL_PROGRAM_CONFIG');
      }
      setReferralProgramConfig(next);
      referralProgramConfigFetchedAt.current = Date.now();
      return next;
    } catch {
      return null;
    }
  }, []);
  useEffect(() => {
    void refreshPaymentConfig();
    void refreshPlatformControls();
    void refreshReferralProgramConfig();
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active' && Date.now() - paymentConfigFetchedAt.current > 30_000) {
        void refreshPaymentConfig();
      }
      if (state === 'active' && Date.now() - platformControlsFetchedAt.current > 30_000) {
        void refreshPlatformControls();
      }
      if (state === 'active' && Date.now() - referralProgramConfigFetchedAt.current > 30_000) {
        void refreshReferralProgramConfig();
      }
    });
    const polling = setInterval(() => {
      if (AppState.currentState === 'active' && Date.now() - referralProgramConfigFetchedAt.current >= 60_000) {
        void refreshReferralProgramConfig();
      }
    }, 60_000);
    return () => {
      subscription.remove();
      clearInterval(polling);
    };
  }, [refreshPaymentConfig, refreshPlatformControls, refreshReferralProgramConfig]);
  const hydrateFromBackend = (data) => {
    const shops = Array.isArray(data.shops) ? data.shops.map((shop) => hideExpiredCertification(shop)) : [];
    const accountId = String(data.user?.id || '');
    userIdRef.current = accountId;
    const referralTransactions = Array.isArray(data.referralTransactions)
      ? data.referralTransactions
        .filter((transaction) => transaction && typeof transaction === 'object' && !Array.isArray(transaction))
        .map((transaction) => ({ ...transaction, userId: transaction.userId ?? accountId }))
      : [];
    setSellerProductPagination({
      nextCursor: data.productsPagination?.nextCursor || null,
      hasMore: Boolean(data.productsPagination?.hasMore),
    });
    const orders = normalizeOrdersForAccount(data.orders, accountId);
    const attempts = Array.isArray(data.paymentAttempts) ? data.paymentAttempts : [];
    const notifications = mapBackendNotifications(data.notifications);
    setUser(toAppUser(data.user));
    setItems(Array.isArray(data.cart) ? data.cart : []);
    setFavs(Array.isArray(data.favorites) ? data.favorites : []);
    setFollowedShops(Array.isArray(data.followedShops) ? data.followedShops : []);
    setOrders(orders);
    setPaymentAttempts(attempts);
    completedPaymentCartSyncRef.current = new Set(
      attempts.filter((attempt) => attempt?.orderId).map((attempt) => String(attempt.id)),
    );
    setProductReviews([]);
    setReferralTransactions(referralTransactions);
    setOrderReports(Array.isArray(data.orderReports) ? data.orderReports : []);
    setSettings(data.settings || { notifications: true, promotions: true });
    setNotifs(notifications);
    setSv((current) => ({
      ...current,
      shop: shops[0] || null,
      shops,
      activeShopId: shops[0]?.id || null,
      products: Array.isArray(data.products) ? data.products : [],
      ads: Array.isArray(data.ads) ? data.ads : [],
      sellerCodes: Array.isArray(data.sellerCodes) ? data.sellerCodes : [],
      withdrawals: Array.isArray(data.withdrawals) ? data.withdrawals : [],
      withdrawalAccounts: Array.isArray(data.withdrawalAccounts) ? data.withdrawalAccounts : [],
    }));
    const unpaidBuyerOrders = orders.filter((order) => {
      const orderBuyerId = String(order.buyerId || order.buyer_id || order.userId || '');
      if (orderBuyerId && accountId && orderBuyerId !== accountId) return false;
      const orderStatus = String(order.status || '');
      if (orderStatus === 'Annulée' || orderStatus === 'Livrée') return false;
      const paymentStatus = String(order.paymentStatus || order.payment?.status || '').toLowerCase();
      return ['pending', 'unpaid', 'created', 'initiated', 'awaiting_payment', 'failed'].includes(paymentStatus);
    });
    if (
      accountId
      && unpaidBuyerOrders.length > 0
      && data.settings?.notifications !== false
    ) {
      const reminderKey = `${accountId}:${unpaidBuyerOrders.map((item) => item.id).sort().join(',')}`;
      if (unpaidOrderReminderSentRef.current !== reminderKey) {
        unpaidOrderReminderSentRef.current = reminderKey;
        const clientName = String(data.user?.name || '').trim() || 'client';
        if (unpaidBuyerOrders.length === 1) {
          const orderRef = unpaidBuyerOrders[0].reference || unpaidBuyerOrders[0].id || '';
          void presentDevicePushNotification({
            title: '⏳ Finalisez votre commande sur Teko Market',
            body: `Bonjour ${clientName}, votre commande${orderRef ? ` ${orderRef}` : ''} est en attente de paiement. Finalisez votre règlement pour valider votre achat ! 💳`,
            data: { route: 'Orders', orderId: unpaidBuyerOrders[0].id },
          });
        } else {
          void presentDevicePushNotification({
            title: `⏳ ${unpaidBuyerOrders.length} commandes en attente de paiement`,
            body: `Bonjour ${clientName}, vous avez ${unpaidBuyerOrders.length} commandes non finalisées sur Teko Market. Finalisez votre paiement pour confirmer vos achats ! 💳`,
            data: { route: 'Orders' },
          });
        }
      }
    }
  };
  const restoreSession = useCallback(async () => {
    if (sessionRestoreInFlightRef.current) return sessionRestoreInFlightRef.current;

    const request = (async () => {
      for (let attempt = 0; attempt < 3; attempt += 1) {
        try {
          await tekoApi('/v1/auth/me');
          const device = await getDeviceRegistrationPayload();
          if (device) {
            try {
              await tekoApi('/v1/me/device', { method: 'POST', body: { device } });
            } catch {
              console.warn('Device security registration is unavailable.');
            }
          }
          const bootstrap = await tekoApi('/v1/bootstrap');
          hydrateFromBackend(bootstrap);
          return true;
        } catch (error) {
          if (error.status === 401) {
            await clearApiSessionToken().catch(() => {});
            return false;
          }
          const status = Number(error?.status);
          const retryable = !Number.isFinite(status)
            || status === 0
            || status === 408
            || status === 429
            || status >= 500;
          if (!retryable || attempt === 2) return false;
          const retryAfterMs = Number(error?.retryAfterSeconds) * 1000;
          const delayMs = Number.isFinite(retryAfterMs) && retryAfterMs > 0
            ? Math.min(retryAfterMs, 5_000)
            : 500 * (attempt + 1);
          await new Promise((resolve) => setTimeout(resolve, delayMs));
        }
      }
      return false;
    })();
    sessionRestoreInFlightRef.current = request;
    try {
      return await request;
    } finally {
      if (sessionRestoreInFlightRef.current === request) sessionRestoreInFlightRef.current = null;
      setSessionChecked(true);
    }
  }, []);
  const refreshOrders = useCallback(() => {
    const accountId = String(user?.id || '');
    if (!accountId) return Promise.resolve(false);
    const activeRefresh = ordersRefreshInFlightRef.current;
    if (activeRefresh?.accountId === accountId) return activeRefresh.promise;

    const refresh = { accountId, promise: null };
    refresh.promise = (async () => {
      try {
        const response = await tekoApi('/v1/orders');
        if (!Array.isArray(response.orders) || userIdRef.current !== accountId) return false;
        setOrders(normalizeOrdersForAccount(response.orders, accountId));
        const attempts = Array.isArray(response.paymentAttempts) ? response.paymentAttempts : [];
        setPaymentAttempts(attempts);
        const newlyCompleted = attempts.filter((attempt) => (
          attempt?.orderId
          && !completedPaymentCartSyncRef.current.has(String(attempt.id))
        ));
        if (newlyCompleted.length) {
          for (const attempt of newlyCompleted) completedPaymentCartSyncRef.current.add(String(attempt.id));
          setItems((current) => {
            let next = current;
            for (const attempt of newlyCompleted) {
              for (const line of Array.isArray(attempt.items) ? attempt.items : []) {
                let remaining = Number(line.q) || 0;
                next = next.flatMap((cartLine) => {
                  if (
                    String(cartLine.p?.id || '') !== String(line.p?.id || '')
                    || String(cartLine.variantKey || cartLine.variant?.key || '') !== String(line.variantKey || '')
                    || remaining <= 0
                  ) return [cartLine];
                  const currentQuantity = Number(cartLine.q) || 0;
                  const removed = Math.min(currentQuantity, remaining);
                  remaining -= removed;
                  const nextQuantity = currentQuantity - removed;
                  return nextQuantity > 0 ? [{ ...cartLine, q: nextQuantity }] : [];
                });
              }
            }
            return next;
          });
        }
        return true;
      } catch {
        return false;
      } finally {
        if (ordersRefreshInFlightRef.current === refresh) ordersRefreshInFlightRef.current = null;
      }
    })();
    ordersRefreshInFlightRef.current = refresh;
    return refresh.promise;
  }, [user?.id]);
  const showActionToast = (toast) => {
    const dialog = { kind: 'result', ...toast };
    if (isRepeatedActionResult(dialog)) return;
    const id = ++toastSequence.current;
    setActionToast({ ...dialog, id });
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => {
      setActionToast((current) => current?.id === id ? null : current);
      toastTimer.current = null;
    }, ACTION_TOAST_DURATION_MS);
  };
  const dismissActionToast = () => {
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = null;
    setActionToast(null);
  };
  const showActionFeedback = (title, message, icon = 'checkmark-circle-outline', tone = 'success', buttonLabel = 'Super !') => {
    if (!user?.id && ['Connexion requise', 'Boutique requise'].includes(title)) {
      redirectToLogin();
      return;
    }
    showActionToast({ title, message, icon, tone, buttonLabel });
  };
  const showActionModal = (title, message, icon = 'information-circle-outline', tone = 'warning', buttonLabel = 'Compris', variant = null) => {
    setActionDialog({ kind: 'notice', title, message, icon, tone, buttonLabel, variant });
  };
  useEffect(() => {
    const unregister = registerActionFeedbackHandler((dialog) => {
      if (dialog.kind === 'confirm') {
        setActionDialog(dialog);
        return;
      }
      showActionToast(dialog);
    });
    return () => {
      unregister();
      if (toastTimer.current) clearTimeout(toastTimer.current);
    };
  }, []);
  useEffect(() => {
    let active = true;
    const loadCatalog = async () => {
      try {
        const [health, publicCatalog] = await Promise.all([
          tekoApi('/health', { auth: false }),
          tekoApi('/v1/catalog', { auth: false }),
        ]);
        if (!health.ok || health.database !== 'connected') throw new Error('API_DATABASE_UNAVAILABLE');
        if (!active) return;
        setCatalog({
          shops: Array.isArray(publicCatalog.shops) ? publicCatalog.shops.map((shop) => hideExpiredCertification(shop)) : [],
          products: Array.isArray(publicCatalog.products) ? publicCatalog.products : [],
          ads: Array.isArray(publicCatalog.ads) ? publicCatalog.ads : [],
        });
        setApiStatus('connected');
      } catch {
        if (active) setApiStatus('unavailable');
      }
    };
    void Promise.all([loadCatalog(), restoreSession()]);
    return () => { active = false; };
  }, [restoreSession]);
  useEffect(() => {
    let timer;
    const candidates = [
      ...(Array.isArray(catalog.shops) ? catalog.shops : []),
      ...(Array.isArray(sv.shops) ? sv.shops : []),
      sv.shop,
    ].filter(Boolean);
    const nextExpiry = candidates
      .map((shop) => Date.parse(shop.certificationExpiresAt))
      .filter((timestamp) => Number.isFinite(timestamp) && timestamp > Date.now())
      .sort((a, b) => a - b)[0];
    if (!nextExpiry) return undefined;
    const checkExpiry = () => {
      const now = Date.now();
      setCatalog((current) => {
        let changed = false;
        const shops = current.shops.map((shop) => {
          const updated = hideExpiredCertification(shop, now);
          if (updated !== shop) changed = true;
          return updated;
        });
        return changed ? { ...current, shops } : current;
      });
      setSv((current) => {
        const shop = hideExpiredCertification(current.shop, now);
        let changed = shop !== current.shop;
        const shops = current.shops.map((item) => {
          const updated = hideExpiredCertification(item, now);
          if (updated !== item) changed = true;
          return updated;
        });
        return changed ? { ...current, shop, shops } : current;
      });
      const remaining = nextExpiry - Date.now();
      if (remaining > 0) timer = setTimeout(checkExpiry, Math.min(remaining, 24 * 60 * 60 * 1000));
    };
    const delay = Math.min(Math.max(nextExpiry - Date.now(), 1), 24 * 60 * 60 * 1000);
    timer = setTimeout(checkExpiry, delay);
    return () => clearTimeout(timer);
  }, [catalog.shops, sv.shop, sv.shops]);
  // Les réglages masquent les notifications du centre, pas le retour nécessaire à une action.
  const notify = (t, m, icon = 'notifications-outline', category = 'general', tone = 'success') => {
    void category;
    showActionFeedback(t, m, icon, tone);
  };
  const refreshNotifications = useCallback(async () => {
    try {
      const response = await tekoApi('/v1/notifications');
      const serverNotifications = mapBackendNotifications(response.notifications);
      setNotifs(serverNotifications.sort((a, b) => (
        new Date(b.createdAt || b.created_at || 0) - new Date(a.createdAt || a.created_at || 0)
      )));
      return true;
    } catch {
      return false;
    }
  }, []);
  const claimNextNotificationPopup = useCallback(async (excludedIds = []) => {
    if (!user?.id || settings.notifications === false || settings.promotions === false) return null;
    try {
      const response = await tekoApi('/v1/notifications/popups/claim', {
        method: 'POST',
        body: { excludedIds: Array.isArray(excludedIds) ? excludedIds.slice(0, 50) : [] },
      });
      const notification = response?.notification;
      if (!notification?.id || !notification.popup) return null;
      const createdAt = notification.createdAt || new Date().toISOString();
      const mapped = mapBackendNotifications([{
        id: notification.id,
        category: 'announcement',
        title: notification.title,
        body: notification.body,
        data: { popup: notification.popup },
        read_at: createdAt,
        created_at: createdAt,
      }])[0];
      setNotifs((current) => {
        const existing = current.some((item) => String(item.id) === String(notification.id));
        const next = existing
          ? current.map((item) => String(item.id) === String(notification.id)
            ? { ...item, read: true, data: { ...(item.data || {}), popup: notification.popup } }
            : item)
          : [mapped, ...current];
        return next.sort((left, right) => (
          new Date(right.createdAt || right.created_at || 0) - new Date(left.createdAt || left.created_at || 0)
        ));
      });
      return notification;
    } catch {
      return null;
    }
  }, [settings.notifications, settings.promotions, user?.id]);
  useEffect(() => {
    if (!user?.id) return undefined;
    const subscription = addRemotePushReceivedListener(() => {
      void refreshNotifications();
    });
    return () => subscription.remove();
  }, [user?.id, refreshNotifications]);
  const markNotificationRead = async (id) => {
    const notification = notifs.find((item) => String(item.id) === String(id));
    if (!notification || notification.read) return true;
    setNotifs((list) => list.map((item) => String(item.id) === String(id) ? { ...item, read: true } : item));
    if (notification.source !== 'server') return true;
    try {
      await tekoApi(`/v1/notifications/${encodeURIComponent(id)}/read`, { method: 'POST' });
      return true;
    } catch {
      setNotifs((list) => list.map((item) => String(item.id) === String(id) ? { ...item, read: false } : item));
      showActionFeedback('Notification non mise à jour', 'Impossible de mettre à jour cette notification. Réessayez.', 'alert-circle-outline', 'error');
      return false;
    }
  };
  const updateSettings = async (patch, { silent = false } = {}) => {
    if (!user) {
      showActionFeedback('Connexion requise', 'Connectez-vous pour enregistrer vos préférences.', 'lock-closed-outline', 'warning');
      return false;
    }
    const safePatch = patch.notifications === false ? { ...patch, promotions: false } : patch;
    const nextSettings = { ...settings, ...safePatch };
    try {
      const saved = await tekoApi('/v1/me/settings', { method: 'PUT', body: nextSettings });
      setSettings(saved.settings);
    } catch {
      showActionFeedback('Préférences non enregistrées', 'Impossible d’enregistrer vos réglages. Réessayez.', 'alert-circle-outline', 'error');
      return false;
    }
    if (safePatch.promotions === false) setNotifs((list) => list.filter((notification) => notification.category !== 'promotion'));
    if (!silent) {
      showActionFeedback('Préférences enregistrées', 'Vos réglages de notifications ont été mis à jour.', 'settings-outline');
    }
    return true;
  };
  const updateProfile = async (patch) => {
    if (!user) {
      showActionFeedback('Connexion requise', 'Connectez-vous pour modifier vos informations.', 'lock-closed-outline', 'warning');
      return false;
    }
    try {
      await tekoApi('/v1/me', {
        method: 'PATCH',
        body: {
          fullName: String(patch.name || user.name).trim(),
          email: String(patch.email || user.email).trim().toLowerCase(),
          phone: String(patch.phone ?? user.phone ?? '').trim(),
          profile: {
            ...(user.profile || {}),
            ...(Object.prototype.hasOwnProperty.call(patch, 'gender') ? { gender: patch.gender || null } : {}),
            ...(Object.prototype.hasOwnProperty.call(patch, 'birthDate') ? { birthDate: patch.birthDate || null } : {}),
            ...(patch.avatar ? { avatar: patch.avatar } : {}),
          },
        },
      });
      const updated = toAppUser(response.user);
      setUser(updated);
      showActionFeedback('Profil mis à jour', 'Vos informations personnelles ont été enregistrées.', 'person-circle-outline');
      return true;
    } catch (error) {
      showActionFeedback(
        'Profil non modifié',
        error.code === 'PROFILE_CONFLICT'
          ? 'Ce numéro ou cette adresse e-mail est déjà associé à un autre compte.'
          : 'Impossible d’enregistrer vos informations. Réessayez.',
        'alert-circle-outline',
        'error',
      );
      return false;
    }
  };
  const saveDeliveryAddresses = async (deliveryAddresses) => {
    if (!user) {
      showActionFeedback('Connexion requise', 'Connectez-vous pour enregistrer vos adresses.', 'lock-closed-outline', 'warning');
      return false;
    }
    if (!Array.isArray(deliveryAddresses)) {
      showActionFeedback('Adresses non enregistrées', 'La liste d’adresses est invalide. Réessayez.', 'alert-circle-outline', 'error');
      return false;
    }
    const requestedAddresses = deliveryAddresses;
    try {
      const response = await tekoApi('/v1/me', {
        method: 'PATCH',
        body: {
          fullName: String(user.name || user.fullName || '').trim(),
          email: String(user.email || '').trim().toLowerCase(),
          phone: String(user.phone || '').trim(),
          profile: {
            ...(user.profile || {}),
            deliveryAddresses: requestedAddresses,
          },
        },
      });
      let updatedUser = toAppUser(response.user);
      let savedAddresses = updatedUser?.deliveryAddresses;
      if (!deliveryAddressListsMatch(requestedAddresses, savedAddresses)) {
        const verificationResponse = await tekoApi('/v1/auth/me');
        updatedUser = toAppUser(verificationResponse.user);
        savedAddresses = updatedUser?.deliveryAddresses;
      }
      if (!deliveryAddressListsMatch(requestedAddresses, savedAddresses)) {
        reportDeliveryAddressSaveMismatch(
          requestedAddresses.length,
          Array.isArray(savedAddresses) ? savedAddresses.length : null,
          true,
        );
        showActionFeedback(
          'Adresses non confirmées',
          'Le serveur n’a pas confirmé la sauvegarde de toutes les adresses. Réessayez dans un instant.',
          'alert-circle-outline',
          'error',
        );
        return false;
      }
      setUser((current) => {
        const profile = {
          ...(current?.profile || {}),
          ...(updatedUser?.profile || {}),
          deliveryAddresses: savedAddresses,
        };
        return {
          ...current,
          ...updatedUser,
          profile,
          deliveryAddresses: savedAddresses,
        };
      });
      return true;
    } catch {
      showActionFeedback(
        'Adresses non enregistrées',
        'Impossible de synchroniser vos adresses avec TEKO. Vérifiez votre connexion et réessayez.',
        'alert-circle-outline',
        'error',
      );
      return false;
    }
  };
  const updateCurrentLocation = useCallback(async (location, { registerDevice = false } = {}) => {
    if (
      !location
      || !Number.isFinite(Number(location.latitude))
      || !Number.isFinite(Number(location.longitude))
    ) return false;

    const updatedLocation = { ...location, updatedAt: new Date().toISOString() };
    setUser((current) => current
      ? { ...current, currentLocation: { ...(current.currentLocation || {}), ...updatedLocation } }
      : current);
    if (!user?.id) return true;

    try {
      const body = { location };
      if (registerDevice) {
        body.device = await getDeviceRegistrationPayload().catch(() => null);
      }
      await tekoApi('/v1/me/device', { method: 'POST', body });
      return true;
    } catch {
      return false;
    }
  }, [user?.id]);
  const saveSellerOnboardingProgress = useCallback(async (patch) => {
    if (!user || user.role !== 'Vendeur') return false;
    const currentProgress = user.profile?.sellerOnboarding || {};
    try {
      const response = await tekoApi('/v1/me', {
        method: 'PATCH',
        body: {
          profile: {
            sellerOnboarding: {
              ...currentProgress,
              ...patch,
            },
          },
        },
      });
      setUser(toAppUser(response.user));
      return true;
    } catch {
      return false;
    }
  }, [user]);
  const markSellerShopSetupStarted = useCallback(() => {
    if (user?.profile?.sellerOnboarding?.shopCreationStartedAt) return Promise.resolve(true);
    return saveSellerOnboardingProgress({ shopCreationStartedAt: new Date().toISOString() });
  }, [saveSellerOnboardingProgress, user?.profile?.sellerOnboarding?.shopCreationStartedAt]);
  const markSellerShopSetupCompleted = useCallback(() => (
    saveSellerOnboardingProgress({
      shopCreationStartedAt: null,
      shopCreationCompletedAt: new Date().toISOString(),
    })
  ), [saveSellerOnboardingProgress]);
  const getSellerKyc = async () => {
    const response = await tekoApi('/v1/seller/kyc');
    const submission = response.submission || null;
    if (submission?.status === 'approved') {
      setUser((current) => current ? { ...current, kycStatus: 'approved' } : current);
    }
    return submission;
  };
  const refreshSellerShops = useCallback(async () => {
    const response = await tekoApi('/v1/shops');
    const shops = Array.isArray(response.shops)
      ? response.shops.map((shop) => hideExpiredCertification(shop))
      : [];
    const kycStatus = shops[0]?.kycStatus;
    if (typeof kycStatus === 'string' && kycStatus) {
      setUser((current) => current ? { ...current, kycStatus } : current);
    }
    setSv((current) => {
      const selectedShopId = String(current.activeShopId || current.shop?.id || '');
      const shop = shops.find((item) => String(item.id) === selectedShopId) || shops[0] || null;
      return {
        ...current,
        shops,
        shop,
        activeShopId: shop?.id || null,
      };
    });
    return shops;
  }, []);
  const submitSellerKyc = async (submission) => {
    try {
      const response = await tekoApi('/v1/seller/kyc', {
        method: 'POST',
        body: submission,
        timeoutMs: 60_000,
      });
      setUser((current) => current ? { ...current, kycStatus: response.submission?.status || 'pending' } : current);
      return { ok: true, submission: response.submission };
    } catch (error) {
      return { ok: false, code: error.code || 'API_ERROR' };
    }
  };
  const uploadSellerKycImage = async (uri, fileKind, mimeType) => {
    try {
      const response = await tekoApiUpload(
        `/v1/seller/kyc/files?kind=${encodeURIComponent(fileKind)}`,
        uri,
        { mimeType, maxBytes: 3 * 1024 * 1024 },
      );
      return { ok: true, asset: response.asset };
    } catch (error) {
      return { ok: false, code: error.code || 'UPLOAD_FAILED' };
    }
  };
  const uploadSellerProductImage = async (uri, shopId, mimeType, signal) => {
    try {
      const response = await tekoApiUpload(
        `/v1/seller/media?shopId=${encodeURIComponent(shopId)}`,
        uri,
        { mimeType, maxBytes: 5 * 1024 * 1024, signal },
      );
      return { ok: true, asset: response.asset };
    } catch (error) {
      return { ok: false, code: error.code || 'UPLOAD_FAILED' };
    }
  };
  const generateSellerProductContent = async (payload, { signal } = {}) => (
    tekoApi('/v1/seller/ai/product-content', {
      method: 'POST',
      body: payload,
      signal,
    })
  );
  const uploadSellerShopLogo = async (uri, shopId, mimeType) => {
    try {
      const response = await tekoApiUpload(
        `/v1/seller/media?shopId=${encodeURIComponent(shopId)}&purpose=shop_logo`,
        uri,
        { mimeType, maxBytes: 1024 * 1024 },
      );
      return { ok: true, asset: response.asset };
    } catch (error) {
      return { ok: false, code: error.code || 'UPLOAD_FAILED' };
    }
  };
  const uploadSellerShopBanner = async (uri, shopId, mimeType) => {
    try {
      const response = await tekoApiUpload(
        `/v1/seller/media?shopId=${encodeURIComponent(shopId)}&purpose=shop_banner`,
        uri,
        { mimeType, maxBytes: 5 * 1024 * 1024 },
      );
      return { ok: true, asset: response.asset };
    } catch (error) {
      return { ok: false, code: error.code || 'UPLOAD_FAILED' };
    }
  };
  const getSellerCertificationSubscriptions = async (shopId) => {
    if (!shopId) return { subscriptions: [], active: null, pending: null, monthlyFeeXof: 5000, paymentAvailable: false };
    const response = await tekoApi(`/v1/seller/certification-subscriptions?shopId=${encodeURIComponent(shopId)}`);
    const hasSubscriptionHistory = Array.isArray(response.subscriptions) && response.subscriptions.length > 0;
    setSv((current) => {
      const updateCertification = (shop) => {
        if (!shop || String(shop.id) !== String(shopId)) return shop;
        return {
          ...shop,
          ...(response.active ? { cert: true, certificationExpiresAt: response.active.expires_at } : {}),
          ...(!response.active && hasSubscriptionHistory ? { cert: false } : {}),
        };
      };
      const shop = updateCertification(current.shop);
      let changed = shop !== current.shop;
      const shops = current.shops.map((item) => {
        const updated = updateCertification(item);
        if (updated !== item) changed = true;
        return updated;
      });
      return changed ? { ...current, shop, shops } : current;
    });
    return response;
  };
  const prepareSellerCertificationSubscription = async (shopId) => {
    if (!shopId) return { ok: false, code: 'SHOP_REQUIRED' };
    try {
      const response = await tekoApi('/v1/seller/certification-subscriptions', {
        method: 'POST',
        body: { shopId },
      });
      await refreshNotifications();
      return { ok: true, ...response };
    } catch (error) {
      return { ok: false, code: error.code || 'API_ERROR' };
    }
  };
  const getSellerReviews = async (shopId) => {
    if (!shopId) return { reviews: [] };
    return tekoApi(`/v1/seller/reviews?shopId=${encodeURIComponent(shopId)}`);
  };
  const setSellerReviewVisibility = async (reviewId, hidden) => {
    try {
      const response = await tekoApi(`/v1/seller/reviews/${encodeURIComponent(reviewId)}/visibility`, {
        method: 'PATCH',
        body: { hidden: Boolean(hidden) },
      });
      showActionFeedback(
        hidden ? 'Avis masqué' : 'Avis réaffiché',
        hidden ? 'Cet avis n’apparaît plus sur la boutique.' : 'Cet avis est de nouveau visible sur la boutique.',
        hidden ? 'eye-off-outline' : 'eye-outline',
      );
      return { ok: true, review: response.review };
    } catch {
      showActionFeedback('Visibilité non modifiée', 'Impossible de modifier cet avis. Réessayez.', 'alert-circle-outline', 'error');
      return { ok: false };
    }
  };
  const registerPushDevice = useCallback(async ({ requestPermission = false } = {}) => {
    if (!user?.id) return false;
    try {
      const device = await getExpoPushToken({ requestPermission });
      if (!device) return false;
      await tekoApi('/v1/me/push-token', { method: 'POST', body: device });
      setRegisteredPushToken(device.token);
      return true;
    } catch {
      return false;
    }
  }, [user?.id]);
  useEffect(() => {
    if (!user?.id || settings?.notifications === false) return;
    void registerPushDevice({ requestPermission: false });
  }, [user?.id, settings?.notifications, registerPushDevice]);
  const enableCertificationPushReminders = async () => {
    if (!user) return false;
    try {
      const registered = await registerPushDevice({ requestPermission: true });
      if (!registered) {
        showActionFeedback(
          'Rappels non activés',
          Platform.OS === 'web'
            ? 'Les rappels push sont disponibles dans l’application mobile TEKO.'
            : 'Autorisez les notifications dans les réglages de votre téléphone, puis réessayez.',
          'notifications-off-outline',
          'warning',
        );
        return false;
      }
      showActionFeedback('Rappels activés', 'Vous recevrez les rappels avant l’expiration de votre certification.', 'notifications-outline');
      return true;
    } catch {
      showActionFeedback('Rappels non activés', 'Impossible d’activer les rappels sur cet appareil. Réessayez.', 'alert-circle-outline', 'error');
      return false;
    }
  };
  const checkReferralCode = (value) => {
    const code = normalizeReferralCode(value);
    if (!code) return { ok: true, referrer: null };
    if (!isValidReferralCode(code)) return { ok: false, error: 'Le code doit contenir de 4 à 12 lettres ou chiffres.' };
    return { ok: true, referrer: null };
  };
  const ensureReferralCode = async () => {
    if (!user) return null;
    if (user.inviteCode && isValidReferralCode(user.inviteCode)) return user.inviteCode;
    try {
      const response = await tekoApi('/v1/referrals/code', { method: 'PATCH', body: { generate: true } });
      setUser((current) => current ? { ...current, inviteCode: response.inviteCode } : current);
      return response.inviteCode;
    } catch {
      return null;
    }
  };
  const updateReferralCode = async (value) => {
    if (!user) return { ok: false, error: 'Connectez-vous pour personnaliser votre code.' };
    const code = normalizeReferralCode(value);
    if (!isValidReferralCode(code)) return { ok: false, error: 'Choisissez 4 à 12 lettres ou chiffres.' };
    try {
      await tekoApi('/v1/referrals/code', { method: 'PATCH', body: { code } });
      setUser((current) => current ? { ...current, inviteCode: code } : current);
      showActionFeedback('Code de parrainage enregistré', `Votre code est ${code}.`, 'ticket-outline');
      return { ok: true, code };
    } catch (error) {
      return { ok: false, error: error.code === 'REFERRAL_CODE_IN_USE'
        ? 'Ce code existe déjà. Choisissez-en un autre.'
        : error.code === 'REFERRALS_DISABLED'
          ? error.message
          : 'Le code n’a pas pu être enregistré.' };
    }
  };
  const convertReferralCoins = async (coinsToConvert) => {
    if (!user || referralActionLock.current) return { ok: false, error: 'Réessayez dans un instant.' };
    const requestedCoins = Number(coinsToConvert);
    if (
      !Number.isSafeInteger(requestedCoins)
      || requestedCoins < referralProgramConfig.conversionCoins
      || requestedCoins > 1_000_000
    ) {
      return { ok: false, error: `Saisissez au moins ${referralProgramConfig.conversionCoins} coins et au plus 1 000 000 par conversion.` };
    }
    const balance = getReferralWalletSummary(referralTransactions, user.id).coins;
    if (balance < requestedCoins) {
      return { ok: false, error: 'Votre solde de Teko coins ne suffit pas pour ce montant.' };
    }
    referralActionLock.current = true;
    try {
      const response = await tekoApi('/v1/referrals/convert', { method: 'POST', body: { coins: requestedCoins } });
      const transaction = {
        ...response.transaction,
        userId: user.id,
        xofDelta: response.transaction.xofDelta ?? response.transaction.amountXof,
        createdAt: response.transaction.createdAt || new Date().toISOString(),
      };
      setReferralTransactions((list) => [transaction, ...list]);
      const coinsUsed = Math.abs(Number(transaction.coinsDelta) || requestedCoins);
      const amountReceived = Number(transaction.xofDelta ?? transaction.amountXof);
      showActionFeedback('Conversion enregistrée', `${coinsUsed} Teko coins convertis en ${amountReceived.toLocaleString('fr-FR')} FCFA.`, 'swap-horizontal-outline');
      return { ok: true };
    } catch (error) {
      const rateLimitMessage = getRateLimitMessage(error);
      if (rateLimitMessage) return { ok: false, error: rateLimitMessage };
      if (error.code === 'INSUFFICIENT_REFERRAL_COINS') {
        return { ok: false, error: 'Votre solde a changé. Rouvrez le wallet et choisissez un montant inférieur.' };
      }
      if (error.code === 'INVALID_REFERRAL_CONVERSION_AMOUNT') {
        const currentConfig = await refreshReferralProgramConfig();
        return {
          ok: false,
          error: `Le minimum de conversion est ${currentConfig?.conversionCoins || referralProgramConfig.conversionCoins} coins. Vérifiez aussi le taux affiché.`,
        };
      }
      if (error.code === 'REFERRALS_DISABLED') return { ok: false, error: error.message };
      return { ok: false, error: 'La conversion n’a pas pu être enregistrée.' };
    } finally {
      referralActionLock.current = false;
    }
  };
  const refreshLoyaltyWheel = useCallback(async () => {
    try {
      const response = await tekoApi('/v1/loyalty/wheel');
      const next = {
        config: response?.config || DEFAULT_LOYALTY_WHEEL_STATE.config,
        availableSpinsCount: Number(response?.availableSpinsCount) || 0,
        availableSpins: Array.isArray(response?.availableSpins) ? response.availableSpins : [],
        history: Array.isArray(response?.history) ? response.history : [],
        totalCoinsWon: Number(response?.totalCoinsWon) || 0,
      };
      setLoyaltyWheel(next);
      return next;
    } catch {
      return null;
    }
  }, []);

  const spinLoyaltyWheel = async () => {
    if (!user) return { ok: false, error: 'Connectez-vous pour tourner la roue de fidélité.' };
    if (referralActionLock.current) return { ok: false, error: 'Une opération est déjà en cours. Réessayez.' };
    referralActionLock.current = true;
    try {
      const response = await tekoApi('/v1/loyalty/wheel/spin', { method: 'POST', body: {} });
      if (response?.transaction) {
        const transaction = {
          ...response.transaction,
          userId: user.id,
          xofDelta: response.transaction.xofDelta ?? 0,
          createdAt: response.transaction.createdAt || new Date().toISOString(),
        };
        setReferralTransactions((list) => [transaction, ...list]);
      }
      setLoyaltyWheel((current) => {
        const nextSpin = response?.spin;
        const nextHistory = nextSpin ? [nextSpin, ...(current.history || [])] : (current.history || []);
        const remainingSpins = nextSpin
          ? (current.availableSpins || []).filter((item) => item.id !== nextSpin.id)
          : (current.availableSpins || []);
        return {
          ...current,
          availableSpinsCount: Number(response?.availableSpinsCount ?? remainingSpins.length),
          availableSpins: remainingSpins,
          history: nextHistory,
          totalCoinsWon: (Number(current.totalCoinsWon) || 0) + (Number(response?.coinsWon) || 0),
        };
      });
      return {
        ok: true,
        spin: response?.spin,
        segment: response?.segment,
        segmentIndex: Number(response?.segmentIndex) || 0,
        coinsWon: Number(response?.coinsWon) || 0,
        availableSpinsCount: Number(response?.availableSpinsCount) || 0,
      };
    } catch (error) {
      return {
        ok: false,
        error: error.code === 'NO_LOYALTY_SPIN_AVAILABLE'
          ? 'Confirmez la réception d’une commande payée pour débloquer un tour de roue.'
          : error.code === 'LOYALTY_WHEEL_DISABLED'
            ? 'La roue de fidélité est temporairement désactivée.'
            : (error.message || 'Le tirage n’a pas pu être effectué.'),
      };
    } finally {
      referralActionLock.current = false;
    }
  };

  const requestReferralWithdrawal = async ({ amount, phone } = {}) => {
    if (!user) return { ok: false, error: 'Connectez-vous pour retirer une commission.' };
    if (referralActionLock.current) return { ok: false, error: 'Une opération est déjà en cours. Réessayez.' };
    const value = Number(amount);
    const summary = getReferralWalletSummary(referralTransactions, user.id);
    const phoneValue = String(phone || '').trim();
    if (!Number.isInteger(value) || value <= 0) return { ok: false, error: 'Saisissez un montant entier supérieur à 0 FCFA.' };
    if (value > summary.commissionXof) return { ok: false, error: 'Le montant dépasse votre commission disponible.' };
    if (phoneValue.replace(/\D/g, '').length < 8) return { ok: false, error: 'Saisissez un numéro de retrait valide.' };
    const requestSignature = JSON.stringify([user.id, value, phoneValue]);
    const clientRequestId = referralWithdrawalRequestIdsRef.current.get(requestSignature) || createSubmissionId();
    referralWithdrawalRequestIdsRef.current.set(requestSignature, clientRequestId);
    referralActionLock.current = true;
    try {
      const response = await tekoApi('/v1/referrals/withdrawals', {
        method: 'POST',
        body: { amount: value, phone: phoneValue, clientRequestId },
      });
      referralWithdrawalRequestIdsRef.current.delete(requestSignature);
      const transaction = {
        ...response,
        userId: user.id,
        amountXof: -value,
        xofDelta: -value,
        phone: phoneValue,
        createdAt: new Date().toISOString(),
      };
      setReferralTransactions((list) => [transaction, ...list]);
      showActionFeedback('Demande enregistrée', 'Votre demande de retrait est enregistrée et reste à traiter manuellement.', 'wallet-outline');
      return { ok: true, transaction };
    } catch (error) {
      return {
        ok: false,
        error: getRateLimitMessage(error)
          || (error.code === 'REFERRALS_DISABLED' ? error.message : 'La demande de retrait n’a pas pu être enregistrée.'),
      };
    } finally {
      referralActionLock.current = false;
    }
  };
  const saveShop = async (shop, { silent = false } = {}) => {
    if (!user) {
      showActionFeedback('Connexion requise', 'Connectez-vous avec un compte vendeur pour créer une boutique.', 'lock-closed-outline', 'warning');
      return null;
    }
    const existingShops = Array.isArray(sv.shops) && sv.shops.length
      ? sv.shops
      : sv.shop ? [sv.shop] : [];
    const isNewShop = !shop.id;
    const logoUri = String(shop.logo?.uri || shop.logo?.image || '').trim();
    const bannerUri = String(shop.banner?.uri || shop.banner?.image || (typeof shop.banner === 'string' ? shop.banner : '')).trim();
    const localLogoNeedsUpload = Boolean(logoUri && !/^https?:\/\//i.test(logoUri));
    const localBannerNeedsUpload = Boolean(bannerUri && !/^https?:\/\//i.test(bannerUri));
    const withoutLocalMedia = () => {
      const logo = shop.logo && typeof shop.logo === 'object' ? { ...shop.logo } : {};
      if (localLogoNeedsUpload) {
        delete logo.uri;
        delete logo.image;
        delete logo.mediaAssetId;
        delete logo.mimeType;
      }
      const banner = shop.banner && typeof shop.banner === 'object' ? { ...shop.banner } : shop.banner;
      if (localBannerNeedsUpload && banner && typeof banner === 'object') {
        delete banner.uri;
        delete banner.image;
        delete banner.mediaAssetId;
        delete banner.mimeType;
      }
      return { ...shop, logo, banner };
    };
    const withUploadedLogo = (source, asset) => {
      const logo = source.logo && typeof source.logo === 'object' ? { ...source.logo } : {};
      delete logo.image;
      return {
        ...source,
        logo: {
          ...logo,
          uri: asset.url,
          mediaAssetId: asset.id,
          mimeType: asset.mimeType || source.logo?.mimeType || 'image/jpeg',
        },
      };
    };
    const withUploadedBanner = (source, asset) => {
      const banner = source.banner && typeof source.banner === 'object' ? { ...source.banner } : {};
      delete banner.image;
      return {
        ...source,
        banner: {
          ...banner,
          uri: asset.url,
          mediaAssetId: asset.id,
          mimeType: asset.mimeType || source.banner?.mimeType || 'image/jpeg',
        },
      };
    };
    let saved;
    let logoSaved = true;
    let bannerSaved = true;
    let shopToSave = isNewShop ? withoutLocalMedia() : shop;
    if (localLogoNeedsUpload && !isNewShop) {
      const uploadedLogo = await uploadSellerShopLogo(logoUri, shop.id, shop.logo?.mimeType || 'image/jpeg');
      if (!uploadedLogo.ok) {
        showActionFeedback('Logo non envoyé', 'Impossible d’enregistrer le logo sur TEKO. Vérifiez votre connexion puis réessayez.', 'alert-circle-outline', 'error');
        return null;
      }
      shopToSave = withUploadedLogo(shopToSave, uploadedLogo.asset);
    }
    if (localBannerNeedsUpload && !isNewShop) {
      const uploadedBanner = await uploadSellerShopBanner(bannerUri, shop.id, shop.banner?.mimeType || 'image/jpeg');
      if (!uploadedBanner.ok) {
        showActionFeedback('Bannière non envoyée', 'Impossible d’enregistrer la bannière sur TEKO. Vérifiez votre connexion puis réessayez.', 'alert-circle-outline', 'error');
        return null;
      }
      shopToSave = withUploadedBanner(shopToSave, uploadedBanner.asset);
    }
    try {
      const response = shop.id
        ? await tekoApi(`/v1/shops/${encodeURIComponent(shop.id)}`, {
          method: 'PATCH',
          body: { name: shop.name, city: shop.city, data: shopToSave },
        })
        : await tekoApi('/v1/shops', {
          method: 'POST',
          body: {
            name: shop.name,
            city: shop.city,
            data: shopToSave,
          },
        });
      saved = response.shop;
    } catch {
      showActionFeedback('Boutique non enregistrée', 'Impossible d’enregistrer votre boutique. Réessayez.', 'alert-circle-outline', 'error');
      return null;
    }
    if (isNewShop) {
      let shopWithUploadedMedia = saved;
      if (localLogoNeedsUpload) {
        const uploadedLogo = await uploadSellerShopLogo(logoUri, saved.id, shop.logo?.mimeType || 'image/jpeg');
        if (uploadedLogo.ok) shopWithUploadedMedia = withUploadedLogo(shopWithUploadedMedia, uploadedLogo.asset);
        else logoSaved = false;
      }
      if (localBannerNeedsUpload) {
        const uploadedBanner = await uploadSellerShopBanner(bannerUri, saved.id, shop.banner?.mimeType || 'image/jpeg');
        if (uploadedBanner.ok) shopWithUploadedMedia = withUploadedBanner(shopWithUploadedMedia, uploadedBanner.asset);
        else bannerSaved = false;
      }
      if ((localLogoNeedsUpload && logoSaved) || (localBannerNeedsUpload && bannerSaved)) {
        try {
          const response = await tekoApi(`/v1/shops/${encodeURIComponent(saved.id)}`, {
            method: 'PATCH',
            body: { name: shopWithUploadedMedia.name, city: shopWithUploadedMedia.city, data: shopWithUploadedMedia },
          });
          saved = response.shop;
        } catch {
          if (localLogoNeedsUpload) logoSaved = false;
          if (localBannerNeedsUpload) bannerSaved = false;
        }
      }
    }
    const draft = { ...saved, ...shop, ...saved, reference: saved.reference || saved.id };
    setSv((current) => {
      const currentShops = Array.isArray(current.shops) && current.shops.length
        ? current.shops
        : current.shop ? [current.shop] : [];
      const existingIndex = currentShops.findIndex((item) => item.id === draft.id);
      const shops = existingIndex >= 0
        ? currentShops.map((item, index) => index === existingIndex ? draft : item)
        : [...currentShops, draft];
      const legacyShopId = currentShops[0]?.id || draft.id;
      const scopeLegacyRecords = (records = []) => records.map((record) => (
        record.shopId ? record : { ...record, shopId: legacyShopId }
      ));
      return {
        ...current,
        shop: draft,
        shops,
        activeShopId: draft.id,
        products: scopeLegacyRecords(current.products),
        sellerCodes: scopeLegacyRecords(current.sellerCodes),
        withdrawals: scopeLegacyRecords(current.withdrawals),
      };
    });
    if (isNewShop) void markSellerShopSetupCompleted();
    if (!logoSaved || !bannerSaved) {
      const missingMedia = [
        !logoSaved ? 'le logo' : '',
        !bannerSaved ? 'la bannière' : '',
      ].filter(Boolean).join(' et ');
      showActionFeedback(
        'Boutique enregistrée sans image',
        `La boutique est enregistrée, mais ${missingMedia} n’a pas pu être envoyé. Vous pourrez réessayer depuis la boutique.`,
        'alert-circle-outline',
        'warning',
      );
    } else if (!silent) {
      showActionFeedback('Boutique enregistrée', 'Les informations de votre boutique ont été mises à jour.', 'storefront-outline');
    }
    if (isNewShop && settings?.notifications !== false) {
      const sellerName = String(user?.name || '').trim() || 'vendeur';
      const shopLabel = String(draft.name || shop.name || 'Votre boutique').trim();
      void presentDevicePushNotification({
        title: `🎉 Félicitations ${sellerName} !`,
        body: `Votre boutique « ${shopLabel} » est opérationnelle sur Teko Market. Ajoutez vos produits et commencez à vendre ! 🚀`,
        data: { route: 'SellerShop', shopId: draft.id },
      });
    }
    return draft;
  };
  const updateShop = async (patch, options = {}) => {
    if (!sv.shop) return false;
    if (patch?.status === 'published' && !canPublishSellerShop(sv.shop, hasVerifiedKyc)) {
      const message = 'La boutique ne peut pas être publique avant l’approbation réelle du KYC.';
      if (!options?.suppressFeedback) {
        showActionFeedback(
          'Vérification requise',
          message,
          'shield-checkmark-outline',
          'warning',
        );
      }
      options?.onError?.(message);
      return false;
    }
    if (patch?.visibility === 'public' && !hasVerifiedKyc) {
      const message = 'Votre identité doit être approuvée par TEKO avant de rendre la boutique publique.';
      if (!options?.suppressFeedback) {
        showActionFeedback(
          'Vérification requise',
          message,
          'storefront-outline',
          'warning',
        );
      }
      options?.onError?.(message);
      return false;
    }
    let updatedShop;
    try {
      const response = await tekoApi(`/v1/shops/${encodeURIComponent(sv.shop.id)}`, {
        method: 'PATCH',
        body: {
          name: patch.name || sv.shop.name,
          city: patch.city || sv.shop.city,
          ...(patch.visibility ? { visibility: patch.visibility } : {}),
          data: patch,
        },
      });
      updatedShop = response.shop;
      setSv((current) => {
        const currentShops = current.shops?.length ? current.shops : current.shop ? [current.shop] : [];
        const shops = currentShops.map((item) => item.id === updatedShop.id ? updatedShop : item);
        return { ...current, shop: updatedShop, shops };
      });
    } catch (error) {
      const message = patch?.visibility
        ? getShopVisibilityFailureMessage(error)
        : 'Impossible d’enregistrer ces informations. Réessayez.';
      if (!options?.suppressFeedback) {
        showActionFeedback('Boutique non modifiée', message, 'alert-circle-outline', 'error');
      }
      options?.onError?.(message);
      return false;
    }
    if (!options?.suppressFeedback) {
      if (patch?.visibility === 'private') {
        showActionFeedback('Boutique passée en privé', 'Votre boutique et ses produits ne sont plus visibles publiquement.', 'eye-off-outline');
      } else if (patch?.visibility === 'public') {
        showActionFeedback('Boutique rendue publique', 'Votre boutique et ses produits publics apparaissent dans la marketplace.', 'eye-outline');
      } else {
        showActionFeedback('Boutique mise à jour', 'Les informations de la boutique ont été enregistrées.', 'storefront-outline');
      }
    }
    return true;
  };
  const publishShop = () => {
    return updateShop({ visibility: 'public' });
  };
  const unpublishShop = () => {
    return updateShop({ visibility: 'private' });
  };
  const deleteShop = async (shopId, confirmationName) => {
    const targetId = String(shopId || '');
    if (!targetId || !user) return { ok: false, code: 'SHOP_NOT_FOUND' };
    const normalizedConfirmation = String(confirmationName || '').trim();
    const query = new URLSearchParams({ confirmationName: normalizedConfirmation }).toString();
    try {
      await tekoApi(`/v1/shops/${encodeURIComponent(targetId)}?${query}`, {
        method: 'DELETE',
        body: { confirmationName: normalizedConfirmation },
      });
    } catch (error) {
      return { ok: false, code: error?.code || 'SHOP_DELETE_FAILED' };
    }
    setSv((current) => {
      const currentShops = current.shops?.length ? current.shops : current.shop ? [current.shop] : [];
      const remainingShops = currentShops.filter((item) => String(item.id) !== targetId);
      const belongsToDeletedShop = (item) => {
        const itemShopId = item?.shopId || item?.shop_id;
        if (itemShopId) return String(itemShopId) === targetId;
        return currentShops.length === 1 && String(currentShops[0].id) === targetId;
      };
      return {
        ...current,
        shop: remainingShops[0] || null,
        shops: remainingShops,
        activeShopId: remainingShops[0]?.id || null,
        products: (current.products || []).filter((item) => !belongsToDeletedShop(item)),
        digitalAssets: (current.digitalAssets || []).filter((item) => !belongsToDeletedShop(item)),
        ads: (current.ads || []).filter((item) => !belongsToDeletedShop(item)),
        codes: (current.codes || []).filter((item) => !belongsToDeletedShop(item)),
        sellerCodes: (current.sellerCodes || []).filter((item) => !belongsToDeletedShop(item)),
        withdrawalAccounts: (current.withdrawalAccounts || []).filter((item) => !belongsToDeletedShop(item)),
      };
    });
    return { ok: true };
  };
  const publishProduct = async (id, productOverride = null) => {
    const product = productOverride || sv.products.find((item) => item.id === id);
    if (!canPublishSellerProduct(sv.shop, product, hasVerifiedKyc)) {
      showActionFeedback(
        'Publication indisponible',
        'Votre boutique doit être publique et votre identité approuvée avant de rendre un produit public.',
        'shield-checkmark-outline',
        'warning',
      );
      return false;
    }
    try {
      const response = await tekoApi(`/v1/products/${encodeURIComponent(id)}/visibility`, {
        method: 'PATCH',
        body: { visibility: 'public' },
      });
      setSv((current) => ({
        ...current,
        products: current.products.map((item) => item.id === id ? response.product : item),
      }));
      showActionFeedback('Produit publié', 'Le produit est maintenant visible dans votre boutique.', 'cube-outline');
      return true;
    } catch {
      showActionFeedback('Publication impossible', 'La boutique doit être approuvée avant de publier ce produit.', 'alert-circle-outline', 'error');
      return false;
    }
  };
  const unpublishProduct = async (id) => {
    try {
      const response = await tekoApi(`/v1/products/${encodeURIComponent(id)}/visibility`, {
        method: 'PATCH',
        body: { visibility: 'private' },
      });
      setSv((current) => ({
        ...current,
        products: current.products.map((item) => item.id === id ? response.product : item),
      }));
      showActionFeedback('Produit passé en privé', 'Le produit n’est plus visible par les clients.', 'eye-off-outline');
      return true;
    } catch {
      showActionFeedback('Produit non modifié', 'Impossible de rendre ce produit privé. Réessayez.', 'alert-circle-outline', 'error');
      return false;
    }
  };
  const selectShop = (shopId) => {
    const currentShops = sv.shops?.length ? sv.shops : sv.shop ? [sv.shop] : [];
    const nextShop = currentShops.find((item) => item.id === shopId);
    if (!nextShop) return false;
    setSv((current) => ({ ...current, shop: nextShop, activeShopId: nextShop.id }));
    return true;
  };
  const loadMoreSellerProducts = async () => {
    if (!sellerProductPagination.hasMore || !sellerProductPagination.nextCursor) return false;
    try {
      const cursor = encodeURIComponent(sellerProductPagination.nextCursor);
      const response = await tekoApi(`/v1/products?limit=50&cursor=${cursor}`);
      const pageProducts = Array.isArray(response.products) ? response.products : [];
      setSv((current) => {
        const currentIds = new Set((current.products || []).map((product) => product.id));
        return {
          ...current,
          products: [
            ...(current.products || []),
            ...pageProducts.filter((product) => !currentIds.has(product.id)),
          ],
        };
      });
      setSellerProductPagination({
        nextCursor: response.pagination?.nextCursor || null,
        hasMore: Boolean(response.pagination?.hasMore),
      });
      return true;
    } catch {
      showActionFeedback('Produits non chargés', 'Impossible de charger la suite de votre inventaire. Réessayez.', 'alert-circle-outline', 'error');
      return false;
    }
  };
  const getSellerProductDetails = async (id) => {
    try {
      const response = await tekoApi(`/v1/products/${encodeURIComponent(id)}`);
      const product = response.product;
      if (!product) throw new Error('PRODUCT_NOT_FOUND');
      setSv((current) => ({
        ...current,
        products: current.products.map((item) => item.id === product.id ? product : item),
      }));
      return product;
    } catch {
      showActionFeedback('Produit non chargé', 'Impossible d’ouvrir ce produit. Réessayez.', 'alert-circle-outline', 'error');
      return null;
    }
  };
  const addProduct = async (product, options = {}) => {
    const { digitalAsset, ...productData } = product;
    if (digitalAsset) {
      showActionFeedback('Stockage sécurisé requis', 'Les fichiers numériques ne peuvent pas être publiés avant la configuration d’un stockage sécurisé.', 'lock-closed-outline', 'warning');
      return null;
    }
    const shopId = product.shopId || sv.shop?.id;
    if (!shopId || !user) {
      showActionFeedback('Boutique requise', 'Connectez-vous et sélectionnez une boutique avant d’ajouter un produit.', 'storefront-outline', 'warning');
      return null;
    }
    let draft;
    try {
      const response = await tekoApi('/v1/products', {
        method: 'POST',
        body: {
          shopId,
          name: productData.name,
          category: productData.category || productData.cat,
          price: productData.price,
          productType: productData.productType,
          stock: productData.stock,
          data: productData,
        },
      });
      draft = response.product;
    } catch {
      showActionFeedback('Produit non enregistré', 'Impossible d’enregistrer ce produit. Réessayez.', 'alert-circle-outline', 'error');
      return null;
    }
    setSv((current) => ({
      ...current,
      products: [draft, ...current.products],
    }));
    if (!options?.suppressFeedback) {
      showActionFeedback('Brouillon enregistré', 'Le produit est sauvegardé et attend sa publication.', 'cube-outline');
    }
    return draft;
  };
  const updateProduct = async (id, patch) => {
    const { digitalAsset, ...productPatch } = patch;
    if (digitalAsset) {
      showActionFeedback('Stockage sécurisé requis', 'Les fichiers numériques ne peuvent pas être enregistrés avant la configuration d’un stockage sécurisé.', 'lock-closed-outline', 'warning');
      return false;
    }
    try {
      const response = await tekoApi(`/v1/products/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        body: {
          name: productPatch.name,
          category: productPatch.category || productPatch.cat,
          price: productPatch.price,
          stock: productPatch.stock,
          data: productPatch,
        },
      });
      setSv((current) => ({
        ...current,
        products: current.products.map((product) => product.id === id ? response.product : product),
      }));
      showActionFeedback('Produit mis à jour', 'Les modifications ont été enregistrées.', 'cube-outline');
      return true;
    } catch {
      showActionFeedback('Produit non modifié', 'Impossible d’enregistrer ces modifications. Réessayez.', 'alert-circle-outline', 'error');
      return false;
    }
  };
  const deleteProduct = async (id) => {
    try {
      await tekoApi(`/v1/products/${encodeURIComponent(id)}`, { method: 'DELETE' });
      setSv((current) => ({
        ...current,
        products: current.products.map((product) => product.id === id ? { ...product, status: 'private' } : product),
      }));
      showActionFeedback('Produit retiré', 'Le produit a été archivé.', 'trash-outline', 'warning');
      return true;
    } catch {
      showActionFeedback('Produit non retiré', 'Impossible d’archiver ce produit. Réessayez.', 'alert-circle-outline', 'error');
      return false;
    }
  };
  const promote = async (targetInput, days, quotedPriceXof, paymentOperator, payerPhone) => {
    const target = targetInput && typeof targetInput === 'object'
      ? targetInput
      : { targetType: 'product', productId: targetInput };
    const targetType = target.targetType === 'shop' ? 'shop' : 'product';
    const productId = targetType === 'product' ? String(target.productId || '').trim() : '';
    const requestedShopId = String(target.shopId || (targetType === 'shop' ? sv.shop?.id : '') || '');
    const sellerProduct = targetType === 'product'
      ? sv.products.find((item) => String(item.id) === productId)
      : null;
    const product = sellerProduct;
    if (targetType === 'product' && !product) return false;
    const shopId = targetType === 'shop' ? requestedShopId : sellerProduct.shopId || sv.shop?.id;
    const shop = sv.shops.find((item) => String(item.id) === String(shopId))
      || (String(sv.shop?.id) === String(shopId) ? sv.shop : null);
    const publishedShopProducts = sv.products.filter((item) => (
      String(item.shopId || sv.shop?.id || '') === String(shopId) && item.status === 'published'
    ));
    if (
      !hasVerifiedKyc
      || shop?.status !== 'published'
      || (targetType === 'product' && sellerProduct.status !== 'published')
      || (targetType === 'shop' && publishedShopProducts.length < 3)
    ) {
      showActionFeedback(
        'Publicité indisponible',
        targetType === 'shop' && publishedShopProducts.length < 3
          ? 'Publiez au moins trois produits dans cette boutique pour lancer sa publicité.'
          : 'La boutique doit être publique et le KYC approuvé avant de lancer une publicité.',
        'shield-checkmark-outline',
        'warning',
      );
      return false;
    }
    const requestSignature = JSON.stringify([
      targetType,
      String(productId),
      String(shopId || ''),
      Number(days),
      Number(quotedPriceXof),
      String(paymentOperator || ''),
      String(payerPhone || ''),
    ]);
    if (sellerAdInFlightRef.current.has(requestSignature)) return false;
    sellerAdInFlightRef.current.add(requestSignature);
    const clientRequestId = sellerAdRequestIdsRef.current.get(requestSignature) || createSubmissionId();
    sellerAdRequestIdsRef.current.set(requestSignature, clientRequestId);
    try {
      const response = await tekoApi('/v1/seller/ads', {
        method: 'POST',
        body: {
          clientRequestId,
          targetType,
          shopId: String(shopId || ''),
          ...(productId ? { productId } : {}),
          days: Number(days),
          quotedPriceXof: Number(quotedPriceXof),
          paymentOperator: String(paymentOperator || ''),
          payerPhone: String(payerPhone || ''),
        },
      });
      const campaign = {
        ...response.ad,
        name: response.ad?.name || product?.name || `Boutique entière · ${shop?.name || 'TEKO'}`,
      };
      setSv((current) => ({ ...current, ads: [campaign, ...current.ads.filter((ad) => ad.id !== campaign.id)] }));
      sellerAdRequestIdsRef.current.delete(requestSignature);
      showActionFeedback('Demande publicitaire enregistrée', 'La campagne attend la vérification manuelle du paiement.', 'megaphone-outline', 'warning');
      return true;
    } catch (error) {
      if (error?.code === 'AD_PRICE_CHANGED') void refreshSellerAdsPricing();
      showActionFeedback(
        'Publicité non enregistrée',
        error?.code === 'AD_PRICE_CHANGED'
          ? 'Le tarif a changé. Actualisez les prix affichés avant de soumettre la demande.'
          : 'Impossible de créer cette campagne. Réessayez.',
        'alert-circle-outline',
        'error',
      );
      return false;
    } finally {
      sellerAdInFlightRef.current.delete(requestSignature);
    }
  };
  const stopAd = async (id) => {
    const campaign = sv.ads.find((ad) => String(ad.productId || ad.id) === String(id));
    if (!campaign) return false;
    try {
      await tekoApi(`/v1/seller/ads/${encodeURIComponent(campaign.id)}/stop`, { method: 'POST', body: {} });
      setSv((current) => ({
        ...current,
        ads: current.ads.map((ad) => ad.id === campaign.id ? { ...ad, status: 'stopped' } : ad),
      }));
      showActionFeedback('Publicité arrêtée', campaign.name || 'La campagne a été arrêtée.', 'megaphone-outline', 'warning');
      return true;
    } catch {
      showActionFeedback('Publicité non arrêtée', 'Impossible d’arrêter cette campagne. Réessayez.', 'alert-circle-outline', 'error');
      return false;
    }
  };
  const refreshSellerCodes = useCallback(async () => {
    const shopId = String(sv.shop?.id || '');
    if (!shopId) return [];
    const response = await tekoApi(`/v1/seller/codes?shopId=${encodeURIComponent(shopId)}`);
    const codes = Array.isArray(response.codes) ? response.codes : [];
    if (codes.some((code) => (
      !code.stats
      || !Number.isFinite(Number(code.stats.uses))
      || !Number.isFinite(Number(code.stats.paidUses))
      || !Number.isFinite(Number(code.stats.discountTotalXof))
    ))) {
      throw new Error('SELLER_CODE_STATS_UNAVAILABLE');
    }
    setSv((current) => ({
      ...current,
      sellerCodes: [
        ...(current.sellerCodes || []).filter((code) => String(code.shopId || current.shop?.id || '') !== shopId),
        ...codes,
      ],
    }));
    return codes;
  }, [sv.shop?.id]);
  const addCode = async (code) => {
    try {
      const response = await tekoApi('/v1/seller/codes', {
        method: 'POST',
        body: {
          ...code,
          shopId: code.shopId || sv.shop?.id,
          status: 'active',
        },
      });
      const savedCode = {
        ...response.code,
        stats: response.code.stats || { uses: 0, paidUses: 0, discountTotalXof: 0, lastUsedAt: null },
      };
      setSv((current) => ({ ...current, sellerCodes: [savedCode, ...current.sellerCodes] }));
      showActionFeedback('Code activé', `${response.code.code} est maintenant actif pour vos clients.`, 'pricetag-outline');
      return savedCode;
    } catch {
      showActionFeedback('Code non enregistré', 'Impossible d’enregistrer ce code. Réessayez.', 'alert-circle-outline', 'error');
      return null;
    }
  };
  const updateCode = async (id, patch) => {
    const apiPatch = { ...patch };
    try {
      const response = await tekoApi(`/v1/seller/codes/${encodeURIComponent(id)}`, { method: 'PATCH', body: apiPatch });
      setSv((current) => ({
        ...current,
        sellerCodes: current.sellerCodes.map((code) => code.id === id ? {
          ...code,
          ...response.code,
          stats: response.code.stats || code.stats,
        } : code),
      }));
      if (patch.status === 'active') {
        showActionFeedback('Code activé', 'Vos clients peuvent désormais utiliser ce code de réduction.', 'pricetag-outline');
      } else if (patch.status === 'draft') {
        showActionFeedback('Code désactivé', 'Le code ne s’applique plus au paiement.', 'pricetag-outline', 'warning');
      } else showActionFeedback('Code mis à jour', 'Les modifications ont été enregistrées.', 'pricetag-outline');
      return response.code;
    } catch {
      showActionFeedback('Code non modifié', 'Impossible d’enregistrer ce code. Réessayez.', 'alert-circle-outline', 'error');
      return null;
    }
  };
  const removeCode = async (id) => {
    try {
      await tekoApi(`/v1/seller/codes/${encodeURIComponent(id)}`, { method: 'DELETE' });
      setSv((current) => ({ ...current, sellerCodes: current.sellerCodes.filter((code) => code.id !== id) }));
      showActionFeedback('Code supprimé', 'Le code de réduction a été retiré.', 'trash-outline', 'warning');
      return true;
    } catch {
      showActionFeedback('Code non supprimé', 'Impossible de supprimer ce code. Réessayez.', 'alert-circle-outline', 'error');
      return false;
    }
  };
  const saveWithdrawalAccount = async (input) => {
    const availableOperators = (paymentConfig?.countries || []).flatMap((country) => (
      country.status === 'active'
        ? (country.operators || [])
          .filter((operator) => operator.status === 'active' && operator.acceptsWithdrawal)
          .map((operator) => ({ ...operator, countryCode: country.code }))
        : []
    ));
    const result = prepareWithdrawalAccount({ ...input, shopId: sv.shop?.id }, sv.withdrawalAccounts, availableOperators);
    if (!result.ok) {
      showActionFeedback('Compte non enregistré', result.error, 'alert-circle-outline', 'error');
      return result;
    }
    if (!sv.shop?.id) return { ok: false, error: 'Créez ou sélectionnez une boutique avant d’enregistrer un compte de retrait.' };
    try {
      const response = await tekoApi('/v1/seller/withdrawal-accounts', {
        method: 'POST',
        body: { ...result.account, shopId: sv.shop.id },
      });
      const account = {
        ...response.account,
        operatorId: response.account.operator_id || response.account.operatorId,
        ownerName: response.account.owner_name || response.account.ownerName,
        phone: response.account.phone,
        shopId: response.account.shop_id || response.account.shopId,
      };
      setSv((current) => ({
        ...current,
        withdrawalAccounts: [
          ...(current.withdrawalAccounts || []).filter((item) => !(
            item.operatorId === account.operatorId
            && String(item.shopId || '') === String(account.shopId || sv.shop.id)
          )),
          account,
        ],
      }));
      showActionFeedback('Compte de retrait enregistré', 'Le compte a été enregistré.', 'phone-portrait-outline');
      return { ok: true, account };
    } catch {
      return { ok: false, error: 'Impossible d’enregistrer ce compte de retrait. Réessayez.' };
    }
  };
  const addWithdrawal = async ({ amount, accountId, clientRequestId }, { suppressFeedback = false } = {}) => {
    const accounts = sv.withdrawalAccounts || [];
    const account = accounts.find((item) => item.id === accountId);
    const shopCount = Math.max(sv.shops?.length || 0, 1);
    const productIds = new Set((sv.products || [])
      .filter((product) => product.shopId === sv.shop?.id || (shopCount === 1 && !product.shopId))
      .map((product) => String(product.id)));
    const sellerOrders = orders.flatMap((order) => {
      const sellerItems = (Array.isArray(order.items) ? order.items : [])
        .filter((item) => item?.p?.seller === 'me' && productIds.has(String(item.p?.id)));
      if (!sellerItems.length) return [];
      return [{
        ...order,
        sellerAmount: sellerItems.reduce(
          (sum, item) => sum + (Number(item.p?.price) || 0) * (Number(item.q) || 1),
          0,
        ),
      }];
    });
    const currentWithdrawals = (sv.withdrawals || []).filter((item) => (
      item.shopId === sv.shop?.id || (shopCount === 1 && !item.shopId)
    ));
    const available = getSellerWalletSummary(sellerOrders, currentWithdrawals).available;
    const withdrawalOperators = (paymentConfig?.countries || []).flatMap((country) => (
      country.status === 'active'
        ? (country.operators || [])
          .filter((operator) => operator.status === 'active' && operator.acceptsWithdrawal)
          .map((operator) => ({ ...operator, countryCode: country.code }))
        : []
    ));
    const selectedOperator = withdrawalOperators.find((operator) => (
      operator.id === account?.operatorId && operator.countryCode === (account?.countryCode || 'TG')
    ));
    const validation = validateSellerWithdrawal({
      hasVerifiedKyc,
      amount,
      available,
      account,
      operator: selectedOperator,
    });
    if (!validation.ok) {
      if (!suppressFeedback) showActionFeedback('Demande de retrait impossible', validation.error, 'alert-circle-outline', 'error');
      return validation;
    }
    const withdrawalAmounts = calculateSellerWithdrawalAmounts(
      validation.amount,
      Number(paymentConfig?.sellerWithdrawalFeePercent ?? 0) / 100,
    );
    let withdrawal;
    try {
      const response = await tekoApi('/v1/seller/withdrawals', {
        method: 'POST',
        body: {
          shopId: sv.shop.id,
          accountId: account.id,
          amount: validation.amount,
          ...(clientRequestId ? { clientRequestId } : {}),
        },
      });
      withdrawal = {
        ...response.withdrawal,
        shopId: sv.shop.id,
        feeAmount: response.withdrawal.feeAmount ?? withdrawalAmounts.feeAmount,
        payoutAmount: response.withdrawal.payoutAmount ?? withdrawalAmounts.payoutAmount,
        accountId: account.id,
        operatorId: account.operatorId,
        phone: account.phone,
        createdAt: new Date().toISOString(),
      };
      setSv((current) => ({ ...current, withdrawals: [withdrawal, ...(current.withdrawals || [])] }));
    } catch (error) {
      const message = getRateLimitMessage(error) || (error.code === 'WITHDRAWALS_DISABLED'
        ? error.message
        : error.code === 'KYC_REQUIRED'
        ? 'Le retrait attend l’approbation KYC réelle du vendeur.'
        : error.code === 'INSUFFICIENT_BALANCE'
          ? 'Le montant dépasse le solde disponible.'
          : error.code === 'PAYMENT_AMOUNT_BELOW_MINIMUM' && selectedOperator?.minWithdrawalXof != null
            ? `Le montant minimum de retrait est de ${Number(selectedOperator.minWithdrawalXof).toLocaleString('fr-FR')} FCFA.`
            : error.code === 'PAYMENT_AMOUNT_ABOVE_MAXIMUM' && selectedOperator?.maxWithdrawalXof != null
              ? `Le montant maximum de retrait est de ${Number(selectedOperator.maxWithdrawalXof).toLocaleString('fr-FR')} FCFA.`
              : 'Impossible d’enregistrer cette demande de retrait. Réessayez.');
      if (!suppressFeedback) showActionFeedback('Demande de retrait impossible', message, 'alert-circle-outline', 'error');
      return { ok: false, error: message, code: error.code };
    }
    if (!suppressFeedback) {
      const automatic = ['gomboplus', 'feexpay'].includes(withdrawal.providerId);
      const message = automatic
        ? withdrawal.status === 'pending_review'
          ? 'Le retrait attend une vérification administrateur. Le montant reste réservé ; ne créez pas une seconde demande.'
          : withdrawal.status === 'completed'
            ? 'Le versement a été confirmé.'
            : 'La demande de versement a été transmise. Le statut sera vérifié automatiquement.'
        : 'La demande est enregistrée. Le versement sera traité manuellement.';
      showActionFeedback(
        automatic && withdrawal.status === 'completed' ? 'Retrait effectué' : 'Demande enregistrée',
        message,
        'wallet-outline',
        withdrawal.status === 'pending_review' ? 'warning' : undefined,
      );
    }
    return { ok: true, withdrawal };
  };
  const add = async (p, { incrementExisting = true, variant = null } = {}) => {
    if (!user) {
      showActionFeedback('Connexion requise', 'Connectez-vous pour enregistrer votre panier.', 'lock-closed-outline', 'warning');
      return false;
    }
    if (Array.isArray(p?.variants?.inventory) && p.variants.inventory.length && !variant?.key) {
      showActionFeedback('Choisissez une variante', 'Ouvrez la fiche du produit et sélectionnez une option avant de l’ajouter au panier.', 'options-outline', 'warning');
      return false;
    }
    const variantKey = String(variant?.key || '');
    const lineKey = cartLineKey(p.id, variantKey);
    const current = items.find((item) => cartLineKey(item.p.id, item.variantKey || item.variant?.key) === lineKey);
    const quantity = current ? current.q + (incrementExisting ? 1 : 0) : 1;
    try {
      await tekoApi(`/v1/cart/${encodeURIComponent(p.id)}`, {
        method: 'PUT',
        body: {
          quantity,
          variantKey,
          data: variant ? { variant } : {},
        },
      });
      setItems((list) => current
        ? list.map((item) => cartLineKey(item.p.id, item.variantKey || item.variant?.key) === lineKey
          ? { ...item, p, q: quantity, variantKey, variant }
          : item)
        : [...list, { p, q: quantity, variantKey, variant }]);
      showActionFeedback('Ajouté au panier', [p.name, variant?.label].filter(Boolean).join(' · '), 'cart-outline');
      return true;
    } catch (error) {
      const message = error?.code === 'INSUFFICIENT_STOCK'
        ? 'Le stock disponible pour cette variante est insuffisant.'
        : error?.code === 'INVALID_PRODUCT_VARIANT'
          ? 'Cette variante n’est plus disponible. Choisissez-en une autre.'
          : 'Ce produit n’est plus disponible ou le service est momentanément indisponible.';
      showActionFeedback('Ajout impossible', message, 'alert-circle-outline', 'error');
      return false;
    }
  };
  const setQty = async (id, delta, variantKey = '') => {
    const item = items.find((entry) => (
      cartLineKey(entry.p.id, entry.variantKey || entry.variant?.key) === cartLineKey(id, variantKey)
    ));
    if (!item || !user) return;
    const quantity = Math.max(1, item.q + delta);
    try {
      await tekoApi(`/v1/cart/${encodeURIComponent(id)}`, {
        method: 'PUT',
        body: {
          quantity,
          variantKey,
          data: item.variant ? { variant: item.variant } : {},
        },
      });
      const lineKey = cartLineKey(id, variantKey);
      setItems((list) => list.map((entry) => (
        cartLineKey(entry.p.id, entry.variantKey || entry.variant?.key) === lineKey
          ? { ...entry, q: quantity }
          : entry
      )));
      showActionFeedback('Quantité mise à jour', `${item.p.name}${item.variant?.label ? ` · ${item.variant.label}` : ''} · ${quantity} article${quantity > 1 ? 's' : ''}`, 'add-outline');
    } catch (error) {
      const message = error?.code === 'INSUFFICIENT_STOCK'
        ? 'La quantité dépasse le stock disponible pour cette variante.'
        : 'Impossible de mettre à jour le panier. Réessayez.';
      showActionFeedback('Quantité non modifiée', message, 'alert-circle-outline', 'error');
    }
  };
  const remove = async (id, variantKey = '') => {
    const lineKey = cartLineKey(id, variantKey);
    const item = items.find((entry) => cartLineKey(entry.p.id, entry.variantKey || entry.variant?.key) === lineKey);
    if (!user) return false;
    try {
      await tekoApi(`/v1/cart/${encodeURIComponent(id)}`, { method: 'DELETE', body: { variantKey } });
      setItems((list) => list.filter((entry) => (
        cartLineKey(entry.p.id, entry.variantKey || entry.variant?.key) !== lineKey
      )));
      showActionFeedback('Article retiré', [item?.p.name, item?.variant?.label].filter(Boolean).join(' · ') || 'Le panier a été mis à jour.', 'trash-outline', 'warning');
      return true;
    } catch {
      showActionFeedback('Retrait impossible', 'Impossible de mettre à jour le panier. Réessayez.', 'alert-circle-outline', 'error');
      return false;
    }
  };
  const toggleFav = async (id) => {
    if (!user) {
      showActionFeedback('Connexion requise', 'Connectez-vous pour enregistrer vos favoris.', 'lock-closed-outline', 'warning');
      return;
    }
    const adding = !favs.includes(id);
    try {
      await tekoApi(`/v1/favorites/${encodeURIComponent(id)}`, { method: adding ? 'PUT' : 'DELETE' });
      setFavs((list) => adding ? [id, ...list] : list.filter((itemId) => itemId !== id));
      const product = catalog.products.find((item) => item.id === id);
      showActionFeedback(adding ? 'Ajouté aux favoris' : 'Retiré des favoris', product?.name || 'Vos favoris ont été mis à jour.', adding ? 'heart-outline' : 'heart-dislike-outline', adding ? 'success' : 'warning');
    } catch {
      showActionFeedback('Favoris non modifiés', 'Impossible d’enregistrer cette modification. Réessayez.', 'alert-circle-outline', 'error');
    }
  };
  const toggleFollowShop = async (id) => {
    if (!user) {
      showActionFeedback('Connexion requise', 'Connectez-vous pour suivre une boutique.', 'lock-closed-outline', 'warning');
      return;
    }
    const isFollowing = followedShops.includes(id);
    try {
      await tekoApi(`/v1/follows/${encodeURIComponent(id)}`, { method: isFollowing ? 'DELETE' : 'PUT' });
      setFollowedShops((list) => isFollowing
        ? list.filter((shopId) => shopId !== id)
        : [id, ...list]);
      const shop = catalog.shops.find((item) => item.id === id);
      showActionFeedback(isFollowing ? 'Boutique retirée du suivi' : 'Boutique suivie', shop?.name || 'Votre liste de boutiques suivies a été mise à jour.', isFollowing ? 'storefront-outline' : 'checkmark-circle-outline', isFollowing ? 'warning' : 'success');
    } catch {
      showActionFeedback('Suivi non modifié', 'Impossible d’enregistrer cette modification. Réessayez.', 'alert-circle-outline', 'error');
    }
  };
  const total = items.reduce((s, i) => s + i.p.price * i.q, 0);
  const count = items.reduce((s, i) => s + i.q, 0);
  const login = async (email, pass) => {
    if (loginPromiseRef.current) return loginPromiseRef.current;
    const request = (async () => {
      const normalizedEmail = String(email || '').trim().toLowerCase();
      let apiLoginSucceeded = false;
      try {
        const device = await getDeviceRegistrationPayload();
        const location = await getOptionalCurrentLocationPayload();
        const response = await tekoApi('/v1/auth/login', {
          method: 'POST',
          body: { email: normalizedEmail, password: String(pass || ''), device, location },
        });
        apiLoginSucceeded = true;
        await setApiSessionToken(response.token);
        const bootstrap = await tekoApi('/v1/bootstrap');
        hydrateFromBackend(bootstrap);
        const displayName = String(bootstrap.user?.name || normalizedEmail).trim();
        showActionFeedback('Connexion réussie', `Bienvenue ${displayName}.`, 'log-in-outline');
        if (bootstrap.settings?.notifications !== false) {
          const isSeller = bootstrap.user?.role === 'Vendeur';
          void presentDevicePushNotification({
            title: `👋 Bonjour ${displayName} !`,
            body: isSeller
              ? 'Vous êtes connecté à votre compte Teko Market avec succès. Gérez vos boutiques, commandes et produits ! 🚀'
              : 'Vous êtes connecté à votre compte Teko Market avec succès. Découvrez les meilleures offres et boutiques du moment ! 🛍️',
            data: { route: isSeller ? 'Vendeur' : 'Client' },
          });
        }
        return bootstrap.user;
      } catch (error) {
        showActionFeedback(
          apiLoginSucceeded ? 'Compte non chargé' : 'Connexion impossible',
          getLoginErrorMessage(error),
          'alert-circle-outline',
          'error',
        );
        throw error;
      }
    })();
    loginPromiseRef.current = request;
    try {
      return await request;
    } finally {
      if (loginPromiseRef.current === request) loginPromiseRef.current = null;
    }
  };
  const register = async (account) => {
    const email = String(account.email || '').trim().toLowerCase();
    try {
      const device = await getDeviceRegistrationPayload();
      const location = await getOptionalCurrentLocationPayload();
      const response = await tekoApi('/v1/auth/register', {
        method: 'POST',
        body: {
          fullName: String(account.name || '').trim(),
          email,
          phone: String(account.phone || '').trim(),
          password: String(account.pass || ''),
          role: account.role === 'Vendeur' ? 'Vendeur' : 'Client',
          referralCode: String(account.referralCode || '').trim(),
          device,
          location,
        },
      });
      await setApiSessionToken(response.token);
      const bootstrap = await tekoApi('/v1/bootstrap');
      hydrateFromBackend(bootstrap);
      showActionFeedback('Compte créé', 'Votre compte TEKO est enregistré.', 'person-add-outline');
      if (bootstrap.settings?.notifications !== false) {
        const displayName = String(bootstrap.user?.name || account.name || email).trim();
        const isSeller = bootstrap.user?.role === 'Vendeur';
        void presentDevicePushNotification({
          title: `🎉 Bienvenue sur Teko Market, ${displayName} !`,
          body: isSeller
            ? 'Votre compte vendeur est créé avec succès. Finalisez votre vérification et lancez votre boutique ! 🚀'
            : 'Votre compte client est prêt. Découvrez les meilleures boutiques et produits dès maintenant ! 🛍️',
          data: { route: isSeller ? 'Vendeur' : 'Client' },
        });
      }
      return bootstrap.user;
    } catch (error) {
      const message = error.code === 'EMAIL_IN_USE' || error.code === 'ACCOUNT_CONFLICT'
        ? 'Cette adresse e-mail ou ce numéro est déjà utilisé.'
        : error.code === 'REGISTRATIONS_DISABLED' || error.code === 'REFERRALS_DISABLED'
          ? error.message
        : error.code === 'INVALID_REFERRAL_CODE'
          ? 'Ce code de parrainage est introuvable.'
          : error.code === 'WEAK_PASSWORD'
            ? 'Choisissez un mot de passe d’au moins 8 caractères.'
            : 'Service d’inscription indisponible. Veuillez réessayer plus tard.';
      showActionFeedback('Inscription impossible', message, 'alert-circle-outline', 'error');
      throw error;
    }
  };
  const resetPass = (email, pass) => {
    void email;
    void pass;
    showActionFeedback('Récupération indisponible', 'La récupération par e-mail n’est pas encore configurée. Aucun mot de passe n’a été modifié.', 'mail-outline', 'warning');
    return false;
  };
  const changePassword = async (currentPassword, pass) => {
    if (!user) {
      showActionFeedback('Connexion requise', 'Connectez-vous pour modifier votre mot de passe.', 'lock-closed-outline', 'error');
      return false;
    }
    if (String(pass || '').length < 8) {
      showActionFeedback('Mot de passe trop court', 'Choisissez au moins 8 caractères.', 'alert-circle-outline', 'error');
      return false;
    }
    try {
      await tekoApi('/v1/auth/password', {
        method: 'POST',
        body: { currentPassword: String(currentPassword || ''), newPassword: String(pass || '') },
      });
      showActionFeedback('Mot de passe modifié', 'Votre nouveau mot de passe a été enregistré.', 'lock-closed-outline');
      return true;
    } catch (error) {
      showActionFeedback(
        'Mot de passe non modifié',
        error.code === 'INVALID_CREDENTIALS'
          ? 'Le mot de passe actuel est incorrect.'
          : error.code === 'WEAK_PASSWORD'
            ? 'Choisissez au moins 8 caractères.'
            : 'Impossible de modifier le mot de passe. Réessayez.',
        'alert-circle-outline',
        'error',
      );
      return false;
    }
  };
  const loginGoogle = async (idToken, role, profile = {}) => {
    try {
      const device = await getDeviceRegistrationPayload();
      const location = await getOptionalCurrentLocationPayload();
      const response = await tekoApi('/v1/auth/google', {
        method: 'POST',
        auth: false,
        body: {
          idToken: String(idToken || ''),
          role: role === 'Vendeur' ? 'Vendeur' : role === 'Client' ? 'Client' : undefined,
          phone: String(profile.phone || ''),
          referralCode: String(profile.referralCode || '').trim(),
          device,
          location,
        },
      });
      if (response.requiresProfileCompletion) return response;
      if (!response.token) throw new Error('GOOGLE_SESSION_MISSING');

      await setApiSessionToken(response.token);
      const bootstrap = await tekoApi('/v1/bootstrap');
      hydrateFromBackend(bootstrap);
      const displayName = String(bootstrap.user?.name || response.user?.name || '').trim();
      showActionFeedback(
        'Connexion Google réussie',
        displayName ? `Bienvenue ${displayName}.` : 'Votre compte TEKO est prêt.',
        'log-in-outline',
      );
      return bootstrap.user;
    } catch (error) {
      showActionFeedback(
        'Connexion Google impossible',
        getGoogleAuthErrorMessage(error),
        'alert-circle-outline',
        'error',
      );
      throw error;
    }
  };
  const logout = async () => {
    try {
      const device = registeredPushToken
        ? { token: registeredPushToken }
        : await getExpoPushToken({ requestPermission: false });
      if (device?.token) {
        await tekoApi('/v1/me/push-token', { method: 'DELETE', body: { token: device.token } });
      }
    } catch {}
    try {
      await tekoApi('/v1/auth/logout', { method: 'POST' });
    } catch {}
    await clearApiSessionToken();
    userIdRef.current = '';
    ordersRefreshInFlightRef.current = null;
    setRegisteredPushToken(null);
    setUser(null);
    setSelectedPaymentMethod('');
    setPendingGoogleRegistration(null);
    setItems([]);
    setFavs([]);
    setFollowedShops([]);
    setOrders([]);
    setPaymentAttempts([]);
    completedPaymentCartSyncRef.current = new Set();
    setReferralTransactions([]);
    setOrderReports([]);
    setSv((current) => ({
      ...current,
      shop: null,
      shops: [],
      activeShopId: null,
      products: [],
      ads: [],
      sellerCodes: [],
      withdrawals: [],
      withdrawalAccounts: [],
    }));
    setSellerProductPagination({ nextCursor: null, hasMore: false });
    showActionFeedback('Déconnexion réussie', 'Vous avez quitté votre compte.', 'log-out-outline');
  };
  const placeOrder = async (info = {}) => {
    if (!user) throw new Error('LOGIN_REQUIRED');
    const itemsToOrder = filterCartItemsByLineKeys(items, info.selectedCartLineKeys);
    if (!itemsToOrder.length) throw new Error('CART_EMPTY');
    const response = await tekoApi('/v1/orders', {
      method: 'POST',
      body: {
        ...(info.clientRequestId ? { clientRequestId: String(info.clientRequestId) } : {}),
        items: itemsToOrder.map((item) => ({
          productId: item.p.id,
          quantity: item.q,
          variantKey: item.variantKey || item.variant?.key || '',
        })),
        address: String(info.address || '').trim(),
        deliveryArea: String(info.deliveryArea || info.address || '').trim(),
        deliveryCoordinates: info.deliveryCoordinates || null,
        deliveryRecipient: info.deliveryRecipient && typeof info.deliveryRecipient === 'object'
          ? {
            firstName: String(info.deliveryRecipient.firstName || '').trim(),
            lastName: String(info.deliveryRecipient.lastName || '').trim(),
            phone: String(info.deliveryRecipient.phone || '').trim(),
          }
          : null,
        pay: info.pay || 'mixx',
        paymentCountryCode: info.paymentCountryCode || 'TG',
        paymentPhone: info.pay === 'cash' ? '' : String(info.paymentPhone || '').trim(),
        promoCode: String(info.promoCode || '').trim(),
        promoShopId: String(info.promoShopId || '').trim(),
        negotiationOfferId: String(info.negotiationOfferId || '').trim(),
      },
    });
    if (response.paymentAttempt) {
      const attempt = response.paymentAttempt;
      setPaymentAttempts((list) => [attempt, ...list.filter((item) => item.id !== attempt.id)]);
      const paymentStatus = String(attempt.paymentStatus || 'pending').toLowerCase();
      const stockReview = attempt.fulfillmentStatus === 'stock_unavailable';
      const title = stockReview
        ? 'Paiement à traiter'
        : paymentStatus === 'failed' ? 'Paiement non confirmé' : 'Paiement en vérification';
      const message = stockReview
        ? 'Le paiement est confirmé, mais le stock a changé. TEKO vérifie la suite de la transaction.'
        : paymentStatus === 'failed'
          ? `Le paiement n’a pas été confirmé. Aucune commande n’a été créée. Conservez la référence ${attempt.paymentReference || attempt.id}.`
          : `La demande de paiement a été transmise. Aucune commande n’est créée avant confirmation. Référence : ${attempt.paymentReference || attempt.id}.`;
      showActionFeedback(
        title,
        message,
        stockReview ? 'alert-circle-outline' : 'card-outline',
        paymentStatus === 'failed' || stockReview ? 'warning' : undefined,
      );
      return { ...attempt, transactionOnly: true };
    }
    const order = response.order;
    if (!order) throw new Error('ORDER_RESPONSE_INVALID');
    setOrders((list) => [order, ...list.filter((item) => item.id !== order.id)]);
    setItems((current) => removeOrderedCartQuantities(current, itemsToOrder));
    const automaticPayment = ['gomboplus', 'feexpay'].includes(order.providerId);
    const paymentStatus = String(order.paymentStatus || 'pending').toLowerCase();
    const paymentMessage = automaticPayment
      ? paymentStatus === 'paid'
        ? `Le paiement de la commande ${order.orderReference || order.id} a été confirmé.`
        : paymentStatus === 'failed'
          ? `Le paiement n’a pas été confirmé. Conservez la référence ${order.paymentReference || order.id} et ne relancez pas la transaction sans vérification.`
          : `La demande de paiement a été transmise. Gardez la référence ${order.paymentReference || order.id} et ne payez pas une seconde fois pendant la vérification.`
      : `La commande ${order.id} est enregistrée. Le paiement reste en attente de vérification manuelle.`;
    showActionFeedback(
      automaticPayment && paymentStatus === 'paid'
        ? 'Paiement confirmé'
        : automaticPayment && paymentStatus === 'failed'
          ? 'Paiement non confirmé'
          : automaticPayment
            ? 'Paiement en vérification'
            : 'Commande enregistrée',
      paymentMessage,
      'receipt-outline',
      automaticPayment && paymentStatus === 'failed' ? 'warning' : undefined,
    );
    return order;
  };
  const submitOrderReport = async ({ orderId, issues = [], details = '' }) => {
    const order = orders.find((item) => item.id === orderId);
    const selectedIssues = [...new Set(issues.filter((issue) => ORDER_REPORT_REASONS.includes(issue)))];
    if (!order || selectedIssues.length === 0) {
      showActionFeedback('Signalement incomplet', 'Choisissez au moins un problème pour cette commande.', 'alert-circle-outline', 'error');
      return null;
    }
    try {
      const response = await tekoApi('/v1/reports', {
        method: 'POST',
        body: { orderId, issues: selectedIssues, details: String(details || '').trim().slice(0, 500) },
      });
      const report = response.report || {
        id: response.id,
        orderId,
        issues: selectedIssues,
        details: String(details || '').trim().slice(0, 500),
        status: response.status || 'pending',
        createdAt: new Date().toISOString(),
      };
      setOrderReports((current) => [report, ...current.filter((item) => item.id !== report.id)]);
      showActionFeedback('Signalement enregistré', `Le problème lié à la commande ${orderId} a été enregistré.`, 'flag-outline');
      return report;
    } catch {
      showActionFeedback('Signalement non envoyé', 'Impossible d’envoyer ce signalement. Réessayez.', 'alert-circle-outline', 'error');
      return null;
    }
  };
  const updateOrder = (id, patch) => setOrders((l) => l.map((o) => o.id === id ? { ...o, ...patch } : o));
  const transitionSellerOrder = async (orderId) => {
    const order = orders.find((item) => item.id === orderId);
    const nextStatus = getNextSellerOrderStatus(order?.status);
    if (!order || !nextStatus) {
      showActionFeedback('Statut non modifié', 'Cette commande ne peut plus avancer depuis son statut actuel.', 'alert-circle-outline', 'warning');
      return false;
    }
    try {
      const response = await tekoApi(`/v1/orders/${encodeURIComponent(orderId)}/status`, {
        method: 'POST',
        body: { status: nextStatus },
      });
      setOrders((list) => list.map((item) => item.id === orderId ? response.order : item));
      showActionFeedback('Commande mise à jour', `La commande ${orderId} passe au statut « ${nextStatus} ».`, 'checkmark-circle-outline');
      return nextStatus;
    } catch {
      showActionFeedback('Statut non modifié', 'Impossible de mettre à jour cette commande. Réessayez.', 'alert-circle-outline', 'error');
      return false;
    }
  };
  const cancelSellerOrder = async (orderId, reason) => {
    const order = orders.find((item) => item.id === orderId);
    if (!buildSellerCancellationPatch(order, reason, new Date().toISOString())) {
      showActionFeedback('Annulation impossible', 'Indiquez le motif et vérifiez que la commande n’est pas déjà livrée ou annulée.', 'alert-circle-outline', 'error');
      return false;
    }
    try {
      const response = await tekoApi(`/v1/orders/${encodeURIComponent(orderId)}/status`, {
        method: 'POST',
        body: { status: 'Annulée', reason: String(reason || '').trim() },
      });
      setOrders((list) => list.map((item) => item.id === orderId ? response.order : item));
      showActionFeedback(
        'Commande annulée',
        getCustomerRefundStatusMessage(response.order),
        'close-circle-outline',
        'warning',
      );
      return true;
    } catch {
      showActionFeedback('Annulation impossible', 'Impossible d’annuler cette commande. Réessayez.', 'alert-circle-outline', 'error');
      return false;
    }
  };
  const confirmReceipt = async (orderId) => {
    const order = orders.find((item) => item.id === orderId);
    if (!canConfirmReceipt(order, getBuyerIdentity(user))) {
      showActionFeedback('Réception non confirmable', 'Seul le compte de l’acheteur peut confirmer une commande payée et indiquée comme livrée.', 'alert-circle-outline', 'warning');
      return false;
    }
    try {
      const response = await tekoApi(`/v1/orders/${encodeURIComponent(orderId)}/receipt`, { method: 'POST', body: {} });
      const receivedConfirmedAt = new Date().toISOString();
      setOrders((list) => list.map((item) => item.id === orderId ? {
        ...item,
        receivedConfirmedAt,
        sellerFundsStatus: 'available_for_manual_payout',
      } : item));
      void refreshLoyaltyWheel();
      showActionFeedback(
        'Réception confirmée',
        response?.loyaltySpinGranted
          ? 'Réception confirmée ! Vous venez de débloquer 1 tour sur la roue Fidélité TEKO.'
          : 'Votre confirmation autorise le versement manuel au vendeur. Vous pouvez aussi laisser un avis vérifié.',
        'checkmark-circle-outline',
      );
      return true;
    } catch {
      showActionFeedback('Réception non confirmée', 'Impossible de confirmer la réception de cette commande. Réessayez.', 'alert-circle-outline', 'error');
      return false;
    }
  };
  const addProductReview = async ({ orderId, productId, rating, comment = '' }) => {
    const buyerId = getBuyerIdentity(user);
    const eligibleOrder = getEligibleReviewOrder({ orders, productReviews, buyerId, productId });
    const parsedRating = Number(rating);
    if (!eligibleOrder || eligibleOrder.id !== orderId) {
      showActionFeedback('Avis non autorisé', 'Un avis est possible uniquement après un paiement vérifié et la confirmation de réception du produit.', 'lock-closed-outline', 'warning');
      return false;
    }
    if (!Number.isInteger(parsedRating) || parsedRating < 1 || parsedRating > 5) {
      showActionFeedback('Note invalide', 'Choisissez une note de 1 à 5 étoiles.', 'star-outline', 'error');
      return false;
    }
    try {
      const response = await tekoApi(`/v1/products/${encodeURIComponent(productId)}/reviews`, {
        method: 'POST',
        body: { orderId, rating: parsedRating, comment: String(comment).trim().slice(0, 500) },
      });
      const saved = response.review;
      const review = {
        ...saved,
        id: saved.id,
        orderId: saved.order_id || saved.orderId,
        productId: saved.product_id || productId,
        buyerId,
        buyerName: saved.reviewer_name || user?.name || 'Acheteur vérifié',
        createdAt: saved.created_at || new Date().toISOString(),
        verifiedPurchase: true,
      };
      setProductReviews((list) => [review, ...list.filter((item) => item.id !== review.id)]);
      showActionFeedback('Avis publié', 'Votre avis vérifié a été ajouté au produit.', 'star');
      return true;
    } catch (error) {
      showActionFeedback(
        'Avis non publié',
        error.code === 'REVIEW_ALREADY_EXISTS'
          ? 'Un avis existe déjà pour cet article de cette commande.'
          : 'Impossible d’enregistrer votre avis. Réessayez.',
        'alert-circle-outline',
        'error',
      );
      return false;
    }
  };
  const value = {
    items, favs, followedShops, orders, paymentAttempts, productReviews, referralTransactions, referralProgramConfig, refreshReferralProgramConfig,
    loyaltyWheel, refreshLoyaltyWheel, spinLoyaltyWheel, orderReports, submitOrderReport, confirmReceipt, addProductReview,
    user, sessionChecked, restoreSession, catalog, refreshCatalog, recentlyViewedIds, recordProductView, apiStatus, paymentConfig,
    selectedPaymentMethod, setSelectedPaymentMethod,
    refreshOrders,
    paymentConfigLoading, paymentConfigError, refreshPaymentConfig, sellerAdsPricing, sellerAdsPricingLoading,
    sellerAdsPricingError, refreshSellerAdsPricing, platformControls, refreshPlatformControls, platformControlsError,
    add, setQty, remove, toggleFav, toggleFollowShop, total, count, login, loginGoogle, pendingGoogleRegistration,
    setPendingGoogleRegistration, register, resetPass, changePassword, logout, updateProfile, saveDeliveryAddresses, updateCurrentLocation,
    markSellerShopSetupStarted, markSellerShopSetupCompleted, getSellerKyc, refreshSellerShops, submitSellerKyc,
    uploadSellerKycImage, uploadSellerProductImage, generateSellerProductContent, getSellerCertificationSubscriptions,
    prepareSellerCertificationSubscription, getSellerReviews, setSellerReviewVisibility, enableCertificationPushReminders,
    registerPushDevice, registeredPushToken, checkReferralCode, ensureReferralCode, updateReferralCode,
    convertReferralCoins, requestReferralWithdrawal, settings, updateSettings, placeOrder, updateOrder,
    transitionSellerOrder, cancelSellerOrder, sv, hasVerifiedKyc, sellerProductPagination, loadMoreSellerProducts,
    getSellerProductDetails, notifs, notify, refreshNotifications, claimNextNotificationPopup, markNotificationRead,
    showActionFeedback, showActionModal, saveShop, updateShop, deleteShop, publishShop, unpublishShop, selectShop,
    publishProduct, unpublishProduct, saveWithdrawalAccount, addProduct, updateProduct, deleteProduct,
    promote, stopAd, refreshSellerCodes, addCode, updateCode, removeCode,
  };
  return (
    <Ctx.Provider value={value}>
      <View style={{ flex: 1 }}>
        {children}
        <ActionFeedbackToast toast={actionToast} onDismiss={dismissActionToast} />
        <ActionFeedbackModal
          dialog={actionDialog}
          onDismiss={() => setActionDialog(null)}
          onConfirm={() => {
            const callback = actionDialog?.onConfirm;
            setActionDialog(null);
            if (callback) setTimeout(callback, 220);
          }}
        />
      </View>
    </Ctx.Provider>
  );
}
