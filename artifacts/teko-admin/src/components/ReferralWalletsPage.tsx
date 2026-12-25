import { FormEvent, useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, Check, RefreshCw, Search, ShieldCheck, Wallet } from 'lucide-react';
import {
  useGetAdminTurnstileConfig,
  getListAdminReferralWalletsQueryKey,
  useAdjustAdminReferralWallet,
  useListAdminReferralWallets,
} from '@workspace/api-client-react';
import CloudflareTurnstile from './CloudflareTurnstile';
import type {
  AdminReferralWallet,
  AdminReferralWalletAdjustmentInput,
} from '@workspace/api-client-react';

const numberFormat = new Intl.NumberFormat('fr-FR');
const formatCoins = (value: number) => `${numberFormat.format(value)} coins`;
const formatXof = (value: number) => `${numberFormat.format(value)} F CFA`;

function errorMessage(error: unknown) {
  const value = error as { message?: string; data?: { message?: string; error?: string }; response?: { data?: { message?: string; error?: string } } };
  return value?.data?.message
    ?? value?.data?.error
    ?? value?.response?.data?.message
    ?? value?.response?.data?.error
    ?? value?.message
    ?? 'Le solde n’a pas pu être modifié. Réessayez.';
}

function ReferralWalletAdjustmentDialog({
  wallet,
  busy,
  error,
  onClose,
  onSave,
  turnstileEnabled,
  turnstileSiteKey,
  turnstileConfigLoading,
  turnstileConfigError,
  turnstileReset,
}: {
  wallet: AdminReferralWallet;
  busy: boolean;
  error: string;
  onClose: () => void;
  onSave: (input: AdminReferralWalletAdjustmentInput) => void;
  turnstileEnabled: boolean;
  turnstileSiteKey?: string | null;
  turnstileConfigLoading: boolean;
  turnstileConfigError: boolean;
  turnstileReset: number;
}) {
  const [walletType, setWalletType] = useState<AdminReferralWalletAdjustmentInput['walletType']>('coins');
  const currentBalance = walletType === 'coins' ? wallet.coinsBalance : wallet.xofBalance;
  const [newBalance, setNewBalance] = useState(String(currentBalance));
  const [note, setNote] = useState('');
  const [turnstileToken, setTurnstileToken] = useState('');
  const parsedBalance = newBalance.trim() === '' ? Number.NaN : Number(newBalance);
  const validBalance = Number.isSafeInteger(parsedBalance) && parsedBalance >= 0 && parsedBalance <= 1_000_000_000;
  const validNote = note.trim().length >= 5;

  useEffect(() => {
    setNewBalance(String(walletType === 'coins' ? wallet.coinsBalance : wallet.xofBalance));
  }, [walletType, wallet.coinsBalance, wallet.xofBalance]);

  useEffect(() => {
    setTurnstileToken('');
  }, [turnstileReset]);

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy || turnstileConfigLoading || turnstileConfigError || !validBalance || !validNote || (turnstileEnabled && !turnstileToken)) return;
    onSave({
      walletType,
      newBalance: parsedBalance,
      note: note.trim(),
      ...(turnstileEnabled ? { turnstileToken } : {}),
    });
  };

  return <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) onClose(); }}>
    <section className="modal" role="dialog" aria-modal="true" aria-labelledby="referral-wallet-dialog-title" data-testid="dialog-adjust-referral-wallet">
      <span className="eyebrow">Modification tracée</span>
      <h2 id="referral-wallet-dialog-title">Ajuster un wallet de parrainage</h2>
      <p><strong>{wallet.name}</strong> · {wallet.role}<br /><span className="cell-sub">{wallet.email || wallet.id}</span></p>
      <form onSubmit={submit}>
        <label className="form-label" htmlFor="referral-wallet-type">Wallet à modifier</label>
        <select
          id="referral-wallet-type"
          className="select"
          value={walletType}
          disabled={busy}
          onChange={(event) => setWalletType(event.target.value as AdminReferralWalletAdjustmentInput['walletType'])}
          data-testid="select-referral-wallet-type"
        >
          <option value="coins">Teko coins</option>
          <option value="xof">Commission en FCFA</option>
        </select>

        <div className="confidential-note">
          <Wallet size={15} />
          <span>Solde actuel : <strong>{walletType === 'coins' ? formatCoins(currentBalance) : formatXof(currentBalance)}</strong></span>
        </div>
        <label className="form-label" htmlFor="referral-wallet-new-balance">Nouveau solde
          <input
            id="referral-wallet-new-balance"
            className="field"
            type="number"
            min={0}
            max={1_000_000_000}
            step={1}
            required
            value={newBalance}
            disabled={busy}
            onChange={(event) => setNewBalance(event.target.value)}
            data-testid="input-referral-wallet-new-balance"
          />
        </label>
        <label className="form-label" htmlFor="referral-wallet-note">Motif obligatoire
          <textarea
            id="referral-wallet-note"
            className="textarea"
            rows={3}
            required
            minLength={5}
            maxLength={500}
            value={note}
            disabled={busy}
            onChange={(event) => setNote(event.target.value)}
            placeholder="Expliquez la raison de l’ajustement."
            data-testid="input-referral-wallet-note"
          />
        </label>
        <div className="confidential-note">
          <ShieldCheck size={15} />
          <span>L’ajustement ajoute une écriture au journal. Il ne supprime pas l’historique et sera enregistré dans l’audit administrateur.</span>
        </div>
        {turnstileEnabled && turnstileSiteKey && <CloudflareTurnstile
          key={turnstileReset}
          siteKey={turnstileSiteKey}
          action="admin_wallet_adjustment"
          onToken={setTurnstileToken}
        />}
        {turnstileConfigLoading && <p role="status">Chargement de la vérification de sécurité…</p>}
        {turnstileConfigError && <div className="form-error" role="alert">La configuration de sécurité est indisponible. Fermez puis rouvrez cette fenêtre.</div>}
        {walletType === 'xof' && parsedBalance > currentBalance && <div className="page-error" role="note">
          <AlertTriangle size={14} /> L’augmentation du solde FCFA peut rendre un retrait disponible.
        </div>}
        {error && <div className="form-error" role="alert" data-testid="status-referral-wallet-error">{error}</div>}
        <div className="modal-actions">
          <button type="button" className="btn" onClick={onClose} disabled={busy}>Annuler</button>
          <button type="submit" className="btn btn-primary" disabled={busy || turnstileConfigLoading || turnstileConfigError || !validBalance || !validNote || (turnstileEnabled && !turnstileToken)} data-testid="button-save-referral-wallet">
            {busy ? 'Enregistrement…' : 'Enregistrer le solde'} <Check size={13} />
          </button>
        </div>
      </form>
    </section>
  </div>;
}

