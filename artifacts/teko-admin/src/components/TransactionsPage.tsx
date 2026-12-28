import { useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  AlertCircle, ArrowDownLeft, ArrowUpRight, Check, Clipboard, Clock3,
  FileJson2, RefreshCw, Search, ShieldCheck, X,
} from 'lucide-react';
import {
  getGetAdminTransactionQueryKey,
  getListAdminTransactionsQueryKey,
  useExecuteAdminRefundPayout,
  useGetAdminTransaction,
  useListAdminTransactions,
  useSetAdminWithdrawalStatus,
  useVerifyAdminTransaction,
} from '@workspace/api-client-react';
import type {
  AdminProviderTransaction,
  AdminTransactionDetail,
  ListAdminTransactionsParams,
} from '@workspace/api-client-react';

type TransactionsPageProps = { canManage: boolean; canManageWithdrawals: boolean };
type Kind = 'all' | 'payin' | 'payout';
type Status = 'all' | 'pending' | 'pending_review' | 'completed' | 'failed';
type PageResponse<T> = { items?: T[]; page?: number; total?: number };

const money = (value: number) => `${new Intl.NumberFormat('fr-FR').format(value)} F CFA`;
const formatDate = (value: string | null | undefined) => {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? '—'
    : new Intl.DateTimeFormat('fr-FR', { dateStyle: 'medium', timeStyle: 'short' }).format(date);
};
const humanize = (value: string | null | undefined) => (value || 'Non renseigné')
  .replaceAll('_', ' ')
  .replace(/^\w/, (letter) => letter.toLocaleUpperCase('fr-FR'));
const statusTone = (status: string | null | undefined) => {
  const value = (status || '').toLowerCase();
  if (['completed', 'paid', 'refunded', 'success'].includes(value)) return 'status-good';
  if (['failed', 'rejected', 'error'].includes(value)) return 'status-bad';
  if (['pending', 'pending_review', 'processing', 'requested', 'payout_pending', 'unknown'].includes(value)) return 'status-warn';
  return 'status-neutral';
};
const safeError = (error: unknown) => {
  const value = error as { status?: number; message?: string; data?: { error?: string; message?: string } };
  if (value?.status === 401 || value?.status === 403) return 'Accès refusé. Vérifiez votre session et vos habilitations.';
  return value?.data?.message || value?.data?.error || value?.message || 'Le service est momentanément indisponible.';
};
const sourceLabel: Record<AdminProviderTransaction['sourceType'], string> = {
  order_payin: 'Paiement de commande',
  payment_attempt_payin: 'Tentative de paiement',
  seller_payout: 'Retrait vendeur',
  refund_payout: 'Remboursement client',
};

function JsonPanel({
  title,
  value,
  copied,
  onCopy,
  emptyText,
}: {
  title: string;
  value: unknown;
  copied: boolean;
  onCopy: () => void;
  emptyText: string;
}) {
  const hasValue = value !== null && value !== undefined;
  return <section className="tx-json-panel">
    <div className="tx-json-heading"><h3><FileJson2 size={15} />{title}</h3>{hasValue && <button className="btn btn-small" type="button" onClick={onCopy}><Clipboard size={12} />{copied ? 'Copié' : 'Copier'}</button>}</div>
    {hasValue
      ? <pre>{JSON.stringify(value, null, 2)}</pre>
      : <p className="tx-empty-body">{emptyText}</p>}
  </section>;
}

