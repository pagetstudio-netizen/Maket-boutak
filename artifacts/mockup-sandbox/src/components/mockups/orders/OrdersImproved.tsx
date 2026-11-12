import { useMemo, useState } from 'react';
import './_group.css';

type Product = {
  name: string;
  image: string;
  icon: string;
  price: number;
};

type Order = {
  id: string;
  date: string;
  status: string;
  total: number;
  address: string;
  items: { p: Product; q: number }[];
};

const orders: Order[] = [
  {
    id: 'TK1048',
    date: '12 nov. 2026',
    status: 'En route',
    total: 34500,
    address: 'Tokoin, Lomé',
    items: [
      { p: { name: 'Pagne tissé Kente', image: '', icon: 'fabric', price: 18000 }, q: 1 },
      { p: { name: 'Sac en raphia tressé', image: '', icon: 'bag', price: 16500 }, q: 1 },
    ],
  },
  {
    id: 'TK1039',
    date: '08 nov. 2026',
    status: 'Confirmée',
    total: 12800,
    address: 'Agoè, Lomé',
    items: [
      { p: { name: 'Coffret de soins au karité', image: '', icon: 'care', price: 7400 }, q: 1 },
      { p: { name: 'Savon noir artisanal', image: '', icon: 'soap', price: 2700 }, q: 2 },
    ],
  },
  {
    id: 'TK1026',
    date: '02 nov. 2026',
    status: 'Livrée',
    total: 26750,
    address: 'Bè, Lomé',
    items: [
      { p: { name: 'Écouteurs sans fil', image: '', icon: 'audio', price: 21500 }, q: 1 },
      { p: { name: 'Étui de protection', image: '', icon: 'case', price: 5250 }, q: 1 },
    ],
  },
];

const statusOptions = ['Toutes', 'En cours', 'Livrées'];

function formatPrice(amount: number) {
  return `${new Intl.NumberFormat('fr-FR').format(amount)} FCFA`;
}

function SearchIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="10.8" cy="10.8" r="6.3" />
      <path d="m15.5 15.5 4 4" />
    </svg>
  );
}

function PinIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M19 10c0 5.1-7 11-7 11S5 15.1 5 10a7 7 0 1 1 14 0Z" />
      <circle cx="12" cy="10" r="2.2" />
    </svg>
  );
}

function ArrowIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M4.5 12h14M13 5.5l6.5 6.5-6.5 6.5" />
    </svg>
  );
}

function ProductMark({ kind }: { kind: string }) {
  const art: Record<string, { background: string; color: string; mark: string }> = {
    fabric: { background: '#e9e4d5', color: '#806b4e', mark: 'K' },
    bag: { background: '#f1e4d2', color: '#9d7446', mark: 'R' },
    care: { background: '#e5ece0', color: '#5f775a', mark: 'S' },
    soap: { background: '#eee8d9', color: '#988456', mark: 'N' },
    audio: { background: '#e2e9e8', color: '#577472', mark: 'A' },
    case: { background: '#ece4df', color: '#8e6659', mark: 'É' },
  };
  const item = art[kind] ?? art.fabric;
  return (
    <span
      className="orders-product-mark"
      style={{ background: item.background, color: item.color }}
      aria-hidden="true"
    >
      <span>{item.mark}</span>
      <i />
    </span>
  );
}

function StatusPill({ status }: { status: string }) {
  const tone = status === 'Livrée' ? 'delivered' : status === 'En route' ? 'route' : 'confirmed';
  return (
    <span className={`orders-status orders-status--${tone}`}>
      <i aria-hidden="true" />
      {status}
    </span>
  );
}

