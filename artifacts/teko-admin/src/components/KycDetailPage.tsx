import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  ArrowLeft,
  CalendarDays,
  Check,
  CheckCircle2,
  Clock3,
  FileCheck2,
  FileImage,
  LockKeyhole,
  Mail,
  MapPin,
  Phone,
  RefreshCw,
  ShieldCheck,
  UserRound,
  X,
} from 'lucide-react';
import {
  getGetAdminKycSubmissionQueryKey,
  getListAdminKycQueryKey,
  useGetAdminKycSubmission,
  useReviewAdminKyc,
} from '@workspace/api-client-react';
import type { AdminKycDetail } from '@workspace/api-client-react';
import './KycDetailPage.css';

type FileKind = 'documentFront' | 'documentBack' | 'selfieWithDocument';
type Props = {
  submissionId: string;
  onBack: () => void;
  onViewFile: (kind: FileKind) => void;
  onReviewed: () => void;
};

const APPROVAL_NOTE = 'Votre identité a été vérifiée et approuvée par l’administration TEKO.';
const fileLabels: Record<FileKind, string> = {
  documentFront: 'Recto du document',
  documentBack: 'Verso du document',
  selfieWithDocument: 'Selfie avec document',
};

function dateLabel(value?: string | null, withTime = true) {
  if (!value) return '—';
  const timestamp = Date.parse(value);
  if (!Number.isFinite(timestamp)) return value;
  return new Intl.DateTimeFormat('fr-FR', withTime
    ? { dateStyle: 'medium', timeStyle: 'short' }
    : { dateStyle: 'long' }).format(timestamp);
}

function statusLabel(status: string) {
  if (status === 'approved') return 'Approuvé';
  if (status === 'rejected') return 'Rejeté';
  if (status === 'pending_review' || status === 'pending') return 'À examiner';
  return status.replaceAll('_', ' ');
}

function InfoItem({
  icon: Icon,
  label,
  value,
  testId,
}: {
  icon: typeof UserRound;
  label: string;
  value: string;
  testId: string;
}) {
  return <div className="kyc-info-item" data-testid={testId}>
    <span className="kyc-info-icon"><Icon size={15} aria-hidden="true" /></span>
    <div className="kyc-info-copy">
      <span>{label}</span>
      <strong>{value || '—'}</strong>
    </div>
  </div>;
}

function KycSkeleton() {
  return <div className="kyc-detail-skeleton" aria-label="Chargement du dossier">
    <div className="kyc-skeleton-heading">
      <div className="skeleton" />
      <div className="skeleton" />
    </div>
    <div className="kyc-skeleton-grid">
      <section className="surface section-card">
        <div className="skeleton" />
        <div className="skeleton" />
        <div className="skeleton" />
        <div className="skeleton" />
      </section>
      <section className="surface section-card">
        <div className="skeleton" />
        <div className="skeleton" />
        <div className="skeleton" />
      </section>
    </div>
  </div>;
}

