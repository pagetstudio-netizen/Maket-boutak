import { useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, Check, Power, RefreshCw, Save, ShieldCheck } from 'lucide-react';
import {
  getGetAdminPlatformControlsQueryKey,
  useGetAdminPlatformControls,
  useUpdateAdminPlatformControls,
} from '@workspace/api-client-react';
import type { AdminPlatformServices } from '@workspace/api-client-react';

const serviceRows: {
  key: keyof AdminPlatformServices;
  title: string;
  description: string;
  effect: string;
}[] = [
  {
    key: 'registrations',
    title: 'Inscriptions',
    description: 'Création de nouveaux comptes clients et vendeurs.',
    effect: 'Les nouvelles inscriptions sont refusées; les comptes existants restent accessibles.',
  },
  {
    key: 'logins',
    title: 'Connexion',
    description: 'Connexion des comptes clients et vendeurs.',
    effect: 'Les nouvelles connexions sont refusées. Les sessions déjà ouvertes ne sont pas supprimées.',
  },
  {
    key: 'purchases',
    title: 'Achats de produits',
    description: 'Création et confirmation des nouvelles commandes.',
    effect: 'L’API refuse toute nouvelle commande. Les commandes existantes restent consultables.',
  },
  {
    key: 'payments',
    title: 'Paiements électroniques',
    description: 'Paiements Mobile Money et autres paiements électroniques.',
    effect: 'Les paiements électroniques sont refusés; le paiement à la livraison reste distinct.',
  },
  {
    key: 'sellerWithdrawals',
    title: 'Retraits vendeurs',
    description: 'Nouvelles demandes de retrait depuis les espaces vendeurs.',
    effect: 'L’API refuse les nouveaux retraits. Les demandes déjà enregistrées restent consultables.',
  },
  {
    key: 'referrals',
    title: 'Parrainage',
    description: 'Codes, conversions de coins et demandes de retrait de commissions.',
    effect: 'Les nouvelles opérations de parrainage sont refusées; l’historique reste consultable.',
  },
];

function getErrorMessage(error: unknown) {
  const value = error as { message?: string; data?: { message?: string; error?: string } };
  return value?.data?.message || value?.data?.error || value?.message || 'La configuration n’a pas pu être enregistrée.';
}

