import React, { useState } from 'react';
import {
  BadgeCheck,
  BarChart3,
  ChevronRight,
  Circle,
  CircleCheck,
  FileText,
  Megaphone,
  Menu,
  Package,
  Receipt,
  Settings,
  Star,
  Store,
  Tag,
  type LucideIcon,
  UserRound,
  Wallet,
  X,
} from 'lucide-react';
import './_group.css';

const drawerLinks = [
  ['Tableau de bord', Store],
  ['Commandes & transactions', Receipt],
  ['Solde vendeur', Wallet],
  ['Ma boutique', Store],
  ['Mes produits', Package],
  ['Rapports mensuels', FileText],
  ['Codes de réduction', Tag],
  ['TEKO Ads', Megaphone],
  ['Avis clients', Star],
  ['Vérification d’identité', BadgeCheck],
  ['Paramètres', Settings],
  ['Mon profil', UserRound],
] as const;

const quickActions = [
  ['Commandes', Receipt],
  ['Solde', Wallet],
  ['Rapport', FileText],
  ['Boutique', Store],
  ['Produits', Package],
  ['Tous les outils', Menu],
] as const;

const shortcuts = [
  ['Boutique', Store],
  ['Produits', Package],
  ['Codes promo', Tag],
  ['Paramètres', Settings],
  ['TEKO Ads', Megaphone],
  ['Certification', BadgeCheck],
  ['Avis', Star],
  ['Mon profil', UserRound],
] as const;

function SmallPill({ children, tone = 'muted' }: { children: React.ReactNode; tone?: 'muted' | 'green' }) {
  return <span className={`current-pill ${tone}`}>{children}</span>;
}

function DashboardTile({ label, Icon }: { label: string; Icon: LucideIcon }) {
  return (
    <button className="current-tile" type="button">
      <span className="current-tile-icon"><Icon size={21} /></span>
      <span>{label}</span>
    </button>
  );
}

