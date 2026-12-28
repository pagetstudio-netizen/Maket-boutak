function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatXof(value) {
  return `${(Number(value) || 0).toLocaleString('fr-FR')} FCFA`;
}

function receiptRow(label, value) {
  return `<tr><td>${escapeHtml(label)}</td><td class="value">${escapeHtml(value || '—')}</td></tr>`;
}

export function buildCheckoutReceiptHtml({
  order,
  orderReference,
  paymentReference,
  transactionReference,
  paymentName,
  shopName,
  dateText,
  paymentStatusLabel,
}) {
  const items = Array.isArray(order?.items) ? order.items : [];
  const subtotal = items.reduce(
    (sum, item) => sum + (Number(item?.p?.price) || 0) * (Number(item?.q) || 1),
    0,
  );
  const total = Number(order?.total) || 0;
  const itemRows = items.map((item) => (
    `<tr><td>${escapeHtml(item?.p?.name || 'Article')}<br><small>Quantité : ${Number(item?.q) || 1}</small></td><td class="value">${escapeHtml(formatXof((Number(item?.p?.price) || 0) * (Number(item?.q) || 1)))}</td></tr>`
  )).join('');
  const metaRows = [
    receiptRow('Boutique', shopName),
    receiptRow('Réf. commande', orderReference),
    receiptRow('Réf. paiement', paymentReference),
    transactionReference ? receiptRow('Réf. transaction', transactionReference) : '',
    receiptRow('Moyen de paiement', paymentName),
    receiptRow('Statut', paymentStatusLabel),
    receiptRow('Date', dateText),
  ].join('');
  const subtotalRow = receiptRow('Articles', formatXof(subtotal));
  const deliveryRow = Number(order?.deliveryFee ?? order?.fee) > 0
    ? receiptRow('Livraison', formatXof(order.deliveryFee ?? order.fee))
    : '';
  const discountRow = Number(order?.discount) > 0
    ? receiptRow('Réduction', `−${formatXof(order.discount)}`)
    : '';
  const protectionRow = Number(order?.protectionFee) > 0
    ? receiptRow('Protection du paiement', formatXof(order.protectionFee))
    : '';

  return `<!doctype html>
<html lang="fr">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Reçu TEKO Market</title>
  <style>
    * { box-sizing: border-box; }
    body { margin: 0; padding: 28px; color: #19352B; font: 14px Arial, sans-serif; background: #fff; }
    main { max-width: 640px; margin: 0 auto; }
    header { text-align: center; margin-bottom: 24px; }
    .brand { color: #157A2C; font-size: 14px; font-weight: 800; letter-spacing: 2px; }
    h1 { margin: 12px 0 5px; font-size: 23px; }
    .subtitle { color: #718078; }
    .amount { margin: 22px 0; padding: 20px; border: 1px solid #E6E2D7; border-radius: 14px; text-align: center; }
    .amount small { display: block; color: #718078; margin-bottom: 8px; }
    .amount strong { font-size: 28px; }
    .section { margin-top: 18px; padding: 16px; border: 1px solid #E6E2D7; border-radius: 14px; }
    h2 { margin: 0 0 12px; font-size: 16px; }
    table { width: 100%; border-collapse: collapse; }
    td { padding: 8px 0; border-bottom: 1px solid #E6E2D7; vertical-align: top; }
    tr:last-child td { border-bottom: 0; }
    .value { text-align: right; font-weight: 700; }
    small { color: #718078; }
    .total td { border-top: 1px solid #19352B; border-bottom: 0; padding-top: 12px; font-weight: 800; }
    footer { margin-top: 20px; color: #718078; font-size: 11px; text-align: center; }
  </style>
</head>
<body>
  <main>
    <header>
      <div class="brand">TEKO MARKET</div>
      <h1>Reçu de commande</h1>
      <div class="subtitle">${escapeHtml(paymentStatusLabel || 'Commande enregistrée')}</div>
    </header>
    <div class="amount"><small>${escapeHtml(paymentStatusLabel === 'Paiement confirmé' ? 'Montant payé' : 'Montant de la commande')}</small><strong>${escapeHtml(formatXof(total))}</strong></div>
    <section class="section">
      <h2>Détails</h2>
      <table>${metaRows}</table>
    </section>
    <section class="section">
      <h2>Articles</h2>
      <table>${itemRows || '<tr><td>Aucun article listé</td><td></td></tr>'}</table>
    </section>
    <section class="section">
      <h2>Montants</h2>
      <table>${subtotalRow}${deliveryRow}${discountRow}${protectionRow}<tr class="total"><td>Total</td><td class="value">${escapeHtml(formatXof(total))}</td></tr></table>
    </section>
    <footer>Document généré par TEKO Market. Conservez vos références pour le suivi.</footer>
  </main>
</body>
</html>`;
}
