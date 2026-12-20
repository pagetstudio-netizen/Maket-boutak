import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { MessageSquare, RefreshCw, ShieldAlert, Trash2 } from 'lucide-react';
import {
  getListAdminNegotiationsQueryKey,
  useCloseAdminNegotiation,
  useListAdminNegotiationModerationLogs,
  useListAdminNegotiations,
} from '@workspace/api-client-react';

const DETECTED_TYPE_LABELS: Record<string, string> = {
  phone_number: 'Téléphone',
  email: 'E-mail',
  whatsapp: 'WhatsApp',
  social_contact: 'Réseau externe',
  off_platform_request: 'Transaction hors TEKO',
};

const WARNING_LABELS: Record<string, { label: string; cls: string }> = {
  notice: { label: '1er avertissement', cls: 'status-neutral' },
  warning: { label: 'Récidive', cls: 'status-warn' },
  escalated: { label: 'Récidive élevée', cls: 'status-bad' },
};

export default function AdminNegotiationsSection({ canManage }: { canManage: boolean }) {
  const queryClient = useQueryClient();
  const query = useListAdminNegotiations({
    query: { refetchInterval: 30_000, refetchOnWindowFocus: true },
  });
  const closeMutation = useCloseAdminNegotiation();
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  const items = query.data?.items || [];

  const handleClose = (id: string) => {
    if (!canManage || closeMutation.isPending) return;
    setError('');
    setNotice('');
    closeMutation.mutate(
      { id },
      {
        onSuccess: (res) => {
          setConfirmId(null);
          setNotice(`Discussion fermée et purgée (${res.messagesDeleted} message${res.messagesDeleted > 1 ? 's' : ''} supprimé${res.messagesDeleted > 1 ? 's' : ''} de la base).`);
          void queryClient.invalidateQueries({ queryKey: getListAdminNegotiationsQueryKey() });
        },
        onError: () => setError('Impossible de fermer cette discussion pour le moment.'),
      },
    );
  };

  return (<>
    <section className="surface section-card" style={{ marginTop: 16 }} data-testid="admin-negotiations-section">
      <div className="section-title">
        <div>
          <h2><MessageSquare size={16} style={{ verticalAlign: 'middle', marginRight: 6 }} />Discussions et négociations actives</h2>
          <p>Fermer une discussion supprime immédiatement la conversation et tous ses messages de la base de données pour éviter sa saturation.</p>
        </div>
        <button type="button" className="btn btn-small" onClick={() => void query.refetch()}>
          <RefreshCw size={12} /> Actualiser
        </button>
      </div>

      {notice && <div className="support-settings-success" role="status">{notice}</div>}
      {error && <div className="support-settings-error" role="alert">{error}</div>}

      {query.isLoading && !query.data ? (
        <p style={{ color: 'var(--muted)' }}>Chargement des discussions…</p>
      ) : items.length === 0 ? (
        <p style={{ color: 'var(--muted)' }}>Aucune discussion active en base de données.</p>
      ) : (
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Produit</th>
                <th>Boutique</th>
                <th>Client</th>
                <th>Messages</th>
                <th>Signalements</th>
                <th>Dernier échange</th>
                {canManage && <th style={{ textAlign: 'right' }}>Action</th>}
              </tr>
            </thead>
            <tbody>
              {items.map((item) => (
                <tr key={item.id}>
                  <td><strong>{item.productName}</strong></td>
                  <td>{item.shopName}</td>
                  <td>{item.buyerName}</td>
                  <td>{item.messageCount}</td>
                  <td>{item.reportCount > 0 ? <span className="status-pill status-warn">{item.reportCount}</span> : '0'}</td>
                  <td>{new Intl.DateTimeFormat('fr-FR', { dateStyle: 'short', timeStyle: 'short' }).format(new Date(item.lastMessageAt))}</td>
                  {canManage && (
                    <td style={{ textAlign: 'right' }}>
                      {confirmId === item.id ? (
                        <div style={{ display: 'inline-flex', gap: 6 }}>
                          <button
                            type="button"
                            className="btn btn-small btn-danger"
                            disabled={closeMutation.isPending}
                            onClick={() => handleClose(item.id)}
                          >
                            Confirmer purge
                          </button>
                          <button
                            type="button"
                            className="btn btn-small"
                            onClick={() => setConfirmId(null)}
                          >
                            Annuler
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          className="btn btn-small"
                          onClick={() => setConfirmId(item.id)}
                        >
                          <Trash2 size={12} /> Fermer et purger
                        </button>
                      )}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>

    <ModerationLogsCard />
  </>);
}

function ModerationLogsCard() {
  const query = useListAdminNegotiationModerationLogs({
    query: { refetchInterval: 30_000, refetchOnWindowFocus: true },
  });
  const logs = query.data?.items || [];

  return (
    <section className="surface section-card" style={{ marginTop: 16 }} data-testid="admin-negotiation-moderation-logs">
      <div className="section-title">
        <div>
          <h2><ShieldAlert size={16} style={{ verticalAlign: 'middle', marginRight: 6 }} />Modération anti-contournement (messages bloqués)</h2>
          <p>Tentatives de partage de coordonnées externes bloquées côté serveur. Aucune sanction automatique n’est appliquée sans revue humaine.</p>
        </div>
        <button type="button" className="btn btn-small" onClick={() => void query.refetch()}>
          <RefreshCw size={12} /> Actualiser
        </button>
      </div>

      {query.isLoading && !query.data ? (
        <p style={{ color: 'var(--muted)' }}>Chargement du journal de modération…</p>
      ) : logs.length === 0 ? (
        <p style={{ color: 'var(--muted)' }}>Aucune tentative bloquée enregistrée.</p>
      ) : (
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Expéditeur</th>
                <th>Conversation</th>
                <th>Type détecté</th>
                <th>Avertissement</th>
                <th>Tentatives</th>
                <th>Extrait bloqué</th>
                <th>Date</th>
              </tr>
            </thead>
            <tbody>
              {logs.map((log) => {
                const badge = WARNING_LABELS[log.warningLevel] || WARNING_LABELS.notice;
                return (
                  <tr key={log.id}>
                    <td>
                      <strong>{log.senderName}</strong>
                      <div style={{ fontSize: 11, color: 'var(--muted)' }}>{log.senderRole === 'seller' ? 'Vendeur' : 'Client'}{log.senderEmail ? ` · ${log.senderEmail}` : ''}</div>
                    </td>
                    <td>
                      <strong>{log.productName}</strong>
                      <div style={{ fontSize: 11, color: 'var(--muted)' }}>{log.shopName}</div>
                    </td>
                    <td>{log.detectedTypes.map((t) => DETECTED_TYPE_LABELS[t] || t).join(', ')}</td>
                    <td><span className={`status-pill ${badge.cls}`}>{badge.label}</span></td>
                    <td><strong>{log.attemptNumber}</strong> / {log.totalUserAttempts}</td>
                    <td style={{ maxWidth: 260, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={log.blockedContent}>
                      {log.blockedContent}
                    </td>
                    <td>{new Intl.DateTimeFormat('fr-FR', { dateStyle: 'short', timeStyle: 'short' }).format(new Date(log.createdAt))}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
