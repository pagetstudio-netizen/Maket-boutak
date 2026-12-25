import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  AlertCircle, ArrowDownRight, Check, Clock3, ImagePlus, Palette, RefreshCw,
  RotateCcw, Save, ShieldCheck, Smartphone, Upload,
} from 'lucide-react';
import {
  getGetAdminVisualIdentityQueryKey,
  useGetAdminVisualIdentity,
  useUpdateAdminVisualIdentity,
  useUploadAdminVisualIdentityIconImage,
} from '@workspace/api-client-react';
import type {
  AdminVisualIdentityConfig, AdminVisualIdentityHistoryEvent, AdminVisualIdentityIcon,
  AdminVisualIdentityInput, AdminVisualIdentityInputIconId, AdminVisualIdentityTheme,
} from '@workspace/api-client-react';

const ICONS: { id: AdminVisualIdentityInputIconId; label: string }[] = [
  { id: 'classic-green', label: 'Classique verte' },
  { id: 'black', label: 'Noire' },
  { id: 'white', label: 'Blanche' },
  { id: 'special', label: 'Spéciale' },
  { id: 'promotional', label: 'Promotionnelle' },
];
const COLOR_FIELDS: { key: keyof AdminVisualIdentityTheme['colors']; label: string }[] = [
  { key: 'green', label: 'Vert principal' }, { key: 'black', label: 'Noir' },
  { key: 'white', label: 'Blanc' }, { key: 'surface', label: 'Surface' },
  { key: 'muted', label: 'Atténué' }, { key: 'canvas', label: 'Fond de page' },
  { key: 'line', label: 'Ligne' }, { key: 'forest', label: 'Vert forêt' },
  { key: 'softGreen', label: 'Vert doux' },
];
const EVENT_LABELS: Record<string, string> = {
  applied: 'Icône appliquée', scheduled: 'Activation planifiée',
  schedule_activated: 'Planification activée', restored: 'Icône par défaut restaurée',
  settings_updated: 'Paramètres modifiés', asset_uploaded: 'Aperçu téléversé',
};
const formatDate = (value?: string | null) => value
  ? new Intl.DateTimeFormat('fr-FR', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value))
  : '—';
