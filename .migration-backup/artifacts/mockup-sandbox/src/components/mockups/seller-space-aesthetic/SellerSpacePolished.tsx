import React, { useState } from 'react';
import {
  ArrowDownRight,
  ArrowRight,
  BarChart3,
  ChevronRight,
  LayoutDashboard,
  Menu,
  Package,
  Receipt,
  Settings,
  ShieldCheck,
  Store,
  Tag,
  UserRound,
  X,
  Megaphone,
  Star,
  FileText,
  Wallet,
  Grid2X2,
} from 'lucide-react';
import './_group.css';

const destinations = [
  { label: 'Tableau de bord', group: 'Vue générale', icon: LayoutDashboard },
  { label: 'Commandes & transactions', group: 'Ventes', icon: Receipt },
  { label: 'Solde vendeur', group: 'Ventes', icon: Wallet },
  { label: 'Ma boutique', group: 'Boutique', icon: Store },
  { label: 'Mes produits', group: 'Boutique', icon: Package },
  { label: 'Rapports mensuels', group: 'Boutique', icon: FileText },
  { label: 'Codes de réduction', group: 'Boutique', icon: Tag },
  { label: 'TEKO Ads', group: 'Boutique', icon: Megaphone },
  { label: 'Avis clients', group: 'Boutique', icon: Star },
  { label: 'Vérification d’identité', group: 'Compte', icon: ShieldCheck },
  { label: 'Paramètres', group: 'Compte', icon: Settings },
  { label: 'Mon profil', group: 'Compte', icon: UserRound },
  { label: 'Tous les outils', group: 'Compte', icon: Grid2X2 },
];

const stats = [
  { label: 'Produits', value: '0', icon: Package, foot: 'dans votre catalogue' },
  { label: 'Commandes', value: '0', icon: Receipt, foot: 'à suivre' },
  { label: 'Montant des commandes', value: '0 FCFA', icon: BarChart3, foot: 'commandes enregistrées' },
  { label: 'Pubs actives', value: '0', icon: Megaphone, foot: 'sur TEKO Ads' },
];