export default function PlatformControlsPage({ canManage = true }: { canManage?: boolean }) {
  const queryClient = useQueryClient();
  const controlsQuery = useGetAdminPlatformControls({
    query: { refetchInterval: 30_000, refetchOnWindowFocus: true },
  });
  const saveMutation = useUpdateAdminPlatformControls();
  const [draft, setDraft] = useState<AdminPlatformServices | null>(null);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const hasLocalChanges = useRef(false);

  useEffect(() => {
    if (!controlsQuery.data || hasLocalChanges.current) return;
    setDraft(controlsQuery.data.services);
  }, [controlsQuery.data]);

  const updateService = (key: keyof AdminPlatformServices, patch: Partial<AdminPlatformServices[keyof AdminPlatformServices]>) => {
    hasLocalChanges.current = true;
    setNotice('');
    setError('');
    setDraft((current) => {
      if (!current) return current;
      const service = current[key];
      const next = { ...service, ...patch };
      if (patch.enabled === true) next.reason = '';
      return { ...current, [key]: next };
    });
  };

  const invalidReason = Boolean(draft && serviceRows.some(({ key }) => (
    !draft[key].enabled && draft[key].reason.trim().length < 3
  )));
  const disabledCount = draft ? serviceRows.filter(({ key }) => !draft[key].enabled).length : 0;

  const save = () => {
    if (!draft || !canManage || invalidReason || saveMutation.isPending) return;
    setError('');
    setNotice('');
    saveMutation.mutate(
      { data: { services: draft } },
      {
        onSuccess: (saved) => {
          hasLocalChanges.current = false;
          setDraft(saved.services);
          setNotice('Les réglages sont enregistrés et appliqués par l’API TEKO.');
          queryClient.setQueryData(getGetAdminPlatformControlsQueryKey(), saved);
          void queryClient.invalidateQueries({ queryKey: getGetAdminPlatformControlsQueryKey() });
        },
        onError: (saveError) => setError(getErrorMessage(saveError)),
      },
    );
  };

  if (controlsQuery.isLoading && !controlsQuery.data) {
    return <div className="platform-state surface" role="status">Chargement des réglages de la plateforme…</div>;
  }
  if (controlsQuery.isError && !controlsQuery.data) {
    return <div className="platform-state surface" role="alert">
      <AlertTriangle size={18} />
      <span>Les réglages ne sont pas disponibles. Vérifiez la connexion à l’API Plesk.</span>
      <button className="btn btn-small" onClick={() => void controlsQuery.refetch()}><RefreshCw size={12} /> Réessayer</button>
    </div>;
  }
  if (!draft) return null;

  return (
    <div className="platform-controls" data-testid="platform-controls-page">
      <section className="platform-overview surface">
        <div className="platform-overview-icon"><Power size={18} /></div>
        <div className="platform-overview-copy">
          <strong>{disabledCount === 0 ? 'Tous les services sont actifs' : `${disabledCount} service${disabledCount > 1 ? 's' : ''} suspendu${disabledCount > 1 ? 's' : ''}`}</strong>
          <span>Ces règles sont vérifiées par le serveur à chaque opération. Un clic sur un bouton de mise à jour ne suffit pas à contourner un blocage.</span>
        </div>
        <span className={`status-pill ${disabledCount ? 'status-warn' : 'status-good'}`} data-testid="platform-controls-status">
          {disabledCount ? 'Maintenance' : 'Opérationnel'}
        </span>
      </section>

      <div className="platform-controls-grid">
        {serviceRows.map(({ key, title, description, effect }) => {
          const service = draft[key];
          const inputId = `platform-control-${key}`;
          return (
            <section className="platform-control-card surface" key={key} data-testid={`platform-service-${key}`}>
              <header className="platform-control-header">
                <div className={`platform-control-icon ${service.enabled ? 'is-enabled' : 'is-disabled'}`}>
                  {service.enabled ? <Check size={17} /> : <Power size={17} />}
                </div>
                <div className="platform-control-heading">
                  <h2>{title}</h2>
                  <p>{description}</p>
                </div>
                <label className="platform-switch" htmlFor={inputId}>
                  <input
                    id={inputId}
                    type="checkbox"
                    role="switch"
                    checked={service.enabled}
                    disabled={!canManage || saveMutation.isPending}
                    onChange={(event) => updateService(key, { enabled: event.target.checked })}
                    aria-label={`${service.enabled ? 'Désactiver' : 'Activer'} ${title}`}
                    data-testid={`toggle-platform-${key}`}
                  />
                  <span>{service.enabled ? 'Activé' : 'Désactivé'}</span>
                </label>
              </header>
              <p className="platform-control-effect">{effect}</p>
              {!service.enabled && (
                <div className="platform-reason-field">
                  <label className="form-label" htmlFor={`${inputId}-reason`}>Motif affiché aux utilisateurs</label>
                  <textarea
                    id={`${inputId}-reason`}
                    className="textarea"
                    rows={3}
                    maxLength={500}
                    minLength={3}
                    required
                    value={service.reason}
                    disabled={!canManage || saveMutation.isPending}
                    onChange={(event) => updateService(key, { reason: event.target.value })}
                    placeholder="Expliquez clairement pourquoi le service est temporairement indisponible."
                    data-testid={`input-platform-reason-${key}`}
                  />
                  <small>{service.reason.length}/500 · au moins 3 caractères sont obligatoires</small>
                </div>
              )}
            </section>
          );
        })}
      </div>

      {notice && <div className="platform-notice is-success" role="status"><Check size={15} />{notice}</div>}
      {error && <div className="platform-notice is-error" role="alert"><AlertTriangle size={15} />{error}</div>}
      {invalidReason && <div className="platform-notice is-error" role="alert">Ajoutez un motif d’au moins 3 caractères pour chaque service désactivé.</div>}
      {!canManage && <div className="platform-notice" role="note"><ShieldCheck size={15} />Votre rôle permet de consulter ces réglages, mais pas de les modifier.</div>}
      <footer className="platform-controls-footer">
        <div className="platform-audit-caption">
          <ShieldCheck size={14} />
          <span>Chaque modification est enregistrée dans le journal d’audit.</span>
          {controlsQuery.data?.updatedAt && <small>Dernière mise à jour : {new Intl.DateTimeFormat('fr-FR', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(controlsQuery.data.updatedAt))}{controlsQuery.data.updatedByName ? ` · ${controlsQuery.data.updatedByName}` : ''}</small>}
        </div>
        <button
          type="button"
          className="btn btn-primary"
          onClick={save}
          disabled={!canManage || !hasLocalChanges.current || invalidReason || saveMutation.isPending}
          data-testid="button-save-platform-controls"
        >
          <Save size={14} />{saveMutation.isPending ? 'Application…' : 'Enregistrer les réglages'}
        </button>
      </footer>
    </div>
  );
}
