import './_group.css';

const orders = [
  {
    id: 'TK1002',
    date: '12/11/2026',
    items: [{ p: { name: 'Chemise brodée bazin riche' }, q: 1 }, { p: { name: 'Sandales en cuir artisanal' }, q: 1 }],
    total: '34 000 FCFA',
    status: 'Confirmée',
  },
  {
    id: 'TK1001',
    date: '10/11/2026',
    items: [{ p: { name: 'Écouteurs sans fil' }, q: 2 }],
    total: '29 500 FCFA',
    status: 'En route',
  },
];

export function Current() {
  return (
    <main className="current-page">
      <h1>Mes commandes</h1>
      <div className="current-list">
        {orders.map((order) => (
          <button className="current-card" key={order.id} type="button">
            <div className="current-row">
              <strong>{order.id}</strong>
              <span>{order.date}</span>
            </div>
            <p>{order.items.length} article(s) • {order.total}</p>
            <div className="current-row">
              <strong>{order.status}</strong>
              <strong>Suivre</strong>
            </div>
          </button>
        ))}
      </div>
      <style>{`
        .current-page { min-height: 100vh; background: var(--teko-canvas); }
        .current-page h1 { margin: 0; padding: 16px; color: var(--teko-forest); font-size: 24px; line-height: 1.25; font-weight: 800; }
        .current-list { padding: 16px; }
        .current-card { display: flex; flex-direction: column; width: 100%; gap: 6px; margin-bottom: 10px; padding: 14px; border: 1px solid var(--teko-line); border-radius: 18px; background: var(--teko-white); color: var(--teko-forest); text-align: left; font: inherit; }
        .current-row { display: flex; justify-content: space-between; align-items: center; gap: 12px; }
        .current-row strong { font-size: 14px; }
        .current-row span, .current-card p { color: var(--teko-muted); font-size: 13px; }
        .current-card p { margin: 0; }
      `}</style>
    </main>
  );
}
