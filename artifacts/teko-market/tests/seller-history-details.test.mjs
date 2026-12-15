import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const financeSource = readFileSync(new URL('../src/screens/SellerFinanceScreens.js', import.meta.url), 'utf8');
const appSource = readFileSync(new URL('../App.js', import.meta.url), 'utf8');

test('seller order and transaction histories share the reference search header', () => {
  assert.equal((financeSource.match(/<HistoryHeader/g) || []).length, 2);
  assert.match(financeSource, /Rechercher par référence/);
  assert.match(financeSource, /Rechercher une transaction/);
  assert.match(financeSource, /title="Historique des transactions"/);
  assert.match(financeSource, /active="wallet" safeAreaEdges=\{\['top', 'bottom'\]\}/);
  assert.match(appSource, /name="SellerWallet" component=\{SellerWallet\} options=\{NH\}/);
  assert.match(financeSource, /numberOfLines=\{isTransactionTitle \? 1 : undefined\}/);
  assert.match(financeSource, /adjustsFontSizeToFit=\{isTransactionTitle\}/);
  assert.match(financeSource, /minimumFontScale=\{isTransactionTitle \? 0\.82 : undefined\}/);
  assert.match(financeSource, /isTransactionTitle && s\.transactionHeaderTitle/);
  assert.match(financeSource, /transactionHeaderTitle: \{ flexShrink: 1, minWidth: 0, fontSize: 20 \}/);
  assert.match(financeSource, /historyTitle: \{[^}]*textAlign: 'center'/);
});

test('seller transaction history contains payments only and has no withdrawal controls', () => {
  assert.match(financeSource, /const transactionEntries = \[\.\.\.sellerOrders\]/);
  assert.match(financeSource, /transactionTimestamp\(b\) - transactionTimestamp\(a\)/);
  assert.match(financeSource, /filteredTransactions\.map\(\(data\)/);
  assert.doesNotMatch(financeSource, /Demander un retrait|Disponible pour retrait|Demandes en cours/);
  assert.doesNotMatch(financeSource, /withdrawalLabel|addWithdrawal|type: 'withdrawal'/);
  assert.doesNotMatch(financeSource, /<Btn light tone="blue" t="Statistiques"/);
  assert.doesNotMatch(financeSource, /Historique des paiements|Historique des retraits/);
  assert.doesNotMatch(financeSource, /Voir mon solde|Consulter les commandes/);
});

test('SellerWallet mirrors the orders toolbar and filters real payment-history statuses', () => {
  const walletSource = financeSource.split('export function SellerWallet({ navigation }) {')[1].split('\n}\n\nconst toolLinks')[0];
  assert.match(walletSource, /<View style=\{s\.ordersToolbar\}>/);
  assert.match(walletSource, /placeholder="Rechercher une transaction…"/);
  assert.match(walletSource, /variant="orders"/);
  assert.match(walletSource, /\['Tout', 'En attente', 'Remboursement en attente', 'Disponible', 'À vérifier', 'Non dû', 'Remboursé'\]/);
  assert.match(walletSource, /paymentStatus\.label === filter/);
  assert.match(walletSource, /Aucun paiement ne correspond à ce statut/);
  assert.match(financeSource, /if \(!isVerifiedPayment\(order\)\) return \{ label: 'À vérifier', tone: 'pending' \}/);
  assert.doesNotMatch(walletSource, /Annulé|Annulée/);
});

test('seller order history keeps only the search, useful filters, and order details', () => {
  assert.match(financeSource, /title="Commandes"/);
  assert.match(financeSource, /isOrdersHeader && <View style=\{s\.ordersDivider\}/);
  assert.match(financeSource, /<View style=\{s\.ordersToolbar\}>/);
  assert.match(financeSource, /ordersHero: \{ gap: 8/);
  assert.match(financeSource, /ordersToolbar: \{ gap: 6/);
  assert.match(financeSource, /<ScrollView\s+horizontal/);
  assert.match(financeSource, /statusFilters\.map\(\(status\)/);
  assert.doesNotMatch(financeSource, /SelectField|label="Filtrer les commandes"/);
  assert.match(appSource, /name="SellerTransactions" component=\{SellerTransactions\} options=\{NH\}/);
  assert.doesNotMatch(financeSource, /Une commande enregistrée ne confirme pas/);
  assert.doesNotMatch(financeSource, /historyNotice/);
  assert.doesNotMatch(financeSource, /Voir mon solde|historyDownload|Ouvrir le téléchargement du rapport/);
});

test('order and payment details use a slide-up bottom sheet', () => {
  assert.match(financeSource, /function DetailSheet/);
  assert.match(financeSource, /transparent animationType="slide"/);
  assert.match(financeSource, /title="Détails de la commande"/);
  assert.match(financeSource, /Détails de la transaction/);
  assert.doesNotMatch(financeSource, /Détails du retrait/);
});

test('seller payment details continue to distinguish verified, pending, and unverified funds', () => {
  assert.match(financeSource, /paymentHistoryStatus/);
  assert.match(financeSource, /paymentLabel\(selectedOrder\)/);
  assert.match(financeSource, /paymentLabel\(selectedTransaction\)/);
  assert.match(financeSource, /sellerNetAmount\(selectedTransaction\)/);
});
