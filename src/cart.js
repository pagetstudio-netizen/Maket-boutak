import React, { createContext, useContext, useState } from 'react';
import { View, Text } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { products, sellers } from './demo';
const Ctx = createContext(null);
export const useCart = () => useContext(Ctx);

// Tout est local (mémoire) : démonstration uniquement.
export function CartProvider({ children }) {
  const [items, setItems] = useState([]);
  const [favs, setFavs] = useState([]);
  const [followedShops, setFollowedShops] = useState([]);
  const [orders, setOrders] = useState([]);
  const [user, setUser] = useState(null);
  const [users, setUsers] = useState([{ name: 'Client TEKO', phone: '90000000', pass: 'demo123', role: 'Client' }]);
  const [settings, setSettings] = useState({ notifications: true, promotions: true });
  const [, bump] = useState(0);
  const [toast, setToast] = useState(null);
  const [notifs, setNotifs] = useState([
    { id: 'n1', icon: 'pricetag-outline', t: 'Promotions de la semaine', m: "Jusqu'à -30% sur la mode et les pagnes.", category: 'promotion' },
    { id: 'n2', icon: 'shield-checkmark-outline', t: 'Vendeurs certifiés', m: 'De nouveaux vendeurs ont rejoint TEKO.' }]);
  // Brouillons vendeur conservés en mémoire pendant la session; aucun envoi serveur.
  // `codes` reste réservé au code préexistant du parcours client. Les codes vendeurs
  // ne sont pas lus par le paiement tant que leur intégration n'est pas demandée.
  const [sv, setSv] = useState({
    shop: null,
    products: [],
    cert: null,
    ads: [],
    codes: [{ code: 'TEKO10', pct: 10, seller: null }],
    sellerCodes: [],
    withdrawals: [],
  });
  // Aucun service de vérification sécurisé n'est connecté : l'état local ne peut jamais valider un KYC.
  const hasVerifiedKyc = false;
  const updSv = (p) => setSv((s) => ({ ...s, ...p }));
  // Notification DANS l'application (les vraies notifications push exigent un build de développement).
  const notify = (t, m, icon = 'notifications-outline', category = 'general') => {
    if (!settings.notifications || (category === 'promotion' && !settings.promotions)) return;
    setNotifs((l) => [{ id: String(Date.now() + Math.random()), icon, t, m }, ...l]); setToast({ t, m, icon }); setTimeout(() => setToast(null), 3500);
  };
  const updateSettings = (patch) => {
    const safePatch = patch.notifications === false ? { ...patch, promotions: false } : patch;
    setSettings((current) => ({ ...current, ...safePatch }));
    if (safePatch.promotions === false) setNotifs((list) => list.filter((notification) => notification.category !== 'promotion'));
  };
  const updateProfile = (patch) => {
    if (!user) return false;
    const phone = patch.phone?.trim();
    const email = patch.email?.trim().toLowerCase();
    const duplicate = users.some((account) => account !== user
      && ((phone && account.phone === phone)
        || (email && account.email?.trim().toLowerCase() === email)));
    if (duplicate) return false;
    const updated = { ...user, ...patch };
    setUsers((list) => list.map((account) => (
      account === user
      || (user.phone && account.phone === user.phone)
      || (user.email && account.email === user.email)
        ? updated
        : account
    )));
    setUser(updated);
    return true;
  };
  const saveShop = (shop) => {
    const now = new Date().toISOString();
    const draft = { ...shop, id: shop.id || `shop-${Date.now()}`, status: 'draft', createdAt: shop.createdAt || now, updatedAt: now };
    setSv((current) => ({ ...current, shop: draft }));
    notify('Brouillon de boutique enregistré', shop.name, 'storefront-outline');
    return draft;
  };
  const updateShop = (patch) => {
    setSv((current) => current.shop
      ? { ...current, shop: { ...current.shop, ...patch, updatedAt: new Date().toISOString() } }
      : current);
  };
  const addProduct = (product) => {
    const now = new Date().toISOString();
    const draft = { ...product, id: product.id || `seller-${Date.now()}`, seller: 'me', status: 'draft', createdAt: product.createdAt || now, updatedAt: now };
    setSv((current) => ({ ...current, products: [draft, ...current.products] }));
    notify('Brouillon de produit enregistré', draft.name, 'cube-outline');
    return draft;
  };
  const updateProduct = (id, patch) => {
    setSv((current) => ({
      ...current,
      products: current.products.map((product) => product.id === id
        ? { ...product, ...patch, status: 'draft', updatedAt: new Date().toISOString() }
        : product),
    }));
  };
  const deleteProduct = (id) => {
    setSv((current) => ({
      ...current,
      products: current.products.filter((product) => product.id !== id),
      sellerCodes: current.sellerCodes.map((code) => {
        if (code.scope !== 'products' || !code.productIds?.includes(id)) return code;
        const productIds = code.productIds.filter((productId) => productId !== id);
        return { ...code, productIds, configurationRequired: productIds.length === 0 };
      }),
    }));
  };
  const subscribeCert = () => {
    updSv({ cert: new Date(Date.now() + 30 * 864e5).toLocaleDateString('fr-FR') }); const s = sellers.find((x) => x.id === 'me'); if (s) s.cert = true;
    notify('Certification activée', 'Abonnement de 5 000 FCFA/mois.', 'ribbon-outline');
  };
  const cancelCert = () => { updSv({ cert: null }); const s = sellers.find((x) => x.id === 'me'); if (s) s.cert = false; bump((n) => n + 1); };
  const promote = (id, days, price) => {
    const p = products.find((x) => x.id === id); if (!p) return; p.sponsored = true;
    updSv({ ads: [...sv.ads.filter((a) => a.id !== id), { id, name: p.name, days, price }] }); bump((n) => n + 1);
    notify('TEKO Ads lancée', `${p.name} pendant ${days} jours.`, 'megaphone-outline');
  };
  const stopAd = (id) => { const p = products.find((x) => x.id === id); if (p) p.sponsored = false; updSv({ ads: sv.ads.filter((a) => a.id !== id) }); bump((n) => n + 1); };
  const addCode = (code) => {
    const now = new Date().toISOString();
    const draft = { ...code, id: code.id || `coupon-${Date.now()}`, status: 'draft', createdAt: code.createdAt || now, updatedAt: now };
    setSv((current) => ({ ...current, sellerCodes: [...current.sellerCodes, draft] }));
    return draft;
  };
  const updateCode = (id, patch) => {
    setSv((current) => ({
      ...current,
      sellerCodes: current.sellerCodes.map((code) => code.id === id
        ? { ...code, ...patch, status: 'draft', updatedAt: new Date().toISOString() }
        : code),
    }));
  };
  const removeCode = (id) => setSv((current) => ({
    ...current,
    sellerCodes: current.sellerCodes.filter((code) => code.id !== id),
  }));
  const addWithdrawal = ({ amount, phone }) => {
    const withdrawal = {
      id: `withdrawal-${Date.now()}`,
      amount: Number(amount) || 0,
      phone: String(phone || '').trim(),
      status: 'requested',
      createdAt: new Date().toISOString(),
    };
    setSv((current) => ({ ...current, withdrawals: [withdrawal, ...(current.withdrawals || [])] }));
    return withdrawal;
  };
  const add = (p) => setItems((l) => l.find((i) => i.p.id === p.id) ? l.map((i) => i.p.id === p.id ? { ...i, q: i.q + 1 } : i) : [...l, { p, q: 1 }]);
  const setQty = (id, d) => setItems((l) => l.map((i) => i.p.id === id ? { ...i, q: i.q + d } : i).filter((i) => i.q > 0));
  const remove = (id) => setItems((l) => l.filter((i) => i.p.id !== id));
  const toggleFav = (id) => setFavs((l) => l.includes(id) ? l.filter((x) => x !== id) : [...l, id]);
  const toggleFollowShop = (id) => setFollowedShops((list) => list.includes(id)
    ? list.filter((shopId) => shopId !== id)
    : [id, ...list]);
  const total = items.reduce((s, i) => s + i.p.price * i.q, 0);
  const count = items.reduce((s, i) => s + i.q, 0);
  const login = (phone, pass) => { const u = users.find((x) => x.phone === phone && x.pass === pass); if (u) setUser(u); return u; };
  const register = (u) => { if (users.some((x) => x.phone === u.phone)) return null; setUsers((l) => [...l, u]); setUser(u); return u; };
  const resetPass = (phone, pass) => { if (!users.some((x) => x.phone === phone)) return false; setUsers((l) => l.map((x) => x.phone === phone ? { ...x, pass } : x)); return true; };
  const loginGoogle = ({ name, email }) => {
    const u = users.find((x) => x.email === email) || { name, email, phone: '', pass: '', role: 'Client', provider: 'google' };
    setUsers((l) => l.some((x) => x.email === email) ? l : [...l, u]); setUser(u); return u;
  };
  const logout = () => setUser(null);
  const placeOrder = (info) => {
    const o = {
      id: `TK${1000 + orders.length + 1}`,
      date: new Date().toLocaleDateString('fr-FR'),
      createdAt: new Date().toISOString(),
      items,
      total: total - (info.discount || 0) + info.fee,
      status: 'Confirmée',
      paymentStatus: 'unverified',
      sellerFundsStatus: 'unverified',
      ...info,
    };
    setOrders((l) => [o, ...l]); setItems([]); return o;
  };
  const updateOrder = (id, patch) => setOrders((l) => l.map((o) => o.id === id ? { ...o, ...patch } : o));
  const value = { items, favs, followedShops, orders, user, add, setQty, remove, toggleFav, toggleFollowShop, total, count, login, loginGoogle, register, resetPass, logout, updateProfile, settings, updateSettings, placeOrder, updateOrder, sv, hasVerifiedKyc, notifs, notify, saveShop, updateShop, addWithdrawal, addProduct, updateProduct, deleteProduct, subscribeCert, cancelCert, promote, stopAd, addCode, updateCode, removeCode };
  return (
    <Ctx.Provider value={value}>
      <View style={{ flex: 1 }}>
        {children}
        {toast && (
          <View pointerEvents="none" style={{ position: 'absolute', top: 44, left: 16, right: 16, backgroundColor: '#000', borderRadius: 16, padding: 14, flexDirection: 'row', gap: 12, alignItems: 'center', borderWidth: 1, borderColor: '#21FF79' }}>
            <Ionicons name={toast.icon} size={24} color="#21FF79" />
            <View style={{ flex: 1 }}><Text style={{ color: '#fff', fontWeight: '800' }}>{toast.t}</Text><Text style={{ color: '#9CA3AF' }} numberOfLines={2}>{toast.m}</Text></View>
          </View>
        )}
      </View>
    </Ctx.Provider>
  );
}
