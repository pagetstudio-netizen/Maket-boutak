import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { products, sellers } from './demo';
import { isRepeatedActionResult, registerActionFeedbackHandler } from './actionFeedback';
import ActionFeedbackModal from './ActionFeedbackModal';
import ActionFeedbackToast from './ActionFeedbackToast';
import { canConfirmReceipt, getBuyerIdentity, getEligibleReviewOrder } from './productReviews.mjs';
import { createUniqueShopId } from './sellerShops.mjs';
import {
  addReferralReward,
  generateUniqueReferralCode,
  getReferralWalletSummary,
  isValidReferralCode,
  normalizeReferralCode,
  REFERRAL_REDEMPTION_COINS,
  REFERRAL_REDEMPTION_XOF,
} from './referrals.mjs';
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
  const [users, setUsers] = useState([{ id: 'local-demo-client', name: 'Client TEKO', phone: '90000000', pass: 'demo123', role: 'Client' }]);
  const [settings, setSettings] = useState({ notifications: true, promotions: true });
  const [, bump] = useState(0);
  const [actionDialog, setActionDialog] = useState(null);
  const [actionToast, setActionToast] = useState(null);
  const toastTimer = useRef(null);
  const toastSequence = useRef(0);
  const referralActionLock = useRef(false);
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
    cert: null,
    ads: [],
    codes: [],
    sellerCodes: [],
    withdrawals: [],
  });
  // Aucun service de vérification sécurisé n'est connecté : l'état local ne peut jamais valider un KYC.
  const hasVerifiedKyc = false;
  const updSv = (p) => setSv((s) => ({ ...s, ...p }));
  useEffect(() => {
    const unregister = registerActionFeedbackHandler(setActionDialog);
    return () => {
      unregister();
      if (toastTimer.current) clearTimeout(toastTimer.current);
    };
  }, []);
  const showActionFeedback = (title, message, icon = 'checkmark-circle-outline', tone = 'success', buttonLabel = 'Super !') => {
    const dialog = { kind: 'result', title, message, icon, tone, buttonLabel };
    if (isRepeatedActionResult(dialog)) return;
    if (tone === 'error') {
      setActionDialog(dialog);
      return;
    }
    const id = ++toastSequence.current;
    setActionToast({ ...dialog, id });
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => {
      setActionToast((current) => current?.id === id ? null : current);
      toastTimer.current = null;
    }, 2200);
  };
  // Les réglages masquent les notifications du centre, pas le retour nécessaire à une action.
  const notify = (t, m, icon = 'notifications-outline', category = 'general', tone = 'success') => {
    if (settings.notifications && !(category === 'promotion' && !settings.promotions)) {
      setNotifs((list) => [{ id: String(Date.now() + Math.random()), icon, t, m, category }, ...list]);
    }
    showActionFeedback(t, m, icon, tone);
  };
  const updateSettings = (patch) => {
    const safePatch = patch.notifications === false ? { ...patch, promotions: false } : patch;
    setSettings((current) => ({ ...current, ...safePatch }));
    if (safePatch.promotions === false) setNotifs((list) => list.filter((notification) => notification.category !== 'promotion'));
    showActionFeedback('Préférences enregistrées', 'Vos réglages de notifications ont été mis à jour.', 'settings-outline');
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
    showActionFeedback('Demande de retrait enregistrée', 'La demande est dans votre historique. Aucun transfert réel n’est encore connecté.', 'wallet-outline', 'warning');
    return { ok: true, transaction };
  };
  const saveShop = (shop) => {
    const now = new Date().toISOString();
    const existingShops = Array.isArray(sv.shops) && sv.shops.length
      ? sv.shops
      : sv.shop ? [sv.shop] : [];
    const id = shop.id || createUniqueShopId(existingShops);
    const draft = {
      ...shop,
      id,
      reference: shop.reference || id,
      status: 'draft',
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
    notify('Brouillon de boutique enregistré', shop.name, 'storefront-outline');
    return draft;
  };
  const updateShop = (patch) => {
    if (!sv.shop) return false;
    setSv((current) => {
      if (!current.shop) return current;
      const updatedShop = { ...current.shop, ...patch, updatedAt: new Date().toISOString() };
      const currentShops = current.shops?.length ? current.shops : [current.shop];
      const shops = currentShops.map((item) => (
        item.id === updatedShop.id ? updatedShop : item
      ));
      return { ...current, shop: updatedShop, shops };
    });
    showActionFeedback('Boutique mise à jour', 'Les informations de la boutique ont été enregistrées.', 'storefront-outline');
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
          ? { ...product, ...productPatch, status: 'draft', updatedAt: new Date().toISOString() }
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
  const subscribeCert = () => {
    updSv({ cert: new Date(Date.now() + 30 * 864e5).toLocaleDateString('fr-FR') }); const s = sellers.find((x) => x.id === 'me'); if (s) s.cert = true;
    notify('Certification activée', 'Abonnement de 5 000 FCFA/mois.', 'ribbon-outline');
  };
  const cancelCert = () => { updSv({ cert: null }); const s = sellers.find((x) => x.id === 'me'); if (s) s.cert = false; bump((n) => n + 1); showActionFeedback('Certification arrêtée', 'Le renouvellement de la certification a été arrêté.', 'ribbon-outline', 'warning'); };
  const promote = (id, days, price) => {
    const p = products.find((x) => x.id === id); if (!p) return; p.sponsored = true;
    updSv({ ads: [...sv.ads.filter((a) => a.id !== id), { id, name: p.name, days, price }] }); bump((n) => n + 1);
    notify('TEKO Ads lancée', `${p.name} pendant ${days} jours.`, 'megaphone-outline');
  };
  const stopAd = (id) => { const p = products.find((x) => x.id === id); if (p) p.sponsored = false; updSv({ ads: sv.ads.filter((a) => a.id !== id) }); bump((n) => n + 1); showActionFeedback('Publicité arrêtée', p?.name || 'La campagne a été retirée.', 'megaphone-outline', 'warning'); };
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
  const addWithdrawal = ({ amount, phone }) => {
    const withdrawal = {
      id: `withdrawal-${Date.now()}`,
      shopId: sv.shop?.id || null,
      amount: Number(amount) || 0,
      phone: String(phone || '').trim(),
      status: 'requested',
      createdAt: new Date().toISOString(),
    };
    setSv((current) => ({ ...current, withdrawals: [withdrawal, ...(current.withdrawals || [])] }));
    showActionFeedback('Demande enregistrée', 'La demande de retrait est notée localement; aucun virement n’a été effectué.', 'wallet-outline', 'warning');
    return withdrawal;
  };
  const add = (p, { feedback = true, incrementExisting = true } = {}) => {
    setItems((list) => {
      const alreadyInCart = list.some((item) => item.p.id === p.id);
      if (!alreadyInCart) return [...list, { p, q: 1 }];
      return incrementExisting
        ? list.map((item) => item.p.id === p.id ? { ...item, q: item.q + 1 } : item)
        : list;
    });
    if (feedback) showActionFeedback('Ajouté au panier', p.name, 'cart-outline');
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
  const login = (phone, pass) => {
    const account = users.find((x) => x.phone === phone && x.pass === pass);
    if (account) {
      setUser(account);
      showActionFeedback('Connexion réussie', `Bienvenue ${account.name}.`, 'log-in-outline');
    } else showActionFeedback('Connexion impossible', 'Vérifiez votre numéro et votre mot de passe.', 'alert-circle-outline', 'error');
    return account;
  };
  const register = (account) => {
    if (users.some((x) => x.phone === account.phone)) {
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
      id: account.id || `user-${Date.now()}`,
      inviteCode: generateUniqueReferralCode(account.name, account.phone, users),
      referredBy: referral.referrer?.id || null,
    };
    setUsers((list) => [...list, newAccount]);
    setUser(newAccount);
    showActionFeedback('Compte créé', 'Votre compte TEKO est prêt.', 'person-add-outline');
    return newAccount;
  };
  const resetPass = (phone, pass) => {
    if (!users.some((x) => x.phone === phone)) {
      showActionFeedback('Numéro introuvable', 'Aucun compte ne correspond à ce numéro.', 'alert-circle-outline', 'error');
      return false;
    }
    setUsers((list) => list.map((x) => x.phone === phone ? { ...x, pass } : x));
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
  const loginGoogle = ({ name, email }) => {
    const existing = users.find((x) => x.email === email);
    const u = existing
      ? { ...existing, id: existing.id || `user-${Date.now()}`, inviteCode: existing.inviteCode || generateUniqueReferralCode(name, email, users) }
      : { id: `user-${Date.now()}`, name, email, phone: '', pass: '', role: 'Client', provider: 'google', inviteCode: generateUniqueReferralCode(name, email, users), referredBy: null };
    setUsers((list) => list.some((x) => x.email === email)
      ? list.map((account) => account.email === email ? u : account)
      : [...list, u]);
    setUser(u);
    showActionFeedback('Connexion réussie', `Bienvenue ${u.name}.`, 'logo-google');
    return u;
  };
  const logout = () => { setUser(null); showActionFeedback('Déconnexion réussie', 'Vous avez quitté votre compte.', 'log-out-outline'); };
  const placeOrder = (info) => {
    const o = {
      id: `TK${1000 + orders.length + 1}`,
      date: new Date().toLocaleDateString('fr-FR'),
      createdAt: new Date().toISOString(),
      items,
      total: total - (info.discount || 0) + info.fee,
      ...info,
      buyerId: getBuyerIdentity(user),
      status: 'Confirmée',
      paymentStatus: 'unverified',
      sellerFundsStatus: 'unverified',
    };
    setOrders((l) => [o, ...l]); setItems([]); return o;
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
  const confirmReceipt = (orderId) => {
    const order = orders.find((item) => item.id === orderId);
    if (!canConfirmReceipt(order, getBuyerIdentity(user))) {
      showActionFeedback('Réception non confirmable', 'Seul le compte de l’acheteur peut confirmer une commande payée et indiquée comme livrée.', 'alert-circle-outline', 'warning');
      return false;
    }
    const receivedConfirmedAt = new Date().toISOString();
    setOrders((list) => list.map((item) => item.id === orderId ? { ...item, receivedConfirmedAt } : item));
    if (user?.referredBy) {
      setReferralTransactions((list) => addReferralReward(list, {
        referrerId: user.referredBy,
        referredUserId: user.id,
        referredUserName: user.name,
        orderId: order.id,
        createdAt: receivedConfirmedAt,
      }));
    }
    showActionFeedback('Réception confirmée', 'Vous pouvez maintenant laisser un avis vérifié sur les produits reçus.', 'checkmark-circle-outline');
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
  const value = { items, favs, followedShops, orders, productReviews, referralTransactions, orderReports, submitOrderReport, confirmReceipt, addProductReview, user, add, setQty, remove, toggleFav, toggleFollowShop, total, count, login, loginGoogle, register, resetPass, changePassword, logout, updateProfile, checkReferralCode, ensureReferralCode, updateReferralCode, convertReferralCoins, requestReferralWithdrawal, settings, updateSettings, placeOrder, updateOrder, sv, hasVerifiedKyc, notifs, notify, showActionFeedback, saveShop, updateShop, selectShop, addWithdrawal, addProduct, updateProduct, deleteProduct, subscribeCert, cancelCert, promote, stopAd, addCode, updateCode, removeCode };
  return (
    <Ctx.Provider value={value}>
      <View style={{ flex: 1 }}>
        {children}
        <ActionFeedbackToast toast={actionToast} />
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