function OrderCard({ order, onTrack }: { order: Order; onTrack: (order: Order) => void }) {
  const itemCount = order.items.reduce((count, item) => count + item.q, 0);
  return (
    <article className="orders-card">
      <div className="orders-card-head">
        <div>
          <p className="orders-overline">Commande</p>
          <h2>{order.id}</h2>
        </div>
        <StatusPill status={order.status} />
      </div>

      <div className="orders-card-meta">
        <span>{order.date}</span>
        <span className="orders-meta-divider" />
        <span>{itemCount} article{itemCount > 1 ? 's' : ''}</span>
      </div>

      <div className="orders-items">
        {order.items.map(({ p, q }) => (
          <div className="orders-item" key={`${order.id}-${p.name}`}>
            <ProductMark kind={p.icon} />
            <div className="orders-item-copy">
              <strong>{p.name}</strong>
              <span>{q} × {formatPrice(p.price)}</span>
            </div>
            <span className="orders-item-qty">×{q}</span>
          </div>
        ))}
      </div>

      <div className="orders-card-foot">
        <div className="orders-delivery">
          <PinIcon />
          <span>{order.address}</span>
        </div>
        <div className="orders-total">
          <span>Total</span>
          <strong>{formatPrice(order.total)}</strong>
        </div>
      </div>

      <button className="orders-track-button" onClick={() => onTrack(order)} type="button">
        <span>{order.status === 'Livrée' ? 'Voir le suivi' : 'Suivre ma commande'}</span>
        <ArrowIcon />
      </button>
    </article>
  );
}

