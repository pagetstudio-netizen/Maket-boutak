import { useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  AlertCircle, ArrowDownUp, Check, CircleHelp, Clock3, LockKeyhole, RefreshCw,
  Route, Save, Search, ShieldCheck, Smartphone, WalletCards,
} from 'lucide-react';
import {
  getGetAdminPaymentProviderConfigQueryKey,
  getListAdminProviderTransactionsQueryKey,
  useGetAdminPaymentProviderConfig,
  useListAdminProviderTransactions,
  useUpdateAdminPaymentProviderConfig,
  useVerifyAdminProviderTransaction,
} from '@workspace/api-client-react';
import type {
  AdminPaymentProviderConfig,
  AdminPaymentProviderRoute,
  AdminPaymentProviderTarget,
  AdminProviderTransaction,
  AdminProviderTransactionPage,
  ListAdminProviderTransactionsParams,
} from '@workspace/api-client-react';

type PaymentProvidersPageProps = { canManage: boolean };
type Flow = 'payment' | 'withdrawal';
type TxType = 'all' | Flow;
type TxStatus = 'all' | 'pending' | 'pending_review' | 'completed' | 'failed';
type SafePage<T> = { items: T[]; page?: number; pageSize?: number; total?: number };

const flowLabel: Record<Flow, string> = { payment: 'Encaissement', withdrawal: 'Retrait' };
const statusTone = (status: string) => {
  const normalized = status.toLowerCase();
  if (['completed', 'paid', 'success', 'succeeded'].includes(normalized)) return 'status-good';
  if (['failed', 'error', 'rejected'].includes(normalized)) return 'status-bad';
  if (['pending', 'pending_review', 'processing', 'unknown'].includes(normalized)) return 'status-warn';
  return 'status-neutral';
};
const providerBrandPattern = /\bfeexpay\b|\bgombo(?:\s*(?:\+|plus))|\bgumbo(?:\s*(?:\+|plus))/gi;
const hideProviderBrand = (value: string) => value.replace(providerBrandPattern, 'la plateforme de paiement');
const label = (value: string | null | undefined) => (value || 'Non renseigné').replaceAll('_', ' ').replace(/^\w/, (c) => c.toLocaleUpperCase('fr-FR'));
const money = (amount: number) => `${new Intl.NumberFormat('fr-FR').format(amount)} F CFA`;
const formatDate = (value: string | null | undefined) => {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '—' : new Intl.DateTimeFormat('fr-FR', { dateStyle: 'medium', timeStyle: 'short' }).format(date);
};
const safeError = (error: unknown) => {
  const value = error as { message?: string; status?: number; data?: { message?: string; error?: string }; response?: { status?: number; data?: { message?: string; error?: string } } };
  const status = value?.status ?? value?.response?.status;
  if (status === 401 || status === 403) return 'Accès refusé. Vérifiez votre session et vos habilitations.';
  return hideProviderBrand(value?.data?.message ?? value?.data?.error ?? value?.response?.data?.message ?? value?.response?.data?.error ?? value?.message ?? 'Le service est momentanément indisponible.');
};
const asRecord = (value: unknown): Record<string, unknown> => value && typeof value === 'object' ? value as Record<string, unknown> : {};
const safeItems = <T,>(value: unknown): SafePage<T> => {
  const record = asRecord(value);
  const nested = asRecord(record.data);
  const items = Array.isArray(record.items) ? record.items : Array.isArray(nested.items) ? nested.items : [];
  return {
    items: items as T[],
    page: typeof record.page === 'number' ? record.page : typeof nested.page === 'number' ? nested.page : undefined,
    pageSize: typeof record.pageSize === 'number' ? record.pageSize : typeof nested.pageSize === 'number' ? nested.pageSize : undefined,
    total: typeof record.total === 'number' ? record.total : typeof nested.total === 'number' ? nested.total : undefined,
  };
};

function ProviderSkeleton() {
  return <main className="providers-page" data-testid="loading-payment-providers" aria-label="Chargement des prestataires">
    <div className="surface section-card"><div className="skeleton" style={{ width: 210, height: 19 }} /><div className="skeleton" style={{ width: '58%', marginTop: 12 }} /></div>
    <div className="providers-skeleton-grid">{[0, 1, 2].map((n) => <div className="surface section-card" key={n}><div className="skeleton" style={{ width: '45%', height: 15 }} /><div className="skeleton" style={{ width: '80%', marginTop: 18 }} /><div className="skeleton" style={{ width: '62%', marginTop: 12 }} /></div>)}</div>
    <div className="surface section-card">{[0, 1, 2, 3].map((n) => <div className="skeleton" key={n} style={{ height: 34, margin: '12px 0' }} />)}</div>
  </main>;
}

