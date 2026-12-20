import { useState } from 'react';
import { AlertCircle, ArrowRight, Check, RefreshCw, X } from 'lucide-react';
import { useQueryClient } from '@tanstack/react-query';
import {
  getGetAdminDashboardQueryKey,
  getGetAdminFinanceQueryKey,
  getListAdminRefundsQueryKey,
  useCheckAdminRefundPayout,
  useExecuteAdminRefundPayout,
} from '@workspace/api-client-react';
import type { AdminOrder } from '@workspace/api-client-react';

type Props = {
  items: AdminOrder[];
  canManage: boolean;
  onRefresh: () => void;
};

const money = (amount: number) => `${new Intl.NumberFormat('fr-FR').format(amount)} F CFA`;
const providerName = (id?: string | null) => id === 'gomboplus'
  ? 'Gumbo+'
  : id === 'feexpay'
    ? 'FeexPay'
  : id === 'manual'
    ? 'Traitement manuel'
    : id || 'Non défini';
const providerStatusLabel = (status?: string | null) => {
  if (status === 'completed') return 'Confirmé';
  if (status === 'failed') return 'Échec confirmé';
  if (status === 'pending') return 'En cours';
  if (status === 'unknown') return 'À vérifier';
  if (status === 'submitting') return 'Envoi en cours';
  return status || 'Aucun payout lancé';
};
const statusClass = (status?: string | null) => status === 'completed'
  ? 'status-good'
  : status === 'pending_review' || status === 'failed'
    ? 'status-warn'
    : status === 'payout_pending'
      ? 'status-neutral'
      : 'status-warn';

