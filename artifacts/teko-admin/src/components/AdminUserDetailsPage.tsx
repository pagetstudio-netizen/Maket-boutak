import { useState, type FormEvent } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { ArrowRight, KeyRound, MapPin, RefreshCw, Save, ShieldCheck, Trash2, UserRound } from 'lucide-react';
import {
  getGetAdminUserQueryKey,
  getListAdminAuditEventsQueryKey,
  getListAdminUsersQueryKey,
  useGetAdminUser,
  useGetAdminUserReferrals,
  usePermanentlyDeleteAdminUser,
  useResetAdminUserPassword,
  useSetAdminUserReferralCode,
  useUpdateAdminUser,
} from '@workspace/api-client-react';
import type { AdminUserDetail } from '@workspace/api-client-react';

type Props = {
  userId: string;
  canManage: boolean;
  canViewReferrals: boolean;
  canViewLocation: boolean;
  onBack: () => void;
  onChangeAccess: (user: AdminUserDetail) => void;
  onViewReferrals: (user: { id: string; name: string; inviteCode: string | null }) => void;
  onDeleted: (cleanupPending: boolean) => void;
};

const displayDate = (value?: string | null) => {
  if (!value) return '—';
  const timestamp = Date.parse(value);
  return Number.isFinite(timestamp)
    ? new Intl.DateTimeFormat('fr-FR', { dateStyle: 'medium', timeStyle: 'short' }).format(timestamp)
    : value;
};

function errorText(error: unknown) {
  const value = error as {
    message?: string;
    status?: number;
    data?: { message?: string; error?: string | { code?: string; message?: string } };
    response?: { status?: number; data?: { message?: string; error?: string | { code?: string; message?: string } } };
  };
  const payload = value?.data ?? value?.response?.data;
  const apiError = payload?.error;
  const code = typeof apiError === 'string' ? apiError : apiError?.code;
  const message = payload?.message ?? (typeof apiError === 'object' ? apiError.message : undefined);
  if (code === 'INVALID_EMAIL' || code === 'UNSUPPORTED_EMAIL_DOMAIN') return 'Veuillez utiliser un e-mail valide.';
  if (value?.status === 401 || value?.status === 403 || value?.response?.status === 401 || value?.response?.status === 403) {
    return 'Accès refusé. Vérifiez votre session et vos habilitations.';
  }
  if (message) return message;
  if (error instanceof Error) return error.message;
  return 'La demande n’a pas abouti. Réessayez.';
}

function DetailField({ label, value, mono = false }: { label: string; value: string | number; mono?: boolean }) {
  return <div className="detail-field">
    <span className="cell-sub">{label}</span>
    <strong className={mono ? 'mono' : undefined}>{value || '—'}</strong>
  </div>;
}