function KycDetailContent({
  dossier,
  onBack,
  onViewFile,
  onReviewed,
}: Props & { dossier: AdminKycDetail }) {
  const queryClient = useQueryClient();
  const review = useReviewAdminKyc();
  const [note, setNote] = useState(APPROVAL_NOTE);
  const [validationError, setValidationError] = useState('');
  const [requestError, setRequestError] = useState('');
  const [completedDecision, setCompletedDecision] = useState<'approved' | 'rejected' | null>(null);

  const isPending = dossier.status === 'pending' || dossier.status === 'pending_review';
  const isReviewed = !isPending;
  const availableFiles = (['documentFront', 'documentBack', 'selfieWithDocument'] as const)
    .filter((kind) => dossier.fileKinds.includes(kind));
  const statusTone = dossier.status === 'approved'
    ? 'kyc-status-approved'
    : dossier.status === 'rejected'
      ? 'kyc-status-rejected'
      : 'kyc-status-pending';

  const decide = (status: 'approved' | 'rejected') => {
    const trimmedNote = note.trim();
    if (status === 'rejected' && (trimmedNote.length < 5 || trimmedNote === APPROVAL_NOTE)) {
      setValidationError('Remplacez la note d’approbation par un motif de rejet d’au moins 5 caractères.');
      return;
    }
    setValidationError('');
    setRequestError('');
    review.mutate({
      id: dossier.id,
      data: {
        status,
        ...(trimmedNote ? { reviewNote: trimmedNote } : {}),
      },
    }, {
      onSuccess: () => {
        setCompletedDecision(status);
        void queryClient.invalidateQueries({ queryKey: getGetAdminKycSubmissionQueryKey(dossier.id) });
        void queryClient.invalidateQueries({ queryKey: getListAdminKycQueryKey() });
        onReviewed();
      },
      onError: (error) => {
        const value = error as { message?: string; data?: { message?: string }; response?: { data?: { message?: string } } };
        setRequestError(value.data?.message ?? value.response?.data?.message ?? value.message ?? 'La décision n’a pas pu être enregistrée. Réessayez.');
      },
    });
  };

  return <main className="kyc-detail-page" data-testid="kyc-detail-page">
    <div className="kyc-detail-topline">
      <button type="button" className="btn kyc-back-button" onClick={onBack} data-testid="button-kyc-back">
        <ArrowLeft size={14} /> Retour à la file
      </button>
      <span className="kyc-private-label"><LockKeyhole size={13} /> Dossier confidentiel</span>
    </div>

    <header className="kyc-dossier-header">
      <div>
        <div className="kyc-detail-eyebrow"><span className="eyebrow">Vérification d’identité</span><span className="kyc-header-divider" /></div>
        <h1 className="display">{dossier.fullName || dossier.accountName}</h1>
        <p>Soumis le {dateLabel(dossier.createdAt)} <span className="kyc-dot-separator">·</span> Référence <code data-testid="text-kyc-submission-id">{dossier.id}</code></p>
      </div>
      <div className={`kyc-status-chip ${statusTone}`} data-testid="status-kyc-review">
        <span className="kyc-status-dot" />{statusLabel(dossier.status)}
      </div>
    </header>

    {completedDecision && <div className="kyc-success-banner" role="status" data-testid="status-kyc-review-success">
      <CheckCircle2 size={17} />
      <div><strong>Décision enregistrée</strong><span>Le dossier a été {completedDecision === 'approved' ? 'approuvé' : 'rejeté'} avec succès.</span></div>
    </div>}

    {dossier.duplicateDocument && <section className="kyc-duplicate-banner" data-testid="status-kyc-duplicate-signal">
      <div className="kyc-duplicate-icon"><AlertTriangle size={17} /></div>
      <div className="kyc-duplicate-copy">
        <strong>Signal de document déjà utilisé</strong>
        <span>{dossier.duplicateDocumentMatchCount > 0
          ? `Correspondance avec ${dossier.duplicateDocumentMatchCount} autre${dossier.duplicateDocumentMatchCount === 1 ? '' : 's'} dossier${dossier.duplicateDocumentMatchCount === 1 ? '' : 's'}.`
          : `${dossier.duplicateDocumentAttemptCount} tentative${dossier.duplicateDocumentAttemptCount === 1 ? '' : 's'} bloquée${dossier.duplicateDocumentAttemptCount === 1 ? '' : 's'} après détection d’un document déjà associé.`}</span>
      </div>
      <span className="kyc-duplicate-count mono" data-testid="text-kyc-duplicate-count">{dossier.duplicateDocumentMatchCount}</span>
    </section>}

    <div className="kyc-detail-layout">
      <div className="kyc-detail-main">
        <section className="surface section-card kyc-card" aria-labelledby="kyc-identity-title">
          <div className="section-title kyc-section-heading">
            <div><span className="eyebrow">Déclaration du vendeur</span><h2 id="kyc-identity-title">Identité et coordonnées</h2></div>
            <span className="kyc-doc-type" data-testid="text-kyc-document-type">{dossier.documentType.replaceAll('_', ' ')}</span>
          </div>
          <div className="kyc-info-grid">
            <InfoItem icon={UserRound} label="Nom déclaré" value={dossier.fullName} testId="text-kyc-full-name" />
            <InfoItem icon={CalendarDays} label="Date de naissance" value={dateLabel(dossier.dateOfBirth, false)} testId="text-kyc-date-of-birth" />
            <InfoItem icon={Mail} label="Adresse e-mail" value={dossier.email} testId="text-kyc-email" />
            <InfoItem icon={Phone} label="Téléphone" value={dossier.phone} testId="text-kyc-phone" />
            <InfoItem icon={MapPin} label="Adresse" value={dossier.address} testId="text-kyc-address" />
            <InfoItem icon={UserRound} label="Compte marketplace" value={dossier.accountName} testId="text-kyc-account-name" />
          </div>
        </section>

        <section className="surface section-card kyc-card" aria-labelledby="kyc-files-title">
          <div className="section-title kyc-section-heading">
            <div><span className="eyebrow">Consultation sécurisée</span><h2 id="kyc-files-title">Pièces justificatives</h2><p>Les documents s’ouvrent dans le lecteur privé audité.</p></div>
            <span className="kyc-file-count" data-testid="text-kyc-file-count">{availableFiles.length} fichier{availableFiles.length === 1 ? '' : 's'}</span>
          </div>
          {availableFiles.length ? <div className="kyc-file-list">
            {availableFiles.map((kind) => <button
              type="button"
              className="kyc-file-button"
              key={kind}
              onClick={() => onViewFile(kind)}
              data-testid={`button-kyc-view-${kind}`}
            >
              <span className="kyc-file-mark"><FileImage size={17} /></span>
              <span className="kyc-file-name"><strong>{fileLabels[kind]}</strong><small>Ouvrir dans le lecteur privé</small></span>
              <span className="kyc-file-action"><LockKeyhole size={13} /> Consulter</span>
            </button>)}
          </div> : <div className="kyc-files-empty" data-testid="status-kyc-no-files"><FileCheck2 size={18} /><span>Aucune pièce n’est associée à ce dossier.</span></div>}
          <div className="kyc-private-note"><ShieldCheck size={15} /><span>Aucune image n’est intégrée à cette page. Chaque ouverture passe par le point d’accès privé et audité.</span></div>
        </section>

        {dossier.duplicateDocument && <section className="surface section-card kyc-card kyc-matches-card">
          <div className="section-title kyc-section-heading">
            <div><span className="eyebrow">Récurrence détectée</span><h2>Autres dossiers correspondants</h2><p>Signal calculé à partir des informations de correspondance fournies.</p></div>
            <span className="kyc-match-total" data-testid="text-kyc-match-total">{dossier.duplicateDocumentMatches.length} entrée{dossier.duplicateDocumentMatches.length === 1 ? '' : 's'}</span>
          </div>
          {dossier.duplicateDocumentMatches.length > 0 ? <div className="kyc-match-list">
            {dossier.duplicateDocumentMatches.map((match) => <div className="kyc-match-row" key={`${match.submissionId}-${match.createdAt}`} data-testid={`row-kyc-match-${match.submissionId}`}>
              <div className="kyc-match-symbol"><FileCheck2 size={15} /></div>
              <div className="kyc-match-details">
                <strong className="mono" data-testid={`text-kyc-match-id-${match.submissionId}`}>{match.submissionId}</strong>
                <span>Déposé le {dateLabel(match.createdAt)}</span>
              </div>
              <span className={`status-pill ${match.status === 'approved' ? 'status-good' : match.status === 'rejected' ? 'status-bad' : 'status-warn'}`} data-testid={`status-kyc-match-${match.submissionId}`}>{statusLabel(match.status)}</span>
            </div>)}
          </div> : <p className="kyc-no-matches" data-testid="status-kyc-no-matches">Aucun dossier correspondant détaillé n’est fourni.</p>}
          <div className="kyc-attempts" data-testid="text-kyc-duplicate-attempts">
            <div><span>Tentatives de correspondance</span><strong className="mono">{dossier.duplicateDocumentAttemptCount}</strong></div>
            <div><span>Dernière tentative</span><strong>{dateLabel(dossier.lastDuplicateDocumentAttemptAt)}</strong></div>
          </div>
        </section>}
      </div>

      <aside className="kyc-detail-aside">
        <section className="surface section-card kyc-card kyc-review-card" aria-labelledby="kyc-review-title">
          <div className="section-title kyc-section-heading">
            <div><span className="eyebrow">Décision administrateur</span><h2 id="kyc-review-title">{isReviewed ? 'Revue terminée' : 'Votre revue'}</h2></div>
            {isReviewed ? <CheckCircle2 size={18} className="kyc-review-icon-done" /> : <Clock3 size={18} className="kyc-review-icon-pending" />}
          </div>
          {isReviewed ? <div className="kyc-readonly-review" data-testid="status-kyc-readonly">
            <div className={`kyc-readonly-result ${statusTone}`}><span className="kyc-status-dot" />{statusLabel(dossier.status)}</div>
            <div className="kyc-reviewed-meta"><span>Examiné le</span><strong data-testid="text-kyc-reviewed-at">{dateLabel(dossier.reviewedAt)}</strong></div>
            <div className="kyc-reviewed-meta"><span>Réviseur</span><strong data-testid="text-kyc-reviewer">{dossier.reviewerName || 'Non renseigné'}</strong></div>
            {dossier.reviewNote && <div className="kyc-existing-note" data-testid="text-kyc-review-note"><span>Note de revue</span><p>{dossier.reviewNote}</p></div>}
          </div> : <>
            <p className="kyc-review-intro">Comparez les informations déclarées aux pièces via le lecteur sécurisé avant de prendre une décision.</p>
            <label className="kyc-note-label" htmlFor="kyc-review-note">Note de revue <span>Facultative pour l’approbation</span></label>
            <textarea
              id="kyc-review-note"
              className="textarea kyc-review-textarea"
              value={note}
              onChange={(event) => { setNote(event.target.value); setValidationError(''); setRequestError(''); }}
              maxLength={500}
              placeholder="Ajoutez un motif ou une précision utile…"
              disabled={review.isPending}
              data-testid="input-kyc-review-note"
            />
            {validationError && <div className="kyc-form-message kyc-form-error" role="alert" data-testid="status-kyc-validation-error">{validationError}</div>}
            {requestError && <div className="kyc-form-message kyc-form-error" role="alert" data-testid="status-kyc-request-error">{requestError}</div>}
            {review.isPending && <div className="kyc-pending-message" role="status" data-testid="status-kyc-mutation-pending"><span className="kyc-pending-line" />Enregistrement de la décision…</div>}
            <div className="kyc-review-actions">
              <button type="button" className="btn btn-primary kyc-approve-button" onClick={() => decide('approved')} disabled={review.isPending} data-testid="button-kyc-approve">
                <Check size={15} />{review.isPending ? 'Enregistrement…' : 'Approuver le dossier'}
              </button>
              <button type="button" className="btn btn-danger kyc-reject-button" onClick={() => decide('rejected')} disabled={review.isPending} data-testid="button-kyc-reject">
                <X size={15} />Rejeter le dossier
              </button>
            </div>
            <p className="kyc-review-footnote"><LockKeyhole size={12} /> La décision est enregistrée dans le journal d’administration.</p>
          </>}
        </section>

        <section className="surface section-card kyc-card kyc-trail-card">
          <div className="section-title kyc-section-heading"><div><span className="eyebrow">Traçabilité</span><h2>Historique du dossier</h2></div></div>
          <div className="kyc-timeline">
            <div className="kyc-timeline-item">
              <span className="kyc-timeline-marker"><Check size={11} /></span>
              <div><strong>Dossier soumis</strong><span data-testid="text-kyc-created-at">{dateLabel(dossier.createdAt)}</span></div>
            </div>
            <div className={`kyc-timeline-item ${dossier.reviewedAt ? '' : 'is-upcoming'}`}>
              <span className="kyc-timeline-marker">{dossier.reviewedAt ? <Check size={11} /> : <Clock3 size={11} />}</span>
              <div><strong>{dossier.reviewedAt ? 'Revue effectuée' : 'En attente de revue'}</strong><span data-testid="text-kyc-updated-at">{dossier.reviewedAt ? dateLabel(dossier.reviewedAt) : 'Aucune décision enregistrée'}</span></div>
            </div>
          </div>
          <div className="kyc-consent-meta"><span>Consentement</span><strong data-testid="text-kyc-consent">{dateLabel(dossier.consentAt)}</strong><small>Version {dossier.consentVersion}</small></div>
        </section>
      </aside>
    </div>
  </main>;
}

