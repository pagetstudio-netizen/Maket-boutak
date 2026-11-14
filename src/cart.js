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
  const [orders, setOrders] = useState([]);
  const [user, setUser] = useState(null);
  const [users, setUsers] = useState([{ name: 'Client TEKO', phone: '90000000', pass: 'demo123', role: 'Client' }]);
  const [settings, setSettings] = useState({ notifications: true, promotions: true });
  const [, bump] = useState(0);
  const [toast, setToast] = useState(null);
  const [notifs, setNotifs] = useState([
    { id: 'n1', icon: 'pricetag-outline', t: 'Promotions de la semaine', m: "Jusqu'à -30% sur la mode et les pagnes.", category: 'promotion' },
    { id: 'n2', icon: 'shield-checkmark-outline', t: 'Vendeurs certifiés', m: 'De nouveaux vendeurs ont rejoint TEKO.' }]);
  // Espace vendeur : tout est LOCAL et fictif (KYC, certification, publicités, paiements).
  const [sv, setSv] = useState({ shop: null, cert: null, ads: [], codes: [{ code: 'TEKO10', pct: 10, seller: null }] });
  // Aucun service de vérification sécurisé n'est connecté : l'état local ne peut jamais valider un KYC.
  const hasVerifiedKyc = false;
  const updSv = (p) => setSv((s) => ({ ...s, ...p }));
  // Notification DANS l'application (les vraies notifications push exigent un build de développement).
  const notify = (t, m, icon = 'notifications-outline', category = 'general') => {
    if (!settings.notifications || (category === 'promotion' && !settings.promotions)) return;
    setNotifs((l) => [{ id: String(Date.now() + Math.random()), icon, t, m }, ...l]); setToast({ t, m, icon }); setTimeout(() => setToast(null), 3500);
  };
  const updateSettings = (patch) => {
    setSettings((current) => ({ ...current, ...patch }));
    if (patch.promotions === false) setNotifs((list) => list.filter((notification) => notification.category !== 'promotion'));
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
    updSv({ shop });
    const s = { id: 'me', name: shop.name, city: shop.city, cert: !!sv.cert, rating: 5, desc: shop.desc, social: shop.social, logo: shop.logo };
    const i = sellers.findIndex((x) => x.id === 'me'); if (i >= 0) sellers[i] = s; else sellers.push(s);
    notify('Boutique enregistrée', shop.name, 'storefront-outline');
  };
  const addProduct = (p) => { products.push(p); bump((n) => n + 1); notify('Produit publié', p.name, 'cube-outline'); };
  const deleteProduct = (id) => { const i = products.findIndex((x) => x.id === id); if (i >= 0) products.splice(i, 1); bump((n) => n + 1); };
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
  const addCode = (c) => updSv({ codes: [...sv.codes, c] });
  const removeCode = (code) => updSv({ codes: sv.codes.filter((c) => c.code !== code) });
  const add = (p) => setItems((l) => l.find((i) => i.p.id === p.id) ? l.map((i) => i.p.id === p.id ? { ...i, q: i.q + 1 } : i) : [...l, { p, q: 1 }]);
  const setQty = (id, d) => setItems((l) => l.map((i) => i.p.id === id ? { ...i, q: i.q + d } : i).filter((i) => i.q > 0));
  const remove = (id) => setItems((l) => l.filter((i) => i.p.id !== id));
  const toggleFav = (id) => setFavs((l) => l.includes(id) ? l.filter((x) => x !== id) : [...l, id]);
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
    const o = { id: `TK${1000 + orders.length + 1}`, date: new Date().toLocaleDateString('fr-FR'), items, total: total - (info.discount || 0) + info.fee, status: 'Confirmée', ...info };
    setOrders((l) => [o, ...l]); setItems([]); return o;
  };
  const updateOrder = (id, patch) => setOrders((l) => l.map((o) => o.id === id ? { ...o, ...patch } : o));
  const value = { items, favs, orders, user, add, setQty, remove, toggleFav, total, count, login, loginGoogle, register, resetPass, logout, updateProfile, settings, updateSettings, placeOrder, updateOrder, sv, hasVerifiedKyc, notifs, notify, saveShop, addProduct, deleteProduct, subscribeCert, cancelCert, promote, stopAd, addCode, removeCode };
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