function UserAccountEditor({
  account,
  canManage,
  canViewReferrals,
  canViewLocation,
  onChangeAccess,
  onViewReferrals,
  onDeleted,
}: {
  account: AdminUserDetail;
  canManage: boolean;
  canViewReferrals: boolean;
  canViewLocation: boolean;
  onChangeAccess: (user: AdminUserDetail) => void;
  onViewReferrals: Props['onViewReferrals'];
  onDeleted: Props['onDeleted'];
}) {
  const queryClient = useQueryClient();
  const [name, setName] = useState(account.name);
  const [email, setEmail] = useState(account.email);
  const [phone, setPhone] = useState(account.phone ?? '');
  const [profileMessage, setProfileMessage] = useState('');
  const [code, setCode] = useState(account.inviteCode ?? '');
  const [codeReason, setCodeReason] = useState('');
  const [codeMessage, setCodeMessage] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordMessage, setPasswordMessage] = useState('');

  const updateProfile = useUpdateAdminUser();
  const updateReferralCode = useSetAdminUserReferralCode();
  const resetPassword = useResetAdminUserPassword();
  const deleteAccount = usePermanentlyDeleteAdminUser();
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [deleteConfirmEmail, setDeleteConfirmEmail] = useState('');
  const [deleteMessage, setDeleteMessage] = useState('');
  const referralParams = { userId: account.id, page: 1, pageSize: 1 };
  const referrals = useGetAdminUserReferrals(referralParams, {
    query: {
      enabled: canViewReferrals,
      refetchOnMount: 'always',
    },
  });

  const refreshAccountData = () => {
    void queryClient.invalidateQueries({ queryKey: getGetAdminUserQueryKey(account.id) });
    void queryClient.invalidateQueries({ queryKey: getListAdminUsersQueryKey() });
    void queryClient.invalidateQueries({ queryKey: getListAdminAuditEventsQueryKey() });
  };

  const saveProfile = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setProfileMessage('');
    updateProfile.mutate({
      id: account.id,
      data: {
        name: name.trim(),
        email: email.trim().toLowerCase(),
        phone: phone.trim() || null,
      },
    }, {
      onSuccess: (response) => {
        setName(response.account.name);
        setEmail(response.account.email);
        setPhone(response.account.phone ?? '');
        setProfileMessage('Les informations du compte ont été enregistrées.');
        refreshAccountData();
      },
      onError: (error) => setProfileMessage(errorText(error)),
    });
  };

  const saveReferralCode = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setCodeMessage('');
    updateReferralCode.mutate({
      id: account.id,
      data: { code: code.trim().toUpperCase(), note: codeReason.trim() },
    }, {
      onSuccess: (result) => {
        setCode(result.inviteCode);
        setCodeReason('');
        setCodeMessage('Le code de parrainage a été modifié.');
        refreshAccountData();
      },
      onError: (error) => setCodeMessage(errorText(error)),
    });
  };

  const savePassword = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setPasswordMessage('');
    if (newPassword.length < 8) {
      setPasswordMessage('Le mot de passe doit contenir au moins 8 caractères.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordMessage('Les deux mots de passe ne correspondent pas.');
      return;
    }
    resetPassword.mutate({
      id: account.id,
      data: { newPassword },
    }, {
      onSuccess: (result) => {
        setNewPassword('');
        setConfirmPassword('');
        setPasswordMessage(`Mot de passe remplacé. ${result.sessionsRevoked} session${result.sessionsRevoked > 1 ? 's' : ''} active${result.sessionsRevoked > 1 ? 's' : ''} révoquée${result.sessionsRevoked > 1 ? 's' : ''}.`);
        refreshAccountData();
      },
      onError: (error) => setPasswordMessage(errorText(error)),
    });
  };

  const confirmPermanentDeletion = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setDeleteMessage('');
    deleteAccount.mutate({
      id: account.id,
      data: { confirmEmail: deleteConfirmEmail.trim() },
    }, {
      onSuccess: (result) => {
        void queryClient.invalidateQueries({ queryKey: getListAdminUsersQueryKey() });
        void queryClient.invalidateQueries({ queryKey: getListAdminAuditEventsQueryKey() });
        onDeleted(result.cleanupPending);
      },
      onError: (error) => setDeleteMessage(errorText(error)),
    });
  };

  const referralSummary = referrals.data?.summary;

  return <div className="user-details-layout" data-testid="admin-user-details">
    <section className="surface section-card">
      <div className="section-title">
        <div>
          <span className="eyebrow">Profil TEKO</span>
          <h2><UserRound size={17} /> Informations du compte</h2>
          <p>Les rôles administrateur et les documents KYC se gèrent dans leurs espaces dédiés.</p>
        </div>
        <span className={`status-pill ${account.status === 'active' ? 'status-good' : 'status-warn'}`}>{account.status === 'active' ? 'Actif' : 'Désactivé'}</span>
      </div>

      <div className="user-detail-grid">
        <DetailField label="Nom complet" value={account.name} />
        <DetailField label="Adresse e-mail" value={account.email} />
        <DetailField label="Téléphone" value={account.phone || '—'} />
        <DetailField label="Identifiant" value={account.id} mono />
        <DetailField label="Type de compte" value={account.role} />
        <DetailField label="Méthode de connexion" value={account.provider === 'google' ? 'Google' : 'E-mail et mot de passe'} />
        <DetailField label="Code de parrainage" value={account.inviteCode || 'Aucun'} mono />
        <DetailField label="Créé le" value={displayDate(account.createdAt)} />
        <DetailField label="Dernière mise à jour" value={displayDate(account.updatedAt)} />
        <DetailField label="Statut KYC" value={account.kycStatus.replaceAll('_', ' ')} />
        <DetailField label="Date de naissance déclarée" value={account.birthDate || '—'} />
        <DetailField label="Genre déclaré" value={account.gender || '—'} />
        <DetailField label="Compte parrain" value={account.referredById || 'Aucun'} mono />
      </div>
      {canManage && <div className="action-row user-detail-actions">
        <button className="btn" onClick={() => onChangeAccess(account)} data-testid="button-user-details-access">
          <ShieldCheck size={13} /> {account.status === 'active' ? 'Désactiver le compte' : 'Réactiver le compte'}
        </button>
        {canViewReferrals && <button className="btn" onClick={() => onViewReferrals({ id: account.id, name: account.name, inviteCode: account.inviteCode })} data-testid="button-user-details-referrals">
          Voir l’équipe de parrainage <ArrowRight size={12} />
        </button>}
      </div>}
    </section>

    <section className="surface section-card">
      <div className="section-title">
        <div><span className="eyebrow">Activité associée</span><h2>Résumé du compte</h2><p>Compteurs liés à ce compte dans la marketplace.</p></div>
      </div>
      <div className="user-detail-metrics">
        <div><strong>{account.shopCount}</strong><span>Boutiques</span></div>
        <div><strong>{account.productCount}</strong><span>Produits</span></div>
        <div><strong>{account.orderCount}</strong><span>Commandes comme acheteur</span></div>
        <div><strong>{account.sellerOrderCount}</strong><span>Commandes contenant ses produits</span></div>
      </div>
    </section>

    {canViewLocation && <section className="surface section-card">
      <div className="section-title">
        <div><span className="eyebrow">Données de localisation</span><h2><MapPin size={17} /> Dernière position connue</h2><p>Position enregistrée pendant l’utilisation de l’application; aucun historique GPS n’est conservé.</p></div>
      </div>
      {account.currentLocation ? <>
        <div className="user-detail-metrics user-detail-metrics-four">
          <DetailField label="Ville" value={account.currentLocation.city || 'Non déterminée'} />
          <DetailField label="Région" value={account.currentLocation.region || 'Non déterminée'} />
          <DetailField label="Pays" value={account.currentLocation.country || 'Non déterminé'} />
          <DetailField label="Précision signalée" value={account.currentLocation.accuracyMeters == null ? 'Inconnue' : `± ${Math.round(account.currentLocation.accuracyMeters)} m`} />
          <DetailField label="Latitude" value={Number(account.currentLocation.latitude).toFixed(5)} mono />
          <DetailField label="Longitude" value={Number(account.currentLocation.longitude).toFixed(5)} mono />
          <DetailField label="Mise à jour" value={displayDate(account.currentLocation.updatedAt)} />
          <DetailField label="Autorisation initiale" value={displayDate(account.currentLocation.consentAt)} />
        </div>
        <div className="confidential-note"><ShieldCheck size={14} /><span>Cette position est fournie par l’appareil et n’est pas une preuve d’identité ou de fraude.</span></div>
      </> : <p className="cell-sub">Aucune position n’a encore été enregistrée pour ce compte.</p>}
    </section>}

    {canViewReferrals && <section className="surface section-card">
      <div className="section-title">
        <div><span className="eyebrow">Parrainage</span><h2>Équipe et gains</h2><p>Les montants restent en lecture seule depuis cette fiche.</p></div>
        <button className="btn btn-small" onClick={() => onViewReferrals({ id: account.id, name: account.name, inviteCode: account.inviteCode })}>Détails <ArrowRight size={11} /></button>
      </div>
      {referrals.isLoading ? <div className="cell-sub">Chargement des données de parrainage…</div>
        : referrals.isError ? <div className="form-error" role="alert">{errorText(referrals.error)}</div>
          : referralSummary ? <div className="user-detail-metrics user-detail-metrics-four">
            <div><strong>{referralSummary.invitedUsers}</strong><span>Membres invités</span></div>
            <div><strong>{referralSummary.rewardedUsers}</strong><span>Récompensés</span></div>
            <div><strong>{referralSummary.earnedRewardCoins}</strong><span>Teko coins gagnés</span></div>
            <div><strong>{new Intl.NumberFormat('fr-FR').format(referralSummary.availableXof)} F CFA</strong><span>Solde disponible</span></div>
          </div> : <div className="cell-sub">Aucune donnée de parrainage disponible.</div>}
    </section>}

    {canManage && <section className="surface section-card">
      <div className="section-title">
        <div><span className="eyebrow">Modification autorisée</span><h2>Modifier les coordonnées</h2><p>Les adresses e-mail acceptées restent limitées à Gmail et iCloud.</p></div>
      </div>
      <form className="user-detail-form" onSubmit={saveProfile}>
        <label className="form-label">Nom complet<input className="field" required minLength={2} maxLength={120} value={name} onChange={(event) => setName(event.target.value)} autoComplete="name" /></label>
        <label className="form-label">Adresse e-mail<input className="field" required type="email" maxLength={254} value={email} onChange={(event) => setEmail(event.target.value)} autoComplete="email" /></label>
        <label className="form-label">Téléphone<input className="field" type="tel" maxLength={40} value={phone} onChange={(event) => setPhone(event.target.value)} autoComplete="tel" /></label>
        <div className="user-detail-form-actions">
          <button className="btn btn-primary" type="submit" disabled={updateProfile.isPending}>
            <Save size={13} /> {updateProfile.isPending ? 'Enregistrement…' : 'Enregistrer les coordonnées'}
          </button>
          {profileMessage && <span className={updateProfile.isError ? 'form-error' : 'form-success'} role="status">{profileMessage}</span>}
        </div>
        <div className="confidential-note"><ShieldCheck size={14} /><span>Un changement d’e-mail ferme les sessions actives de cet utilisateur. Les mots de passe ne sont jamais affichés.</span></div>
      </form>
    </section>}

    {canManage && <section className="surface section-card">
      <div className="section-title">
        <div><span className="eyebrow">Parrainage TEKO</span><h2>Modifier le code du compte</h2><p>Le code précédent ne pourra plus servir aux nouveaux parrainages.</p></div>
      </div>
      <form className="user-detail-form" onSubmit={saveReferralCode}>
        <label className="form-label">Code de parrainage<input className="field mono" required minLength={4} maxLength={12} pattern="[A-Za-z0-9]{4,12}" value={code} onChange={(event) => setCode(event.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12))} autoComplete="off" /></label>
        <label className="form-label">Motif de la modification<textarea className="textarea" required minLength={5} maxLength={500} value={codeReason} onChange={(event) => setCodeReason(event.target.value)} /></label>
        <div className="user-detail-form-actions">
          <button className="btn btn-primary" type="submit" disabled={updateReferralCode.isPending || !/^[A-Z0-9]{4,12}$/.test(code.trim()) || codeReason.trim().length < 5}>
            <Save size={13} /> {updateReferralCode.isPending ? 'Enregistrement…' : 'Enregistrer le code'}
          </button>
          {codeMessage && <span className={updateReferralCode.isError ? 'form-error' : 'form-success'} role="status">{codeMessage}</span>}
        </div>
      </form>
    </section>}

    {canManage && <section className="surface section-card">
      <div className="section-title">
        <div><span className="eyebrow">Sécurité du compte</span><h2><KeyRound size={17} /> Réinitialiser le mot de passe</h2><p>Le mot de passe actuel n’est jamais révélé à l’administrateur.</p></div>
      </div>
      <form className="user-detail-form" onSubmit={savePassword}>
        <label className="form-label">Nouveau mot de passe<input className="field" required type="password" minLength={8} maxLength={200} value={newPassword} onChange={(event) => setNewPassword(event.target.value)} autoComplete="new-password" /></label>
        <label className="form-label">Confirmer le nouveau mot de passe<input className="field" required type="password" minLength={8} maxLength={200} value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} autoComplete="new-password" /></label>
        <div className="confidential-note"><ShieldCheck size={14} /><span>La validation remplace le mot de passe et révoque les sessions actives. Communiquez le nouveau mot de passe par un canal séparé. La page de récupération existante n’est pas modifiée.</span></div>
        <div className="user-detail-form-actions">
          <button className="btn btn-danger" type="submit" disabled={resetPassword.isPending || newPassword.length < 8 || newPassword !== confirmPassword}>
            <RefreshCw size={13} /> {resetPassword.isPending ? 'Réinitialisation…' : 'Confirmer la réinitialisation'}
          </button>
          {passwordMessage && <span className={resetPassword.isError || passwordMessage.startsWith('Les deux') || passwordMessage.startsWith('Le mot') ? 'form-error' : 'form-success'} role="status">{passwordMessage}</span>}
        </div>
      </form>
    </section>}

    {canManage && <section className="surface section-card account-delete-zone">
      <div className="section-title">
        <div><span className="eyebrow">Action irréversible</span><h2>Supprimer définitivement le compte</h2><p>Le compte, ses boutiques, ses pièces KYC et ses données associées seront effacés.</p></div>
      </div>
      <button className="btn btn-danger" type="button" onClick={() => { setDeleteConfirmEmail(''); setDeleteMessage(''); setDeleteDialogOpen(true); }} data-testid="button-open-permanent-delete">
        <Trash2 size={13} /> Supprimer définitivement
      </button>
    </section>}

    {!canManage && <div className="confidential-note"><ShieldCheck size={14} /><span>Votre rôle permet de consulter ces informations, mais pas de modifier le compte.</span></div>}

    {deleteDialogOpen && <div className="modal-backdrop" role="presentation">
      <form className="modal account-delete-modal" role="dialog" aria-modal="true" aria-labelledby="account-delete-title" onSubmit={confirmPermanentDeletion}>
        <h2 id="account-delete-title">Confirmer la suppression définitive</h2>
        <p>Cette action efface le compte et ses données TEKO, notamment les dossiers KYC, boutiques, produits, commandes, paiements, retraits et historiques associés.</p>
        <p>Les commandes et notifications liées seront aussi retirées pour leurs autres participants. Les récompenses de parrainage liées peuvent diminuer le solde du parrain. Les écritures comptables nécessaires aux autres comptes peuvent être conservées sans lien direct avec ce compte. Les traces déjà envoyées à des services externes ne peuvent pas être supprimées par TEKO. Une trace administrative minimale, sans e-mail, sera conservée.</p>
        <label className="form-label" htmlFor="delete-account-email">Saisis l’adresse e-mail exacte du compte
          <input id="delete-account-email" className="field" type="email" required autoComplete="off" value={deleteConfirmEmail} onChange={(event) => setDeleteConfirmEmail(event.target.value)} placeholder={account.email} data-testid="input-confirm-delete-email" />
        </label>
        {deleteMessage && <div className="form-error" role="alert">{deleteMessage}</div>}
        <div className="modal-actions">
          <button className="btn" type="button" onClick={() => setDeleteDialogOpen(false)} disabled={deleteAccount.isPending}>Annuler</button>
          <button className="btn btn-danger" type="submit" disabled={deleteAccount.isPending || deleteConfirmEmail.trim().toLowerCase() !== account.email.trim().toLowerCase()} data-testid="button-confirm-permanent-delete">
            <Trash2 size={13} /> {deleteAccount.isPending ? 'Suppression…' : 'Effacer le compte'}
          </button>
        </div>
      </form>
    </div>}
  </div>;
}

