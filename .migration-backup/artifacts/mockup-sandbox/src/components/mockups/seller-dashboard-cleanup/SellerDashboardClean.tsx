import { useEffect, useState } from 'react';
import {
  BadgeCheck,
  BarChart3,
  ChevronRight,
  FileText,
  Megaphone,
  Menu,
  Package,
  Receipt,
  Settings,
  Star,
  Store,
  Tag,
  UserRound,
  Wallet,
  X,
} from 'lucide-react';
import './_group.css';

const sellerDestinations = [
  { label: 'Tableau de bord', Icon: Store },
  { label: 'Commandes & transactions', Icon: Receipt },
  { label: 'Solde vendeur', Icon: Wallet },
  { label: 'Ma boutique', Icon: Store },
  { label: 'Mes produits', Icon: Package },
  { label: 'Rapports mensuels', Icon: FileText },
  { label: 'Codes de réduction', Icon: Tag },
  { label: 'TEKO Ads', Icon: Megaphone },
  { label: 'Avis clients', Icon: Star },
  { label: 'Vérification d’identité', Icon: BadgeCheck },
  { label: 'Paramètres', Icon: Settings },
  { label: 'Mon profil', Icon: UserRound },
];

const stats = [
  { label: 'Produits', value: '6', Icon: Package },
  { label: 'Commandes', value: '12', Icon: Receipt },
  { label: 'Montant des commandes', value: '248 500 F', Icon: BarChart3, wide: true },
  { label: 'Publicités actives', value: '2', Icon: Megaphone },
];