export default function PaymentProvidersPage({ canManage }: PaymentProvidersPageProps) {
  const queryClient = useQueryClient();
  const configKey = getGetAdminPaymentProviderConfigQueryKey();
  const configQuery = useGetAdminPaymentProviderConfig({ query: { queryKey: configKey } });
  const update = useUpdateAdminPaymentProviderConfig();
  const verify = useVerifyAdminProviderTransaction();
  const configResponse = configQuery.data;
  const config = (configResponse as unknown as { config?: AdminPaymentProviderConfig } | undefined)?.config;
  const providers = config?.providers ?? [];
  const targets = config?.targets ?? [];
  const providerLabels = useMemo<Map<string, string>>(() => new Map(
    providers
      .filter((provider) => provider.id !== 'manual')
      .map((provider, index) => [provider.id, `Passerelle ${index + 1}`]),
  ), [providers]);
  const providerLabel = (id: string | null | undefined) => id === 'manual'
    ? 'Traitement manuel'
    : providerLabels.get(id || '') || 'Passerelle de paiement';

  const [routeDraft, setRouteDraft] = useState<AdminPaymentProviderRoute[] | null>(null);
  const [search, setSearch] = useState('');
  const [type, setType] = useState<TxType>('all');
  const [status, setStatus] = useState<TxStatus>('all');
  const [page, setPage] = useState(1);
  const [saveError, setSaveError] = useState('');
  const [saveNotice, setSaveNotice] = useState('');
  const [verifyNotice, setVerifyNotice] = useState<{ id: string; text: string; error: boolean } | null>(null);
  const [checkingId, setCheckingId] = useState<string | null>(null);

  const routes = routeDraft ?? config?.routes ?? [];
  const dirty = Boolean(routeDraft && JSON.stringify(routeDraft) !== JSON.stringify(config?.routes ?? []));
  const transactionParams = useMemo<ListAdminProviderTransactionsParams>(() => ({
    ...(search.trim() ? { search: search.trim() } : {}),
    type,
    status,
    page,
    pageSize: 25,
  }), [search, type, status, page]);
  const transactionQuery = useListAdminProviderTransactions(transactionParams, {
    query: {
      queryKey: getListAdminProviderTransactionsQueryKey(transactionParams),
      refetchInterval: 30000,
    },
  });
  const transactionPage = safeItems<AdminProviderTransaction>(transactionQuery.data as AdminProviderTransactionPage | undefined);
  const transactions = transactionPage.items;
  const total = transactionPage.total ?? transactions.length;
  function currentProvider(target: AdminPaymentProviderTarget, flow: Flow) {
    return routes.find((route) => route.countryCode === target.countryCode && route.operatorId === target.operatorId && route.flow === flow)?.providerId ?? 'manual';
  }
  function setRoute(target: AdminPaymentProviderTarget, flow: Flow, providerId: AdminPaymentProviderRoute['providerId']) {
    if (!canManage) return;
    setSaveError('');
    setSaveNotice('');
    setRouteDraft((existing) => {
      const source = existing ?? config?.routes ?? [];
      const filtered = source.filter((route) => !(route.countryCode === target.countryCode && route.operatorId === target.operatorId && route.flow === flow));
      return [...filtered, { countryCode: target.countryCode, operatorId: target.operatorId, flow, providerId }];
    });
  }
  function saveRoutes() {
    if (!canManage || !dirty || !routeDraft) return;
    setSaveError('');
    setSaveNotice('');
    update.mutate({ data: { routes: routeDraft } }, {
      onSuccess: () => {
        void queryClient.invalidateQueries({ queryKey: configKey });
        setRouteDraft(null);
        setSaveNotice('Les routes ont été enregistrées. Les opérations en cours ne sont pas relancées.');
      },
      onError: (error) => setSaveError(safeError(error)),
    });
  }
  function checkStatus(transaction: AdminProviderTransaction) {
    setCheckingId(transaction.id);
    setVerifyNotice(null);
    verify.mutate({ id: transaction.id }, {
      onSuccess: (result) => {
        setCheckingId(null);
        setVerifyNotice({ id: transaction.id, text: hideProviderBrand(result.message || 'Vérification terminée. Les statuts ont été actualisés.'), error: false });
        void queryClient.invalidateQueries({
          predicate: (query) => query.queryKey[0] === getListAdminProviderTransactionsQueryKey(transactionParams)[0],
        });
      },
      onError: (error) => {
        setCheckingId(null);
        setVerifyNotice({ id: transaction.id, text: hideProviderBrand(safeError(error)), error: true });
      },
    });
  }

  if (configQuery.isLoading && !config) return <ProviderSkeleton />;
  if (configQuery.isError || !config) return <main className="providers-page" data-testid="error-payment-providers">
    <header className="providers-head"><div><span className="eyebrow">Routage financier · TEKO</span><h1>Prestataires de paiement</h1><p>Configuration serveur et revue des références opérateur.</p></div></header>
    <section className="surface error-state"><div className="empty-mark"><AlertCircle size={19} /></div><h3>Configuration indisponible</h3><p>{configQuery.error ? safeError(configQuery.error) : 'Aucune configuration valide n’a été retournée.'}</p><button className="btn" type="button" onClick={() => configQuery.refetch()} data-testid="button-retry-payment-providers"><RefreshCw size={13} /> Réessayer</button></section>
  </main>;

  const supportedTargetCount = targets.filter((target) => target.acceptsPayment || target.acceptsWithdrawal).length;
  const configuredProviderCount = providers.filter((provider) => provider.configured).length;

  return <main className="providers-page" data-testid="page-payment-providers">
    <header className="providers-head">
      <div><span className="eyebrow">Routage financier · TEKO</span><h1>Prestataires de paiement</h1><p>Choisissez le prestataire par opérateur et suivez les références sans déplacer les fonds.</p></div>
      <div className="providers-version" data-testid="text-provider-config-version"><span>Version de configuration</span><strong>v{config.configurationVersion}</strong></div>
    </header>

    <div className="providers-notice" role="note" data-testid="notice-provider-manual-review"><ShieldCheck size={16} /><div><strong>Routage manuel contrôlé</strong><span>Un changement de route n’exécute aucune opération. Les paiements et retraits incertains restent en revue administrative. Aucun nouvel essai ni versement n’est déclenché ici.</span></div></div>
    {!canManage && <div className="providers-feedback" role="status" data-testid="status-provider-read-only"><LockKeyhole size={15} /><span>Consultation seule. finance.manage est requis pour modifier les routes.</span></div>}
    {saveNotice && <div className="providers-feedback" role="status" data-testid="status-provider-save-success"><Check size={15} /><span>{saveNotice}</span></div>}
    {saveError && <div className="providers-feedback is-error" role="alert" data-testid="error-provider-save"><AlertCircle size={15} /><span>{saveError}</span><button type="button" onClick={() => setSaveError('')} aria-label="Fermer le message" data-testid="button-dismiss-provider-save-error">×</button></div>}

    <section className="providers-metrics" aria-label="État de la configuration">
      <article className="surface providers-metric" data-testid="metric-provider-coverage"><span>Opérateurs routables</span><strong>{supportedTargetCount}</strong><small>Selon les capacités déclarées</small><Route size={16} /></article>
      <article className="surface providers-metric" data-testid="metric-provider-ready"><span>Prestataires configurés</span><strong>{configuredProviderCount}<small> / {providers.length}</small></strong><small>Secrets conservés côté serveur</small><ShieldCheck size={16} /></article>
      <article className="surface providers-metric" data-testid="metric-provider-transactions"><span>Transactions affichées</span><strong>{transactionQuery.isLoading ? '—' : total}</strong><small>Actualisation automatique · 30 s</small><Clock3 size={16} /></article>
    </section>

    <section className="surface section-card" aria-labelledby="provider-readiness-heading" data-testid="section-provider-readiness">
      <div className="section-title"><div><h2 id="provider-readiness-heading"><WalletCards size={16} /> État des prestataires</h2><p>Les secrets et identifiants d’accès ne sont jamais exposés dans cette console.</p></div><span className="status-pill status-neutral">v{config.configurationVersion}</span></div>
      {providers.length ? <div className="provider-readiness-list">{providers.map((provider) => <article className="provider-readiness" key={provider.id} data-testid={`card-provider-readiness-${providerLabels.get(provider.id) || 'manual'}`}>
         <div className="provider-brand"><span className="provider-mark"><Smartphone size={16} /></span><div><strong>{providerLabel(provider.id)}</strong>{provider.mode && <small>{provider.mode === 'sandbox' ? 'Bac à sable' : provider.mode === 'live' ? 'Production' : 'Mode à configurer'}</small>}</div><span className={`status-pill ${provider.configured ? 'status-good' : 'status-warn'}`}>{provider.configured ? 'Configuré' : 'Non configuré'}</span></div>
        <div className="provider-checks">
           <span className={provider.webhookReady ? 'is-ready' : ''}><i />Webhook {provider.webhookReady ? 'prêt' : 'à vérifier'}</span>
           <span className={provider.callbackReady ? 'is-ready' : ''}><i />Callback {provider.callbackReady ? 'prêt' : 'à vérifier'}</span>
          <span className={provider.supportsPayment ? 'is-ready' : ''}><i />Encaissement {provider.supportsPayment ? 'pris en charge' : 'indisponible'}</span>
          <span className={provider.supportsWithdrawal ? 'is-ready' : ''}><i />Retrait {provider.supportsWithdrawal ? 'pris en charge' : 'indisponible'}</span>
        </div>
      </article>)}</div> : <div className="provider-inline-empty" data-testid="empty-provider-readiness"><CircleHelp size={15} />Aucun prestataire retourné par la configuration.</div>}
    </section>

    <section className="surface section-card" aria-labelledby="provider-routes-heading" data-testid="section-provider-routes">
      <div className="section-title"><div><h2 id="provider-routes-heading"><ArrowDownUp size={16} /> Routes par opérateur</h2><p>Le choix est indépendant pour l’encaissement et le retrait.</p></div></div>
      {targets.length ? <div className="provider-target-list">{targets.map((target) => {
        const targetKey = `${target.countryCode}-${target.operatorId}`;
        return <article className="provider-target" key={targetKey} data-testid={`card-provider-target-${targetKey}`}>
          <div className="provider-target-heading"><span className="provider-country-code">{target.countryCode}</span><div><strong>{target.operatorName}</strong><small>{target.countryName} · <span className="mono">{target.operatorId}</span></small></div></div>
          <div className="provider-flow-picks">
            {(['payment', 'withdrawal'] as Flow[]).map((flow) => {
              const accepts = flow === 'payment' ? target.acceptsPayment : target.acceptsWithdrawal;
              const selected = currentProvider(target, flow);
              return <label className="provider-flow" key={flow} htmlFor={`route-${targetKey}-${flow}`} data-testid={`row-provider-route-${targetKey}-${flow}`}>
                <span><strong>{flowLabel[flow]}</strong><small>{accepts ? `Actuellement : ${providerLabel(selected)}` : 'Non accepté par cet opérateur'}</small></span>
                <select id={`route-${targetKey}-${flow}`} className="select" value={selected} disabled={!canManage || !accepts || update.isPending} onChange={(event) => setRoute(target, flow, event.target.value as AdminPaymentProviderRoute['providerId'])} data-testid={`select-provider-route-${targetKey}-${flow}`}>
                  <option value="manual">Traitement manuel</option>
                  {providers.filter((provider) => provider.id !== 'manual').map((provider) => {
                    const ready = provider.configured && provider.webhookReady && provider.callbackReady;
                    const operatorSupported = provider.id !== 'feexpay'
                      || (target.countryCode === 'TG' && ['mixx', 'moov'].includes(target.operatorId));
                    const flowSupported = flow === 'payment' ? provider.supportsPayment : provider.supportsWithdrawal;
                    return <option key={provider.id} value={provider.id} disabled={!ready || !flowSupported || !operatorSupported}>{providerLabel(provider.id)}{!ready ? ' · configuration incomplète' : !operatorSupported ? ' · indisponible pour cet opérateur' : ''}</option>;
                  })}
                </select>
              </label>;
            })}
          </div>
        </article>;
      })}</div> : <div className="provider-empty" data-testid="empty-provider-targets"><div className="empty-mark"><Smartphone size={18} /></div><h3>Aucun opérateur disponible</h3><p>Ajoutez les opérateurs dans les paramètres de paiement avant de définir leurs routes.</p></div>}
      {canManage && <div className="provider-savebar" data-testid="provider-route-savebar"><span className="provider-save-context">{dirty ? <><i className="unsaved-dot" />Modifications non enregistrées</> : <><Check size={13} />Configuration à jour</>}</span><button className="btn btn-primary" type="button" onClick={saveRoutes} disabled={!dirty || update.isPending} data-testid="button-save-provider-routes"><Save size={14} />{update.isPending ? 'Enregistrement…' : 'Enregistrer les routes'}</button></div>}
    </section>

    <section className="surface section-card" aria-labelledby="provider-transactions-heading" data-testid="section-provider-transactions">
      <div className="section-title"><div><h2 id="provider-transactions-heading">Transactions prestataire</h2><p>Références locales et prestataire, statuts synchronisés et erreurs de traitement.</p></div><span className="transactions-refresh"><i className="provider-live-dot" />Actualisé automatiquement</span></div>
      <div className="toolbar provider-toolbar">
        <label className="search-field"><Search size={14} /><input className="field" type="search" placeholder="Référence, téléphone, identifiant…" value={search} onChange={(event) => { setSearch(event.target.value); setPage(1); }} aria-label="Rechercher des transactions" data-testid="input-provider-transaction-search" /></label>
        <label className="provider-filter-label">Flux<select className="select" value={type} onChange={(event) => { setType(event.target.value as TxType); setPage(1); }} aria-label="Filtrer par flux" data-testid="select-provider-transaction-type"><option value="all">Tous les flux</option><option value="payment">Encaissements</option><option value="withdrawal">Retraits</option></select></label>
        <label className="provider-filter-label">État<select className="select" value={status} onChange={(event) => { setStatus(event.target.value as TxStatus); setPage(1); }} aria-label="Filtrer par statut" data-testid="select-provider-transaction-status"><option value="all">Tous les états</option><option value="pending">En attente</option><option value="pending_review">À examiner</option><option value="completed">Terminé</option><option value="failed">Échec</option></select></label>
        <button type="button" className="btn btn-small" onClick={() => transactionQuery.refetch()} disabled={transactionQuery.isFetching} data-testid="button-refresh-provider-transactions"><RefreshCw size={12} />{transactionQuery.isFetching ? 'Actualisation…' : 'Actualiser'}</button>
      </div>
      {transactionQuery.isError ? <div className="page-error" role="alert" data-testid="error-provider-transactions"><AlertCircle size={14} /> {safeError(transactionQuery.error)} <button className="btn btn-small" type="button" onClick={() => transactionQuery.refetch()} data-testid="button-retry-provider-transactions">Réessayer</button></div>
        : transactionQuery.isLoading ? <div className="provider-tx-skeleton" data-testid="loading-provider-transactions">{[0, 1, 2, 3].map((row) => <div className="skeleton" key={row} />)}</div>
          : transactions.length === 0 ? <div className="provider-empty" data-testid="empty-provider-transactions"><div className="empty-mark"><Search size={18} /></div><h3>Aucune transaction trouvée</h3><p>Essayez une autre référence ou élargissez les filtres. Les opérations incertaines doivent être vérifiées avant toute décision.</p></div>
            : <div className="table-wrap provider-table-wrap"><table className="provider-table"><thead><tr><th>Référence / date</th><th>Flux & canal</th><th>Montant / téléphone</th><th>Statut local</th><th>Statut prestataire</th><th>Référence prestataire</th><th>Contrôle</th></tr></thead><tbody>
              {transactions.map((tx) => <tr key={tx.id} data-testid={`row-provider-transaction-${tx.id}`}>
                <td data-label="Référence / date"><div className="provider-cell-value"><strong className="cell-title mono">{tx.localReference || '—'}</strong><div className="cell-sub">{formatDate(tx.createdAt)}</div>{tx.relatedReference && <div className="cell-sub">Liée à {tx.relatedReference}</div>}</div></td>
                 <td data-label="Flux & canal"><div className="provider-cell-value"><span className="status-pill status-neutral">{flowLabel[tx.type]}</span><div className="cell-sub">{tx.countryCode} · {tx.operatorId} · {providerLabel(tx.providerId)}</div></div></td>
                <td data-label="Montant / téléphone"><div className="provider-cell-value"><strong className="cell-title">{money(tx.amountXof)}</strong><div className="cell-sub">{tx.maskedPhone || 'Téléphone non renseigné'}</div></div></td>
                <td data-label="Statut local"><div className="provider-cell-value"><span className={`status-pill ${statusTone(tx.localStatus)}`} data-testid={`status-provider-local-${tx.id}`}>{label(tx.localStatus)}</span><div className="cell-sub">Mis à jour {formatDate(tx.updatedAt)}</div></div></td>
                 <td data-label="Statut prestataire"><div className="provider-cell-value"><span className={`status-pill ${statusTone(tx.providerStatus || 'unknown')}`}>{label(tx.providerStatus)}</span>{tx.lastError && <div className="provider-last-error" title={hideProviderBrand(tx.lastError)}>{hideProviderBrand(tx.lastError)}</div>}</div></td>
                <td data-label="Référence prestataire"><div className="provider-cell-value"><span className="mono provider-reference">{tx.providerReference || '—'}</span><div className="cell-sub">{tx.providerTransactionId || 'ID prestataire non renseigné'}</div></div></td>
                <td data-label="Contrôle"><div className="provider-cell-value"><button className="btn btn-small" type="button" onClick={() => checkStatus(tx)} disabled={verify.isPending || checkingId === tx.id || tx.providerId === 'manual'} title={tx.providerId === 'manual' ? 'Aucun contrôle automatique pour un traitement manuel' : 'Interroger le statut actuel auprès du prestataire'} data-testid={`button-check-provider-status-${tx.id}`}><RefreshCw size={12} className={checkingId === tx.id ? 'provider-spin' : ''} />{checkingId === tx.id ? 'Vérification…' : 'Vérifier le statut'}</button>{tx.providerId === 'manual' && <div className="cell-sub">Revue manuelle uniquement</div>}{verifyNotice?.id === tx.id && <div className={`provider-check-result ${verifyNotice.error ? 'is-error' : ''}`} role={verifyNotice.error ? 'alert' : 'status'} data-testid={`status-provider-check-result-${tx.id}`}>{verifyNotice.text}</div>}</div></td>
              </tr>)}
            </tbody></table></div>}
      {!transactionQuery.isError && !transactionQuery.isLoading && transactions.length > 0 && <div className="pagination" data-testid="provider-transactions-pagination"><span>Page {transactionPage.page ?? page} · {transactions.length} affichée{transactions.length === 1 ? '' : 's'} sur {total}</span><div className="action-row"><button className="btn btn-small" type="button" onClick={() => setPage((current) => Math.max(1, current - 1))} disabled={page <= 1 || transactionQuery.isFetching} data-testid="button-provider-transactions-previous">Précédent</button><button className="btn btn-small" type="button" onClick={() => setPage((current) => current + 1)} disabled={transactions.length < 25 || page * 25 >= total || transactionQuery.isFetching} data-testid="button-provider-transactions-next">Suivant</button></div></div>}
    </section>

    <style>{`
      .providers-page{display:grid;gap:14px;max-width:1480px;margin:0 auto}.providers-page>*{min-width:0}
      .providers-head{display:flex;align-items:flex-end;justify-content:space-between;gap:18px;margin-bottom:3px}
      .providers-head h1{margin:6px 0;font:800 clamp(27px,3vw,36px)/1.08 'Manrope',sans-serif;letter-spacing:-.05em}
      .providers-head p{margin:0;color:hsl(var(--muted-foreground));font-size:12px}
      .providers-version{display:grid;gap:4px;border-left:2px solid hsl(var(--primary));padding:4px 0 4px 13px;flex:none}
      .providers-version span{font-size:9px;color:hsl(var(--muted-foreground));text-transform:uppercase;letter-spacing:.1em}
      .providers-version strong{font:700 16px var(--app-font-mono)}
      .providers-notice,.providers-feedback{display:flex;align-items:flex-start;gap:10px;padding:12px 14px;border:1px solid hsl(var(--primary)/.18);border-radius:9px;background:hsl(var(--primary)/.045);color:hsl(var(--primary));font-size:10px;line-height:1.55}
      .providers-notice>svg,.providers-feedback>svg{flex:none;margin-top:1px}.providers-notice strong,.providers-notice span{display:block}.providers-notice span{color:hsl(var(--muted-foreground));margin-top:3px}
      .providers-feedback span{flex:1}.providers-feedback.is-error{color:#843c34;border-color:#d98c83;background:#fff3f1}.providers-feedback button{border:0;background:none;color:inherit;font-size:18px;line-height:1}
      .providers-metrics{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:11px}
      .providers-metric{padding:15px 17px;position:relative;min-height:100px;display:grid;align-content:center;gap:5px;overflow:hidden}
      .providers-metric>span{font-size:9px;letter-spacing:.1em;text-transform:uppercase;color:hsl(var(--muted-foreground))}
      .providers-metric>strong{font:800 25px 'Manrope',sans-serif;letter-spacing:-.04em}.providers-metric>strong small{font-size:13px;color:hsl(var(--muted-foreground))}
      .providers-metric>small{font-size:9px;color:hsl(var(--muted-foreground))}.providers-metric>svg{position:absolute;right:16px;top:16px;color:hsl(var(--primary))}
      .providers-page .section-card{padding:19px}.providers-page .section-title{margin-bottom:15px}.providers-page .section-title h2{display:flex;align-items:center;gap:8px}.providers-page .section-title h2 svg{color:hsl(var(--primary))}
      .provider-readiness-list{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}
      .provider-readiness{padding:14px;border:1px solid hsl(var(--border));border-radius:9px;background:hsl(var(--background)/.5)}
      .provider-brand{display:flex;align-items:center;gap:10px;min-width:0}.provider-brand>div{display:grid;gap:3px;min-width:0;flex:1}.provider-brand strong{font-size:12px}.provider-brand small{font-size:9px;color:hsl(var(--muted-foreground))}
      .provider-mark{width:34px;height:34px;display:grid;place-items:center;border-radius:9px;color:hsl(var(--primary));background:hsl(var(--primary)/.1)}
      .provider-mark.gomboplus{color:#9b6920;background:#f3ead6}
       .provider-mark.feexpay{color:#0c766e;background:#ddf6f1}
      .provider-checks{display:grid;grid-template-columns:1fr 1fr;gap:8px 12px;margin:14px 0 0 44px}
      .provider-checks span{display:flex;align-items:center;gap:6px;color:hsl(var(--muted-foreground));font-size:9px}
      .provider-checks i{width:6px;height:6px;border-radius:50%;background:#c08b34;flex:none}.provider-checks span.is-ready i{background:#168447}
      .provider-inline-empty{display:flex;gap:8px;align-items:center;padding:14px;color:hsl(var(--muted-foreground));font-size:10px}
      .provider-target-list{display:grid;gap:8px}
      .provider-target{display:grid;grid-template-columns:minmax(180px,.65fr) minmax(0,1.35fr);gap:14px;align-items:center;padding:12px 14px;border:1px solid hsl(var(--border));border-radius:9px;background:hsl(var(--background)/.4)}
      .provider-target-heading{display:flex;align-items:center;gap:10px;min-width:0}.provider-country-code{width:34px;height:34px;display:grid;place-items:center;border-radius:8px;background:hsl(var(--primary)/.08);color:hsl(var(--primary));font:700 10px var(--app-font-mono);flex:none}
      .provider-target-heading>div{display:grid;gap:4px;min-width:0}.provider-target-heading strong{font-size:11px}.provider-target-heading small{font-size:9px;color:hsl(var(--muted-foreground))}
      .provider-flow-picks{display:grid;grid-template-columns:1fr 1fr;gap:9px}
      .provider-flow{display:grid;grid-template-columns:minmax(0,1fr) 155px;gap:8px;align-items:center;padding:8px 9px;border:1px solid hsl(var(--border));border-radius:8px;background:hsl(var(--card))}
      .provider-flow>span{display:grid;gap:3px;min-width:0}.provider-flow strong{font-size:10px}.provider-flow small{font-size:8px;color:hsl(var(--muted-foreground));line-height:1.3}
      .provider-flow .select{width:100%;min-width:0;padding:7px 8px;font-size:10px}
      .provider-empty{padding:30px 15px;text-align:center;color:hsl(var(--muted-foreground))}.provider-empty h3{font-size:13px;color:hsl(var(--foreground));margin:0 0 5px}.provider-empty p{font-size:10px;margin:0;line-height:1.6}
      .provider-savebar{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;margin-top:15px;padding-top:13px;border-top:1px solid hsl(var(--border))}
      .provider-save-context{display:flex;align-items:center;gap:7px;color:hsl(var(--muted-foreground));font-size:10px}.unsaved-dot{width:7px;height:7px;background:#bd8120;border-radius:50%}
      .provider-toolbar{margin-bottom:13px}.provider-toolbar .search-field{max-width:380px}.provider-filter-label{display:flex;align-items:center;gap:7px;color:hsl(var(--muted-foreground));font-size:9px}.provider-filter-label .select{min-width:135px}
      .transactions-refresh{display:flex;align-items:center;gap:7px;color:hsl(var(--muted-foreground));font-size:9px;white-space:nowrap}.provider-live-dot{width:7px;height:7px;border-radius:50%;background:#168447}
      .provider-table-wrap table{min-width:1180px}.provider-table td{vertical-align:top}.provider-table th{padding:10px}.provider-table td{padding:12px 10px}
      .provider-reference{display:block;max-width:180px;overflow-wrap:anywhere;font-size:9px}.provider-last-error{max-width:175px;margin-top:5px;color:#a5473b;font-size:9px;line-height:1.35;overflow:hidden;text-overflow:ellipsis}
      .provider-check-result{max-width:180px;margin-top:6px;color:#168045;font-size:9px;line-height:1.4}.provider-check-result.is-error{color:#a5473b}
      .provider-tx-skeleton{display:grid;gap:12px;padding:12px}.provider-tx-skeleton .skeleton{height:35px}
      .provider-spin{animation:provider-spin .9s linear infinite}@keyframes provider-spin{to{transform:rotate(360deg)}}
      @media(max-width:950px){.provider-target{grid-template-columns:1fr}.provider-flow-picks{grid-template-columns:1fr 1fr}}
      @media(max-width:760px){.providers-head{align-items:flex-start;flex-direction:column}.providers-version{margin-top:2px}.provider-readiness-list{grid-template-columns:1fr}.providers-metrics{grid-template-columns:1fr 1fr}.providers-metrics .providers-metric:last-child{grid-column:1/-1}.provider-flow-picks{grid-template-columns:1fr}.provider-toolbar{align-items:stretch}.provider-toolbar .search-field{max-width:none;flex-basis:100%}.provider-filter-label{flex:1;align-items:flex-start;flex-direction:column}.provider-filter-label .select{width:100%;min-width:0}.transactions-refresh{margin-left:auto}}
       @media(max-width:760px){
         .provider-table-wrap{overflow:visible}
         .provider-table-wrap table{display:block;width:100%;min-width:0}
         .provider-table thead{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0}
         .provider-table tbody{display:grid;gap:10px}
         .provider-table tr{display:grid;overflow:hidden;border:1px solid hsl(var(--border));border-radius:10px;background:hsl(var(--card))}
         .provider-table td{display:grid;grid-template-columns:minmax(94px,.38fr) minmax(0,1fr);align-items:start;gap:8px;padding:10px 11px;border-bottom:1px solid hsl(var(--border))}
         .provider-table td::before{content:attr(data-label);color:hsl(var(--muted-foreground));font-size:9px;font-weight:650;line-height:1.4}
         .provider-table td:last-child{border-bottom:0}
         .provider-cell-value{display:grid;gap:4px;min-width:0;overflow-wrap:anywhere}
         .provider-cell-value>*{min-width:0;max-width:100%;overflow-wrap:anywhere}
         .provider-reference,.provider-last-error,.provider-check-result{max-width:none}
         .provider-last-error{white-space:normal}
         .provider-cell-value .btn{width:100%;justify-content:center}
         .providers-page .section-title{align-items:flex-start;flex-wrap:wrap}
         .transactions-refresh{white-space:normal}
       }
       @media(max-width:480px){.providers-page .section-card{padding:15px}.providers-metrics{gap:8px}.providers-metric{padding:13px;min-height:92px}.providers-metric>strong{font-size:22px}.provider-target{padding:10px}.provider-flow{grid-template-columns:minmax(0,1fr) 138px}.provider-savebar{align-items:stretch}.provider-savebar .btn{width:100%}.provider-checks{margin-left:0}.transactions-refresh{width:100%;margin:0}.provider-filter-label{font-size:8px}.provider-table td{grid-template-columns:minmax(82px,.34fr) minmax(0,1fr);padding:9px}.providers-page .pagination{align-items:flex-start;flex-direction:column;gap:12px}.providers-page .pagination .action-row{width:100%}.providers-page .pagination .btn{flex:1}}
    `}</style>
  </main>;
}
