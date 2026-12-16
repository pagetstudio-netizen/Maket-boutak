import { useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, Check, Globe2, Headset, Mail, Phone, Save, RefreshCw, ShieldCheck } from 'lucide-react';
import {
  getGetAdminSupportContactQueryKey,
  useGetAdminSupportContact,
  useUpdateAdminSupportContact,
} from '@workspace/api-client-react';
import type { SupportContactInput } from '@workspace/api-client-react';

function errorMessage(error: unknown) {
  const value = error as { message?: string; data?: { message?: string; error?: string } };
  return value?.data?.message || value?.data?.error || value?.message || 'Les coordonnées n’ont pas pu être enregistrées.';
}

export default function SupportContactSettingsPage({ canManage }: { canManage: boolean }) {
  const queryClient = useQueryClient();
  const query = useGetAdminSupportContact({
    query: { refetchInterval: 30_000, refetchOnWindowFocus: true },
  });
  const mutation = useUpdateAdminSupportContact();
  const [draft, setDraft] = useState<SupportContactInput | null>(null);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const dirty = useRef(false);

  useEffect(() => {
    if (!query.data || dirty.current) return;
    const { configurationVersion: _version, ...contact } = query.data.contact;
    setDraft(contact);
  }, [query.data]);

  const setField = (key: keyof SupportContactInput, value: string) => {
    dirty.current = true;
    setNotice('');
    setError('');
    setDraft((current) => current ? { ...current, [key]: value } : current);
  };

  const websiteError = draft?.websiteUrl && (() => {
    try {
      const url = new URL(draft.websiteUrl);
      return url.protocol !== 'https:' || Boolean(url.username || url.password);
    } catch {
      return true;
    }
  })();
  const otherContactError = draft?.otherContactUrl && (() => {
    try {
      const url = new URL(draft.otherContactUrl);
      return url.protocol !== 'https:' || Boolean(url.username || url.password);
    } catch {
      return true;
    }
  })();
  const customContactIncomplete = Boolean(draft && (Boolean(draft.otherContactLabel.trim()) !== Boolean(draft.otherContactUrl.trim())));
  const hasContactMethod = Boolean(draft?.whatsappPhone.trim() || draft?.phoneNumber.trim() || draft?.email.trim() || draft?.websiteUrl.trim() || draft?.otherContactUrl.trim());
  const invalid = !draft?.displayName.trim()
    || draft.whatsappPhone.length > 40
    || draft.phoneNumber.length > 40
    || draft.email.length > 254
    || draft.otherContactLabel.length > 60
    || draft.otherContactUrl.length > 2048
    || draft.hours.length > 120
    || draft.message.length > 500
    || Boolean(websiteError || otherContactError || customContactIncomplete);

  const save = () => {
    if (!draft || !canManage || invalid || mutation.isPending) return;
    setError('');
    setNotice('');
    mutation.mutate(
      { data: { contact: draft } },
      {
        onSuccess: (saved) => {
          const { configurationVersion: _version, ...contact } = saved.contact;
          dirty.current = false;
          setDraft(contact);
          setNotice('Les coordonnées sont enregistrées. Elles seront affichées dans l’application.');
          queryClient.setQueryData(getGetAdminSupportContactQueryKey(), saved);
          void queryClient.invalidateQueries({ queryKey: getGetAdminSupportContactQueryKey() });
        },
        onError: (saveError) => setError(errorMessage(saveError)),
      },
    );
  };

  if (query.isLoading && !query.data) {
    return <div className="surface section-card" role="status">Chargement des coordonnées du service client…</div>;
  }
  if (query.isError && !query.data) {
    return <div className="surface section-card support-settings-state" role="alert">
      <AlertTriangle size={18} />
      <span>Les coordonnées ne sont pas accessibles. Vérifiez la connexion à l’API Plesk.</span>
      <button className="btn btn-small" onClick={() => void query.refetch()}><RefreshCw size={12} /> Réessayer</button>
    </div>;
  }
  if (!draft) return null;

  return (
    <div className="support-settings-page" data-testid="support-contact-settings-page">
      <section className="surface support-settings-summary">
        <div className="support-settings-summary-icon"><Headset size={19} /></div>
        <div>
          <strong>Coordonnées publiques du service client</strong>
          <p>Les modifications sont enregistrées sur l’API TEKO et apparaissent dans l’écran « Contacter le service client » sans mise à jour de l’application.</p>
        </div>
        <span className="status-pill status-good">Synchronisé par l’API</span>
      </section>

      <section className="surface section-card">
        <div className="section-title">
          <div><h2>Informations de contact</h2><p>Un champ laissé vide masque ce moyen de contact dans l’application.</p></div>
        </div>
        <div className="form-grid support-contact-fields">
          <label className="form-label" htmlFor="support-display-name">Nom affiché
            <input id="support-display-name" className="field" maxLength={100} value={draft.displayName} disabled={!canManage || mutation.isPending} onChange={(event) => setField('displayName', event.target.value)} data-testid="input-support-display-name" />
          </label>
          <label className="form-label" htmlFor="support-whatsapp">Numéro WhatsApp
            <span className="support-input-wrap"><Phone size={14} /><input id="support-whatsapp" className="field" type="tel" maxLength={40} placeholder="+228 90 00 00 00" value={draft.whatsappPhone} disabled={!canManage || mutation.isPending} onChange={(event) => setField('whatsappPhone', event.target.value)} data-testid="input-support-whatsapp" /></span>
          </label>
          <label className="form-label" htmlFor="support-phone">Numéro d’appel
            <span className="support-input-wrap"><Phone size={14} /><input id="support-phone" className="field" type="tel" maxLength={40} placeholder="+228 90 00 00 00" value={draft.phoneNumber} disabled={!canManage || mutation.isPending} onChange={(event) => setField('phoneNumber', event.target.value)} data-testid="input-support-phone" /></span>
          </label>
          <label className="form-label" htmlFor="support-email">Adresse e-mail
            <span className="support-input-wrap"><Mail size={14} /><input id="support-email" className="field" type="email" maxLength={254} placeholder="assistance@teko.tg" value={draft.email} disabled={!canManage || mutation.isPending} onChange={(event) => setField('email', event.target.value)} data-testid="input-support-email" /></span>
          </label>
          <label className="form-label span-2" htmlFor="support-website">Site ou page d’aide HTTPS
            <span className="support-input-wrap"><Globe2 size={14} /><input id="support-website" className="field" type="url" maxLength={2048} placeholder="https://teko.tg/aide" value={draft.websiteUrl} disabled={!canManage || mutation.isPending} onChange={(event) => setField('websiteUrl', event.target.value)} data-testid="input-support-website" /></span>
            <small>Seules les adresses HTTPS sont acceptées.</small>
          </label>
          <label className="form-label" htmlFor="support-other-label">Autre moyen de contact
            <input id="support-other-label" className="field" maxLength={60} placeholder="Ex. Telegram" value={draft.otherContactLabel} disabled={!canManage || mutation.isPending} onChange={(event) => setField('otherContactLabel', event.target.value)} data-testid="input-support-other-label" />
          </label>
          <label className="form-label" htmlFor="support-other-url">Lien HTTPS correspondant
            <input id="support-other-url" className="field" type="url" maxLength={2048} placeholder="https://…" value={draft.otherContactUrl} disabled={!canManage || mutation.isPending} onChange={(event) => setField('otherContactUrl', event.target.value)} data-testid="input-support-other-url" />
          </label>
          <label className="form-label span-2" htmlFor="support-hours">Horaires de disponibilité
            <input id="support-hours" className="field" maxLength={120} placeholder="Ex. Du lundi au vendredi, 8 h–18 h" value={draft.hours} disabled={!canManage || mutation.isPending} onChange={(event) => setField('hours', event.target.value)} data-testid="input-support-hours" />
          </label>
          <label className="form-label span-2" htmlFor="support-message">Message affiché aux clients
            <textarea id="support-message" className="textarea" rows={3} maxLength={500} value={draft.message} disabled={!canManage || mutation.isPending} onChange={(event) => setField('message', event.target.value)} data-testid="input-support-message" />
            <small>{draft.message.length}/500 caractères</small>
          </label>
        </div>
        {!hasContactMethod && <div className="support-settings-warning" role="alert"><AlertTriangle size={15} />Aucun moyen de contact ne sera visible tant qu’un numéro, un e-mail ou un site n’est pas renseigné.</div>}
        {(websiteError || otherContactError) && <div className="support-settings-error" role="alert">Le site d’aide et le lien de contact supplémentaire doivent utiliser HTTPS.</div>}
        {customContactIncomplete && <div className="support-settings-error" role="alert">Renseignez le nom et le lien du moyen de contact supplémentaire.</div>}
        {notice && <div className="support-settings-success" role="status"><Check size={15} />{notice}</div>}
        {error && <div className="support-settings-error" role="alert">{error}</div>}
        {!canManage && <div className="support-settings-warning" role="note"><ShieldCheck size={15} />Votre rôle ne permet pas de modifier ces informations.</div>}
        <footer className="support-settings-footer">
          <div className="support-settings-audit"><ShieldCheck size={14} /><span>Modifications tracées dans le journal d’audit.</span>
            {query.data?.updatedAt && <small>Dernière modification : {new Intl.DateTimeFormat('fr-FR', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(query.data.updatedAt))}{query.data.updatedByName ? ` · ${query.data.updatedByName}` : ''}</small>}
          </div>
          <button type="button" className="btn btn-primary" onClick={save} disabled={!canManage || !dirty.current || invalid || mutation.isPending} data-testid="button-save-support-contact">
            <Save size={14} />{mutation.isPending ? 'Enregistrement…' : 'Enregistrer les coordonnées'}
          </button>
        </footer>
      </section>
    </div>
  );
}