const formatNumber = (value?: number) => typeof value === 'number' ? new Intl.NumberFormat('fr-FR').format(value) : '—';
const localDateTime = (value: string) => {
  if (!value) return '';
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? '' : new Date(parsed.getTime() - parsed.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
};
const errorText = (reason: unknown) => {
  const value = reason as { message?: string; status?: number; data?: { message?: string; error?: string }; response?: { status?: number; data?: { message?: string; error?: string } } };
  return value?.data?.message ?? value?.data?.error ?? value?.response?.data?.message ?? value?.response?.data?.error ?? value?.message ?? 'Le service a refusé la modification. Réessayez ou vérifiez les prérequis de build.';
};
const iconLabel = (id?: string | null) => ICONS.find((icon) => icon.id === id)?.label ?? (id || '—');
const asLocalInput = (value?: string | null) => value ? localDateTime(value) : '';
const initialTheme = (): AdminVisualIdentityTheme => ({
  enabled: true,
  colors: { green: '#B9F36A', black: '#19352B', white: '#FFFFFF', surface: '#F4F5F7', muted: '#718078', canvas: '#F7F9FB', line: '#E6E2D7', forest: '#19352B', softGreen: '#EAF4D9' },
  texts: { homeTagline: '' },
  images: { homeHeroUrl: null, notificationImageUrl: null },
});

function NativeBadge({ ready }: { ready: boolean }) {
  return <span className={`vi-native-badge ${ready ? 'is-ready' : 'is-pending'}`}><span />{ready ? 'Native disponible' : 'Build requis'}</span>;
}

function HistoryRow({ event }: { event: AdminVisualIdentityHistoryEvent }) {
  const details = [event.previousIconId && `Avant : ${iconLabel(event.previousIconId)}`, event.currentIconId && `Après : ${iconLabel(event.currentIconId)}`].filter(Boolean);
  return <article className="vi-history-row">
    <span className="vi-history-mark" aria-hidden="true"><Check size={13} /></span>
    <div className="vi-history-copy">
      <strong>{EVENT_LABELS[event.eventType] ?? event.eventType}</strong>
      <span>{details.length ? details.join(' · ') : event.actorName || 'Modification de configuration'} · version {event.configurationVersion}</span>
      {event.actorName && <small>Par {event.actorName}</small>}
    </div>
    <time>{formatDate(event.createdAt)}</time>
  </article>;
}

export default function VisualIdentityPage({ canManage = true }: { canManage?: boolean }) {
  const queryClient = useQueryClient();
  const queryKey = getGetAdminVisualIdentityQueryKey();
  const identityQuery = useGetAdminVisualIdentity({ query: { queryKey, refetchOnMount: 'always' } });
  const updateIdentity = useUpdateAdminVisualIdentity();
  const uploadPreview = useUploadAdminVisualIdentityIconImage();
  const identity = identityQuery.data;
  const config = identity?.config;
  const icons = identity?.icons ?? [];
  const [themeDraft, setThemeDraft] = useState<AdminVisualIdentityTheme>(initialTheme);
  const [draftVersion, setDraftVersion] = useState<number | null>(null);
  const [selectedIcon, setSelectedIcon] = useState<AdminVisualIdentityInputIconId>('classic-green');
  const [scheduleAt, setScheduleAt] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [fileVariant, setFileVariant] = useState<AdminVisualIdentityInputIconId | ''>('');
  const [localPreview, setLocalPreview] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const busy = updateIdentity.isPending || uploadPreview.isPending;
  const activeIcon = icons.find((icon) => icon.id === selectedIcon);
  const isDirty = config ? JSON.stringify(themeDraft) !== JSON.stringify(config.theme) : false;

  useEffect(() => {
    if (config && draftVersion !== config.configurationVersion) {
      setThemeDraft(config.theme);
      setDraftVersion(config.configurationVersion);
      setScheduleAt(asLocalInput(config.scheduledActivation?.at));
      setSelectedIcon(config.currentIconId);
    }
  }, [config, draftVersion]);
  useEffect(() => () => { if (localPreview) URL.revokeObjectURL(localPreview); }, [localPreview]);

  const refresh = () => queryClient.invalidateQueries({ queryKey });
  const runUpdate = (data: AdminVisualIdentityInput, success: string) => {
    if (!canManage) return;
    setError('');
    setMessage('');
    updateIdentity.mutate({ data }, {
      onSuccess: () => { setMessage(success); void refresh(); },
      onError: (reason) => setError(errorText(reason)),
    });
  };
  const setColor = (key: keyof AdminVisualIdentityTheme['colors'], value: string) => {
    setThemeDraft((current) => ({ ...current, colors: { ...current.colors, [key]: value } }));
  };
  const setThemeField = <K extends keyof AdminVisualIdentityTheme>(key: K, value: AdminVisualIdentityTheme[K]) => {
    setThemeDraft((current) => ({ ...current, [key]: value }));
  };
  const saveTheme = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    runUpdate({ action: 'settings', theme: themeDraft }, 'Identité visuelle enregistrée.');
  };
  const toggleSetting = (key: 'enabled' | 'platformAndroid' | 'platformIos', value: boolean) => {
    if (!config) return;
    runUpdate({ action: 'settings', [key]: value }, 'Paramètre de diffusion mis à jour.');
  };
  const nativeAvailability = (icon: AdminVisualIdentityIcon | undefined, currentConfig: AdminVisualIdentityConfig | undefined) => {
    if (!icon || !currentConfig) return false;
    return (!currentConfig.platformAndroid || icon.nativeReadyAndroid)
      && (!currentConfig.platformIos || icon.nativeReadyIos);
  };
  const applyIcon = () => {
    if (!config || !activeIcon || !nativeAvailability(activeIcon, config)) return;
    if (!window.confirm(`Appliquer « ${activeIcon.label} » aux installations compatibles ? Les changements dépendent des capacités natives de chaque build.`)) return;
    runUpdate({ action: 'apply', iconId: selectedIcon }, `Demande d’application envoyée pour « ${activeIcon.label} ».`);
  };
  const scheduleIcon = () => {
    if (!config || !activeIcon || !nativeAvailability(activeIcon, config)) return;
    const date = new Date(scheduleAt);
    if (!scheduleAt || Number.isNaN(date.getTime()) || date.getTime() <= Date.now()) {
      setError('Choisissez une date et une heure locales situées dans le futur.');
      return;
    }
    if (!window.confirm(`Planifier « ${activeIcon.label} » pour le ${formatDate(date.toISOString())} ?`)) return;
    runUpdate({ action: 'schedule', iconId: selectedIcon, activateAt: date.toISOString() }, 'Activation de l’icône planifiée.');
  };
  const restoreDefault = () => {
    if (!window.confirm('Restaurer la variante verte par défaut ?')) return;
    setSelectedIcon('classic-green');
    runUpdate({ action: 'restore', iconId: 'classic-green' }, 'La restauration de l’icône verte a été demandée.');
  };
  const chooseFile = (selected: File | undefined) => {
    setError('');
    setMessage('');
    if (!selected) return;
    if (!fileVariant) { setError('Sélectionnez d’abord la variante à laquelle rattacher cet aperçu.'); return; }
    if (selected.type !== 'image/png') { setError('Les aperçus d’icône doivent être fournis au format PNG.'); return; }
    if (localPreview) URL.revokeObjectURL(localPreview);
    setFile(selected);
    setLocalPreview(URL.createObjectURL(selected));
  };
  const uploadFile = () => {
    if (!canManage || !file || !fileVariant) return;
    setError('');
    setMessage('');
    uploadPreview.mutate({ id: fileVariant, data: file }, {
      onSuccess: () => {
        setFile(null);
        if (localPreview) URL.revokeObjectURL(localPreview);
        setLocalPreview('');
        setMessage(`Aperçu de « ${iconLabel(fileVariant)} » téléversé. Il ne modifie pas l’icône native installée.`);
        void refresh();
      },
      onError: (reason) => setError(errorText(reason)),
    });
  };
  const images = themeDraft.images;
  const iconById = useMemo(() => new Map(icons.map((icon) => [icon.id, icon])), [icons]);
  const previewIcon = fileVariant ? iconById.get(fileVariant) : activeIcon;
  const previewUrl = fileVariant && file ? localPreview : previewIcon?.previewUrl;

  if (identityQuery.isLoading) return <div className="vi-page" aria-label="Chargement de l’identité visuelle">
    <div className="vi-page-head"><div className="skeleton" style={{ width: 180, marginBottom: 12 }} /><div className="skeleton" style={{ width: 360, height: 28 }} /></div>
    <div className="vi-loading-grid"><div className="surface vi-skeleton-panel"><div className="skeleton" /><div className="skeleton" /><div className="skeleton" /></div><div className="surface vi-skeleton-panel"><div className="skeleton" /><div className="skeleton" /></div></div>
  </div>;
  if (identityQuery.isError || !identity || !config) return <div className="vi-page">
    <section className="surface vi-error-state" role="alert"><span className="vi-error-icon"><AlertCircle size={19} /></span><span className="eyebrow">Identité visuelle</span><h2>Configuration inaccessible</h2><p>{identityQuery.error ? errorText(identityQuery.error) : 'Aucune configuration n’a été retournée.'}</p><button className="btn" onClick={() => { void identityQuery.refetch(); }} disabled={identityQuery.isFetching}><RefreshCw size={13} /> Réessayer</button></section>
  </div>;

  return <main className="vi-page">
    <header className="vi-page-head">
      <div><span className="eyebrow">Configuration · actifs de marque</span><h1>Identité visuelle</h1><p>Contrôler les éléments TEKO diffusés sur les applications et les installations.</p></div>
      <div className="vi-version"><span>Version de configuration</span><strong>v{config.configurationVersion}</strong><small>Mise à jour · {formatDate(config.updatedAt)}</small></div>
    </header>
    {(message || error) && <div className={`vi-feedback ${error ? 'is-error' : ''}`} role={error ? 'alert' : 'status'}>{error ? <AlertCircle size={15} /> : <Check size={15} />}<span>{error || message}</span><button type="button" onClick={() => { setError(''); setMessage(''); }} aria-label="Fermer le message">×</button></div>}

    <section className="vi-control surface" aria-labelledby="vi-control-title">
      <div className="vi-control-summary">
        <div className="vi-control-kicker"><span className={`vi-live-dot ${config.enabled ? 'on' : ''}`} />{config.enabled ? 'Gestion active' : 'Gestion suspendue'}</div>
        <div><span className="eyebrow">Contrôle de diffusion</span><h2 id="vi-control-title">Icône de l’application</h2><p>État déclaré par l’API ; l’aperçu ne constitue pas un actif natif installé.</p></div>
        <div className="vi-current"><span>Active côté serveur</span><strong>{iconLabel(config.currentIconId)}</strong><small>Depuis le {formatDate(config.activationDate)}</small></div>
      </div>
      <div className="vi-switches">
        <label className="vi-switch-row"><span><strong>Gestion globale des icônes</strong><small>Autoriser les actions de changement sur les builds pris en charge.</small></span><input type="checkbox" role="switch" aria-label="Gestion globale des icônes" checked={config.enabled} onChange={(event) => toggleSetting('enabled', event.target.checked)} disabled={!canManage || busy} data-testid="toggle-visual-identity-enabled" /></label>
        <label className="vi-switch-row"><span><strong>Android</strong><small>{config.platformAndroid ? 'Plateforme incluse dans les opérations.' : 'Plateforme exclue des opérations.'}</small></span><input type="checkbox" role="switch" aria-label="Activation Android" checked={config.platformAndroid} onChange={(event) => toggleSetting('platformAndroid', event.target.checked)} disabled={!canManage || busy || !config.enabled} data-testid="toggle-visual-identity-android" /></label>
        <label className="vi-switch-row"><span><strong>iOS</strong><small>{config.platformIos ? 'Plateforme incluse dans les opérations.' : 'Plateforme exclue des opérations.'}</small></span><input type="checkbox" role="switch" aria-label="Activation iOS" checked={config.platformIos} onChange={(event) => toggleSetting('platformIos', event.target.checked)} disabled={!canManage || busy || !config.enabled} data-testid="toggle-visual-identity-ios" /></label>
      </div>
      <div className="vi-ios-note"><ShieldCheck size={15} /><span>iOS peut appliquer ses propres restrictions ou afficher une confirmation système. Le changement n’est pas silencieux ni garanti sur tous les appareils.</span></div>
    </section>

    {config.scheduledActivation && <section className="vi-scheduled surface" role="status"><Clock3 size={16} /><span><strong>Activation programmée</strong><small>{iconLabel(config.scheduledActivation.iconId)} · {formatDate(config.scheduledActivation.at)}</small></span></section>}

    <section className="vi-platforms" aria-label="État des plateformes">
      {(['android', 'ios'] as const).map((platform) => {
        const stats = identity.platforms[platform];
        return <article className="vi-platform surface" key={platform}>
          <div className="vi-platform-heading"><span className="vi-platform-icon"><Smartphone size={15} /></span><div><span className="eyebrow">Plateforme</span><h3>{platform === 'android' ? 'Android' : 'iOS'}</h3></div><span className={`status-pill ${config[platform === 'android' ? 'platformAndroid' : 'platformIos'] && config.enabled ? 'status-good' : 'status-neutral'}`}>{config.enabled && config[platform === 'android' ? 'platformAndroid' : 'platformIos'] ? 'Incluse' : 'Désactivée'}</span></div>
          <div className="vi-platform-stats"><div><strong>{formatNumber(stats.installations)}</strong><span>Installations</span></div><div><strong>{formatNumber(stats.applied)}</strong><span>Appliquées</span></div><div><strong>{formatNumber(stats.unsupported)}</strong><span>Non prises en charge</span></div></div>
          <small className="vi-last-checked">Dernier contrôle · {formatDate(stats.lastCheckedAt)}</small>
        </article>;
      })}
    </section>

    <div className="vi-main-grid">
      <section className="surface vi-variants" aria-labelledby="vi-variants-title">
        <div className="vi-section-head"><div><span className="eyebrow">Sélection native</span><h2 id="vi-variants-title">Variantes d’icône</h2><p>Disponibilité selon les builds réellement déclarés.</p></div>{canManage && <button className="btn btn-small" onClick={restoreDefault} disabled={busy}><RotateCcw size={13} /> Restaurer la verte</button>}</div>
        <div className="vi-variant-list">
          {ICONS.map((item) => {
            const icon = iconById.get(item.id);
            const selected = selectedIcon === item.id;
            const readyAndroid = Boolean(icon?.nativeReadyAndroid);
            const readyIos = Boolean(icon?.nativeReadyIos);
            return <button type="button" key={item.id} className={`vi-variant ${selected ? 'selected' : ''}`} onClick={() => { setSelectedIcon(item.id); setFileVariant(item.id); setFile(null); setLocalPreview(''); setError(''); }} aria-pressed={selected} data-testid={`select-icon-${item.id}`}>
              <span className="vi-variant-radio" aria-hidden="true">{selected && <i />}</span>
              <span className="vi-variant-main"><strong>{item.label}</strong><small>{config.currentIconId === item.id ? 'Active actuellement' : icon?.isDefault ? 'Variante native par défaut' : icon?.previewAssetId ? 'Aperçu téléversé' : 'Aucun aperçu téléversé'}</small></span>
              <span className="vi-variant-platform"><span>Android</span><NativeBadge ready={readyAndroid} /><small>{formatNumber(icon?.supportedAndroid)} compatible · {formatNumber(icon?.appliedAndroid)} appliquée</small></span>
              <span className="vi-variant-platform"><span>iOS</span><NativeBadge ready={readyIos} /><small>{formatNumber(icon?.supportedIos)} compatible · {formatNumber(icon?.appliedIos)} appliquée</small></span>
              <span className={`vi-status-tag vi-status-${icon?.status ?? 'unknown'}`}>{icon?.status === 'native_ready' ? 'Prête' : icon?.status === 'awaiting_image' ? 'Image attendue' : icon?.status === 'awaiting_build' ? 'Build attendu' : 'État inconnu'}</span>
            </button>;
          })}
          {!icons.length && <div className="vi-inline-empty"><ImagePlus size={18} /><span>Aucune variante détaillée n’a été retournée par le service.</span></div>}
        </div>
        <div className="vi-build-note"><AlertCircle size={15} /><p><strong>Prérequis natifs.</strong> Un aperçu image téléversé sert à la revue seulement. Pour changer l’icône sur les appareils, une variante doit être intégrée dans le build mobile correspondant et déclarée native-ready. Les compteurs de compatibilité décrivent les installations rapportées.</p></div>
        {canManage && <div className="vi-apply-actions">
          <button className="btn btn-primary" onClick={applyIcon} disabled={busy || !config.enabled || !nativeAvailability(activeIcon, config)} data-testid="button-apply-icon"><Check size={14} />{updateIdentity.isPending ? 'Envoi…' : `Appliquer ${activeIcon?.label ?? 'la variante'}`}</button>
          <div className="vi-schedule"><label htmlFor="vi-schedule-date">Planifier à l’heure locale</label><input id="vi-schedule-date" className="field" type="datetime-local" value={scheduleAt} onChange={(event) => setScheduleAt(event.target.value)} disabled={busy || !config.enabled} data-testid="input-icon-schedule-date" /><button className="btn" onClick={scheduleIcon} disabled={busy || !config.enabled || !nativeAvailability(activeIcon, config)} data-testid="button-schedule-icon"><Clock3 size={13} /> Planifier</button></div>
        </div>}
        {config.enabled && !nativeAvailability(activeIcon, config) && <p className="vi-prerequisite">Action bloquée : aucun build natif compatible n’est déclaré sur une plateforme activée. Faites intégrer puis publier la variante dans un build mobile, et actualisez cette page.</p>}
      </section>

      <aside className="surface vi-preview-panel">
        <div className="vi-section-head"><div><span className="eyebrow">État de l’actif</span><h2>Aperçu de variante</h2></div><span className="vi-preview-type">Visuel</span></div>
        <div className="vi-preview-frame">
          {previewUrl ? <img src={previewUrl} alt={`Aperçu téléversé de ${previewIcon?.label ?? 'la variante'}`} /> : <div className="vi-preview-empty"><ImagePlus size={22} /><strong>Aucun aperçu image</strong><span>Aucune création n’est simulée ici. Téléversez un visuel fourni par l’équipe de marque.</span></div>}
        </div>
        <div className="vi-preview-meta"><strong>{previewIcon?.label ?? iconLabel(selectedIcon)}</strong><span>{file && localPreview ? 'Fichier local · non téléversé' : previewIcon?.previewAssetId ? 'Aperçu téléversé' : 'Aucun fichier de prévisualisation'}</span><small>{previewIcon?.mimeType ?? (file?.type || '—')} · {previewIcon?.byteSize ? `${formatNumber(previewIcon.byteSize)} octets` : file ? `${formatNumber(file.size)} octets` : '—'}</small></div>
        <NativeBadge ready={Boolean(previewIcon && ((config.platformAndroid && previewIcon.nativeReadyAndroid) || (config.platformIos && previewIcon.nativeReadyIos)))} />
        <p className="vi-preview-disclaimer">L’aperçu téléversé est indépendant de l’icône native incluse dans l’application installée.</p>
        {canManage && <>
          <label className="form-label" htmlFor="vi-upload-variant">Variante de l’aperçu</label>
          <select id="vi-upload-variant" className="field" value={fileVariant} onChange={(event) => { setFileVariant(event.target.value as AdminVisualIdentityInputIconId | ''); setFile(null); setLocalPreview(''); }} disabled={busy} data-testid="select-preview-variant"><option value="">Choisir une variante</option>{ICONS.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}</select>
          <label className="btn vi-file-button" htmlFor="vi-preview-file"><Upload size={13} />{file ? 'Remplacer le fichier' : 'Choisir un aperçu'}<input id="vi-preview-file" type="file" accept="image/png" onChange={(event) => chooseFile(event.target.files?.[0])} disabled={busy || !fileVariant} data-testid="input-icon-preview-file" /></label>
          <small className="vi-file-caption">{file ? file.name : 'PNG 1024 × 1024 recommandé · choisissez un fichier administrateur'}</small>
          <button type="button" className="btn btn-primary vi-upload-button" onClick={uploadFile} disabled={!file || !fileVariant || busy} data-testid="button-upload-icon-preview"><Upload size={13} />{uploadPreview.isPending ? 'Téléversement…' : 'Téléverser l’aperçu'}</button>
        </>}
      </aside>
    </div>

    <section className="surface vi-theme-panel" aria-labelledby="vi-theme-title">
      <div className="vi-section-head"><div><span className="eyebrow">Contenu distant</span><h2 id="vi-theme-title"><Palette size={17} /> Couleurs et messages</h2><p>Ces valeurs sont des paramètres distants ; elles ne remplacent pas les ressources embarquées dans l’application.</p></div>{isDirty && <span className="vi-unsaved">Modifications non enregistrées</span>}</div>
      <form onSubmit={(event) => { if (!canManage) { event.preventDefault(); return; } saveTheme(event); }}>
        <fieldset disabled={!canManage || busy} style={{ border: 0, padding: 0, margin: 0, minWidth: 0, display: 'contents' }}>
        <div className="vi-theme-layout">
          <div className="vi-colors">
            <label className="vi-switch-row"><span><strong>Appliquer la configuration visuelle distante</strong><small>La palette est chargée au prochain lancement de l’application.</small></span><input type="checkbox" role="switch" aria-label="Activer les paramètres visuels distants" checked={themeDraft.enabled} onChange={(event) => setThemeField('enabled', event.target.checked)} data-testid="toggle-remote-theme" /></label>
            <h3>Jetons de couleur</h3><div className="vi-color-grid">{COLOR_FIELDS.map(({ key, label }) => <label className="vi-color-field" key={key}><span>{label}</span><span className="vi-color-input"><input type="color" value={themeDraft.colors[key] || '#000000'} onChange={(event) => setColor(key, event.target.value)} aria-label={label} data-testid={`input-color-${key}`} /><input className="field" value={themeDraft.colors[key]} maxLength={7} onChange={(event) => setColor(key, event.target.value)} aria-label={`${label} en hexadécimal`} pattern="^#[0-9A-Fa-f]{6}$" data-testid={`input-color-hex-${key}`} /></span></label>)}</div>
          </div>
          <div className="vi-content-fields">
            <h3>Accueil et notifications</h3>
            <label className="form-label" htmlFor="vi-home-tagline">Accroche de l’accueil</label><textarea className="textarea" id="vi-home-tagline" rows={3} maxLength={180} value={themeDraft.texts.homeTagline} onChange={(event) => setThemeDraft((current) => ({ ...current, texts: { ...current.texts, homeTagline: event.target.value } }))} data-testid="input-home-tagline" />
            <label className="form-label" htmlFor="vi-home-hero">URL HTTPS de l’image d’accueil</label><input className="field" id="vi-home-hero" type="url" inputMode="url" placeholder="https://…" value={images.homeHeroUrl ?? ''} onChange={(event) => setThemeField('images', { ...images, homeHeroUrl: event.target.value || null })} data-testid="input-home-hero-url" />
            {images.homeHeroUrl && <a className="vi-url-preview" href={images.homeHeroUrl} target="_blank" rel="noreferrer">Ouvrir l’URL fournie <ArrowDownRight size={12} /></a>}
            <label className="form-label" htmlFor="vi-notification-image">URL HTTPS du visuel du centre de notifications</label><input className="field" id="vi-notification-image" type="url" inputMode="url" placeholder="https://…" value={images.notificationImageUrl ?? ''} onChange={(event) => setThemeField('images', { ...images, notificationImageUrl: event.target.value || null })} data-testid="input-notification-image-url" />
            {images.notificationImageUrl && <a className="vi-url-preview" href={images.notificationImageUrl} target="_blank" rel="noreferrer">Ouvrir l’URL fournie <ArrowDownRight size={12} /></a>}
            <p className="vi-url-help">Les images doivent être hébergées en HTTPS. Le serveur valide les URL. Ce réglage concerne l’interface TEKO et ne remplace pas l’image envoyée dans une notification système.</p>
          </div>
        </div>
      <div className="vi-theme-actions"><span>{isDirty ? 'Modifications locales en attente' : `Dernière mise à jour · ${formatDate(config.updatedAt)}`}</span><button type="submit" className="btn btn-primary" disabled={busy || !isDirty} data-testid="button-save-visual-theme"><Save size={13} />{updateIdentity.isPending ? 'Enregistrement…' : 'Enregistrer les modifications'}</button></div>
        </fieldset>
      </form>
    </section>

    <section className="surface vi-history" aria-labelledby="vi-history-title">
      <div className="vi-section-head"><div><span className="eyebrow">Traçabilité</span><h2 id="vi-history-title">Historique des opérations</h2><p>Événements renvoyés par le service pour cette configuration.</p></div><button className="btn btn-small" onClick={() => { void identityQuery.refetch(); }} disabled={identityQuery.isFetching}><RefreshCw size={13} /> Actualiser</button></div>
      {identity.history.length ? <div className="vi-history-list">{identity.history.map((event) => <HistoryRow key={event.id} event={event} />)}</div> : <div className="vi-history-empty"><Clock3 size={17} /><span>Aucun événement d’identité visuelle n’a été retourné.</span></div>}
    </section>
  </main>;
}
