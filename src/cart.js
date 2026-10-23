import React, { createContext, useContext, useState } from 'react';
const Ctx = createContext(null);
export const useCart = () => useContext(Ctx);

// Tout est local (mémoire) : démonstration uniquement.
export function CartProvider({ children }) {
  const [items, setItems] = useState([]);
  const [favs, setFavs] = useState([]);
  const [orders, setOrders] = useState([]);
  const [user, setUser] = useState(null);
  const [users, setUsers] = useState([{ name: 'Compte démo', phone: '90000000', pass: 'demo123', role: 'Client' }]);
  const add = (p) => setItems((l) => l.find((i) => i.p.id === p.id) ? l.map((i) => i.p.id === p.id ? { ...i, q: i.q + 1 } : i) : [...l, { p, q: 1 }]);
  const setQty = (id, d) => setItems((l) => l.map((i) => i.p.id === id ? { ...i, q: i.q + d } : i).filter((i) => i.q > 0));
  const remove = (id) => setItems((l) => l.filter((i) => i.p.id !== id));
  const toggleFav = (id) => setFavs((l) => l.includes(id) ? l.filter((x) => x !== id) : [...l, id]);
  const total = items.reduce((s, i) => s + i.p.price * i.q, 0);
  const count = items.reduce((s, i) => s + i.q, 0);
  const login = (phone, pass) => { const u = users.find((x) => x.phone === phone && x.pass === pass); if (u) setUser(u); return u; };
  const register = (u) => { if (users.some((x) => x.phone === u.phone)) return null; setUsers((l) => [...l, u]); setUser(u); return u; };
  const resetPass = (phone, pass) => { if (!users.some((x) => x.phone === phone)) return false; setUsers((l) => l.map((x) => x.phone === phone ? { ...x, pass } : x)); return true; };
  const logout = () => setUser(null);
  const placeOrder = (info) => {
    const o = { id: `TK${1000 + orders.length + 1}`, date: new Date().toLocaleDateString('fr-FR'), items, total: total + info.fee, status: 'Confirmée (démo)', ...info };
    setOrders((l) => [o, ...l]); setItems([]); return o;
  };
  return <Ctx.Provider value={{ items, favs, orders, user, add, setQty, remove, toggleFav, total, count, login, register, resetPass, logout, placeOrder }}>{children}</Ctx.Provider>;
}