export default function TransactionsPage({ canManage, canManageWithdrawals }: TransactionsPageProps) {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [kind, setKind] = useState<Kind>('all');
  const [status, setStatus] = useState<Status>('all');
  const [page, setPage] = useState(1);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [notice, setNotice] = useState('');
  const [actionError, setActionError] = useState('');
  const [checkingId, setCheckingId] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [transferReference, setTransferReference] = useState('');
  const [copiedKey, setCopiedKey] = useState('');

  const params = useMemo<ListAdminTransactionsParams>(() => ({
    ...(search.trim() ? { search: search.trim() } : {}),
    kind,
    status,
    page,
    pageSize: 25,
  }), [search, kind, status, page]);
  const listQuery = useListAdminTransactions(params, {
    query: {
      queryKey: getListAdminTransactionsQueryKey(params),
      refetchInterval: 30_000,
    },
  });
  const list = listQuery.data as PageResponse<AdminProviderTransaction> | undefined;
  const transactions = list?.items ?? [];
  const total = list?.total ?? transactions.length;
  const detailQuery = useGetAdminTransaction(selectedId ?? '', {
    query: { enabled: Boolean(selectedId) },
  });
  const detail = detailQuery.data as AdminTransactionDetail | undefined;
  const verify = useVerifyAdminTransaction();
  const reviewWithdrawal = useSetAdminWithdrawalStatus();
  const manualRefund = useExecuteAdminRefundPayout();
  const busy = verify.isPending || reviewWithdrawal.isPending || manualRefund.isPending;

  function invalidateTransactions(id?: string) {
    void queryClient.invalidateQueries({
      predicate: (query) => query.queryKey[0] === getListAdminTransactionsQueryKey(params)[0],
    });
    if (id) void queryClient.invalidateQueries({ queryKey: getGetAdminTransactionQueryKey(id) });
  }

  function checkProvider(transaction: AdminProviderTransaction) {
    setCheckingId(transaction.id);
    setActionError('');
    setNotice('');
    verify.mutate({ id: transaction.id }, {
      onSuccess: (result) => {
        setCheckingId(null);
        setNotice(result.message || 'Le statut a été actualisé depuis le prestataire.');
        invalidateTransactions(transaction.id);
      },
      onError: (error) => {
        setCheckingId(null);
        setActionError(safeError(error));
        invalidateTransactions(transaction.id);
      },
    });
  }

  async function copyValue(key: string, value: unknown) {
    try {
      await navigator.clipboard.writeText(typeof value === 'string' ? value : JSON.stringify(value, null, 2));
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(''), 1600);
    } catch {
      setActionError('La copie a échoué. Vérifiez les autorisations du navigateur.');
    }
  }

  function openTransaction(transaction: AdminProviderTransaction) {
    setSelectedId(transaction.id);
    setNotice('');
    setActionError('');
    setNote('');
    setTransferReference('');
  }

  function closeDetails() {
    setSelectedId(null);
    setNote('');
    setTransferReference('');
    setActionError('');
    setNotice('');
  }

  function updateSellerPayout(nextStatus: 'completed' | 'rejected') {
    if (!detail || !note.trim() || note.trim().length < 3) {
      setActionError('Ajoutez une note administrative d’au moins 3 caractères.');
      return;
    }
    const transaction = detail.transaction;
    if (nextStatus === 'completed' && transferReference.trim().length < 3) {
      setActionError('Saisissez la référence externe du virement effectué.');
      return;
    }
    reviewWithdrawal.mutate({
      id: transaction.id.slice('withdrawal-'.length),
      data: {
        status: nextStatus,
        note: note.trim(),
        ...(nextStatus === 'completed'
          ? { transferConfirmed: true, transferReference: transferReference.trim() }
          : {}),
      },
    }, {
      onSuccess: () => {
        setNotice(nextStatus === 'completed' ? 'Le retrait a été marqué comme payé.' : 'Le retrait a été rejeté et la réserve a été libérée.');
        invalidateTransactions(transaction.id);
        void detailQuery.refetch();
      },
      onError: (error) => setActionError(safeError(error)),
    });
  }

  function confirmManualRefund() {
    if (!detail || !note.trim() || note.trim().length < 3 || transferReference.trim().length < 3) {
      setActionError('Ajoutez une note et la référence du virement manuel confirmé.');
      return;
    }
    manualRefund.mutate({
      id: detail.transaction.id.slice('refund-'.length),
      data: {
        note: note.trim(),
        transferConfirmed: true,
        transferReference: transferReference.trim(),
      },
    }, {
      onSuccess: () => {
        setNotice('Le remboursement manuel est enregistré.');
        invalidateTransactions(detail.transaction.id);
        void detailQuery.refetch();
      },
      onError: (error) => setActionError(safeError(error)),
    });
  }

  const selectedTransaction = detail?.transaction;
  const canCheckSelected = Boolean(selectedTransaction && selectedTransaction.providerId !== 'manual');
  const canCompleteWithdrawal = Boolean(
    canManageWithdrawals
    &&
    selectedTransaction?.sourceType === 'seller_payout'
    && ['requested', 'processing', 'pending_review'].includes(selectedTransaction.localStatus)
    && (selectedTransaction.providerId === 'manual' || selectedTransaction.providerStatus === 'completed'),
  );
  const canRejectWithdrawal = Boolean(
    canManageWithdrawals
    &&
    selectedTransaction?.sourceType === 'seller_payout'
    && ['requested', 'processing', 'pending_review'].includes(selectedTransaction.localStatus)
    && (selectedTransaction.providerId === 'manual' || selectedTransaction.providerStatus === 'failed'),
  );
  const canManuallyRefund = Boolean(
    selectedTransaction?.sourceType === 'refund_payout'
    && detail?.manualFallbackAvailable
    && selectedTransaction.providerStatus === 'failed'
    && selectedTransaction.lastCheckedAt,
  );

  return <main className="transactions-page" data-testid="page-admin-transactions">
    <header className="tx-head">
      <div><span className="eyebrow">Trésorerie · TEKO</span><h1>Transactions</h1><p>Suivez les payins et payouts, rapprochez les statuts fournisseurs et consultez les réponses techniques.</p></div>
      <div className="tx-live"><i />Actualisation automatique · 30 s</div>
    </header>

    <div className="tx-safety" role="note"><ShieldCheck size={16} /><span>Un contrôle interroge le fournisseur sans créer de nouveau versement. Les paiements incertains ne sont jamais renvoyés avec une nouvelle référence.</span></div>
    {!canManage && <div className="tx-readonly">Consultation seule. La permission Finance · gestion est nécessaire pour vérifier les statuts ou traiter un payout.</div>}
    {notice && !selectedId && <div className="tx-feedback" role="status"><Check size={14} />{notice}</div>}
    {actionError && !selectedId && <div className="tx-feedback is-error" role="alert"><AlertCircle size={14} />{actionError}</div>}

    <section className="surface section-card tx-list">
      <div className="section-title"><div><h2>Payins et payouts</h2><p>{listQuery.isLoading ? 'Chargement…' : `${total.toLocaleString('fr-FR')} opération${total === 1 ? '' : 's'} trouvée${total === 1 ? '' : 's'}`}</p></div><button className="btn btn-small" type="button" onClick={() => listQuery.refetch()} disabled={listQuery.isFetching}><RefreshCw size={12} />{listQuery.isFetching ? 'Actualisation…' : 'Actualiser'}</button></div>

      <div className="tx-toolbar">
        <label className="tx-search"><Search size={15} /><input type="search" value={search} placeholder="Référence, boutique, opérateur…" aria-label="Rechercher une transaction" onChange={(event) => { setSearch(event.target.value); setPage(1); }} /></label>
        <label>Flux<select value={kind} onChange={(event) => { setKind(event.target.value as Kind); setPage(1); }}><option value="all">Tous</option><option value="payin">Payins</option><option value="payout">Payouts</option></select></label>
        <label>Statut<select value={status} onChange={(event) => { setStatus(event.target.value as Status); setPage(1); }}><option value="all">Tous</option><option value="pending">En attente</option><option value="pending_review">À examiner</option><option value="completed">Terminé</option><option value="failed">Échec</option></select></label>
      </div>

      {listQuery.isError
        ? <div className="tx-empty tx-error"><AlertCircle size={18} /><strong>Liste indisponible</strong><p>{safeError(listQuery.error)}</p><button className="btn btn-small" type="button" onClick={() => listQuery.refetch()}>Réessayer</button></div>
        : listQuery.isLoading
          ? <div className="tx-loading">{[0, 1, 2].map((item) => <i key={item} />)}</div>
          : transactions.length === 0
            ? <div className="tx-empty"><Search size={18} /><strong>Aucune transaction trouvée</strong><p>Modifiez la recherche ou les filtres.</p></div>
            : <div className="tx-table-wrap"><table className="tx-table"><thead><tr><th>Référence / date</th><th>Type / canal</th><th>Montant</th><th>Statut TEKO</th><th>Statut fournisseur</th><th>Cause signalée</th><th></th></tr></thead><tbody>
              {transactions.map((transaction) => <tr key={transaction.id} data-testid={`row-admin-transaction-${transaction.id}`}>
                <td data-label="Référence / date"><strong className="mono">{transaction.localReference}</strong><small>{formatDate(transaction.createdAt)}</small>{transaction.relatedReference && <small>{transaction.relatedReference}</small>}</td>
                <td data-label="Type / canal"><span className="tx-kind">{transaction.type === 'payment' ? <ArrowDownLeft size={13} /> : <ArrowUpRight size={13} />}{sourceLabel[transaction.sourceType]}</span><small>{transaction.operatorId || 'Canal non renseigné'} · {transaction.providerId} · {transaction.countryCode}</small></td>
                <td data-label="Montant"><strong>{money(transaction.amountXof)}</strong><small>{transaction.maskedPhone}</small></td>
                <td data-label="Statut TEKO"><span className={`status-pill ${statusTone(transaction.localStatus)}`}>{humanize(transaction.localStatus)}</span><small>Mis à jour {formatDate(transaction.updatedAt)}</small></td>
                <td data-label="Statut fournisseur"><span className={`status-pill ${statusTone(transaction.providerStatus)}`}>{humanize(transaction.providerStatus)}</span>{transaction.providerReference && <small className="mono">{transaction.providerReference}</small>}</td>
                <td data-label="Cause signalée">{transaction.lastError ? <span className="tx-error-text" title={transaction.lastError}>{transaction.lastError}{transaction.lastErrorCode ? ` · ${transaction.lastErrorCode}` : ''}</span> : <small>—</small>}</td>
                <td data-label="Détails"><button className="btn btn-small" type="button" onClick={() => openTransaction(transaction)}>Voir détails</button></td>
              </tr>)}
            </tbody></table></div>}
      {!listQuery.isError && transactions.length > 0 && <div className="tx-pagination"><span>Page {list?.page ?? page} · {transactions.length} sur {total}</span><div><button className="btn btn-small" type="button" disabled={page <= 1 || listQuery.isFetching} onClick={() => setPage((value) => Math.max(1, value - 1))}>Précédent</button><button className="btn btn-small" type="button" disabled={transactions.length < 25 || page * 25 >= total || listQuery.isFetching} onClick={() => setPage((value) => value + 1)}>Suivant</button></div></div>}
    </section>

    {selectedId && <div className="tx-overlay" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) closeDetails(); }}>
      <section className="tx-drawer" role="dialog" aria-modal="true" aria-labelledby="tx-detail-title">
        <header className="tx-drawer-head"><div><span className="eyebrow">Dossier de transaction</span><h2 id="tx-detail-title">Détails techniques</h2></div><button className="tx-close" type="button" aria-label="Fermer" onClick={closeDetails}><X size={19} /></button></header>
        {detailQuery.isLoading ? <div className="tx-detail-loading"><i /><i /><i /></div>
          : detailQuery.isError || !detail
            ? <div className="tx-empty tx-error"><AlertCircle size={18} /><strong>Détails indisponibles</strong><p>{detailQuery.error ? safeError(detailQuery.error) : 'La transaction n’a pas été trouvée.'}</p><button className="btn btn-small" type="button" onClick={() => detailQuery.refetch()}>Réessayer</button></div>
            : <>
              <div className="tx-drawer-content">
                <section className="tx-detail-card">
                  <div className="tx-detail-title"><div><span className="tx-kind">{selectedTransaction?.type === 'payment' ? <ArrowDownLeft size={13} /> : <ArrowUpRight size={13} />}{sourceLabel[selectedTransaction!.sourceType]}</span><h3 className="mono">{selectedTransaction?.localReference}</h3></div><button className="btn btn-small" type="button" onClick={() => void copyValue('summary', selectedTransaction)}><Clipboard size={12} />{copiedKey === 'summary' ? 'Copié' : 'Copier'}</button></div>
                  <dl className="tx-detail-grid">
                    <div><dt>Montant</dt><dd>{money(selectedTransaction!.amountXof)}</dd></div>
                    <div><dt>Prestataire</dt><dd>{humanize(selectedTransaction!.providerId)}</dd></div>
                    <div><dt>Opérateur / pays</dt><dd>{selectedTransaction!.operatorId || '—'} · {selectedTransaction!.countryCode}</dd></div>
                    <div><dt>Téléphone masqué</dt><dd>{selectedTransaction!.maskedPhone}</dd></div>
                    <div><dt>Référence liée</dt><dd>{selectedTransaction!.relatedReference || '—'}</dd></div>
                    <div><dt>Créée / modifiée</dt><dd>{formatDate(selectedTransaction!.createdAt)}<br />{formatDate(selectedTransaction!.updatedAt)}</dd></div>
                    <div><dt>Référence prestataire</dt><dd className="mono">{selectedTransaction!.providerReference || '—'}</dd></div>
                    <div><dt>ID prestataire</dt><dd className="mono">{selectedTransaction!.providerTransactionId || '—'}</dd></div>
                    <div><dt>Statut TEKO</dt><dd><span className={`status-pill ${statusTone(selectedTransaction!.localStatus)}`}>{humanize(selectedTransaction!.localStatus)}</span></dd></div>
                    <div><dt>Statut prestataire</dt><dd><span className={`status-pill ${statusTone(selectedTransaction!.providerStatus)}`}>{humanize(selectedTransaction!.providerStatus)}</span></dd></div>
                    <div><dt>Dernière vérification</dt><dd>{formatDate(selectedTransaction!.lastCheckedAt)}</dd></div>
                    <div><dt>Code d’erreur</dt><dd className="mono">{selectedTransaction!.lastErrorCode || detail.providerData.failureCode?.toString() || '—'}</dd></div>
                  </dl>
                  {selectedTransaction?.lastError && <div className="tx-provider-error"><AlertCircle size={15} /><div><strong>Erreur réelle retournée</strong><p>{selectedTransaction.lastError}</p></div></div>}
                </section>

                {canManage && <section className="tx-actions-card">
                  <div className="tx-action-heading"><Clock3 size={16} /><div><strong>Rapprochement et traitement</strong><span>Les changements de statut restent protégés par les règles de paiement serveur.</span></div></div>
                  <div className="tx-action-buttons">
                    <button className="btn btn-primary" type="button" onClick={() => checkProvider(selectedTransaction!)} disabled={busy || !canCheckSelected}>
                      <RefreshCw size={13} className={checkingId === selectedTransaction?.id ? 'tx-spin' : ''} />
                      {checkingId === selectedTransaction?.id ? 'Vérification…' : selectedTransaction?.sourceType === 'refund_payout' ? 'Vérifier le payout' : 'Vérifier chez le fournisseur'}
                    </button>
                    {selectedTransaction?.providerId === 'manual' && <small>Opération manuelle : aucun statut automatique n’est disponible.</small>}
                  </div>
                  {['seller_payout'].includes(selectedTransaction!.sourceType) && (canCompleteWithdrawal || canRejectWithdrawal) && <div className="tx-review-form">
                    <label>Note administrative<input value={note} onChange={(event) => setNote(event.target.value)} maxLength={500} placeholder="Motif ou contrôle effectué" /></label>
                    {canCompleteWithdrawal && <label>Référence externe du virement<input value={transferReference} onChange={(event) => setTransferReference(event.target.value)} maxLength={160} placeholder="Référence du virement" /></label>}
                    <div className="tx-action-buttons">
                      {canCompleteWithdrawal && <button className="btn btn-primary" type="button" disabled={busy} onClick={() => updateSellerPayout('completed')}>Confirmer le payout</button>}
                      {canRejectWithdrawal && <button className="btn btn-danger-outline" type="button" disabled={busy} onClick={() => updateSellerPayout('rejected')}>Rejeter et libérer la réserve</button>}
                    </div>
                  </div>}
                  {canManuallyRefund && <div className="tx-review-form">
                    <p className="tx-warning">Le fournisseur a confirmé l’échec. Vérifiez la configuration du payout manuel, puis saisissez la référence du virement réellement exécuté.</p>
                    <label>Note administrative<input value={note} onChange={(event) => setNote(event.target.value)} maxLength={500} placeholder="Motif du remboursement manuel" /></label>
                    <label>Référence externe du virement<input value={transferReference} onChange={(event) => setTransferReference(event.target.value)} maxLength={160} placeholder="Référence du virement" /></label>
                    <button className="btn btn-primary" type="button" disabled={busy} onClick={confirmManualRefund}>Confirmer le remboursement manuel</button>
                  </div>}
                  {actionError && <div className="tx-feedback is-error" role="alert"><AlertCircle size={14} />{actionError}</div>}
                  {notice && <div className="tx-feedback" role="status"><Check size={14} />{notice}</div>}
                </section>}

                <section className="tx-technical">
                  <div className="tx-section-label"><FileJson2 size={15} /><div><strong>Corps API du prestataire</strong><span>Les numéros de téléphone et champs secrets sont masqués dans cette vue.</span></div></div>
                  <JsonPanel title="Requête envoyée" value={detail.requestBody} copied={copiedKey === 'request'} onCopy={() => void copyValue('request', detail.requestBody)} emptyText="Non enregistré pour cette ancienne transaction. Les nouvelles opérations enregistrent le corps expurgé." />
                  <JsonPanel title="Réponse reçue" value={detail.responseBody} copied={copiedKey === 'response'} onCopy={() => void copyValue('response', detail.responseBody)} emptyText="Aucun corps de réponse sauvegardé pour cette transaction." />
                  <JsonPanel title="Données fournisseur stockées" value={detail.providerData} copied={copiedKey === 'provider-data'} onCopy={() => void copyValue('provider-data', detail.providerData)} emptyText="Aucune donnée fournisseur complémentaire." />
                </section>

                <section className="tx-history">
                  <div className="tx-section-label"><Clock3 size={15} /><div><strong>Historique des statuts</strong><span>Événements connus par TEKO</span></div></div>
                  {detail.events.length
                    ? <ol>{detail.events.map((event, index) => <li key={`${event.eventType}-${event.createdAt}-${index}`}><i /><div><strong>{humanize(event.eventType)}</strong><span>{event.previousStatus ? `${humanize(event.previousStatus)} → ` : ''}{humanize(event.nextStatus)}</span>{event.note && <p>{event.note}</p>}{event.providerReference && <small className="mono">Réf. {event.providerReference}</small>}<time>{formatDate(event.createdAt)}</time></div></li>)}</ol>
                    : <p className="tx-empty-body">Aucun événement historique n’a été enregistré pour cette transaction.</p>}
                </section>
              </div>
            </>}
      </section>
    </div>}

    <style>{`
      .transactions-page{display:grid;gap:14px;max-width:1480px;margin:0 auto;min-width:0}
      .tx-head{display:flex;align-items:flex-end;justify-content:space-between;gap:16px}.tx-head h1{margin:6px 0;font:800 clamp(27px,3vw,36px)/1.08 'Manrope',sans-serif;letter-spacing:-.05em}.tx-head p{margin:0;color:hsl(var(--muted-foreground));font-size:12px;line-height:1.55}
      .tx-live{display:flex;align-items:center;gap:7px;color:hsl(var(--muted-foreground));font-size:10px;white-space:nowrap}.tx-live i{width:7px;height:7px;border-radius:50%;background:#168447}
      .tx-safety,.tx-readonly,.tx-feedback{display:flex;align-items:flex-start;gap:9px;padding:11px 13px;border:1px solid hsl(var(--primary)/.18);border-radius:9px;background:hsl(var(--primary)/.045);color:hsl(var(--primary));font-size:10px;line-height:1.5}.tx-safety svg,.tx-feedback svg{flex:none;margin-top:1px}.tx-readonly{display:block;color:hsl(var(--muted-foreground));border-color:hsl(var(--border));background:hsl(var(--muted)/.18)}.tx-feedback.is-error{color:#914336;border-color:#e6b6ac;background:#fff3f0}
      .tx-list{padding:19px;min-width:0}.tx-list .section-title{margin-bottom:14px}.tx-list .section-title h2{font-size:16px}.tx-list .section-title p{font-size:10px}
      .tx-toolbar{display:flex;align-items:flex-end;gap:10px;margin-bottom:14px}.tx-search{display:flex;align-items:center;gap:8px;min-width:220px;flex:1;padding:0 11px;border:1px solid hsl(var(--border));border-radius:8px;background:hsl(var(--background));color:hsl(var(--muted-foreground))}.tx-search input{width:100%;height:36px;border:0;outline:0;background:transparent;color:hsl(var(--foreground));font-size:11px}.tx-toolbar>label:not(.tx-search){display:grid;gap:5px;color:hsl(var(--muted-foreground));font-size:9px}.tx-toolbar select,.tx-review-form input{min-width:135px;height:36px;padding:0 10px;border:1px solid hsl(var(--border));border-radius:8px;background:hsl(var(--background));color:hsl(var(--foreground));font:inherit;font-size:10px}
      .tx-table-wrap{width:100%;overflow:auto;border:1px solid hsl(var(--border));border-radius:9px}.tx-table{width:100%;min-width:1090px;border-collapse:collapse}.tx-table th{text-align:left;padding:10px 11px;background:hsl(var(--muted)/.35);color:hsl(var(--muted-foreground));font-size:9px;font-weight:700;white-space:nowrap}.tx-table td{padding:11px;border-top:1px solid hsl(var(--border));vertical-align:top;font-size:10px}.tx-table td>strong,.tx-table td>small{display:block}.tx-table td>strong{font-size:10px}.tx-table td>small{margin-top:4px;color:hsl(var(--muted-foreground));font-size:9px;line-height:1.4;overflow-wrap:anywhere}.tx-kind{display:inline-flex;align-items:center;gap:5px;color:hsl(var(--foreground));font-size:10px;font-weight:650}.tx-kind svg{color:hsl(var(--primary))}.tx-error-text{display:block;max-width:190px;color:#9d4c3d;font-size:9px;line-height:1.45;overflow-wrap:anywhere}.tx-table .mono,.tx-detail-card .mono{font-family:var(--app-font-mono);overflow-wrap:anywhere}.tx-table .status-pill{margin-bottom:3px}
      .tx-empty{display:grid;justify-items:center;gap:6px;padding:36px 15px;text-align:center;color:hsl(var(--muted-foreground));font-size:10px}.tx-empty svg{color:hsl(var(--primary))}.tx-empty strong{color:hsl(var(--foreground));font-size:12px}.tx-empty p{margin:0;max-width:410px;line-height:1.55}.tx-error svg{color:#ae5947}
      .tx-loading{display:grid;gap:9px;padding:15px}.tx-loading i,.tx-detail-loading i{height:34px;border-radius:7px;background:linear-gradient(90deg,hsl(var(--muted)/.35),hsl(var(--muted)/.7),hsl(var(--muted)/.35));background-size:200% 100%;animation:tx-sheen 1.4s infinite}.tx-pagination{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-top:13px;color:hsl(var(--muted-foreground));font-size:9px}.tx-pagination>div{display:flex;gap:7px}@keyframes tx-sheen{to{background-position:-200% 0}}
      .tx-overlay{position:fixed;z-index:1000;inset:0;display:flex;justify-content:flex-end;background:rgba(16,24,21,.42);backdrop-filter:blur(2px)}.tx-drawer{display:flex;flex-direction:column;width:min(760px,100%);height:100dvh;background:hsl(var(--background));box-shadow:-12px 0 36px rgba(0,0,0,.16);overflow:hidden}.tx-drawer-head{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:20px 22px;border-bottom:1px solid hsl(var(--border));background:hsl(var(--card))}.tx-drawer-head h2{margin:5px 0 0;font:750 20px 'Manrope',sans-serif;letter-spacing:-.03em}.tx-close{width:34px;height:34px;display:grid;place-items:center;border:1px solid hsl(var(--border));border-radius:8px;background:transparent;color:hsl(var(--foreground));cursor:pointer}.tx-drawer-content{display:grid;align-content:start;gap:12px;padding:15px 18px 30px;overflow:auto}.tx-detail-card,.tx-actions-card,.tx-technical,.tx-history{padding:15px;border:1px solid hsl(var(--border));border-radius:10px;background:hsl(var(--card));box-shadow:0 2px 9px rgba(10,30,20,.035)}.tx-detail-title{display:flex;justify-content:space-between;align-items:flex-start;gap:12px}.tx-detail-title h3{margin:7px 0 12px;font-size:15px;overflow-wrap:anywhere}.tx-detail-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:11px;margin:0}.tx-detail-grid>div{min-width:0}.tx-detail-grid dt{margin-bottom:4px;color:hsl(var(--muted-foreground));font-size:9px}.tx-detail-grid dd{margin:0;font-size:10px;font-weight:600;line-height:1.5;overflow-wrap:anywhere}
      .tx-provider-error{display:flex;gap:9px;margin-top:13px;padding:10px;border:1px solid #edc5be;border-radius:8px;background:#fff5f2;color:#9c4c3e}.tx-provider-error svg{flex:none;margin-top:1px}.tx-provider-error strong{font-size:10px}.tx-provider-error p{margin:4px 0 0;font-size:10px;line-height:1.45;overflow-wrap:anywhere}
      .tx-action-heading,.tx-section-label{display:flex;align-items:flex-start;gap:9px}.tx-action-heading svg,.tx-section-label svg{flex:none;color:hsl(var(--primary));margin-top:1px}.tx-action-heading div,.tx-section-label div{display:grid;gap:3px;min-width:0}.tx-action-heading strong,.tx-section-label strong{font-size:11px}.tx-action-heading span,.tx-section-label span{color:hsl(var(--muted-foreground));font-size:9px;line-height:1.4}.tx-action-buttons{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-top:12px}.tx-action-buttons small{color:hsl(var(--muted-foreground));font-size:9px}.tx-review-form{display:grid;gap:9px;margin-top:13px;padding-top:13px;border-top:1px solid hsl(var(--border))}.tx-review-form label{display:grid;gap:5px;color:hsl(var(--muted-foreground));font-size:9px}.tx-review-form input{width:100%;min-width:0}.tx-warning{margin:0;padding:9px 10px;border-radius:7px;background:#fff4e8;color:#895d24;font-size:9px;line-height:1.5}.btn-danger-outline{border-color:#dfaaa0!important;color:#a74c3f!important;background:transparent!important}
      .tx-technical{display:grid;gap:10px}.tx-json-panel{min-width:0;border:1px solid hsl(var(--border));border-radius:8px;overflow:hidden}.tx-json-heading{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:8px 10px;background:hsl(var(--muted)/.28)}.tx-json-heading h3{display:flex;align-items:center;gap:6px;margin:0;font-size:10px}.tx-json-heading h3 svg{color:hsl(var(--primary))}.tx-json-panel pre{max-height:290px;overflow:auto;margin:0;padding:10px;background:#111916;color:#d8e9df;font:9px/1.55 var(--app-font-mono);white-space:pre-wrap;overflow-wrap:anywhere}.tx-empty-body{margin:0;padding:11px;color:hsl(var(--muted-foreground));font-size:9px;line-height:1.5}
      .tx-history ol{display:grid;gap:0;margin:12px 0 0;padding:0;list-style:none}.tx-history li{position:relative;display:grid;grid-template-columns:13px minmax(0,1fr);gap:9px;padding-bottom:14px}.tx-history li:not(:last-child)::before{content:'';position:absolute;left:5px;top:11px;bottom:0;width:1px;background:hsl(var(--border))}.tx-history li>i{position:relative;z-index:1;width:11px;height:11px;border:2px solid hsl(var(--primary));border-radius:50%;background:hsl(var(--card))}.tx-history li>div{display:grid;gap:3px}.tx-history li strong{font-size:10px}.tx-history li span,.tx-history li p,.tx-history li small,.tx-history li time{font-size:9px;color:hsl(var(--muted-foreground));line-height:1.45;overflow-wrap:anywhere}.tx-history li p{margin:1px 0}.tx-spin{animation:tx-spin .9s linear infinite}@keyframes tx-spin{to{transform:rotate(360deg)}}.tx-detail-loading{display:grid;gap:10px;padding:18px}
      @media(max-width:760px){.tx-head{align-items:flex-start;flex-direction:column}.tx-live{white-space:normal}.tx-toolbar{align-items:stretch;flex-wrap:wrap}.tx-search{flex-basis:100%}.tx-toolbar>label:not(.tx-search){flex:1}.tx-toolbar select{width:100%}.tx-list{padding:14px}.tx-table-wrap{overflow:visible;border:0}.tx-table{display:block;min-width:0}.tx-table thead{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0,0,0,0)}.tx-table tbody{display:grid;gap:9px}.tx-table tr{display:grid;overflow:hidden;border:1px solid hsl(var(--border));border-radius:9px;background:hsl(var(--card))}.tx-table td{display:grid;grid-template-columns:minmax(90px,.4fr) minmax(0,1fr);gap:8px;padding:9px 10px;border-top:0;border-bottom:1px solid hsl(var(--border));overflow-wrap:anywhere}.tx-table td:last-child{border:0}.tx-table td::before{content:attr(data-label);color:hsl(var(--muted-foreground));font-size:9px;font-weight:650}.tx-table td>*{min-width:0;max-width:100%}.tx-table td .btn{width:100%;justify-content:center}.tx-table td .tx-error-text{max-width:none}.tx-pagination{align-items:flex-start;flex-direction:column}.tx-pagination>div{width:100%}.tx-pagination .btn{flex:1}.tx-overlay{align-items:flex-end}.tx-drawer{width:100%;height:94dvh;border-radius:16px 16px 0 0}.tx-drawer-head{padding:15px 17px}.tx-drawer-content{padding:12px 12px 25px}.tx-detail-card,.tx-actions-card,.tx-technical,.tx-history{padding:12px}.tx-detail-grid{gap:10px}.tx-action-buttons .btn{flex:1}.tx-readonly{font-size:9px}}
      @media(max-width:420px){.tx-detail-grid{grid-template-columns:1fr}.tx-toolbar>label:not(.tx-search){font-size:8px}.tx-table td{grid-template-columns:minmax(78px,.35fr) minmax(0,1fr)}}
    `}</style>
  </main>;
}