export default function KycDetailPage(props: Props) {
  const submissionQuery = useGetAdminKycSubmission(props.submissionId, {
    query: {
      enabled: !!props.submissionId,
      queryKey: getGetAdminKycSubmissionQueryKey(props.submissionId),
    },
  });

  if (submissionQuery.isLoading) return <div className="kyc-detail-page" data-testid="kyc-detail-loading"><KycSkeleton /></div>;

  if (submissionQuery.isError) return <main className="kyc-detail-page" data-testid="kyc-detail-error">
    <div className="kyc-detail-topline">
      <button type="button" className="btn kyc-back-button" onClick={props.onBack} data-testid="button-kyc-back"><ArrowLeft size={14} /> Retour à la file</button>
    </div>
    <section className="surface kyc-load-error" role="alert">
      <div className="kyc-error-mark"><AlertTriangle size={20} /></div>
      <span className="eyebrow">Lecture sécurisée indisponible</span>
      <h1>Impossible de charger ce dossier</h1>
      <p>Le service est indisponible ou votre rôle ne permet pas cette consultation. Réessayez dans un instant.</p>
      <button type="button" className="btn btn-primary" onClick={() => void submissionQuery.refetch()} data-testid="button-kyc-retry">
        <RefreshCw size={14} /> Réessayer
      </button>
    </section>
  </main>;

  if (!submissionQuery.data) return <main className="kyc-detail-page" data-testid="kyc-detail-not-found">
    <div className="kyc-detail-topline"><button type="button" className="btn kyc-back-button" onClick={props.onBack} data-testid="button-kyc-back"><ArrowLeft size={14} /> Retour à la file</button></div>
    <section className="surface kyc-load-error"><span className="eyebrow">Dossier indisponible</span><h1>Ce dossier est introuvable</h1><p>Vérifiez la file de vérification puis réessayez.</p></section>
  </main>;

  return <KycDetailContent key={submissionQuery.data.id} {...props} dossier={submissionQuery.data} />;
}