export function OrdersImproved() {
  const [search, setSearch] = useState('');
  const [activeFilter, setActiveFilter] = useState('Toutes');
  const [trackedOrder, setTrackedOrder] = useState<Order | null>(null);
  const filteredOrders = useMemo(() => {
    const term = search.trim().toLocaleLowerCase('fr');
    return orders.filter((order) => {
      const matchesText = !term || [
        order.id,
        order.address,
        order.status,
        ...order.items.map(({ p }) => p.name),
      ].some((value) => value.toLocaleLowerCase('fr').includes(term));
      const matchesStatus = activeFilter === 'Toutes'
        || (activeFilter === 'Livrées' ? order.status === 'Livrée' : order.status !== 'Livrée');
      return matchesText && matchesStatus;
    });
  }, [activeFilter, search]);

  return (
    <main className="orders-screen">
      <div className="orders-page">
        <header className="orders-header">
          <div className="orders-header-top">
            <span className="orders-brand"><span>TEKO</span><i /></span>
            <span className="orders-header-note">Votre espace</span>
          </div>
          <div className="orders-title-row">
            <div>
              <p className="orders-eyebrow">ACHATS & LIVRAISONS</p>
              <h1>Mes commandes</h1>
            </div>
            <span className="orders-count">{orders.length.toString().padStart(2, '0')}</span>
          </div>
          <p className="orders-intro">Retrouvez vos achats et voyez la prochaine étape.</p>
        </header>

        <section className="orders-tools" aria-label="Rechercher et filtrer les commandes">
          <label className="orders-search">
            <SearchIcon />
            <input
              aria-label="Rechercher une commande"
              onChange={(event) => setSearch(event.target.value)}
              placeholder="N° de commande, article…"
              type="search"
              value={search}
            />
            {search && (
              <button aria-label="Effacer la recherche" onClick={() => setSearch('')} type="button">
                ×
              </button>
            )}
          </label>
          <div className="orders-filter-row" role="tablist" aria-label="Filtrer les commandes">
            {statusOptions.map((option) => (
              <button
                aria-selected={activeFilter === option}
                className={`orders-filter${activeFilter === option ? ' is-active' : ''}`}
                key={option}
                onClick={() => setActiveFilter(option)}
                role="tab"
                type="button"
              >
                {option}
                {option === 'Toutes' && <span>{orders.length}</span>}
              </button>
            ))}
          </div>
        </section>

        {filteredOrders.length > 0 ? (
          <section className="orders-list" aria-label="Liste de vos commandes">
            <div className="orders-list-heading">
              <h2>{activeFilter === 'Toutes' ? 'Récemment' : activeFilter}</h2>
              <span>{filteredOrders.length} résultat{filteredOrders.length > 1 ? 's' : ''}</span>
            </div>
            {filteredOrders.map((order) => (
              <OrderCard key={order.id} order={order} onTrack={setTrackedOrder} />
            ))}
          </section>
        ) : orders.length === 0 ? (
          <section className="orders-empty">
            <div className="orders-empty-mark" aria-hidden="true">
              <svg viewBox="0 0 48 48"><path d="M11 16h26l2 24H9l2-24Z" /><path d="M18 18v-5a6 6 0 0 1 12 0v5M17 26h14" /></svg>
            </div>
            <p className="orders-eyebrow">BIENVENUE CHEZ TEKO</p>
            <h2>Votre première commande vous attend.</h2>
            <p>Quand vous aurez passé commande, vous pourrez la retrouver ici et suivre chaque étape.</p>
          </section>
        ) : (
          <section className="orders-empty orders-no-results">
            <div className="orders-empty-mark" aria-hidden="true">
              <SearchIcon />
            </div>
            <p className="orders-eyebrow">AUCUN RÉSULTAT</p>
            <h2>Nous n’avons rien trouvé.</h2>
            <p>Essayez un autre numéro ou un nom d’article.</p>
            <button
              className="orders-reset"
              onClick={() => { setSearch(''); setActiveFilter('Toutes'); }}
              type="button"
            >
              Effacer les filtres
            </button>
          </section>
        )}

        <footer className="orders-footer">
          <span>Une question sur une commande ?</span>
          <span>TEKO <i>·</i> Lomé, Togo</span>
        </footer>
      </div>

      {trackedOrder && (
        <div className="orders-modal-backdrop" onClick={() => setTrackedOrder(null)} role="presentation">
          <section
            aria-labelledby="tracking-title"
            aria-modal="true"
            className="orders-tracking"
            onClick={(event) => event.stopPropagation()}
            role="dialog"
          >
            <button
              aria-label="Fermer le suivi"
              className="orders-close"
              onClick={() => setTrackedOrder(null)}
              type="button"
            >×</button>
            <p className="orders-eyebrow">SUIVI DE COMMANDE</p>
            <h2 id="tracking-title">{trackedOrder.id}</h2>
            <div className="orders-tracking-status">
              <StatusPill status={trackedOrder.status} />
              <span>Dernière mise à jour · {trackedOrder.date}</span>
            </div>
            <div className="orders-tracking-rail">
              <div className="is-complete"><i /><span>Commande confirmée</span><small>Votre vendeur a bien reçu la commande.</small></div>
              <div className={trackedOrder.status === 'Confirmée' ? 'is-current' : 'is-complete'}><i /><span>Préparation & livraison</span><small>{trackedOrder.status === 'En route' ? 'Votre commande est en route vers vous.' : trackedOrder.status === 'Livrée' ? 'Votre commande a été livrée.' : 'Le vendeur prépare votre commande.'}</small></div>
              <div className={trackedOrder.status === 'Livrée' ? 'is-complete' : ''}><i /><span>Livraison à {trackedOrder.address}</span><small>{trackedOrder.status === 'Livrée' ? 'Commande livrée.' : 'Prochaine étape'}</small></div>
            </div>
            <div className="orders-tracking-total">
              <span>Total de la commande</span><strong>{formatPrice(trackedOrder.total)}</strong>
            </div>
          </section>
        </div>
      )}

      <style>{`
        .orders-screen {
          --orders-forest: var(--teko-forest, #19352B);
          --orders-muted: var(--teko-muted, #718078);
          --orders-line: var(--teko-line, #E6E2D7);
          --orders-canvas: #F5F6F0;
          min-height: 100dvh;
          padding: 0 0 30px;
          background: var(--orders-canvas);
          color: var(--orders-forest);
          font-family: "DM Sans", "Avenir Next", system-ui, sans-serif;
        }
        .orders-screen button, .orders-screen input { font: inherit; }
        .orders-page { width: min(100%, 760px); margin: 0 auto; padding: 0 20px; }
        .orders-header { padding: 20px 0 19px; border-bottom: 1px solid var(--orders-line); }
        .orders-header-top { display:flex; align-items:center; justify-content:space-between; margin-bottom: 30px; }
        .orders-brand { display:flex; align-items:center; gap:7px; font-size:13px; font-weight:900; letter-spacing:.17em; }
        .orders-brand i { width:7px; height:7px; display:block; background:var(--teko-green,#B9F36A); border-radius:50%; }
        .orders-header-note { color:var(--orders-muted); font-size:12px; }
        .orders-title-row { display:flex; align-items:flex-end; justify-content:space-between; }
        .orders-eyebrow, .orders-overline { margin:0; color:#778079; font-size:9px; font-weight:800; letter-spacing:.17em; }
        .orders-title-row h1 { margin:7px 0 0; font-family: Georgia, "Times New Roman", serif; font-size:34px; line-height:1.04; letter-spacing:-.045em; font-weight:500; }
        .orders-count { color:#9b9f94; font-family:Georgia,serif; font-size:22px; line-height:1; }
        .orders-intro { margin:12px 0 0; color:var(--orders-muted); font-size:13px; line-height:1.5; }
        .orders-tools { padding:19px 0 18px; }
        .orders-search { display:flex; align-items:center; gap:10px; height:46px; padding:0 13px; border:1px solid #e1e2d8; border-radius:12px; background:#fbfbf7; }
        .orders-search svg { width:18px; height:18px; fill:none; stroke:#778079; stroke-width:1.7; stroke-linecap:round; }
        .orders-search input { min-width:0; flex:1; border:0; outline:0; background:transparent; color:var(--orders-forest); font-size:13px; }
        .orders-search input::placeholder { color:#92988f; opacity:1; }
        .orders-search input::-webkit-search-cancel-button { display:none; }
        .orders-search button { border:0; background:none; color:#68736c; padding:2px 4px; font-size:22px!important; cursor:pointer; }
        .orders-filter-row { display:flex; gap:8px; margin-top:13px; overflow-x:auto; scrollbar-width:none; }
        .orders-filter-row::-webkit-scrollbar { display:none; }
        .orders-filter { display:inline-flex; align-items:center; gap:7px; flex:none; height:32px; padding:0 12px; border:1px solid transparent; border-radius:20px; background:transparent; color:#67736c; font-size:12px!important; cursor:pointer; transition:background .18s ease, color .18s ease, border-color .18s ease; }
        .orders-filter.is-active { border-color:#dce5d3; background:#e9f0e2; color:#294336; font-weight:700; }
        .orders-filter span { display:grid; width:17px; height:17px; place-items:center; border-radius:50%; background:#d8e3cf; font-size:10px; }
        .orders-list { padding-bottom:5px; }
        .orders-list-heading { display:flex; justify-content:space-between; align-items:baseline; margin:3px 0 11px; }
        .orders-list-heading h2 { margin:0; font-family:Georgia,serif; font-size:20px; font-weight:500; letter-spacing:-.025em; }
        .orders-list-heading span { color:var(--orders-muted); font-size:11px; }
        .orders-card { margin:0 0 12px; padding:16px 15px 13px; border:1px solid #e6e5db; border-radius:15px; background:#fffefa; box-shadow:0 3px 12px rgba(37,51,40,.025); }
        .orders-card-head { display:flex; align-items:center; justify-content:space-between; gap:10px; }
        .orders-overline { font-size:8px; }
        .orders-card-head h2 { margin:4px 0 0; font-size:15px; line-height:1.2; font-weight:800; letter-spacing:.01em; }
        .orders-status { display:inline-flex; align-items:center; gap:6px; flex:none; min-height:25px; padding:0 9px; border-radius:20px; font-size:10px; font-weight:700; }
        .orders-status i { width:6px; height:6px; border-radius:50%; background:currentColor; }
        .orders-status--route { background:#f7edd6; color:#866b2c; }
        .orders-status--confirmed { background:#e7eee1; color:#456446; }
        .orders-status--delivered { background:#e8eeeb; color:#536b60; }
        .orders-card-meta { display:flex; align-items:center; gap:9px; margin-top:8px; color:var(--orders-muted); font-size:11px; }
        .orders-meta-divider { width:3px; height:3px; border-radius:50%; background:#a6aaa0; }
        .orders-items { display:grid; gap:11px; margin:14px 0; }
        .orders-item { display:flex; align-items:center; gap:10px; min-width:0; }
        .orders-product-mark { position:relative; display:grid; width:44px; height:44px; flex:none; place-items:center; overflow:hidden; border-radius:10px; font-family:Georgia,serif; font-size:18px; font-weight:700; }
        .orders-product-mark span { position:relative; z-index:1; }
        .orders-product-mark i { position:absolute; right:-7px; bottom:-13px; width:32px; height:32px; border:1px solid currentColor; border-radius:50%; opacity:.28; }
        .orders-item-copy { min-width:0; display:flex; flex:1; flex-direction:column; gap:4px; }
        .orders-item-copy strong { overflow:hidden; color:#394c40; font-size:12px; font-weight:700; text-overflow:ellipsis; white-space:nowrap; }
        .orders-item-copy span { color:var(--orders-muted); font-size:10px; }
        .orders-item-qty { align-self:flex-start; padding-top:2px; color:#899088; font-size:10px; }
        .orders-card-foot { display:flex; align-items:center; justify-content:space-between; gap:10px; padding:11px 0 12px; border-top:1px solid #eeeee7; }
        .orders-delivery { display:flex; min-width:0; align-items:center; gap:5px; color:#69766d; font-size:10px; }
        .orders-delivery svg { width:14px; height:14px; flex:none; fill:none; stroke:#7a887d; stroke-width:1.5; stroke-linecap:round; stroke-linejoin:round; }
        .orders-total { display:flex; align-items:flex-end; flex-direction:column; gap:3px; }
        .orders-total span { color:var(--orders-muted); font-size:9px; }
        .orders-total strong { font-size:12px; font-weight:800; white-space:nowrap; }
        .orders-track-button { display:flex; width:100%; height:39px; align-items:center; justify-content:space-between; padding:0 12px; border:0; border-radius:9px; background:#edf3e7; color:#294336; font-size:11px!important; font-weight:800!important; cursor:pointer; transition:background .18s ease, transform .18s ease; }
        .orders-track-button:hover { background:#e1ebd7; }
        .orders-track-button:active { transform:translateY(1px); }
        .orders-track-button svg { width:16px; height:16px; fill:none; stroke:currentColor; stroke-width:1.7; stroke-linecap:round; stroke-linejoin:round; }
        .orders-empty { display:flex; min-height:300px; flex-direction:column; align-items:center; justify-content:center; padding:30px 24px; text-align:center; }
        .orders-empty-mark { display:grid; width:58px; height:58px; place-items:center; margin-bottom:19px; border:1px solid #e0e5d8; border-radius:18px; background:#edf2e8; color:#557058; }
        .orders-empty-mark svg { width:27px; height:27px; fill:none; stroke:currentColor; stroke-width:1.5; stroke-linecap:round; stroke-linejoin:round; }
        .orders-empty h2 { max-width:290px; margin:9px 0 8px; font-family:Georgia,serif; font-size:23px; line-height:1.2; font-weight:500; letter-spacing:-.03em; }
        .orders-empty > p:not(.orders-eyebrow) { max-width:290px; margin:0; color:var(--orders-muted); font-size:12px; line-height:1.6; }
        .orders-no-results { min-height:280px; }
        .orders-reset { margin-top:18px; padding:9px 13px; border:1px solid #d9e2d2; border-radius:8px; background:#f8faf5; color:#355040; font-size:11px!important; font-weight:700!important; cursor:pointer; }
        .orders-footer { display:flex; justify-content:space-between; gap:12px; margin:11px 0 0; padding:14px 0 4px; border-top:1px solid var(--orders-line); color:#788179; font-size:10px; }
        .orders-footer i { padding:0 3px; color:#9cac8c; font-style:normal; }
        .orders-modal-backdrop { position:fixed; z-index:10; inset:0; display:flex; align-items:flex-end; justify-content:center; padding:16px; background:rgba(25,43,34,.36); }
        .orders-tracking { position:relative; width:min(100%,480px); padding:24px 22px 22px; border:1px solid #e4e4d9; border-radius:20px; background:#fbfbf6; box-shadow:0 14px 40px rgba(28,45,35,.13); animation:orders-rise .22s ease-out both; }
        .orders-close { position:absolute; top:15px; right:16px; width:31px; height:31px; border:1px solid #e3e5dc; border-radius:50%; background:#f5f6f0; color:#536157; font-size:20px!important; line-height:1; cursor:pointer; }
        .orders-tracking h2 { margin:8px 0 13px; font-family:Georgia,serif; font-size:27px; font-weight:500; letter-spacing:-.03em; }
        .orders-tracking-status { display:flex; flex-wrap:wrap; align-items:center; gap:8px; color:var(--orders-muted); font-size:10px; }
        .orders-tracking-rail { position:relative; display:grid; gap:22px; margin:24px 0 22px 5px; padding-left:22px; }
        .orders-tracking-rail::before { position:absolute; top:8px; bottom:8px; left:4px; width:1px; background:#d9dfd3; content:""; }
        .orders-tracking-rail > div { position:relative; display:flex; flex-direction:column; gap:4px; }
        .orders-tracking-rail i { position:absolute; top:4px; left:-22px; width:9px; height:9px; border:2px solid #a9b4a2; border-radius:50%; background:#fbfbf6; }
        .orders-tracking-rail .is-complete i { border-color:#819a75; background:#819a75; }
        .orders-tracking-rail .is-current i { width:11px; height:11px; left:-23px; top:3px; border-color:#b9d68d; background:#b9d68d; }
        .orders-tracking-rail span { font-size:12px; font-weight:750; }
        .orders-tracking-rail small { color:var(--orders-muted); font-size:10px; line-height:1.5; }
        .orders-tracking-total { display:flex; justify-content:space-between; padding-top:14px; border-top:1px solid var(--orders-line); color:#68756c; font-size:11px; }
        .orders-tracking-total strong { color:var(--orders-forest); font-size:12px; }
        @keyframes orders-rise { from { transform:translateY(12px); opacity:0; } to { transform:translateY(0); opacity:1; } }
        @media (min-width:700px) {
          .orders-page { padding:0 32px; }
          .orders-header { padding-top:28px; }
          .orders-title-row h1 { font-size:40px; }
          .orders-list { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); column-gap:13px; }
          .orders-list-heading { grid-column:1/-1; }
          .orders-card { margin-bottom:13px; }
          .orders-footer { margin-top:4px; }
          .orders-modal-backdrop { align-items:center; }
        }
        @media (max-width:360px) {
          .orders-page { padding:0 15px; }
          .orders-title-row h1 { font-size:30px; }
          .orders-card { padding:14px 12px 12px; }
          .orders-product-mark { width:40px; height:40px; }
        }
        @media (prefers-reduced-motion:reduce) {
          .orders-screen *, .orders-screen *::before, .orders-screen *::after { animation-duration:.01ms!important; transition-duration:.01ms!important; }
        }
      `}</style>
    </main>
  );
}
