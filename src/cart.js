import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { products, sellers } from './demo';
import { ACTION_TOAST_DURATION_MS, isRepeatedActionResult, registerActionFeedbackHandler } from './actionFeedback';
import ActionFeedbackModal from './ActionFeedbackModal';
import ActionFeedbackToast from './ActionFeedbackToast';
import { canConfirmReceipt, getBuyerIdentity, getEligibleReviewOrder } from './productReviews.mjs';
import {
  buildSellerCancellationPatch,
  buildSellerOrderTransitionPatch,
  getNextSellerOrderStatus,
} from './orderLifecycle.mjs';
import { createUniqueShopId, getShopProducts } from './sellerShops.mjs';
import { canPublishSellerProduct, canPublishSellerShop } from './sellerKyc.mjs';
import { canPrepareShopCertification } from './sellerCertification.mjs';
import { getSellerWalletSummary } from './sellerLedger.mjs';
import { calculateSellerWithdrawalAmounts, prepareWithdrawalAccount, validateSellerWithdrawal } from './sellerWithdrawal.mjs';
import {
  cancelLocalNotification,
  scheduleLocalNotification,
  sendLocalNotification,
} from './localNotifications';
import {
  createAdExpiryNotification,
  createOrderNotificationEvents,
  createOrderStatusNotificationEvent,
  createReceiptNotificationEvents,
  createSellerReviewNotification,
  isNotificationVisibleToUser,
} from './notificationEvents.mjs';
import { TEST_SELLER_ACCOUNT } from './testAccounts.mjs';
import {
  addReferralReward,
  generateUniqueReferralCode,
  getReferralWalletSummary,
  isValidReferralCode,
  normalizeReferralCode,
  REFERRAL_REDEMPTION_COINS,
  REFERRAL_REDEMPTION_XOF,
} from './referrals.mjs';
import { clearApiSessionToken, setApiSessionToken, tekoApi } from './tekoApi';
const Ctx = createContext(null);
export const useCart = () => useContext(Ctx);

export const ORDER_REPORT_REASONS = [
  'Produit non reçu',
  'Produit différent du catalogue',
  'Produit différent de sa description',
  'Article endommagé ou défectueux',
  'Autre problème avec la commande',
];