export default function RefundsPage({ items, canManage, onRefresh }: Props) {
  const queryClient = useQueryClient();
  const [selected, setSelected] = useState<AdminOrder | null>(null);
  const [note, setNote] = useState('');
  const [transferReference, setTransferReference] = useState('');
  const [transferConfirmed, setTransferConfirmed] = useState(false);
  const [notice, setNotice] = useState('');
  const payout = useExecuteAdminRefundPayout();
  const check = useCheckAdminRefundPayout();
  const busy = payout.isPending || check.isPending;

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: getListAdminRefundsQueryKey() });
    void queryClient.invalidateQueries({ queryKey: getGetAdminDashboardQueryKey() });
    void queryClient.invalidateQueries({ queryKey: getGetAdminFinanceQueryKey() });
    onRefresh();
  };
  const open = (item: AdminOrder) => {
    setSelected(item);
    setNote('');
    setTransferReference('');
    setTransferConfirmed(false);
    setNotice('');
  };
  const close = () => {
    if (busy) return;
    setSelected(null);
    setNotice('');
  };
  const submitPayout = () => {
    if (!selected || note.trim().length < 3) return;
    setNotice('');
    const manualRoute = selected.payoutProviderId === 'manual';
    payout.mutate({
      id: selected.id,
      data: {
        note: note.trim(),
        ...(manualRoute ? {
          transferConfirmed,
          transferReference: transferReference.trim(),
        } : {}),
      },
    }, {
      onSuccess: (result) => {
        setNotice(result.message);
        invalidate();
        setSelected(null);
      },
      onError: (error) => setNotice(error.message || 'Le payout n’a pas pu être lancé.'),
    });
  };
  const checkPayout = () => {
    if (!selected) return;
    setNotice('');
    check.mutate({ id: selected.id }, {
      onSuccess: (result) => {
        setNotice(result.message);
        invalidate();
        setSelected(null);
      },
      onError: (error) => {
        setNotice(error.message || 'Le statut du payout n’a pas pu être vérifié.');
        invalidate();
      },
    });
  };

  const waiting = items.filter((item) => ['manual_pending', 'payout_pending', 'pending_review'].includes(item.refundStatus || ''));
  return <>
    {notice && <div className="page-error" role="status" data-testid="refund-notice"><AlertCircle size={14} />{notice}<button className="btn btn-small" onClick={() => setNotice('')} aria-label="Fermer le message"><X size={12} /></button></div>}
    <div className="surface" style={{ padding: 14 }}>
      <div className="table-wrap">
        <table>
          <thead><tr><th>Commande / paiement</th><th>Client</th><th>Prestataire payé</th><th>Montant</th><th>Statut payout</th><th>Action</th></tr></thead>
          <tbody>
            {items.map((item) => {
              const providerStatus = item.refundPayoutProviderStatus;
              return <tr key={item.id} data-testid={`row-refund-${item.id}`}>
                <td>
                  <div className="cell-title mono">{item.orderReference}</div>
                  <div className="cell-sub">Paiement · {item.paymentReference}</div>
                  {item.paymentProviderReference && <div className="cell-sub">Réf. fournisseur · {item.paymentProviderReference}</div>}
                </td>
                <td><div className="cell-title">{item.buyerName}</div><div className="cell-sub">{item.buyerEmail}</div></td>
                <td><div className="cell-title">{item.paymentProviderName || providerName(item.paymentProviderId)}</div><div className="cell-sub">Opérateur · {item.paymentMethod || '—'}</div></td>
                <td><div className="cell-title">{money(item.totalXof)}</div><div className="cell-sub">{item.paymentPhone || 'Numéro indisponible'}</div></td>
                <td>
                  <span className={`status-pill ${statusClass(item.refundStatus)}`}>{providerStatusLabel(providerStatus || item.refundStatus)}</span>
                  {(item.refundPayoutReference || item.refundProviderReference) && <div className="cell-sub">Payout · {item.refundProviderReference || item.refundPayoutReference}</div>}
                  <div className="cell-sub">Route actuelle · {providerName(item.payoutProviderId)}</div>
                </td>
                <td><button className="btn btn-small" onClick={() => open(item)} data-testid={`button-open-refund-${item.id}`}>Voir le paiement <ArrowRight size={11} /></button></td>
              </tr>;
            })}
          </tbody>
        </table>
      </div>
      {!items.length && <div className="empty-state"><div className="empty-mark"><Check size={18} /></div><h3>Aucun remboursement dans cette vue</h3><p>Les annulations avec paiement encaissé apparaîtront ici.</p></div>}
      {!!waiting.length && <p className="cell-sub" style={{ margin: '12px 2px 0' }}>{waiting.length} payout{waiting.length > 1 ? 's' : ''} attend{waiting.length > 1 ? 'ent' : ''} une action ou une vérification.</p>}
    </div>
    {selected && <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) close(); }}>
      <section className="modal refund-modal" role="dialog" aria-modal="true" aria-labelledby="refund-title">
        <div className="section-title">
          <div><span className="page-kicker">Annulation vendeur</span><h2 id="refund-title">Paiement à rembourser</h2><p>{selected.orderReference} · {selected.buyerName}</p></div>
          <button className="btn btn-small" onClick={close} disabled={busy} aria-label="Fermer les détails"><X size={13} /></button>
        </div>
        <div className="refund-details">
          <div><span>Montant encaissé</span><strong>{money(selected.totalXof)}</strong></div>
          <div><span>Numéro de paiement</span><strong>{selected.paymentPhone || 'Indisponible'}</strong></div>
          <div><span>Prestataire du paiement</span><strong>{selected.paymentProviderName || providerName(selected.paymentProviderId)}</strong></div>
          <div><span>Opérateur</span><strong>{selected.paymentMethod || '—'}</strong></div>
          <div><span>Référence TEKO du paiement</span><strong className="mono">{selected.paymentReference || '—'}</strong></div>
          <div><span>Référence fournisseur du paiement</span><strong className="mono">{selected.paymentProviderReference || 'Aucune référence reçue'}</strong></div>
          <div><span>Route de retrait actuelle</span><strong>{providerName(selected.payoutProviderId)}</strong></div>
          <div><span>État du remboursement</span><strong>{providerStatusLabel(selected.refundPayoutProviderStatus || selected.refundStatus)}</strong></div>
          {selected.refundPayoutReference && <div><span>Référence TEKO du payout</span><strong className="mono">{selected.refundPayoutReference}</strong></div>}
          {selected.refundProviderReference && <div><span>Référence fournisseur du payout</span><strong className="mono">{selected.refundProviderReference}</strong></div>}
          <div className="refund-reason"><span>Motif d’annulation</span><strong>{selected.cancellationReason || 'Non renseigné'}</strong></div>
        </div>
        {selected.refundStatus === 'pending_review' && selected.refundPayoutProviderStatus !== 'failed' && <div className="refund-warning" role="alert"><AlertCircle size={14} />Le fournisseur n’a pas confirmé l’échec. Ne relancez pas et ne payez pas manuellement avant la vérification du statut.</div>}
        {selected.refundStatus === 'pending_review' && selected.refundPayoutProviderStatus === 'failed' && !selected.refundPayoutFailureVerified && <div className="refund-warning" role="alert"><AlertCircle size={14} />Le fournisseur a signalé un échec, mais le statut doit être vérifié avant tout autre paiement.</div>}
        {selected.refundStatus === 'pending_review' && selected.refundPayoutFailureVerified && selected.payoutProviderId !== 'manual' && <div className="refund-warning" role="alert"><AlertCircle size={14} />L’échec est vérifié. Pour poursuivre sans relance automatique, basculez la route de retrait de cet opérateur sur le traitement manuel.</div>}
        {canManage && selected.refundStatus !== 'completed' && selected.refundStatus !== 'not_required' && <>
          {['gomboplus', 'feexpay'].includes(selected.refundPayoutProviderId || '') && ['payout_pending', 'pending_review'].includes(selected.refundStatus || '') && <button className="btn" onClick={checkPayout} disabled={busy} data-testid={`button-check-refund-${selected.id}`}><RefreshCw size={13} />{check.isPending ? 'Vérification…' : 'Vérifier le statut fournisseur'}</button>}
          {selected.refundActionAvailable && <>
            {selected.payoutProviderId === 'manual' && <div className="refund-manual-fields">
              <label className="form-label">Référence du virement externe<input className="field" value={transferReference} onChange={(event) => setTransferReference(event.target.value)} maxLength={160} placeholder="Référence remise par l’opérateur" data-testid="input-manual-refund-reference" /></label>
              <label className="refund-confirm"><input type="checkbox" checked={transferConfirmed} onChange={(event) => setTransferConfirmed(event.target.checked)} data-testid="checkbox-manual-refund-confirmed" />Le virement a déjà été envoyé au client.</label>
            </div>}
            <label className="form-label">Note administrative<textarea className="textarea" value={note} onChange={(event) => setNote(event.target.value)} maxLength={500} rows={3} placeholder="Motif ou détails de vérification" data-testid="input-refund-note" /></label>
            <div className="modal-actions">
              <button className="btn" onClick={close} disabled={busy}>Fermer</button>
              <button className="btn btn-primary" onClick={submitPayout} disabled={busy || note.trim().length < 3 || (selected.payoutProviderId === 'manual' && (!transferConfirmed || transferReference.trim().length < 3))} data-testid={`button-execute-refund-${selected.id}`}>
                {busy ? 'Traitement…' : 'Rembourser'}
                <Check size={13} />
              </button>
            </div>
          </>}
        </>}
      </section>
    </div>}
  </>;
}
