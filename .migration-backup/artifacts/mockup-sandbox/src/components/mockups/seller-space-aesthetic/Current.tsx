import React, { useState } from 'react';
import {
  ArrowRight,
  BadgeCheck,
  BarChart3,
  ChevronRight,
  Menu,
  Package,
  Receipt,
  Store,
  X,
} from 'lucide-react';
import './_group.css';

const destinations = [
  ['Tableau de bord', Store],
  ['Commandes & transactions', Receipt],
  ['Solde vendeur', BarChart3],
  ['Ma boutique', Store],
  ['Mes produits', Package],
  ['Rapports mensuels', Receipt],
  ['Codes de réduction', Package],
  ['TEKO Ads', BarChart3],
  ['Avis clients', BadgeCheck],
  ['Vérification d’identité', BadgeCheck],
  ['Paramètres', BarChart3],
  ['Mon profil', Store],
  ['Tous les outils', Menu],
] as const;

const stats = [
  ['Produits', '0', Package],
  ['Commandes', '0', Receipt],
  ['Montant des commandes', '0 FCFA', BarChart3],
  ['Pubs actives', '0', BarChart3],
] as const;

export function Current() {
  const [drawerOpen, setDrawerOpen] = useState(false);
  return (
    <main className="seller-current">
      <header className="seller-current__header">
        <button type="button" className="seller-current__menu" onClick={() => setDrawerOpen(true)} aria-label="Ouvrir le menu vendeur">
          <Menu size={25} />
        </button>
        <span className="seller-current__header-avatar"><Store size={20} /></span>
        <div className="seller-current__header-copy"><small>TEKO · VENDEUR</small><strong>Espace vendeur</strong></div>
      </header>

      <div className="seller-current__content">
        <section className="seller-current__identity">
          <div className="seller-current__shop-mark"><Store size={26} /></div>
          <div className="seller-current__identity-copy">
            <strong>Espace vendeur</strong>
            <span className="seller-current__status"><BadgeCheck size={14} /> Identité non vérifiée</span>
          </div>
        </section>

        <button type="button" className="seller-current__create"><Store size={18} />Créer ma boutique</button>

        <section className="seller-current__section">
          <div className="seller-current__heading"><small>VOTRE ACTIVITÉ</small><strong>En un coup d’œil</strong></div>
          <div className="seller-current__stats">
            {stats.map(([label, value, Icon]) => (
              <article className="seller-current__stat" key={label}>
                <div className="seller-current__stat-top"><span>{label}</span><i><Icon size={17} /></i></div>
                <strong>{value}</strong>
              </article>
            ))}
          </div>
          <p className="seller-current__note">Le montant indiqué correspond aux commandes enregistrées.</p>
        </section>

        <section className="seller-current__orders">
          <div className="seller-current__orders-heading">
            <div className="seller-current__heading"><small>SUIVI</small><strong>Commandes récentes</strong></div>
            <button type="button" onClick={() => setDrawerOpen(true)}>Tout voir <ChevronRight size={16} /></button>
          </div>
          <div className="seller-current__empty">
            <i><Receipt size={21} /></i>
            <div><strong>Pas encore de commande</strong><span>Vos nouvelles commandes apparaîtront ici.</span></div>
          </div>
        </section>
      </div>

      {drawerOpen && (
        <div className="seller-current__overlay" onClick={() => setDrawerOpen(false)}>
          <aside className="seller-current__drawer" onClick={(event) => event.stopPropagation()}>
            <div className="seller-current__drawer-heading">
              <span><Store size={22} /></span>
              <div><small>TEKO · VENDEUR</small><strong>Espace vendeur</strong></div>
              <button type="button" onClick={() => setDrawerOpen(false)} aria-label="Fermer le menu"><X size={21} /></button>
            </div>
            <small className="seller-current__drawer-label">GÉRER MA BOUTIQUE</small>
            {destinations.map(([label, Icon]) => (
              <button type="button" className="seller-current__drawer-link" key={label}>
                <Icon size={19} /><span>{label}</span><ChevronRight size={16} />
              </button>
            ))}
          </aside>
        </div>
      )}

      <style>{`
        .seller-current { min-height:100vh;background:var(--teko-canvas);color:var(--teko-forest); }
        .seller-current button { font:inherit;cursor:pointer; }
        .seller-current__header { position:sticky;top:0;z-index:3;display:flex;align-items:center;gap:9px;min-height:64px;padding:10px 15px;background:var(--teko-forest);color:white; }
        .seller-current__menu { width:44px;height:44px;display:grid;place-items:center;border:1px solid #496257;border-radius:15px;background:#29483B;color:white; }
        .seller-current__header-avatar { width:38px;height:38px;display:grid;place-items:center;border-radius:13px;background:var(--teko-green);color:var(--teko-forest); }
        .seller-current__header-copy { display:grid;gap:2px;min-width:0;flex:1; }
        .seller-current__header-copy small { color:#D8E6DC;font-size:9px;font-weight:900;letter-spacing:.8px; }
        .seller-current__header-copy strong { color:white;font-size:14px;font-weight:800; }
        .seller-current__content { display:grid;gap:13px;padding:16px 16px 24px; }
        .seller-current__identity { display:flex;align-items:center;gap:12px;padding:14px;border:1px solid var(--teko-line);border-radius:19px;background:white; }
        .seller-current__shop-mark { width:52px;height:52px;display:grid;place-items:center;border-radius:17px;background:var(--teko-green); }
        .seller-current__identity-copy { display:grid;gap:5px;min-width:0; }
        .seller-current__identity-copy>strong { font-size:16px;font-weight:800; }
        .seller-current__status { display:flex;align-items:center;gap:4px;color:#8A6418;font-size:10px;font-weight:700; }
        .seller-current__create { min-height:52px;display:flex;align-items:center;justify-content:center;gap:8px;border:0;border-radius:16px;background:var(--teko-green);color:var(--teko-forest);font-size:14px;font-weight:800; }
        .seller-current__section { display:grid;gap:12px; }
        .seller-current__heading { display:grid;gap:3px; }
        .seller-current__heading small { color:var(--teko-muted);font-size:9px;font-weight:900;letter-spacing:1px; }
        .seller-current__heading strong { color:var(--teko-forest);font-size:17px;font-weight:800; }
        .seller-current__stats { display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px; }
        .seller-current__stat { min-width:0;display:grid;gap:6px;min-height:92px;padding:13px;border:1px solid var(--teko-line);border-radius:17px;background:white; }
        .seller-current__stat-top { display:flex;align-items:center;justify-content:space-between;gap:4px; }
        .seller-current__stat-top span { min-width:0;color:var(--teko-muted);font-size:11px;line-height:14px; }
        .seller-current__stat-top i { width:30px;height:30px;display:grid;place-items:center;flex:none;border-radius:10px;background:var(--teko-soft-green);font-style:normal; }
        .seller-current__stat>strong { color:var(--teko-forest);font-size:19px;font-weight:900; }
        .seller-current__note { margin:-7px 0 0;color:var(--teko-muted);font-size:10px;line-height:14px; }
        .seller-current__orders { display:grid;gap:11px; }
        .seller-current__orders-heading { display:flex;align-items:flex-end;justify-content:space-between;gap:8px; }
        .seller-current__orders-heading>button { display:flex;align-items:center;gap:2px;padding:4px 0 2px 7px;border:0;background:transparent;color:var(--teko-forest);font-size:12px;font-weight:800; }
        .seller-current__empty { min-height:75px;display:flex;align-items:center;gap:10px;padding:14px;border:1px solid var(--teko-line);border-radius:16px;background:white; }
        .seller-current__empty>i { width:43px;height:43px;display:grid;place-items:center;flex:none;border-radius:14px;background:var(--teko-soft-green);font-style:normal; }
        .seller-current__empty>div { display:grid;gap:3px; }
        .seller-current__empty strong { color:var(--teko-forest);font-size:13px;font-weight:800; }
        .seller-current__empty span { color:var(--teko-muted);font-size:11px;line-height:16px; }
        .seller-current__overlay { position:fixed;inset:0;z-index:10;display:flex;background:rgba(0,0,0,.48); }
        .seller-current__drawer { width:min(320px,82vw);height:100%;overflow:auto;padding:48px 18px 18px;background:var(--teko-canvas);border-radius:0 24px 24px 0; }
        .seller-current__drawer-heading { display:flex;align-items:center;gap:11px;padding:14px;margin-bottom:22px;border-radius:18px;background:var(--teko-forest);color:white; }
        .seller-current__drawer-heading>span { width:42px;height:42px;display:grid;place-items:center;border-radius:14px;background:var(--teko-green);color:var(--teko-forest); }
        .seller-current__drawer-heading>div { flex:1;display:grid;gap:3px; }
        .seller-current__drawer-heading small { color:#D8E6DC;font-size:9px;font-weight:900;letter-spacing:.9px; }
        .seller-current__drawer-heading strong { font-size:15px;font-weight:800; }
        .seller-current__drawer-heading button { width:32px;height:32px;display:grid;place-items:center;border:0;border-radius:10px;background:transparent;color:white; }
        .seller-current__drawer-label { display:block;margin:0 5px 8px;color:var(--teko-muted);font-size:10px;font-weight:900;letter-spacing:1px; }
        .seller-current__drawer-link { width:100%;min-height:49px;display:flex;align-items:center;gap:12px;padding:9px 11px;border:0;border-bottom:1px solid var(--teko-line);background:transparent;color:var(--teko-forest);text-align:left;font-size:13px;font-weight:700; }
        .seller-current__drawer-link span { flex:1; }
      `}</style>
    </main>
  );
}