// Tout est local (mémoire) : démonstration uniquement.
export function CartProvider({ children }) {
  const [items, setItems] = useState([]);
  const [favs, setFavs] = useState([]);
  const [followedShops, setFollowedShops] = useState([]);
  const [orders, setOrders] = useState([]);
  const [productReviews, setProductReviews] = useState([]);
  const [referralTransactions, setReferralTransactions] = useState([]);
  const [orderReports, setOrderReports] = useState([]);
  const [user, setUser] = useState(null);
  const [apiStatus, setApiStatus] = useState('checking');
  const [catalog, setCatalog] = useState({ shops: [], products: [], ads: [] });
  const [users, setUsers] = useState([
    { id: 'local-demo-client', name: 'Client TEKO', email: 'client@demo.invalid', phone: '90000000', pass: 'demo123', role: 'Client' },
    TEST_SELLER_ACCOUNT,
  ]);
  const [settings, setSettings] = useState({ notifications: true, promotions: true });
  const [, bump] = useState(0);
  const [actionDialog, setActionDialog] = useState(null);
  const [actionToast, setActionToast] = useState(null);
  const toastTimer = useRef(null);
  const toastSequence = useRef(0);
  const referralActionLock = useRef(false);
  const adNotificationSchedules = useRef(new Map());
  const cancelledAdNotificationSchedules = useRef(new Set());
  const [notifs, setNotifs] = useState([
    { id: 'n1', icon: 'pricetag-outline', t: 'Promotions de la semaine', m: "Jusqu'à -30% sur la mode et les pagnes.", category: 'promotion' },
    { id: 'n2', icon: 'shield-checkmark-outline', t: 'Vendeurs certifiés', m: 'De nouveaux vendeurs ont rejoint TEKO.' }]);
  // Brouillons vendeur conservés en mémoire pendant la session; aucun envoi serveur.
  // `codes` reste réservé au code préexistant du parcours client. Les codes vendeurs
  // ne sont pas lus par le paiement tant que leur intégration n'est pas demandée.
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
  // Aucun service de vérification sécurisé n'est connecté : l'état local ne peut jamais valider un KYC.
  const hasVerifiedKyc = false;
  const updSv = (p) => setSv((s) => ({ ...s, ...p }));
  const hydrateFromBackend = (data) => {
    const shops = Array.isArray(data.shops) ? data.shops : [];
    const notifications = (Array.isArray(data.notifications) ? data.notifications : []).map((item) => ({
      ...item,
      t: item.title,
      m: item.body,
      icon: item.data?.icon || 'notifications-outline',
      read: Boolean(item.read_at),
    }));
    setUser(data.user || null);
    setItems(Array.isArray(data.cart) ? data.cart : []);
    setFavs(Array.isArray(data.favorites) ? data.favorites : []);
    setFollowedShops(Array.isArray(data.followedShops) ? data.followedShops : []);
    setOrders(Array.isArray(data.orders) ? data.orders : []);
    setProductReviews([]);
    setReferralTransactions(Array.isArray(data.referralTransactions) ? data.referralTransactions : []);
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
  };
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
    showActionToast({ title, message, icon, tone, buttonLabel });
  };
  const showActionModal = (title, message, icon = 'information-circle-outline', tone = 'warning', buttonLabel = 'Compris') => {
    setActionDialog({ kind: 'notice', title, message, icon, tone, buttonLabel });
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
    const initializeBackend = async () => {
      try {
        const [health, publicCatalog] = await Promise.all([
          tekoApi('/health', { auth: false }),
          tekoApi('/v1/catalog', { auth: false }),
        ]);
        if (!health.ok || health.database !== 'connected') throw new Error('API_DATABASE_UNAVAILABLE');
        if (!active) return;
        setCatalog({
          shops: Array.isArray(publicCatalog.shops) ? publicCatalog.shops : [],
          products: Array.isArray(publicCatalog.products) ? publicCatalog.products : [],
          ads: Array.isArray(publicCatalog.ads) ? publicCatalog.ads : [],
        });
        setApiStatus('connected');
      } catch {
        if (active) setApiStatus('unavailable');
      }

      try {
        await tekoApi('/v1/auth/me');
        const bootstrap = await tekoApi('/v1/bootstrap');
        if (active) hydrateFromBackend(bootstrap);
      } catch (error) {
        if (error.status === 401) await clearApiSessionToken().catch(() => {});
      }
    };
    void initializeBackend();
    return () => { active = false; };
  }, []);
  // Les réglages masquent les notifications du centre, pas le retour nécessaire à une action.
  const notify = (t, m, icon = 'notifications-outline', category = 'general', tone = 'success') => {
    if (settings.notifications && !(category === 'promotion' && !settings.promotions)) {
      setNotifs((list) => [{ id: String(Date.now() + Math.random()), icon, t, m, category }, ...list]);
    }
    showActionFeedback(t, m, icon, tone);
  };
  const enqueueNotification = (event, { push = true } = {}) => {
    const notification = {
      ...event,
      id: `notification-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      createdAt: new Date().toISOString(),
      deviceNotifiedAt: null,
    };
    if (!settings.notifications) return null;
    setNotifs((list) => [notification, ...list]);
    if (push && isNotificationVisibleToUser(notification, user, sv.shop?.id)) {
      void sendLocalNotification({
        title: notification.title,
        body: notification.body,
        data: { type: notification.type, shopId: notification.shopId },
      }).then((sent) => {
        if (sent) {
          setNotifs((list) => list.map((item) => (
            item.id === notification.id ? { ...item, deviceNotifiedAt: new Date().toISOString() } : item
          )));
        }
      }).catch(() => {});
    }
    return notification;
  };
  // Les décisions KYC/publicité doivent venir d’un futur service d’administration réel.
  const notifySellerReview = ({ kind, status, shopId, campaignId } = {}) => {
    const event = createSellerReviewNotification({ kind, status, shopId, campaignId });
    if (!event) return false;
    return Boolean(enqueueNotification(event));
  };
  const updateSettings = (patch, { silent = false } = {}) => {
    const safePatch = patch.notifications === false ? { ...patch, promotions: false } : patch;
    setSettings((current) => ({ ...current, ...safePatch }));
    if (safePatch.promotions === false) setNotifs((list) => list.filter((notification) => notification.category !== 'promotion'));
    if (!silent) {
      showActionFeedback('Préférences enregistrées', 'Vos réglages de notifications ont été mis à jour.', 'settings-outline');
    }
  };
  const updateProfile = (patch) => {
    if (!user) {
      showActionFeedback('Connexion requise', 'Connectez-vous pour modifier vos informations.', 'lock-closed-outline', 'warning');
      return false;
    }
    const phone = patch.phone?.trim();
    const email = patch.email?.trim().toLowerCase();
    const duplicate = users.some((account) => account !== user
      && ((phone && account.phone === phone)
        || (email && account.email?.trim().toLowerCase() === email)));
    if (duplicate) {
      showActionFeedback('Information déjà utilisée', 'Ce numéro ou cette adresse e-mail est lié à un autre compte.', 'alert-circle-outline', 'error');
      return false;
    }
    const updated = { ...user, ...patch };
    setUsers((list) => list.map((account) => (
      account === user
      || (user.phone && account.phone === user.phone)
      || (user.email && account.email === user.email)
        ? updated
        : account
    )));
    setUser(updated);
    showActionFeedback('Profil mis à jour', 'Vos informations personnelles ont été enregistrées.', 'person-circle-outline');
    return true;
  };
  const checkReferralCode = (value) => {
    const code = normalizeReferralCode(value);
    if (!code) return { ok: true, referrer: null };
    if (!isValidReferralCode(code)) return { ok: false, error: 'Le code doit contenir de 4 à 12 lettres ou chiffres.' };
    const referrer = users.find((account) => normalizeReferralCode(account.inviteCode) === code);
    return referrer
      ? { ok: true, referrer }
      : { ok: false, error: 'Ce code de parrainage est introuvable.' };
  };
  const ensureReferralCode = () => {
    if (!user) return null;
    if (user.inviteCode && isValidReferralCode(user.inviteCode)) return user.inviteCode;
    const updated = {
      ...user,
      inviteCode: generateUniqueReferralCode(user.name, user.phone || user.email, users),
    };
    setUser(updated);
    setUsers((list) => list.map((account) => account.id === updated.id ? updated : account));
    return updated.inviteCode;
  };
  const updateReferralCode = (value) => {
    if (!user) return { ok: false, error: 'Connectez-vous pour personnaliser votre code.' };
    const code = normalizeReferralCode(value);
    if (!isValidReferralCode(code)) return { ok: false, error: 'Choisissez 4 à 12 lettres ou chiffres.' };
    const alreadyUsed = users.some((account) => (
      account.id !== user.id && normalizeReferralCode(account.inviteCode) === code
    ));
    if (alreadyUsed) return { ok: false, error: 'Ce code existe déjà. Choisissez-en un autre.' };
    const updated = { ...user, inviteCode: code };
    setUser(updated);
    setUsers((list) => list.map((account) => account.id === updated.id ? updated : account));
    showActionFeedback('Code de parrainage enregistré', `Votre code est ${code}.`, 'ticket-outline');
    return { ok: true, code };
  };
  const convertReferralCoins = () => {
    if (!user || referralActionLock.current) return { ok: false, error: 'Réessayez dans un instant.' };
    const balance = getReferralWalletSummary(referralTransactions, user.id).coins;
    if (balance < REFERRAL_REDEMPTION_COINS) {
      return { ok: false, error: `Il faut ${REFERRAL_REDEMPTION_COINS} Teko coins pour convertir.` };
    }
    referralActionLock.current = true;
    const now = new Date().toISOString();
    const transaction = {
      id: `referral-conversion-${Date.now()}`,
      userId: user.id,
      type: 'conversion',
      coinsDelta: -REFERRAL_REDEMPTION_COINS,
      xofDelta: REFERRAL_REDEMPTION_XOF,
      status: 'available',
      createdAt: now,
    };
    setReferralTransactions((list) => getReferralWalletSummary(list, user.id).coins >= REFERRAL_REDEMPTION_COINS
      ? [transaction, ...list]
      : list);
    setTimeout(() => { referralActionLock.current = false; }, 0);
    showActionFeedback('Conversion enregistrée', `${REFERRAL_REDEMPTION_COINS} Teko coins convertis en ${REFERRAL_REDEMPTION_XOF} FCFA.`, 'swap-horizontal-outline');
    return { ok: true };
  };
  const requestReferralWithdrawal = ({ amount, phone } = {}) => {
    if (!user) return { ok: false, error: 'Connectez-vous pour retirer une commission.' };
    if (referralActionLock.current) return { ok: false, error: 'Une opération est déjà en cours. Réessayez.' };
    const value = Number(amount);
    const summary = getReferralWalletSummary(referralTransactions, user.id);
    const phoneValue = String(phone || '').trim();
    if (!Number.isInteger(value) || value <= 0) return { ok: false, error: 'Saisissez un montant entier supérieur à 0 FCFA.' };
    if (value > summary.commissionXof) return { ok: false, error: 'Le montant dépasse votre commission disponible.' };
    if (phoneValue.replace(/\D/g, '').length < 8) return { ok: false, error: 'Saisissez un numéro de retrait valide.' };
    referralActionLock.current = true;
    const transaction = {
      id: `referral-withdrawal-${Date.now()}`,
      userId: user.id,
      type: 'withdrawal',
      coinsDelta: 0,
      xofDelta: -value,
      amountXof: value,
      phone: phoneValue,
      status: 'pending',
      createdAt: new Date().toISOString(),
    };
    setReferralTransactions((list) => getReferralWalletSummary(list, user.id).commissionXof >= value
      ? [transaction, ...list]
      : list);
    setTimeout(() => { referralActionLock.current = false; }, 0);
    showActionFeedback('Demande enregistrée', 'Votre demande de retrait a été enregistrée.', 'wallet-outline');
    return { ok: true, transaction };
  };
  const saveShop = (shop, { silent = false } = {}) => {
    const now = new Date().toISOString();
    const existingShops = Array.isArray(sv.shops) && sv.shops.length
      ? sv.shops
      : sv.shop ? [sv.shop] : [];
    const id = shop.id || createUniqueShopId(existingShops);
    const existingShop = existingShops.find((item) => item.id === id);
    const requestedStatus = shop.status || existingShop?.status || 'draft';
    const status = requestedStatus === 'published' && !hasVerifiedKyc ? 'draft' : requestedStatus;
    const draft = {
      ...shop,
      id,
      reference: shop.reference || id,
      status,
      visibility: shop.visibility || existingShop?.visibility || (status === 'published' ? 'public' : 'private'),
      createdAt: shop.createdAt || now,
      updatedAt: now,
    };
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
    if (!silent) notify('Brouillon de boutique enregistré', shop.name, 'storefront-outline');
    return draft;
  };
  const updateShop = (patch) => {
    if (!sv.shop) return false;
    if (patch?.certificationRequest?.status === 'prepared_locally') {
      const shopProductCount = getShopProducts(
        sv.products,
        sv.shop.id,
        Math.max(sv.shops?.length || 0, 1),
      ).length;
      const canPrepare = canPrepareShopCertification({
        shop: sv.shop,
        productCount: shopProductCount,
        hasVerifiedKyc,
        hasPreparedRequest: Boolean(sv.shop.certificationRequest?.preparedAt),
      });
      if (!canPrepare) {
        showActionFeedback(
          'Conditions non remplies',
          'La boutique doit avoir au moins trois produits et une approbation KYC réelle.',
          'shield-checkmark-outline',
          'warning',
        );
        return false;
      }
    }
    if (patch?.status === 'published' && !canPublishSellerShop(sv.shop, hasVerifiedKyc)) {
      showActionFeedback(
        'Vérification requise',
        'La boutique ne peut pas être publique avant l’approbation réelle du KYC.',
        'shield-checkmark-outline',
        'warning',
      );
      return false;
    }
    if (patch?.visibility === 'public' && sv.shop.status !== 'published') {
      showActionFeedback(
        'Boutique non publiée',
        'La boutique doit être publiée avant de pouvoir apparaître dans la marketplace.',
        'storefront-outline',
        'warning',
      );
      return false;
    }
    setSv((current) => {
      if (!current.shop) return current;
      const updatedShop = { ...current.shop, ...patch, updatedAt: new Date().toISOString() };
      const currentShops = current.shops?.length ? current.shops : [current.shop];
      const shops = currentShops.map((item) => (
        item.id === updatedShop.id ? updatedShop : item
      ));
      return { ...current, shop: updatedShop, shops };
    });
    if (patch?.certificationRequest?.status === 'prepared_locally') {
      showActionFeedback(
        'Demande préparée',
        'Elle est enregistrée dans cette session et n’a pas été transmise à TEKO.',
        'document-text-outline',
        'warning',
      );
    } else if (patch?.visibility === 'private') {
      showActionFeedback('Boutique passée en privé', 'Votre boutique et ses produits ne sont plus visibles publiquement.', 'eye-off-outline');
    } else if (patch?.visibility === 'public') {
      showActionFeedback('Boutique rendue publique', 'Votre boutique et ses produits publics apparaissent dans la marketplace.', 'eye-outline');
    } else {
      showActionFeedback('Boutique mise à jour', 'Les informations de la boutique ont été enregistrées.', 'storefront-outline');
    }
    return true;
  };
  const publishShop = () => {
    if (!canPublishSellerShop(sv.shop, hasVerifiedKyc)) {
      showActionFeedback(
        'Vérification requise',
        'Votre boutique reste en brouillon jusqu’à l’approbation réelle de votre identité par TEKO.',
        'shield-checkmark-outline',
        'warning',
      );
      return false;
    }
    const now = new Date().toISOString();
    setSv((current) => {
      if (!canPublishSellerShop(current.shop, hasVerifiedKyc)) return current;
      const publishedShop = { ...current.shop, status: 'published', visibility: 'public', updatedAt: now };
      const currentShops = current.shops?.length ? current.shops : [current.shop];
      return {
        ...current,
        shop: publishedShop,
        shops: currentShops.map((item) => item.id === publishedShop.id ? publishedShop : item),
      };
    });
    showActionFeedback('Boutique publiée', 'Votre boutique TEKO est maintenant publique.', 'storefront-outline');
    return true;
  };
  const publishProduct = (id) => {
    const product = sv.products.find((item) => item.id === id);
    if (!canPublishSellerProduct(sv.shop, product, hasVerifiedKyc)) {
      showActionFeedback(
        'Publication indisponible',
        'Votre boutique doit être publique et votre identité approuvée avant de rendre un produit public.',
        'shield-checkmark-outline',
        'warning',
      );
      return false;
    }
    const updatedAt = new Date().toISOString();
    setSv((current) => ({
      ...current,
      products: current.products.map((item) => (
        item.id === id && item.shopId === current.shop?.id
          ? { ...item, status: 'published', updatedAt }
          : item
      )),
    }));
    showActionFeedback('Produit publié', 'Le produit est maintenant visible dans votre boutique.', 'cube-outline');
    return true;
  };
  const unpublishProduct = (id) => {
    setSv((current) => ({
      ...current,
      products: current.products.map((item) => (
        item.id === id && item.shopId === current.shop?.id
          ? { ...item, status: 'private', updatedAt: new Date().toISOString() }
          : item
      )),
    }));
    showActionFeedback('Produit passé en privé', 'Le produit n’est plus visible par les clients.', 'eye-off-outline');
    return true;
  };
  const selectShop = (shopId) => {
    const currentShops = sv.shops?.length ? sv.shops : sv.shop ? [sv.shop] : [];
    const nextShop = currentShops.find((item) => item.id === shopId);
    if (!nextShop) return false;
    setSv((current) => ({ ...current, shop: nextShop, activeShopId: nextShop.id }));
    return true;
  };
  const addProduct = (product) => {
    const now = new Date().toISOString();
    const { digitalAsset, ...productData } = product;
    const draft = { ...productData, id: product.id || `seller-${Date.now()}`, shopId: product.shopId || sv.shop?.id || null, seller: 'me', status: 'draft', createdAt: product.createdAt || now, updatedAt: now };
    setSv((current) => ({
      ...current,
      products: [draft, ...current.products],
      digitalAssets: digitalAsset
        ? [digitalAsset, ...(current.digitalAssets || []).filter((asset) => asset.id !== digitalAsset.id)]
        : current.digitalAssets || [],
    }));
    notify('Brouillon de produit enregistré', draft.name, 'cube-outline');
    return draft;
  };
  const updateProduct = (id, patch) => {
    const { digitalAsset, ...productPatch } = patch;
    setSv((current) => {
      const existingProduct = current.products.find((product) => product.id === id);
      const oldAssetId = existingProduct?.digitalFile?.assetId;
      let digitalAssets = current.digitalAssets || [];
      if (digitalAsset) {
        digitalAssets = [digitalAsset, ...digitalAssets.filter((asset) => asset.id !== digitalAsset.id && asset.id !== oldAssetId)];
      } else if (productPatch.digitalFile === null && oldAssetId) {
        digitalAssets = digitalAssets.filter((asset) => asset.id !== oldAssetId);
      }
      return {
        ...current,
        products: current.products.map((product) => product.id === id
          ? { ...product, ...productPatch, status: existingProduct?.status === 'private' ? 'private' : 'draft', updatedAt: new Date().toISOString() }
          : product),
        digitalAssets,
      };
    });
    showActionFeedback('Produit mis à jour', 'Les modifications ont été enregistrées dans vos brouillons.', 'cube-outline');
  };
  const deleteProduct = (id) => {
    setSv((current) => ({
      ...current,
      products: current.products.filter((product) => product.id !== id),
      digitalAssets: (current.digitalAssets || []).filter((asset) => (
        !current.products.some((product) => product.id === id && product.digitalFile?.assetId === asset.id)
      )),
      sellerCodes: current.sellerCodes.map((code) => {
        if (code.scope !== 'products' || !code.productIds?.includes(id)) return code;
        const productIds = code.productIds.filter((productId) => productId !== id);
        return { ...code, productIds, configurationRequired: productIds.length === 0 };
      }),
    }));
    showActionFeedback('Produit supprimé', 'Le produit a été retiré de votre catalogue.', 'trash-outline', 'warning');
  };
  const promote = (id, days, price) => {
    const sellerProduct = sv.products.find((item) => String(item.id) === String(id));
    const demoProduct = products.find((item) => String(item.id) === String(id));
    const product = sellerProduct || demoProduct;
    if (!product) return false;
    const shopId = sellerProduct
      ? sellerProduct.shopId || sv.shop?.id
      : demoProduct.shopId || demoProduct.seller;
    const shop = sv.shops.find((item) => String(item.id) === String(shopId))
      || (String(sv.shop?.id) === String(shopId) ? sv.shop : null);
    if (sellerProduct && (!hasVerifiedKyc || shop?.status !== 'published' || sellerProduct.status !== 'published')) {
      showActionFeedback(
        'Publicité indisponible',
        'La boutique doit être publique et le KYC approuvé avant de sponsoriser ses produits.',
        'shield-checkmark-outline',
        'warning',
      );
      return false;
    }
    if (demoProduct) demoProduct.sponsored = true;
    const startedAt = new Date().toISOString();
    const campaign = {
      id: String(id),
      productId: String(id),
      shopId: String(shopId || ''),
      name: product.name,
      days: Number(days),
      price: Number(price),
      startedAt,
      status: 'active',
    };
    const campaignKey = String(campaign.productId);
    const previousSchedule = adNotificationSchedules.current.get(campaignKey);
    if (previousSchedule) void cancelLocalNotification(previousSchedule);
    cancelledAdNotificationSchedules.current.delete(campaignKey);
    const expiryEvent = createAdExpiryNotification(campaign);
    const triggerAt = new Date(Date.parse(startedAt) + Number(days) * 864e5);
    void scheduleLocalNotification({
      title: expiryEvent.title,
      body: expiryEvent.body,
      data: { type: expiryEvent.type, campaignId: expiryEvent.campaignId, shopId: expiryEvent.shopId },
      triggerAt,
    }).then((schedule) => {
      if (!schedule) return;
      if (cancelledAdNotificationSchedules.current.has(campaignKey)) {
        void cancelLocalNotification(schedule);
        return;
      }
      adNotificationSchedules.current.set(campaignKey, schedule);
    }).catch(() => {});
    setSv((current) => ({
      ...current,
      ads: [
        ...current.ads.filter((ad) => String(ad.productId || ad.id) !== String(id)),
        campaign,
      ],
    }));
    bump((n) => n + 1);
    notify('TEKO Ads lancée', `${product.name} pendant ${days} jours.`, 'megaphone-outline');
    return true;
  };
  const stopAd = (id) => {
    const sellerProduct = sv.products.find((item) => String(item.id) === String(id));
    const demoProduct = products.find((item) => String(item.id) === String(id));
    const product = sellerProduct || demoProduct;
    if (demoProduct) demoProduct.sponsored = false;
    const campaignKey = String(id);
    cancelledAdNotificationSchedules.current.add(campaignKey);
    const schedule = adNotificationSchedules.current.get(campaignKey);
    if (schedule) {
      adNotificationSchedules.current.delete(campaignKey);
      void cancelLocalNotification(schedule);
    }
    setSv((current) => ({
      ...current,
      ads: current.ads.filter((ad) => String(ad.productId || ad.id) !== String(id)),
    }));
    bump((n) => n + 1);
    showActionFeedback('Publicité arrêtée', product?.name || 'La campagne a été retirée.', 'megaphone-outline', 'warning');
  };
  const addCode = (code) => {
    const now = new Date().toISOString();
    const draft = { ...code, id: code.id || `coupon-${Date.now()}`, shopId: code.shopId || sv.shop?.id || null, status: 'draft', createdAt: code.createdAt || now, updatedAt: now };
    setSv((current) => ({ ...current, sellerCodes: [...current.sellerCodes, draft] }));
    showActionFeedback('Code enregistré', `${draft.code} est enregistré dans vos brouillons.`, 'pricetag-outline');
    return draft;
  };
  const updateCode = (id, patch) => {
    setSv((current) => ({
      ...current,
      sellerCodes: current.sellerCodes.map((code) => code.id === id
        ? { ...code, ...patch, status: patch.status || 'draft', updatedAt: new Date().toISOString() }
        : code),
    }));
    if (Object.prototype.hasOwnProperty.call(patch, 'status')) {
      const active = patch.status === 'active';
      showActionFeedback(active ? 'Code activé' : 'Code désactivé', active ? 'Le code apparaît sur les produits concernés et peut être utilisé au paiement.' : 'Le code ne s’affiche plus sur les produits.', 'pricetag-outline', active ? 'success' : 'warning');
    } else showActionFeedback('Code mis à jour', 'Les modifications ont été enregistrées.', 'pricetag-outline');
  };
  const removeCode = (id) => {
    setSv((current) => ({
      ...current,
      sellerCodes: current.sellerCodes.filter((code) => code.id !== id),
    }));
    showActionFeedback('Code supprimé', 'Le code de réduction a été retiré.', 'trash-outline', 'warning');
  };
  const saveWithdrawalAccount = (input) => {
    const result = prepareWithdrawalAccount(input, sv.withdrawalAccounts);
    if (!result.ok) {
      showActionFeedback('Compte non enregistré', result.error, 'alert-circle-outline', 'error');
      return result;
    }
    const saved = { ...result.account, updatedAt: new Date().toISOString() };
    setSv((current) => ({
      ...current,
      withdrawalAccounts: [
        ...(current.withdrawalAccounts || []).filter((account) => account.operatorId !== saved.operatorId),
        saved,
      ],
    }));
    showActionFeedback('Compte de retrait enregistré', 'Vous pourrez modifier ce numéro à tout moment.', 'phone-portrait-outline');
    return { ok: true, account: saved };
  };
  const addWithdrawal = ({ amount, accountId }, { suppressFeedback = false } = {}) => {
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
    const validation = validateSellerWithdrawal({ hasVerifiedKyc, amount, available, account });
    if (!validation.ok) {
      if (!suppressFeedback) showActionFeedback('Demande de retrait impossible', validation.error, 'alert-circle-outline', 'error');
      return validation;
    }
    const withdrawalAmounts = calculateSellerWithdrawalAmounts(validation.amount);
    const withdrawal = {
      id: `withdrawal-${Date.now()}`,
      shopId: sv.shop?.id || null,
      amount: validation.amount,
      feeAmount: withdrawalAmounts.feeAmount,
      payoutAmount: withdrawalAmounts.payoutAmount,
      accountId: account.id,
      operatorId: account.operatorId,
      phone: account.phone,
      status: 'requested',
      createdAt: new Date().toISOString(),
    };
    setSv((current) => ({ ...current, withdrawals: [withdrawal, ...(current.withdrawals || [])] }));
    if (!suppressFeedback) {
      showActionFeedback('Demande enregistrée', 'La demande de retrait est notée localement; aucun virement n’a été effectué.', 'wallet-outline', 'warning');
    }
    return { ok: true, withdrawal };
  };
  const add = (p, { incrementExisting = true } = {}) => {
    setItems((list) => {
      const alreadyInCart = list.some((item) => item.p.id === p.id);
      if (!alreadyInCart) return [...list, { p, q: 1 }];
      return incrementExisting
        ? list.map((item) => item.p.id === p.id ? { ...item, q: item.q + 1 } : item)
        : list;
    });
    showActionFeedback('Ajouté au panier', p.name, 'cart-outline');
  };
  const setQty = (id, delta) => {
    const current = items.find((item) => item.p.id === id);
    if (!current) return;
    const quantity = Math.max(1, current.q + delta);
    setItems((list) => list.map((item) => item.p.id === id ? { ...item, q: quantity } : item));
    showActionFeedback('Quantité mise à jour', `${current.p.name} · ${quantity} article${quantity > 1 ? 's' : ''}`, 'add-outline');
  };
  const remove = (id) => {
    const item = items.find((entry) => entry.p.id === id);
    setItems((list) => list.filter((entry) => entry.p.id !== id));
    showActionFeedback('Article retiré', item?.p.name || 'Le panier a été mis à jour.', 'trash-outline', 'warning');
  };
  const toggleFav = (id) => {
    const adding = !favs.includes(id);
    setFavs((list) => adding ? [id, ...list] : list.filter((itemId) => itemId !== id));
    const product = products.find((item) => item.id === id) || sv.products.find((item) => item.id === id);
    showActionFeedback(adding ? 'Ajouté aux favoris' : 'Retiré des favoris', product?.name || 'Vos favoris ont été mis à jour.', adding ? 'heart-outline' : 'heart-dislike-outline', adding ? 'success' : 'warning');
  };
  const toggleFollowShop = (id) => {
    const isFollowing = followedShops.includes(id);
    setFollowedShops((list) => isFollowing
      ? list.filter((shopId) => shopId !== id)
      : [id, ...list]);
    const shop = sellers.find((item) => item.id === id) || (sv.shop?.id === id ? sv.shop : null);
    showActionFeedback(isFollowing ? 'Boutique retirée du suivi' : 'Boutique suivie', shop?.name || 'Votre liste de boutiques suivies a été mise à jour.', isFollowing ? 'storefront-outline' : 'checkmark-circle-outline', isFollowing ? 'warning' : 'success');
  };
  const total = items.reduce((s, i) => s + i.p.price * i.q, 0);
  const count = items.reduce((s, i) => s + i.q, 0);
  const login = (email, pass) => {
    const normalizedEmail = String(email || '').trim().toLowerCase();
    const account = users.find((x) => String(x.email || '').trim().toLowerCase() === normalizedEmail && x.pass === pass);
    if (account) {
      setUser(account);
      showActionFeedback('Connexion réussie', `Bienvenue ${account.name}.`, 'log-in-outline');
    } else showActionFeedback('Connexion impossible', 'Vérifiez votre adresse e-mail et votre mot de passe.', 'alert-circle-outline', 'error');
    return account;
  };
  const register = (account) => {
    const email = String(account.email || '').trim().toLowerCase();
    const phone = String(account.phone || '').trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      showActionFeedback('Adresse e-mail invalide', 'Saisissez une adresse e-mail valide pour créer votre compte.', 'alert-circle-outline', 'error');
      return null;
    }
    if (users.some((x) => String(x.email || '').trim().toLowerCase() === email)) {
      showActionFeedback('Adresse e-mail déjà utilisée', 'Connectez-vous ou essayez avec une autre adresse e-mail.', 'alert-circle-outline', 'error');
      return null;
    }
    if (phone && users.some((x) => x.phone === phone)) {
      showActionFeedback('Numéro déjà utilisé', 'Connectez-vous ou essayez avec un autre numéro.', 'alert-circle-outline', 'error');
      return null;
    }
    const referral = checkReferralCode(account.referralCode);
    if (!referral.ok) {
      showActionFeedback('Code de parrainage invalide', referral.error, 'ticket-outline', 'error');
      return null;
    }
    const { referralCode, ...accountDetails } = account;
    const newAccount = {
      ...accountDetails,
      email,
      phone,
      id: account.id || `user-${Date.now()}`,
      inviteCode: generateUniqueReferralCode(account.name, email, users),
      referredBy: referral.referrer?.id || null,
    };
    setUsers((list) => [...list, newAccount]);
    setUser(newAccount);
    showActionFeedback('Compte créé', 'Votre compte TEKO est prêt.', 'person-add-outline');
    return newAccount;
  };
  const resetPass = (email, pass) => {
    const normalizedEmail = String(email || '').trim().toLowerCase();
    if (!users.some((x) => String(x.email || '').trim().toLowerCase() === normalizedEmail)) {
      showActionFeedback('Adresse e-mail introuvable', 'Aucun compte ne correspond à cette adresse e-mail.', 'alert-circle-outline', 'error');
      return false;
    }
    setUsers((list) => list.map((x) => String(x.email || '').trim().toLowerCase() === normalizedEmail ? { ...x, pass } : x));
    showActionFeedback('Mot de passe modifié', 'Vous pouvez maintenant vous connecter.', 'lock-closed-outline');
    return true;
  };
  const changePassword = (pass) => {
    if (!user) {
      showActionFeedback('Connexion requise', 'Connectez-vous pour modifier votre mot de passe.', 'lock-closed-outline', 'error');
      return false;
    }
    if (String(pass || '').length < 6) {
      showActionFeedback('Mot de passe trop court', 'Choisissez au moins 6 caractères.', 'alert-circle-outline', 'error');
      return false;
    }
    const updated = { ...user, pass };
    setUsers((list) => list.map((account) => account.id === user.id ? updated : account));
    setUser(updated);
    showActionFeedback('Mot de passe modifié', 'Votre nouveau mot de passe est actif pour cette session.', 'lock-closed-outline');
    return true;
  };
  const loginGoogle = ({ name, email, role = 'Client' }) => {
    const normalizedEmail = String(email || '').trim().toLowerCase();
    const existing = users.find((x) => String(x.email || '').trim().toLowerCase() === normalizedEmail);
    const u = existing
      ? { ...existing, id: existing.id || `user-${Date.now()}`, inviteCode: existing.inviteCode || generateUniqueReferralCode(name, normalizedEmail, users) }
      : { id: `user-${Date.now()}`, name, email: normalizedEmail, phone: '', pass: '', role: role === 'Vendeur' ? 'Vendeur' : 'Client', provider: 'google', inviteCode: generateUniqueReferralCode(name, normalizedEmail, users), referredBy: null };
    setUsers((list) => list.some((x) => String(x.email || '').trim().toLowerCase() === normalizedEmail)
      ? list.map((account) => String(account.email || '').trim().toLowerCase() === normalizedEmail ? u : account)
      : [...list, u]);
    setUser(u);
    showActionFeedback('Connexion réussie', `Bienvenue ${u.name}.`, 'logo-google');
    return u;
  };
  const logout = () => { setUser(null); showActionFeedback('Déconnexion réussie', 'Vous avez quitté votre compte.', 'log-out-outline'); };
  const placeOrder = (info = {}) => {
    const subtotal = items.reduce((sum, item) => sum + (Number(item.p?.price) || 0) * (Number(item.q) || 1), 0);
    const discount = Math.min(subtotal, Math.max(0, Number(info.discount) || 0));
    const deliveryFee = Math.max(0, Number(info.deliveryFee ?? info.fee) || 0);
    const protectionFee = Math.max(0, Number(info.protectionFee) || 0);
    const id = `TK${1000 + orders.length + 1}`;
    const createdAt = new Date().toISOString();
    const o = {
      id,
      date: new Date().toLocaleDateString('fr-FR'),
      createdAt,
      ...info,
      paymentPhone: info.pay === 'cash' ? '' : String(info.paymentPhone || '').trim(),
      paymentReference: `TekoMarket-${id}`,
      items,
      subtotal,
      deliveryFee,
      fee: deliveryFee,
      discount,
      protectionFee,
      total: Math.max(0, subtotal - discount + deliveryFee + protectionFee),
      buyerId: getBuyerIdentity(user),
      status: 'Commande reçue',
      statusHistory: [{ status: 'Commande reçue', at: createdAt }],
      paymentStatus: 'pending',
      sellerFundsStatus: 'pending',
    };
    setOrders((l) => [o, ...l]);
    setItems([]);
    createOrderNotificationEvents(o, { fallbackShopId: sv.shop?.id })
      .forEach((event) => enqueueNotification(event, { push: true }));
    return o;
  };
  const submitOrderReport = ({ orderId, issues = [], details = '' }) => {
    const order = orders.find((item) => item.id === orderId);
    const selectedIssues = [...new Set(issues.filter((issue) => ORDER_REPORT_REASONS.includes(issue)))];
    if (!order || selectedIssues.length === 0) {
      showActionFeedback('Signalement incomplet', 'Choisissez au moins un problème pour cette commande.', 'alert-circle-outline', 'error');
      return null;
    }
    const report = {
      id: `report-${Date.now()}`,
      orderId,
      issues: selectedIssues,
      details: String(details || '').trim().slice(0, 500),
      status: 'awaiting_admin_channel',
      createdAt: new Date().toISOString(),
    };
    setOrderReports((current) => [report, ...current]);
    showActionFeedback(
      'Signalement enregistré',
      `Commande ${orderId} · ${selectedIssues.length} problème(s). L’envoi à l’administrateur n’est pas encore connecté.`,
      'flag-outline',
      'warning',
    );
    return report;
  };
  const updateOrder = (id, patch) => setOrders((l) => l.map((o) => o.id === id ? { ...o, ...patch } : o));
  const transitionSellerOrder = (orderId) => {
    const order = orders.find((item) => item.id === orderId);
    const nextStatus = getNextSellerOrderStatus(order?.status);
    if (!order || !nextStatus) {
      showActionFeedback('Statut non modifié', 'Cette commande ne peut plus avancer depuis son statut actuel.', 'alert-circle-outline', 'warning');
      return false;
    }
    const updatedAt = new Date().toISOString();
    const patch = buildSellerOrderTransitionPatch(order, nextStatus, updatedAt);
    if (!patch) return false;
    setOrders((list) => list.map((item) => item.id === orderId ? { ...item, ...patch } : item));
    enqueueNotification(createOrderStatusNotificationEvent({ ...order, ...patch }));
    showActionFeedback('Commande mise à jour', `La commande ${orderId} passe au statut « ${nextStatus} ».`, 'checkmark-circle-outline');
    return nextStatus;
  };
  const cancelSellerOrder = (orderId, reason) => {
    const order = orders.find((item) => item.id === orderId);
    const cancelledAt = new Date().toISOString();
    const patch = buildSellerCancellationPatch(order, reason, cancelledAt);
    if (!patch) {
      showActionFeedback('Annulation impossible', 'Indiquez le motif et vérifiez que la commande n’est pas déjà livrée ou annulée.', 'alert-circle-outline', 'error');
      return false;
    }
    setOrders((list) => list.map((item) => item.id === orderId ? { ...item, ...patch } : item));
    enqueueNotification(createOrderStatusNotificationEvent({ ...order, ...patch }));
    showActionFeedback(
      'Commande annulée',
      patch.refundStatus === 'manual_pending'
        ? 'Le remboursement éventuel reste à traiter manuellement par TEKO.'
        : 'Aucun remboursement n’est dû pour un paiement à la livraison non encaissé.',
      'close-circle-outline',
      'warning',
    );
    return true;
  };
  const confirmReceipt = (orderId) => {
    const order = orders.find((item) => item.id === orderId);
    if (!canConfirmReceipt(order, getBuyerIdentity(user))) {
      showActionFeedback('Réception non confirmable', 'Seul le compte de l’acheteur peut confirmer une commande payée et indiquée comme livrée.', 'alert-circle-outline', 'warning');
      return false;
    }
    const receivedConfirmedAt = new Date().toISOString();
    setOrders((list) => list.map((item) => item.id === orderId ? {
      ...item,
      receivedConfirmedAt,
      sellerFundsStatus: 'available_for_manual_payout',
    } : item));
    createReceiptNotificationEvents(order, { fallbackShopId: sv.shop?.id })
      .forEach((event) => enqueueNotification(event, { push: true }));
    enqueueNotification({
      type: 'receipt_confirmed',
      category: 'order',
      recipientRole: 'Client',
      recipientId: order.buyerId,
      title: 'Réception confirmée',
      body: `La réception de la commande ${order.id} est confirmée.`,
      icon: 'checkmark-circle-outline',
    });
    if (user?.referredBy) {
      setReferralTransactions((list) => addReferralReward(list, {
        referrerId: user.referredBy,
        referredUserId: user.id,
        referredUserName: user.name,
        orderId: order.id,
        createdAt: receivedConfirmedAt,
      }));
    }
    showActionFeedback('Réception confirmée', 'Votre confirmation autorise le versement manuel au vendeur. Vous pouvez aussi laisser un avis vérifié.', 'checkmark-circle-outline');
    return true;
  };
  const addProductReview = ({ orderId, productId, rating, comment = '' }) => {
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
    const review = {
      id: `review-${Date.now()}`,
      orderId,
      productId: String(productId),
      buyerId,
      buyerName: user?.name || 'Acheteur vérifié',
      rating: parsedRating,
      comment: String(comment).trim().slice(0, 500),
      createdAt: new Date().toISOString(),
      verifiedPurchase: true,
    };
    setProductReviews((list) => [review, ...list]);
    showActionFeedback('Avis publié', 'Votre avis est associé à une commande reçue et vérifiée.', 'star');
    return true;
  };
  const value = { items, favs, followedShops, orders, productReviews, referralTransactions, orderReports, submitOrderReport, confirmReceipt, addProductReview, user, add, setQty, remove, toggleFav, toggleFollowShop, total, count, login, loginGoogle, register, resetPass, changePassword, logout, updateProfile, checkReferralCode, ensureReferralCode, updateReferralCode, convertReferralCoins, requestReferralWithdrawal, settings, updateSettings, placeOrder, updateOrder, transitionSellerOrder, cancelSellerOrder, sv, hasVerifiedKyc, notifs, notify, notifySellerReview, showActionFeedback, showActionModal, saveShop, updateShop, publishShop, publishProduct, unpublishProduct, selectShop, saveWithdrawalAccount, addWithdrawal, addProduct, updateProduct, deleteProduct, promote, stopAd, addCode, updateCode, removeCode };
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