export default function ReferralWalletsPage({ canManage = true }: { canManage?: boolean }) {
  const queryClient = useQueryClient();
  const turnstileConfig = useGetAdminTurnstileConfig({ query: { retry: false } });
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [target, setTarget] = useState<AdminReferralWallet | null>(null);
  const [dialogError, setDialogError] = useState('');
  const [notice, setNotice] = useState('');
  const [turnstileReset, setTurnstileReset] = useState(0);
  const params = { search: search.trim() || undefined, page, pageSize: 25 };
  const wallets = useListAdminReferralWallets(params, {
    query: {
      queryKey: getListAdminReferralWalletsQueryKey(params),
      refetchOnMount: 'always',
      refetchOnWindowFocus: true,
    },
  });
  const adjustment = useAdjustAdminReferralWallet();
  const items = wallets.data?.items ?? [];
  const totalPages = Math.max(1, wallets.data?.totalPages ?? 1);

  useEffect(() => { setPage(1); }, [search]);

  const edit = (wallet: AdminReferralWallet) => {
    if (!canManage) return;
    setDialogError('');
    setNotice('');
    adjustment.reset();
    setTarget(wallet);
  };

  const save = (input: AdminReferralWalletAdjustmentInput) => {
    if (!canManage || !target) return;
    setDialogError('');
    adjustment.mutate(
      { id: target.id, data: input },
      {
        onSuccess: (result) => {
          setTarget(null);
          setNotice(result.changed
            ? `Le wallet de ${target.name} a été mis à jour. L’ajustement est enregistré dans l’audit.`
            : `Le solde de ${target.name} était déjà égal au montant demandé.`);
          void queryClient.invalidateQueries({ queryKey: getListAdminReferralWalletsQueryKey() });
        },
        onError: (error) => {
          setDialogError(errorMessage(error));
          setTurnstileReset((value) => value + 1);
        },
      },
    );
  };

  return <section className="surface section-card" data-testid="referral-wallets-page">
    <div className="section-title">
      <div>
        <h2>Wallets des clients et vendeurs</h2>
        <p>Définissez le nouveau solde en coins ou en FCFA. Chaque ajustement exige un motif et conserve l’historique.</p>
      </div>
      <button className="btn btn-small" onClick={() => { void wallets.refetch(); }} disabled={wallets.isFetching} data-testid="button-refresh-referral-wallets">
        <RefreshCw size={12} /> Actualiser
      </button>
    </div>

    {notice && <div className="form-success" role="status" data-testid="status-referral-wallet-success">{notice}</div>}
    {wallets.isError && <div className="page-error" role="alert" data-testid="status-referral-wallets-load-error">
      {errorMessage(wallets.error)} <button className="btn btn-small" onClick={() => { void wallets.refetch(); }}>Réessayer</button>
    </div>}

    <div className="search-field" style={{ maxWidth: 420, margin: '14px 0' }}>
      <Search size={14} />
      <input
        className="field"
        type="search"
        value={search}
        onChange={(event) => setSearch(event.target.value)}
        placeholder="Nom, e-mail, téléphone ou identifiant…"
        aria-label="Rechercher un wallet de parrainage"
        data-testid="input-referral-wallet-search"
      />
    </div>

    {wallets.isLoading && !wallets.data ? <div className="skeleton" style={{ height: 190 }} /> : items.length === 0
      ? <div className="empty-state"><p>{search ? 'Aucun compte ne correspond à la recherche.' : 'Aucun wallet client ou vendeur à afficher.'}</p></div>
      : <div className="table-wrap">
        <table>
          <thead><tr><th>Compte</th><th>Type</th><th>Teko coins</th><th>Commission disponible</th>{canManage && <th>Action</th>}</tr></thead>
          <tbody>{items.map((wallet) => <tr key={wallet.id} data-testid={`row-referral-wallet-${wallet.id}`}>
            <td><div className="cell-title">{wallet.name || 'Compte TEKO'}</div><div className="cell-sub">{wallet.email || wallet.id}</div></td>
            <td><span className="status-pill status-neutral">{wallet.role}</span></td>
            <td><strong>{formatCoins(wallet.coinsBalance)}</strong></td>
            <td><strong>{formatXof(wallet.xofBalance)}</strong></td>
            {canManage && <td><button className="btn btn-small" onClick={() => edit(wallet)} data-testid={`button-adjust-referral-wallet-${wallet.id}`}>
              <Wallet size={12} /> Modifier les soldes
            </button></td>}
          </tr>)}</tbody>
        </table>
      </div>}

    {wallets.data && wallets.data.total > 0 && <div className="pagination">
      <span>{wallets.data.total} compte{wallets.data.total === 1 ? '' : 's'} · page {page} sur {totalPages}</span>
      <div className="action-row">
        <button className="btn btn-small" onClick={() => setPage((current) => Math.max(1, current - 1))} disabled={page <= 1 || wallets.isFetching}>Précédent</button>
        <button className="btn btn-small" onClick={() => setPage((current) => Math.min(totalPages, current + 1))} disabled={page >= totalPages || wallets.isFetching}>Suivant</button>
      </div>
    </div>}

    {target && canManage && <ReferralWalletAdjustmentDialog
      wallet={target}
      busy={adjustment.isPending}
      error={dialogError}
      onClose={() => { setTarget(null); setDialogError(''); }}
      onSave={save}
      turnstileEnabled={turnstileConfig.data?.enabled === true}
      turnstileSiteKey={turnstileConfig.data?.siteKey}
      turnstileConfigLoading={!turnstileConfig.isSuccess && !turnstileConfig.isError}
      turnstileConfigError={turnstileConfig.isError}
      turnstileReset={turnstileReset}
    />}
  </section>;
}