export function SellerDashboardClean() {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [activeDestination, setActiveDestination] = useState('Tableau de bord');

  useEffect(() => {
    if (!drawerOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setDrawerOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [drawerOpen]);

  return (
    <main className="seller-clean">
      <header className="seller-clean__header">
        <button
          className="seller-clean__menu-button"
          type="button"
          onClick={() => setDrawerOpen(true)}
          aria-label="Ouvrir le menu vendeur"
          aria-expanded={drawerOpen}
        >
          <Menu size={21} strokeWidth={2} />
        </button>
        <div className="seller-clean__brand">
          <span className="seller-clean__brand-mark"><Store size={19} strokeWidth={2.1} /></span>
          <div className="seller-clean__brand-copy">
            <span>TEKO · VENDEUR</span>
            <strong>Bonjour, Afi</strong>
          </div>
        </div>
        <span className="seller-clean__header-status" aria-label="Compte actif" />
      </header>

      <div className="seller-clean__content">
        <section className="seller-clean__identity" aria-labelledby="shop-name">
          <div className="seller-clean__shop-icon"><Store size={25} strokeWidth={1.8} /></div>
          <div className="seller-clean__identity-copy">
            <span className="seller-clean__eyebrow">MA BOUTIQUE</span>
            <h1 id="shop-name">Savonnerie Afi</h1>
            <span className="seller-clean__kyc"><BadgeCheck size={14} /> Identité non vérifiée</span>
          </div>
          <button
            className="seller-clean__identity-more"
            type="button"
            aria-label="Ouvrir le menu vendeur"
            onClick={() => setDrawerOpen(true)}
          >
            <ChevronRight size={19} />
          </button>
        </section>

        <section className="seller-clean__overview" aria-labelledby="overview-title">
          <div className="seller-clean__section-title">
            <div>
              <span className="seller-clean__eyebrow">VOTRE ACTIVITÉ</span>
              <h2 id="overview-title">En un coup d’œil</h2>
            </div>
            <span className="seller-clean__period">Depuis le début</span>
          </div>
          <div className="seller-clean__stats">
            {stats.map(({ label, value, Icon, wide }) => (
              <article className={`seller-clean__stat${wide ? ' seller-clean__stat--wide' : ''}`} key={label}>
                <span className="seller-clean__stat-icon"><Icon size={17} strokeWidth={1.9} /></span>
                <span className="seller-clean__stat-label">{label}</span>
                <strong>{value}</strong>
              </article>
            ))}
          </div>
          <p className="seller-clean__fineprint">Le montant correspond aux commandes enregistrées.</p>
        </section>

        <section className="seller-clean__orders" aria-labelledby="orders-title">
          <div className="seller-clean__orders-heading">
            <div>
              <span className="seller-clean__eyebrow">SUIVI</span>
              <h2 id="orders-title">Commandes récentes</h2>
            </div>
            <button
              className="seller-clean__all-orders"
              type="button"
              onClick={() => {
                setActiveDestination('Commandes & transactions');
                setDrawerOpen(true);
              }}
            >
              Tout voir <ChevronRight size={16} />
            </button>
          </div>
          <div className="seller-clean__empty">
            <span className="seller-clean__empty-icon"><Receipt size={21} strokeWidth={1.7} /></span>
            <div>
              <strong>Pas encore de commande</strong>
              <p>Les nouvelles commandes de vos produits apparaîtront ici.</p>
            </div>
          </div>
        </section>

        <footer className="seller-clean__footer">
          <span>Un espace simple pour faire grandir votre boutique.</span>
        </footer>
      </div>

      {drawerOpen && (
        <div className="seller-clean__overlay" onMouseDown={() => setDrawerOpen(false)}>
          <aside
            className="seller-clean__drawer"
            aria-label="Menu vendeur"
            onMouseDown={(event) => event.stopPropagation()}
          >
            <div className="seller-clean__drawer-head">
              <span className="seller-clean__brand-mark"><Store size={19} /></span>
              <div>
                <span>TEKO · VENDEUR</span>
                <strong>Savonnerie Afi</strong>
              </div>
              <button type="button" onClick={() => setDrawerOpen(false)} aria-label="Fermer le menu">
                <X size={20} />
              </button>
            </div>
            <span className="seller-clean__drawer-label">ESPACE VENDEUR</span>
            <nav className="seller-clean__nav">
              {sellerDestinations.map(({ label, Icon }) => (
                <button
                  className={`seller-clean__nav-link${activeDestination === label ? ' is-active' : ''}`}
                  key={label}
                  type="button"
                  aria-current={activeDestination === label ? 'page' : undefined}
                  onClick={() => {
                    setActiveDestination(label);
                    setDrawerOpen(false);
                  }}
                >
                  <Icon size={18} strokeWidth={1.8} />
                  <span>{label}</span>
                  <ChevronRight size={15} />
                </button>
              ))}
            </nav>
          </aside>
        </div>
      )}

      <style>{`
        .seller-clean {
          --sc-forest: #19352b;
          --sc-deep: #122c23;
          --sc-green: #b9f36a;
          --sc-canvas: #f5f7f2;
          --sc-paper: #fffefa;
          --sc-muted: #6c7c72;
          --sc-line: #e4e9df;
          min-height: 100dvh;
          background: var(--sc-canvas);
          color: var(--sc-forest);
          font-family: "DM Sans", "Avenir Next", sans-serif;
          -webkit-font-smoothing: antialiased;
        }
        .seller-clean button { font: inherit; }
        .seller-clean__header {
          position: sticky;
          top: 0;
          z-index: 3;
          height: 68px;
          display: flex;
          align-items: center;
          gap: 13px;
          padding: 0 max(18px, calc((100vw - 560px) / 2));
          background: var(--sc-forest);
          color: #f7f8f2;
        }
        .seller-clean__menu-button {
          width: 41px;
          height: 41px;
          display: grid;
          flex: 0 0 auto;
          place-items: center;
          color: #f7f8f2;
          background: rgba(255,255,255,.07);
          border: 1px solid rgba(255,255,255,.15);
          border-radius: 13px;
          cursor: pointer;
          transition: background .18s ease, transform .18s ease;
        }
        .seller-clean__menu-button:hover { background: rgba(255,255,255,.14); }
        .seller-clean__menu-button:active { transform: scale(.96); }
        .seller-clean__brand { display: flex; align-items: center; gap: 10px; min-width: 0; flex: 1; }
        .seller-clean__brand-mark {
          width: 39px;
          height: 39px;
          display: grid;
          flex: 0 0 auto;
          place-items: center;
          color: var(--sc-forest);
          background: var(--sc-green);
          border-radius: 13px;
        }
        .seller-clean__brand-copy { display: grid; gap: 2px; }
        .seller-clean__brand-copy span, .seller-clean__drawer-head div span {
          color: #bbcec2;
          font-size: 9px;
          font-weight: 800;
          letter-spacing: 1.1px;
        }
        .seller-clean__brand-copy strong { color: #fffefa; font-size: 14px; font-weight: 650; }
        .seller-clean__header-status {
          width: 8px;
          height: 8px;
          border-radius: 99px;
          background: var(--sc-green);
          box-shadow: 0 0 0 4px rgba(185,243,106,.12);
        }
        .seller-clean__content {
          width: min(100%, 560px);
          margin: 0 auto;
          padding: 22px 18px 28px;
          display: grid;
          gap: 22px;
        }
        .seller-clean__identity {
          min-height: 103px;
          display: flex;
          align-items: center;
          gap: 14px;
          padding: 17px;
          border: 1px solid #e6eadf;
          border-radius: 18px;
          background: var(--sc-paper);
          box-shadow: 0 3px 12px rgba(25,53,43,.035);
        }
        .seller-clean__shop-icon {
          width: 54px;
          height: 54px;
          display: grid;
          place-items: center;
          flex: 0 0 auto;
          color: var(--sc-forest);
          background: var(--sc-green);
          border-radius: 17px;
        }
        .seller-clean__identity-copy { min-width: 0; flex: 1; }
        .seller-clean__eyebrow {
          display: block;
          margin-bottom: 5px;
          color: #7b897f;
          font-size: 9px;
          font-weight: 800;
          letter-spacing: 1.05px;
        }
        .seller-clean__identity h1 {
          margin: 0;
          color: var(--sc-forest);
          font-size: 18px;
          font-weight: 720;
          line-height: 1.2;
          letter-spacing: -.45px;
        }
        .seller-clean__kyc {
          display: inline-flex;
          align-items: center;
          gap: 5px;
          margin-top: 7px;
          color: #8a6530;
          font-size: 11px;
          font-weight: 650;
        }
        .seller-clean__identity-more {
          width: 32px;
          height: 32px;
          display: grid;
          place-items: center;
          border: 0;
          border-radius: 10px;
          color: #738277;
          background: transparent;
          cursor: pointer;
          transition: background .18s ease, transform .18s ease;
        }
        .seller-clean__identity-more:hover { background: #f0f4eb; transform: translateX(2px); }
        .seller-clean__section-title, .seller-clean__orders-heading {
          display: flex;
          align-items: end;
          justify-content: space-between;
          gap: 12px;
          margin-bottom: 13px;
        }
        .seller-clean__section-title h2, .seller-clean__orders-heading h2 {
          margin: 0;
          font-size: 18px;
          font-weight: 720;
          letter-spacing: -.45px;
        }
        .seller-clean__period { padding-bottom: 2px; color: var(--sc-muted); font-size: 10px; }
        .seller-clean__stats {
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 10px;
        }
        .seller-clean__stat {
          min-height: 115px;
          position: relative;
          display: flex;
          flex-direction: column;
          align-items: flex-start;
          justify-content: flex-end;
          gap: 3px;
          padding: 14px;
          overflow: hidden;
          border: 1px solid #e5eadf;
          border-radius: 16px;
          background: var(--sc-paper);
          transition: transform .18s ease, border-color .18s ease;
        }
        .seller-clean__stat:hover { transform: translateY(-2px); border-color: #cfdec4; }
        .seller-clean__stat--wide { min-height: 115px; }
        .seller-clean__stat-icon {
          position: absolute;
          top: 13px;
          right: 13px;
          width: 31px;
          height: 31px;
          display: grid;
          place-items: center;
          color: var(--sc-forest);
          background: #edf4e6;
          border-radius: 10px;
        }
        .seller-clean__stat-label { max-width: calc(100% - 22px); color: #758278; font-size: 11px; }
        .seller-clean__stat strong {
          color: var(--sc-forest);
          font-size: 23px;
          font-weight: 740;
          letter-spacing: -.7px;
          line-height: 1.2;
        }
        .seller-clean__stat--wide strong { font-size: 25px; }
        .seller-clean__fineprint { margin: 9px 2px 0; color: var(--sc-muted); font-size: 10px; }
        .seller-clean__orders { padding-top: 1px; }
        .seller-clean__orders-heading { align-items: end; margin-bottom: 11px; }
        .seller-clean__all-orders {
          display: inline-flex;
          align-items: center;
          gap: 2px;
          padding: 6px 0 2px 8px;
          border: 0;
          color: #496b4e;
          background: transparent;
          font-size: 11px !important;
          font-weight: 700;
          cursor: pointer;
          transition: color .18s ease, transform .18s ease;
        }
        .seller-clean__all-orders:hover { color: #213e2f; transform: translateX(2px); }
        .seller-clean__empty {
          min-height: 101px;
          display: flex;
          align-items: center;
          gap: 13px;
          padding: 17px;
          border: 1px dashed #d5ded1;
          border-radius: 16px;
          background: rgba(255,254,250,.68);
        }
        .seller-clean__empty-icon {
          width: 42px;
          height: 42px;
          display: grid;
          flex: 0 0 auto;
          place-items: center;
          color: #59765c;
          background: #eaf2e2;
          border-radius: 14px;
        }
        .seller-clean__empty strong { color: var(--sc-forest); font-size: 13px; font-weight: 700; }
        .seller-clean__empty p { margin: 4px 0 0; color: #718078; font-size: 11px; line-height: 1.45; }
        .seller-clean__footer {
          padding: 9px 4px 0;
          color: #819087;
          font-size: 10px;
          text-align: center;
        }
        .seller-clean__overlay {
          position: fixed;
          z-index: 10;
          inset: 0;
          display: flex;
          background: rgba(13,31,23,.48);
          animation: seller-clean-fade .18s ease-out both;
        }
        .seller-clean__drawer {
          width: min(340px, 88vw);
          height: 100%;
          overflow: auto;
          padding: max(20px, env(safe-area-inset-top)) 15px 22px;
          background: #f7f8f2;
          border-radius: 0 21px 21px 0;
          box-shadow: 12px 0 40px rgba(12,31,23,.14);
          animation: seller-clean-slide .22s ease-out both;
        }
        .seller-clean__drawer-head {
          display: flex;
          align-items: center;
          gap: 10px;
          padding: 12px;
          margin-bottom: 20px;
          border-radius: 15px;
          color: #fffefa;
          background: var(--sc-forest);
        }
        .seller-clean__drawer-head div { min-width: 0; flex: 1; display: grid; gap: 3px; }
        .seller-clean__drawer-head div strong { font-size: 13px; font-weight: 650; }
        .seller-clean__drawer-head button {
          width: 34px; height: 34px; display: grid; place-items: center;
          border: 0; border-radius: 9px; color: white; background: rgba(255,255,255,.08); cursor: pointer;
          transition: background .18s ease;
        }
        .seller-clean__drawer-head button:hover { background: rgba(255,255,255,.18); }
        .seller-clean__drawer-label {
          display: block;
          margin: 0 8px 8px;
          color: #7a897f;
          font-size: 9px;
          font-weight: 800;
          letter-spacing: 1px;
        }
        .seller-clean__nav { display: grid; }
        .seller-clean__nav-link {
          min-height: 45px;
          display: flex;
          align-items: center;
          gap: 11px;
          padding: 8px 10px;
          border: 0;
          border-bottom: 1px solid #e7ebe2;
          border-radius: 9px;
          color: #3d5749;
          background: transparent;
          text-align: left;
          font-size: 12px !important;
          font-weight: 630;
          cursor: pointer;
          transition: background .16s ease, color .16s ease;
        }
        .seller-clean__nav-link span { flex: 1; }
        .seller-clean__nav-link > svg:last-child { color: #93a096; }
        .seller-clean__nav-link:hover { background: #edf2e8; }
        .seller-clean__nav-link.is-active { color: var(--sc-forest); background: #e9f2df; }
        .seller-clean__nav-link.is-active > svg:first-child { color: #506f42; }
        @keyframes seller-clean-fade { from { opacity: 0; } to { opacity: 1; } }
        @keyframes seller-clean-slide { from { opacity: .7; transform: translateX(-12px); } to { opacity: 1; transform: translateX(0); } }
        @media (min-width: 700px) {
          .seller-clean__content { padding-top: 28px; gap: 25px; }
          .seller-clean__identity { padding: 19px; }
          .seller-clean__stats { grid-template-columns: repeat(4, minmax(0, 1fr)); }
          .seller-clean__stat { min-height: 115px; }
          .seller-clean__stat strong, .seller-clean__stat--wide strong { font-size: 21px; }
        }
        @media (prefers-reduced-motion: reduce) {
          .seller-clean *, .seller-clean *::before, .seller-clean *::after {
            animation-duration: .01ms !important;
            transition-duration: .01ms !important;
          }
        }
      `}</style>
    </main>
  );
}