export function Current() {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const stats = [
    ['Produits', '6', Package],
    ['Commandes', '12', Receipt],
    ['Volume commandes', '248 500 F', BarChart3],
    ['Pubs actives', '2', Megaphone],
  ] as const;
  const steps = [
    'Consulter la vérification d’identité',
    'Préparer ma boutique',
    'Préparer un produit',
    'Créer un code de réduction',
  ];

  return (
    <main className="current-root">
      <header className="current-header">
        <button className="current-menu-button" onClick={() => setDrawerOpen(true)} aria-label="Ouvrir le menu vendeur">
          <Menu size={22} />
        </button>
        <span className="current-brand-mark"><Store size={19} /></span>
        <div className="current-header-copy">
          <span>ESPACE VENDEUR</span>
          <strong>Gérez votre boutique</strong>
        </div>
        <i className="current-dot" />
      </header>

      <div className="current-scroll">
        <section className="current-hero">
          <span className="current-shop-mark"><Store size={28} /></span>
          <div className="current-hero-copy">
            <h1>Savonnerie Afi</h1>
            <div className="current-pills">
              <SmallPill>Identité non vérifiée</SmallPill>
              <SmallPill>Brouillon local</SmallPill>
            </div>
          </div>
        </section>

        <div className="current-notice">
          <strong>Le KYC n’est pas requis pour créer une boutique de test</strong>
          <span>La vérification d’identité reste disponible séparément. Les boutiques créées ici restent des brouillons locaux, privés et non synchronisés.</span>
        </div>

        <div className="current-notice warning">
          <strong>Les paiements ne sont pas encore connectés</strong>
          <span>Le volume affiché correspond aux commandes enregistrées, pas à des revenus encaissés. Les soldes et retraits restent indisponibles.</span>
        </div>

        <section className="current-checklist">
          <div className="current-section-heading"><strong>Démarrage de votre boutique</strong><b>2/4</b></div>
          <div className="current-progress"><i /></div>
          {steps.map((step, index) => (
            <button type="button" className="current-step" key={step}>
              {index < 2 ? <CircleCheck size={20} /> : <Circle size={20} />}
              <span>{step}</span><ChevronRight size={17} />
            </button>
          ))}
        </section>

        <section className="current-stats">
          {stats.map(([label, value, Icon]) => (
            <div className="current-stat" key={label}>
              <Icon size={18} />
              <strong>{value}</strong>
              <span>{label}</span>
            </div>
          ))}
        </section>

        <div className="current-section-heading">
          <strong>Actions rapides</strong>
          <button type="button">Rapport mensuel</button>
        </div>
        <section className="current-grid">
          {quickActions.map(([label, Icon]) => <DashboardTile key={label} label={label} Icon={Icon} />)}
        </section>

        <strong className="current-shortcut-title">Raccourcis boutique</strong>
        <section className="current-grid">
          {shortcuts.map(([label, Icon]) => <DashboardTile key={label} label={label} Icon={Icon} />)}
        </section>

        <div className="current-section-heading current-orders-heading">
          <strong>Commandes récentes</strong>
          <button type="button">Tout voir</button>
        </div>
        <p className="current-empty">Aucune commande contenant vos produits pour le moment. Les produits en brouillon ne sont pas encore visibles par les clients.</p>
      </div>

      {drawerOpen && (
        <div className="current-overlay" onClick={() => setDrawerOpen(false)}>
          <aside className="current-drawer" onClick={(event) => event.stopPropagation()}>
            <div className="current-drawer-head">
              <span className="current-brand-mark"><Store size={20} /></span>
              <div><small>TEKO • VENDEUR</small><strong>Espace vendeur</strong></div>
              <button type="button" onClick={() => setDrawerOpen(false)} aria-label="Fermer le menu"><X size={20} /></button>
            </div>
            <span className="current-drawer-label">GÉRER MA BOUTIQUE</span>
            {drawerLinks.map(([label, Icon]) => (
              <button key={label as string} type="button" className="current-drawer-link">
                <Icon size={18} /><span>{label as string}</span><ChevronRight size={16} />
              </button>
            ))}
          </aside>
        </div>
      )}

      <style>{`
        .current-root { min-height: 100vh; background:var(--teko-canvas); color:var(--teko-forest); }
        .current-header { position:sticky; top:0; z-index:5; height:66px; display:flex; align-items:center; gap:10px; padding:10px 14px; background:var(--teko-forest); color:white; }
        .current-menu-button { width:42px;height:42px;border:1px solid #496257;border-radius:14px;background:#29483B;color:white;display:grid;place-items:center; }
        .current-brand-mark { width:40px;height:40px;flex:none;border-radius:13px;background:var(--teko-green);color:var(--teko-forest);display:grid;place-items:center; }
        .current-header-copy { flex:1;min-width:0;display:grid;gap:2px; }
        .current-header-copy span { color:#D8E6DC;font-size:9px;font-weight:900;letter-spacing:1px; }
        .current-header-copy strong { color:white;font-size:14px; }
        .current-dot { width:9px;height:9px;border-radius:50%;background:var(--teko-green); }
        .current-scroll { display:grid;gap:13px;padding:16px;padding-bottom:30px; }
        .current-hero { display:flex;align-items:center;gap:14px;padding:17px;border-radius:21px;background:var(--teko-forest);color:white; }
        .current-shop-mark { width:62px;height:62px;flex:none;display:grid;place-items:center;border-radius:50%;background:var(--teko-green);color:var(--teko-forest); }
        .current-hero-copy { min-width:0; }
        .current-hero h1 { margin:0;color:white;font-size:19px;line-height:1.2; }
        .current-pills { display:flex;gap:6px;flex-wrap:wrap;margin-top:8px; }
        .current-pill { display:inline-flex;padding:4px 8px;border-radius:10px;background:#8A6418;color:white;font-size:10px;font-weight:800; }
        .current-pill.muted { background:#4B5F54; }
        .current-pill.green { background:var(--teko-green);color:var(--teko-forest); }
        .current-notice { display:flex;gap:8px;flex-direction:column;padding:12px;border:1px solid #D9E7D4;border-radius:14px;background:#EFF6E8;color:var(--teko-forest);font-size:12px;line-height:1.45; }
        .current-notice strong { font-size:12px; }
        .current-notice.warning { border-color:#F1D99E;background:#FFF8E8;color:#80510B; }
        .current-checklist { display:grid;gap:7px;padding:14px;border:1px solid #EEF0F3;border-radius:18px;background:white; }
        .current-section-heading { display:flex;align-items:center;justify-content:space-between;gap:8px;min-height:28px; }
        .current-section-heading strong,.current-shortcut-title { color:var(--teko-forest);font-size:16px;font-weight:800; }
        .current-section-heading b { font-size:12px; }
        .current-section-heading button { border:0;background:transparent;color:var(--teko-forest);font-size:11px;font-weight:800; }
        .current-progress { height:7px;border-radius:5px;background:var(--teko-surface);overflow:hidden; }
        .current-progress i { display:block;width:50%;height:100%;border-radius:5px;background:var(--teko-green); }
        .current-step { min-height:39px;display:flex;align-items:center;gap:10px;border:0;background:transparent;color:var(--teko-forest);text-align:left;font:inherit;font-size:12px; }
        .current-step svg:first-child { color:#0BBE55;flex:none; }
        .current-step span { flex:1; }
        .current-step span:not(:first-child) { min-width:0; }
        .current-step:nth-of-type(n+4) svg:first-child { color:var(--teko-muted); }
        .current-stats { display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:9px; }
        .current-stat { min-width:0;display:grid;gap:4px;padding:13px;border-radius:16px;background:var(--teko-forest);color:var(--teko-green); }
        .current-stat strong { color:white;font-size:17px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis; }
        .current-stat span { color:#DCE8E1;font-size:11px; }
        .current-grid { display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px; }
        .current-tile { min-width:0;display:grid;justify-items:center;gap:8px;padding:12px 5px;border:1px solid #EEF0F3;border-radius:16px;background:white;color:var(--teko-forest);font-size:10px;font-weight:700;text-align:center; }
        .current-tile-icon { width:46px;height:46px;border-radius:50%;display:grid;place-items:center;background:var(--teko-soft-green); }
        .current-shortcut-title { margin-top:1px; }
        .current-orders-heading { margin-top:2px; }
        .current-empty { margin:0;color:var(--teko-muted);font-size:12px;line-height:18px; }
        .current-overlay { position:fixed;inset:0;z-index:10;display:flex;background:rgba(0,0,0,.48); }
        .current-drawer { width:min(320px,82vw);height:100%;overflow:auto;padding:44px 17px 20px;background:var(--teko-canvas);border-radius:0 23px 23px 0; }
        .current-drawer-head { display:flex;align-items:center;gap:10px;padding:12px;margin-bottom:20px;border-radius:17px;background:var(--teko-forest);color:white; }
        .current-drawer-head div { flex:1;display:grid;gap:3px; }
        .current-drawer-head small,.current-drawer-label { font-size:9px;font-weight:900;letter-spacing:.8px; }
        .current-drawer-head strong { font-size:14px; }
        .current-drawer-head button { border:0;background:transparent;color:white; }
        .current-drawer-label { display:block;margin:0 4px 7px;color:var(--teko-muted); }
        .current-drawer-link { display:flex;align-items:center;gap:11px;width:100%;min-height:47px;padding:8px 10px;border:0;border-bottom:1px solid var(--teko-line);background:transparent;color:var(--teko-forest);text-align:left;font-size:12px;font-weight:700; }
        .current-drawer-link span { flex:1; }
      `}</style>
    </main>
  );
}