export default function AdminUserDetailsPage({ userId, canManage, canViewReferrals, canViewLocation, onBack, onChangeAccess, onViewReferrals, onDeleted }: Props) {
  const accountQuery = useGetAdminUser(userId, {
    query: { refetchOnMount: 'always' },
  });

  return <div className="admin-user-details-page">
    <div className="user-details-back-row">
      <button className="btn" type="button" onClick={onBack} data-testid="button-back-to-users">Retour aux comptes</button>
      {accountQuery.isError && <button className="btn btn-small" type="button" onClick={() => void accountQuery.refetch()}><RefreshCw size={12} /> Réessayer</button>}
    </div>
    {accountQuery.isLoading ? <div className="surface section-card"><p>Chargement du dossier utilisateur…</p></div>
      : accountQuery.isError ? <div className="page-error" role="alert">{errorText(accountQuery.error)}</div>
        : accountQuery.data?.account ? <UserAccountEditor
          key={accountQuery.data.account.id}
          account={accountQuery.data.account}
          canManage={canManage}
          canViewReferrals={canViewReferrals}
          canViewLocation={canViewLocation}
          onChangeAccess={onChangeAccess}
          onViewReferrals={onViewReferrals}
          onDeleted={onDeleted}
        /> : <div className="page-error" role="alert">Ce compte est introuvable.</div>}
  </div>;
}