export function SellerSpacePolished() {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [activeDestination, setActiveDestination] = useState('Tableau de bord');
  const [kycExpanded, setKycExpanded] = useState(false);

  const selectDestination = (label: string) => {
    setActiveDestination(label);
    setDrawerOpen(false);
  };

  return (
    <main className="teko-polished">
      <header className="sp-topbar">
        <div className="sp-topbar-inner">
          <button className="sp-menu-button" type="button" aria-label="Ouvrir le menu vendeur" onClick={() => setDrawerOpen(true)}>
            <Menu size={21} />
          </button>
          <div className="sp-brand-mark"><Store size={19} strokeWidth={2.3} /></div>
          <div className="sp-top-copy">
            <span className="sp-overline">TEKO <i /> ESPACE VENDEUR</span>
            <strong>Tableau de bord</strong>
          </div>
        </div>
      </header>

      <div className="sp-shell">
        <aside className="sp-rail">
          <div className="sp-rail-label">VOTRE ESPACE</div>
          <button className="sp-rail-current" onClick={() => selectDestination('Tableau de bord')} type="button">
            <LayoutDashboard size={17} /> Tableau de bord
          </button>
          <button className="sp-rail-item" onClick={() => setDrawerOpen(true)} type="button"><Receipt size={17} /> Commandes <ChevronRight size={15} /></button>
          <button className="sp-rail-item" onClick={() => setDrawerOpen(true)} type="button"><Store size={17} /> Boutique <ChevronRight size={15} /></button>
          <div className="sp-rail-bottom">
            <span className="sp-rail-brand">TEKO <b>· ESPACE VENDEUR</b></span>
          </div>
        </aside>

        <div className="sp-main">
          <div className="sp-welcome">
            <div>
              <div className="sp-kicker">VUE D’ENSEMBLE · VENDEUR</div>
              <h1>Votre activité,<br className="sp-mobile-break" /> en un coup d’œil<span>.</span></h1>
              <p>Retrouvez ici les informations essentielles de votre boutique.</p>
            </div>
            <div className="sp-welcome-stamp" aria-hidden="true">
              <div className="sp-stamp-icon"><Store size={28} /></div>
              <div className="sp-stamp-orbit" />
            </div>
          </div>

          <section className="sp-identity">
            <div className="sp-shop-symbol"><Store size={25} /></div>
            <div className="sp-identity-copy">
              <span className="sp-section-overline">MA BOUTIQUE</span>
              <h2>Votre espace vendeur</h2>
              <button className="sp-kyc-status" type="button" onClick={() => setKycExpanded(!kycExpanded)} aria-expanded={kycExpanded}>
                <span className="sp-status-dot" /> Identité non vérifiée <ChevronRight size={14} className={kycExpanded ? 'sp-rotate' : ''} />
              </button>
              {kycExpanded && <p className="sp-kyc-detail">La vérification d’identité est facultative pour commencer. Vous pouvez la consulter dans le menu vendeur.</p>}
            </div>
          </section>

          <button className="sp-create-shop" type="button" onClick={() => { setActiveDestination('Ma boutique'); setDrawerOpen(true); }}>
              <span className="sp-create-icon"><Store size={19} /></span>
              <span><b>Créer ma boutique</b><small>Présentez vos produits sur TEKO</small></span>
              <span className="sp-create-arrow"><ArrowRight size={18} /></span>
          </button>

          <section className="sp-activity">
            <div className="sp-section-heading">
              <div><span className="sp-section-overline">VOTRE ACTIVITÉ</span><h2>Les chiffres clés</h2></div>
              <span className="sp-period"><span /> À ce jour</span>
            </div>
            <div className="sp-stats-grid">
              {stats.map(({ label, value, icon: Icon, foot }, i) => (
                <article className={`sp-stat sp-stat-${i + 1}`} key={label}>
                  <div className="sp-stat-top"><span className="sp-stat-label">{label}</span><span className="sp-stat-icon"><Icon size={18} /></span></div>
                  <strong>{value}</strong>
                  <span className="sp-stat-foot">{foot}</span>
                </article>
              ))}
            </div>
            <p className="sp-metric-note"><span className="sp-note-mark"><ArrowDownRight size={14} /></span> Le montant correspond aux commandes enregistrées, et non aux paiements reçus.</p>
          </section>

          <section className="sp-orders">
            <div className="sp-section-heading sp-orders-heading">
              <div><span className="sp-section-overline">SUIVI DES VENTES</span><h2>Commandes récentes</h2></div>
              <button className="sp-view-all" type="button" onClick={() => selectDestination('Commandes & transactions')}>Tout voir <ArrowRight size={16} /></button>
            </div>
            <div className="sp-empty">
              <div className="sp-empty-art"><Receipt size={23} /><i /></div>
              <div className="sp-empty-copy"><strong>Pas encore de commande</strong><p>Les commandes associées à vos produits apparaîtront ici.</p></div>
            </div>
          </section>
        </div>
      </div>

      {drawerOpen && (
        <div className="sp-overlay" onMouseDown={() => setDrawerOpen(false)}>
          <aside className="sp-drawer" onMouseDown={(event) => event.stopPropagation()} aria-label="Menu vendeur">
            <div className="sp-drawer-head">
              <div className="sp-drawer-mark"><Store size={22} /></div>
              <div><span>TEKO · VENDEUR</span><strong>Espace vendeur</strong></div>
              <button type="button" onClick={() => setDrawerOpen(false)} aria-label="Fermer le menu"><X size={19} /></button>
            </div>
            <span className="sp-drawer-title">GÉRER MA BOUTIQUE</span>
            <nav className="sp-drawer-nav">
              {destinations.map(({ label, icon: Icon }, index) => (
                <button type="button" key={label} className={`sp-drawer-link ${activeDestination === label ? 'is-active' : ''}`} onClick={() => selectDestination(label)}>
                  <Icon size={18} /><span>{label}</span><ChevronRight size={15} />
                  {index === 0 && <i className="sp-active-marker" />}
                </button>
              ))}
            </nav>
          </aside>
        </div>
      )}

      <style>{`
        .teko-polished{--sp-forest:#19352b;--sp-ink:#233d33;--sp-muted:#728078;--sp-mint:#b9f36a;--sp-canvas:#f3f5ef;--sp-card:#fffefa;--sp-line:#dce2d7;--sp-gold:#f2bd53;min-height:100dvh;background:var(--sp-canvas);color:var(--sp-forest);font-family:"DM Sans",ui-sans-serif,system-ui,sans-serif}
        .teko-polished *{box-sizing:border-box}
        .teko-polished button{font:inherit;cursor:pointer}
        .sp-topbar{height:74px;background:var(--sp-forest);color:#f6f7ed}
        .sp-topbar-inner{height:100%;max-width:1180px;padding:0 26px;margin:auto;display:flex;align-items:center;gap:13px}
        .sp-menu-button{width:40px;height:40px;border:1px solid #496257;border-radius:12px;background:#28483a;color:white;display:grid;place-items:center;transition:background .18s,transform .18s}
        .sp-menu-button:hover{background:#365a49;transform:translateY(-1px)}
        .sp-brand-mark{width:37px;height:37px;background:var(--sp-mint);color:var(--sp-forest);border-radius:11px;display:grid;place-items:center}
        .sp-top-copy{display:grid;gap:3px}.sp-overline{font-size:9px;letter-spacing:1.35px;font-weight:800;color:#c3d2c6}.sp-overline i{display:inline-block;width:3px;height:3px;margin:0 5px 2px;background:var(--sp-mint);border-radius:50%}
        .sp-top-copy strong{font-size:14px;letter-spacing:-.2px;color:white}
        .sp-period>span{width:7px;height:7px;background:var(--sp-mint);border-radius:50%;display:inline-block;box-shadow:0 0 0 3px #b9f36a24}
        .sp-shell{max-width:1180px;min-height:calc(100dvh - 74px);margin:auto;display:grid;grid-template-columns:212px minmax(0,1fr)}
        .sp-rail{padding:37px 14px 24px 25px;border-right:1px solid #e0e5dc;display:flex;flex-direction:column;min-height:calc(100dvh - 74px)}
        .sp-rail-label,.sp-drawer-title{font-size:9px;font-weight:900;letter-spacing:1.45px;color:#8c9890;padding:0 10px;margin-bottom:13px}
        .sp-rail-current,.sp-rail-item{border:0;min-height:42px;display:flex;align-items:center;gap:10px;padding:0 11px;border-radius:10px;text-align:left;color:#607168;background:transparent;font-size:11px;font-weight:700;margin-bottom:4px}
        .sp-rail-current{background:#e2edda;color:var(--sp-forest)}.sp-rail-item>svg:last-child{margin-left:auto;color:#9aa69d}.sp-rail-item:hover{background:#e9eee5}
        .sp-rail-bottom{margin-top:auto;display:grid;gap:25px}
        .sp-rail-brand{padding:12px 10px;border-top:1px solid var(--sp-line);font-size:8px;font-weight:800;letter-spacing:1px;color:#9aa49b}.sp-rail-brand b{color:#65776b}
        .sp-main{padding:42px 46px 22px;max-width:100%;min-width:0}
        .sp-welcome{min-height:148px;display:flex;align-items:flex-start;justify-content:space-between;position:relative;padding-bottom:27px;border-bottom:1px solid var(--sp-line)}
        .sp-kicker,.sp-section-overline{font-size:9px;font-weight:900;letter-spacing:1.5px;color:#849188}
        .sp-welcome h1{font-family:"DM Sans",sans-serif;font-size:clamp(28px,4vw,41px);letter-spacing:-1.8px;line-height:1.07;margin:12px 0 9px;font-weight:800;color:var(--sp-forest)}
        .sp-welcome h1 span{color:#8dbd4d}.sp-mobile-break{display:none}.sp-welcome p{font-size:12px;color:#77847c;margin:0}
        .sp-welcome-stamp{position:relative;overflow:hidden;width:120px;height:104px;margin:2px 7px 0 20px;border:1px solid #d8e3cd;border-radius:22px;background:#e8f0df;display:grid;place-items:center;color:var(--sp-forest)}
        .sp-stamp-icon{position:relative;z-index:1;width:54px;height:54px;border-radius:17px;background:var(--sp-mint);display:grid;place-items:center;color:var(--sp-forest);box-shadow:0 7px 20px #19352b18}
        .sp-stamp-orbit{position:absolute;width:86px;height:86px;border:1px solid #b6cf9b;border-radius:50%;right:-21px;bottom:-25px}.sp-stamp-orbit:before,.sp-stamp-orbit:after{content:"";position:absolute;border:1px solid #b6cf9b;border-radius:50%;inset:10px}.sp-stamp-orbit:after{inset:21px}
        .sp-identity{display:flex;align-items:center;gap:14px;margin-top:22px;padding:15px 16px;background:var(--sp-card);border:1px solid var(--sp-line);border-radius:14px}
        .sp-shop-symbol{width:49px;height:49px;display:grid;place-items:center;background:#e4f0d9;border-radius:14px;color:var(--sp-forest);flex:none}
        .sp-identity-copy{min-width:0;display:grid;gap:4px}.sp-identity-copy h2{font-size:16px;margin:0;letter-spacing:-.35px;font-weight:800}
        .sp-kyc-status{padding:0;border:0;background:transparent;color:#94712c;font-size:10px;font-weight:700;display:flex;align-items:center;gap:6px;width:max-content}
        .sp-status-dot{width:7px;height:7px;border-radius:50%;background:#e0ad46}.sp-rotate{transform:rotate(90deg)}.sp-kyc-detail{font-size:11px;color:#748078;line-height:1.5;margin:3px 0 2px;max-width:440px}
        .sp-shop-tag{margin-left:auto;display:flex;align-items:center;gap:5px;color:#367045;background:#e8f4e6;padding:7px 10px;border-radius:20px;font-size:10px;font-weight:800}
        .sp-create-shop{width:100%;margin-top:11px;display:flex;align-items:center;gap:13px;padding:12px 15px;border-radius:13px;border:1px solid #bfd78f;background:#e7f2da;color:var(--sp-forest);text-align:left;transition:background .18s,transform .18s}
        .sp-create-shop:hover{background:#dcecc8;transform:translateY(-1px)}
        .sp-create-icon{width:36px;height:36px;display:grid;place-items:center;background:var(--sp-mint);border-radius:11px}
        .sp-create-shop>span:nth-child(2){display:grid;gap:3px;flex:1}.sp-create-shop b{font-size:12px}.sp-create-shop small{font-size:10px;color:#64766a}.sp-create-arrow{width:30px;height:30px;border:1px solid #c7d7b8;border-radius:9px;display:grid;place-items:center}
        .sp-activity{margin-top:29px}.sp-section-heading{display:flex;align-items:flex-end;justify-content:space-between;gap:12px;margin-bottom:13px}
        .sp-section-heading h2{font-size:20px;letter-spacing:-.55px;margin:5px 0 0;font-weight:800}
        .sp-period{font-size:10px;color:#7b897f;display:flex;align-items:center;gap:8px;padding-bottom:3px}.sp-period>span{width:6px;height:6px}
        .sp-stats-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px}
        .sp-stat{min-width:0;min-height:117px;background:var(--sp-card);border:1px solid var(--sp-line);border-radius:13px;padding:14px 13px 12px;display:flex;flex-direction:column;align-items:flex-start;transition:transform .2s,border-color .2s}
        .sp-stat:hover{transform:translateY(-2px);border-color:#b9cbad}
        .sp-stat-top{width:100%;display:flex;align-items:center;justify-content:space-between;gap:5px}
        .sp-stat-label{font-size:10px;line-height:1.3;color:#7e8981;font-weight:600}
        .sp-stat-icon{width:29px;height:29px;border-radius:9px;display:grid;place-items:center;background:#eaf1e2;color:#456344;flex:none}
        .sp-stat-2 .sp-stat-icon{background:#f7eed9;color:#8b6b28}.sp-stat-3 .sp-stat-icon{background:#e6eff0;color:#527679}.sp-stat-4 .sp-stat-icon{background:#f4e7df;color:#98634a}
        .sp-stat>strong{font-size:23px;line-height:1.1;letter-spacing:-.7px;margin-top:auto;padding-top:9px;font-weight:800;white-space:nowrap}
        .sp-stat-3>strong{font-size:20px}.sp-stat-foot{font-size:9px;color:#9aa39b;margin-top:4px}
        .sp-metric-note{display:flex;align-items:center;gap:7px;font-size:10px;line-height:1.4;color:#7c8880;margin:10px 0 0}
        .sp-note-mark{width:19px;height:19px;border-radius:6px;background:#e6ece1;display:grid;place-items:center;color:#667b5b;flex:none}
        .sp-orders{margin-top:30px}.sp-orders-heading{margin-bottom:13px}.sp-view-all{border:0;background:transparent;color:#385343;font-size:11px;font-weight:800;display:flex;align-items:center;gap:7px;padding:5px 0 2px;transition:gap .18s}.sp-view-all:hover{gap:11px}
        .sp-empty{min-height:130px;border:1px solid var(--sp-line);border-radius:14px;background:var(--sp-card);display:flex;align-items:center;gap:16px;padding:20px;position:relative;overflow:hidden}
        .sp-empty:after{content:"";position:absolute;right:68px;top:-53px;width:167px;height:167px;border:1px solid #eff0e9;border-radius:50%;pointer-events:none}
        .sp-empty-art{width:52px;height:52px;position:relative;display:grid;place-items:center;background:#e9f0e2;color:#536c4b;border-radius:16px;flex:none}.sp-empty-art i{position:absolute;width:8px;height:8px;background:var(--sp-mint);border:2px solid white;border-radius:50%;top:7px;right:7px}
        .sp-empty-copy{display:grid;gap:4px;z-index:1}.sp-empty-copy strong{font-size:14px;letter-spacing:-.2px}.sp-empty-copy p{font-size:10px;color:#7b8880;margin:0;line-height:1.5;max-width:390px}
        .sp-overlay{position:fixed;inset:0;z-index:20;background:#10231bb5;display:flex;animation:sp-fade .18s ease-out}
        .sp-drawer{width:min(342px,88vw);height:100%;background:#f5f6f0;border-radius:0 19px 19px 0;padding:24px 16px 16px;display:flex;flex-direction:column;box-shadow:12px 0 40px #12231e29;animation:sp-in .22s cubic-bezier(.2,.75,.25,1)}
        .sp-drawer-head{display:flex;align-items:center;gap:11px;padding:13px;background:var(--sp-forest);color:#fff;border-radius:13px;margin-bottom:27px}
        .sp-drawer-mark{width:39px;height:39px;border-radius:11px;background:var(--sp-mint);color:var(--sp-forest);display:grid;place-items:center}
        .sp-drawer-head>div:nth-child(2){flex:1;display:grid;gap:3px}.sp-drawer-head span{font-size:8px;letter-spacing:1.1px;color:#c5d5c8;font-weight:800}.sp-drawer-head strong{font-size:13px}
        .sp-drawer-head button{border:0;background:transparent;color:#fff;width:30px;height:30px;display:grid;place-items:center;border-radius:8px}
        .sp-drawer-title{margin:0 4px 10px}.sp-drawer-nav{overflow:auto;flex:1}
        .sp-drawer-link{position:relative;min-height:43px;width:100%;border:0;border-bottom:1px solid #e1e5dd;background:transparent;display:flex;align-items:center;gap:11px;text-align:left;padding:0 10px;color:#526459;font-size:11px;font-weight:650}
        .sp-drawer-link>span{flex:1}.sp-drawer-link>svg:last-of-type{color:#9ba69d}.sp-drawer-link:hover,.sp-drawer-link.is-active{background:#e5eedc;color:#254530;border-radius:9px;border-bottom-color:transparent}
        .sp-active-marker{position:absolute;width:3px;height:21px;background:#86b64c;left:0;border-radius:3px}
        @keyframes sp-fade{from{opacity:0}to{opacity:1}}@keyframes sp-in{from{transform:translateX(-20px);opacity:.8}to{transform:translateX(0);opacity:1}}
        @media(max-width:850px){.sp-shell{grid-template-columns:1fr}.sp-rail{display:none}.sp-main{padding:35px 28px 22px}}
        @media(max-width:560px){.sp-topbar{height:66px}.sp-topbar-inner{padding:0 16px;gap:10px}.sp-shell{min-height:calc(100dvh - 66px)}.sp-main{padding:28px 18px 19px}.sp-welcome{min-height:130px;padding-bottom:20px}.sp-welcome h1{font-size:32px;letter-spacing:-1.4px;margin-top:10px}.sp-mobile-break{display:block}.sp-welcome p{font-size:11px;max-width:250px;line-height:1.5}.sp-welcome-stamp{width:86px;height:86px;margin:0 0 0 8px;border-radius:19px}.sp-stamp-icon{width:46px;height:46px;border-radius:15px}.sp-stamp-orbit{width:63px;height:63px}.sp-identity{margin-top:17px;padding:12px;gap:11px}.sp-shop-symbol{width:43px;height:43px}.sp-identity-copy h2{font-size:14px}.sp-create-shop{padding:10px 11px;gap:10px}.sp-activity{margin-top:25px}.sp-section-heading h2{font-size:18px}.sp-stats-grid{grid-template-columns:repeat(2,minmax(0,1fr));gap:9px}.sp-stat{min-height:105px;padding:11px}.sp-stat>strong{font-size:22px}.sp-stat-3>strong{font-size:19px}.sp-stat-label{font-size:10px}.sp-orders{margin-top:25px}.sp-empty{padding:15px;gap:12px;min-height:117px}.sp-empty-art{width:43px;height:43px;border-radius:13px}.sp-empty-copy strong{font-size:12px}.sp-empty-copy p{font-size:9px;max-width:225px}.sp-period{font-size:9px}.sp-drawer{width:min(340px,88vw)}}
        @media(prefers-reduced-motion:reduce){.teko-polished *,.teko-polished *:before,.teko-polished *:after{animation-duration:.01ms!important;transition-duration:.01ms!important;scroll-behavior:auto!important}}
      `}</style>
    </main>
  );
}
