import { useEffect, useState, type FormEvent } from 'react';
import {
  getGetAdminNotificationAudienceCountQueryKey,
  useBroadcastAdminNotification,
  useGetAdminNotificationAudienceCount,
  useGetAdminNotificationBroadcastStatus,
  type AdminNotificationBroadcastInput,
} from '@workspace/api-client-react';
import { Bell, Check, ChevronRight, CircleAlert, Megaphone, MessageSquareText, RefreshCw, Send, ShieldCheck, Smartphone, Sparkles } from 'lucide-react';
import './notification-composer.css';

import communityImage from '../assets/notification-campaign/community.jpg';
import sellerImage from '../assets/notification-campaign/seller.jpg';
import marketplaceImage from '../assets/notification-campaign/marketplace.jpg';
import bellImage from '../assets/notification-campaign/icon-bell.png';
import megaphoneImage from '../assets/notification-campaign/icon-megaphone.png';
import giftImage from '../assets/notification-campaign/icon-gift.png';

type Audience = AdminNotificationBroadcastInput['audience'];
type ImageKey = NonNullable<AdminNotificationBroadcastInput['popup']>['imageKey'];
type ButtonTarget = NonNullable<AdminNotificationBroadcastInput['popup']>['buttonTarget'];
type ButtonMode = 'internal' | 'external';

const LAST_BROADCAST_JOB_STORAGE_KEY = 'teko-admin-last-push-broadcast';

const audienceOptions: { value: Audience; title: string; detail: string }[] = [
  { value: 'all', title: 'Tout TEKO', detail: 'Clients et vendeurs' },
  { value: 'Client', title: 'Clients', detail: 'Acheteurs de la marketplace' },
  { value: 'Vendeur', title: 'Vendeurs', detail: 'Tous les vendeurs' },
  { value: 'ads_none', title: 'Vendeurs sans campagne', detail: 'Aucune campagne publicitaire' },
  { value: 'kyc_unverified', title: 'KYC à compléter', detail: 'Vendeurs non vérifiés' },
  { value: 'kyc_verified', title: 'KYC vérifié', detail: 'Vendeurs déjà validés' },
  { value: 'app_outdated', title: 'Versions à mettre à jour', detail: 'Toutes les plateformes configurées' },
  { value: 'app_outdated_android', title: 'Android à mettre à jour', detail: 'Comptes sur une ancienne version Android' },
  { value: 'app_outdated_ios', title: 'iOS à mettre à jour', detail: 'Comptes sur une ancienne version iOS' },
];

const visuals: { key: ImageKey; label: string; image: string; group: 'illustration' | 'icon' }[] = [
  { key: 'community', label: 'Communauté', image: communityImage, group: 'illustration' },
  { key: 'seller', label: 'Vendeur', image: sellerImage, group: 'illustration' },
  { key: 'marketplace', label: 'Marketplace', image: marketplaceImage, group: 'illustration' },
  { key: 'icon_bell', label: 'Cloche', image: bellImage, group: 'icon' },
  { key: 'icon_megaphone', label: 'Mégaphone', image: megaphoneImage, group: 'icon' },
  { key: 'icon_gift', label: 'Cadeau', image: giftImage, group: 'icon' },
];

const destinations: { value: NonNullable<ButtonTarget>; label: string; audience: 'all' | 'client' | 'seller' }[] = [
  { value: 'Notifications', label: 'Notifications', audience: 'all' },
  { value: 'Market', label: 'Marché', audience: 'all' },
  { value: 'Support', label: 'Assistance', audience: 'all' },
  { value: 'Contact', label: 'Aide et contact', audience: 'all' },
  { value: 'ClientHome', label: 'Accueil client', audience: 'client' },
  { value: 'ClientOrders', label: 'Mes commandes', audience: 'client' },
  { value: 'ClientProfile', label: 'Mon profil', audience: 'client' },
  { value: 'Cart', label: 'Panier', audience: 'client' },
  { value: 'Favorites', label: 'Mes favoris', audience: 'client' },
  { value: 'ClientTransactions', label: 'Mes transactions', audience: 'client' },
  { value: 'LoyaltyWheel', label: 'Fidélité', audience: 'client' },
  { value: 'Vendeur', label: 'Espace vendeur', audience: 'seller' },
  { value: 'SellerShop', label: 'Ma boutique', audience: 'seller' },
  { value: 'SellerProducts', label: 'Mes produits', audience: 'seller' },
  { value: 'SellerAds', label: 'TEKO Ads', audience: 'seller' },
  { value: 'SellerKyc', label: 'Vérification KYC', audience: 'seller' },
  { value: 'SellerCodes', label: 'Codes de réduction', audience: 'seller' },
  { value: 'SellerWallet', label: 'Portefeuille vendeur', audience: 'seller' },
  { value: 'SellerTransactions', label: 'Transactions vendeur', audience: 'seller' },
  { value: 'SellerAnalytics', label: 'Statistiques vendeur', audience: 'seller' },
  { value: 'Certification', label: 'Certification', audience: 'seller' },
  { value: 'SellerReviews', label: 'Avis clients', audience: 'seller' },
];

const audienceLabel = (value: Audience) => audienceOptions.find((item) => item.value === value)?.title ?? 'Tout TEKO';
const formatCount = (value: number) => new Intl.NumberFormat('fr-FR').format(value);

function readLastBroadcastJobId() {
  try {
    return window.localStorage.getItem(LAST_BROADCAST_JOB_STORAGE_KEY) || '';
  } catch {
    return '';
  }
}

function errorMessage(error: unknown) {
  if (error instanceof Error && error.message) return error.message;
  return 'La diffusion n’a pas pu être préparée. Vérifiez votre connexion puis réessayez.';
}

function apiErrorCode(error: unknown) {
  const value = error as {
    code?: unknown;
    data?: { error?: unknown };
    response?: { data?: { error?: unknown } };
  };
  const code = value?.code ?? value?.data?.error ?? value?.response?.data?.error;
  return typeof code === 'string' ? code : '';
}

function audienceCountFailureMessage(error: unknown) {
  const code = apiErrorCode(error);
  if (code === 'PUSH_STORAGE_NOT_READY' || code === 'PUSH_DEVICE_REGISTRATION_NOT_READY') {
    return 'L’API Plesk ne peut pas compter les téléphones inscrits. Le stockage des jetons push doit être vérifié.';
  }
  if (code === 'ADMIN_PERMISSION_REQUIRED') {
    return 'Votre rôle ne permet pas de consulter les destinataires. Demandez le droit de gestion des notifications.';
  }
  return 'Impossible de compter les téléphones push pour cette cible. Actualisez le nombre avant l’envoi.';
}

function pushFailureMessage(code: string) {
  switch (code) {
    case 'InvalidCredentials':
    case 'InvalidProviderToken':
    case 'MismatchSenderId':
      return 'Les clés APNs (iOS) ou FCM (Android) du projet Expo sont absentes ou refusées.';
    case 'EXPO_PUSH_ACCESS_DENIED':
      return 'Expo a refusé l’accès au service push. Vérifiez le jeton d’accès Expo configuré côté Plesk, si la sécurité Push est activée.';
    case 'DeviceNotRegistered':
      return 'Certains téléphones ne sont plus enregistrés. TEKO les désactive automatiquement; leurs utilisateurs doivent rouvrir l’app et autoriser les notifications.';
    case 'EXPO_PUSH_NETWORK_ERROR':
      return 'Le serveur Plesk n’a pas réussi à joindre le service push Expo.';
    case 'EXPO_PUSH_RATE_LIMITED':
    case 'MessageRateExceeded':
      return 'Le service Expo a limité le débit. Réessayez plus tard.';
    case 'PUSH_DEVICE_REGISTRATION_NOT_READY':
      return 'L’API Plesk ne peut pas lire les appareils push enregistrés. Le schéma de stockage des jetons doit être vérifié.';
    default:
      return 'Expo a refusé certains envois. Vérifiez les clés de notification du projet Expo.';
  }
}

function broadcastJobFailureMessage(code: string) {
  if (code === 'PUSH_STORAGE_NOT_READY') {
    return 'Le stockage des notifications n’est pas prêt sur l’API Plesk. La mise à jour du schéma est nécessaire.';
  }
  if (code.startsWith('EXPO_PUSH_') || code === 'InvalidCredentials' || code === 'InvalidProviderToken' || code === 'MismatchSenderId') {
    return pushFailureMessage(code);
  }
  return 'L’API Plesk a arrêté le traitement avant la fin. Consultez les journaux du serveur.';
}

function broadcastResultMessage(result: {
  status: 'queued' | 'completed' | 'failed';
  targetedTokens: number | null;
  accepted: number | null;
  failed: number | null;
  errorCode: string | null;
  pushErrors: { code: string; count: number }[];
}) {
  if (result.status === 'queued') return 'Diffusion en cours. La mise en file ne confirme pas encore l’envoi.';
  if (result.status === 'failed') return broadcastJobFailureMessage(result.errorCode || '');
  if (result.pushErrors.some((item) => item.code === 'PUSH_DEVICE_REGISTRATION_NOT_READY')) {
    return pushFailureMessage('PUSH_DEVICE_REGISTRATION_NOT_READY');
  }
  if (!result.targetedTokens) {
    return 'Aucun téléphone autorisé n’est enregistré pour cette cible. Les comptes verront l’annonce dans l’app à leur prochaine ouverture; demandez-leur d’activer les notifications.';
  }
  if ((result.failed || 0) > 0 && (result.accepted || 0) > 0) {
    return `Expo a accepté ${formatCount(result.accepted || 0)} envoi(s) et en a refusé ${formatCount(result.failed || 0)}.`;
  }
  if ((result.failed || 0) > 0) {
    return `${pushFailureMessage('')} Refus : ${formatCount(result.failed || 0)} appareil(s).`;
  }
  if ((result.accepted || 0) > 0) {
    return `Expo a accepté ${formatCount(result.accepted || 0)} envoi(s). Cela ne confirme pas encore leur remise par les téléphones.`;
  }
  return 'Aucun envoi push n’a été confirmé par Expo.';
}

export default function NotificationComposer() {
  const broadcast = useBroadcastAdminNotification();
  const [audience, setAudience] = useState<Audience>('all');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [imageKey, setImageKey] = useState<ImageKey>('community');
  const [buttonEnabled, setButtonEnabled] = useState(false);
  const [buttonLabel, setButtonLabel] = useState('');
  const [buttonTarget, setButtonTarget] = useState<NonNullable<ButtonTarget>>('Notifications');
  const [buttonMode, setButtonMode] = useState<ButtonMode>('internal');
  const [buttonUrl, setButtonUrl] = useState('');
  const [error, setError] = useState('');
  const [jobId, setJobId] = useState(readLastBroadcastJobId);
  const busy = broadcast.isPending;
  const broadcastStatus = useGetAdminNotificationBroadcastStatus(jobId, {
    query: {
      enabled: Boolean(jobId),
      refetchInterval: (query) => query.state.data?.status === 'queued'
        ? 2_000
        : !query.state.data && !query.state.error ? 2_000 : false,
      refetchIntervalInBackground: true,
    },
  });
  const audienceCountParams = { audience, popup: true };
  const audienceCount = useGetAdminNotificationAudienceCount(audienceCountParams, {
    query: {
      queryKey: getGetAdminNotificationAudienceCountQueryKey(audienceCountParams),
      refetchOnWindowFocus: false,
    },
  });
  const selectedVisual = visuals.find((visual) => visual.key === imageKey) ?? visuals[0];
  const sellerAudience = ['Vendeur', 'kyc_unverified', 'kyc_verified', 'ads_none'].includes(audience);
  const clientAudience = audience === 'Client';
  const availableDestinations = destinations.filter((destination) => (
    destination.audience === 'all'
    || (destination.audience === 'seller' && sellerAudience)
    || (destination.audience === 'client' && clientAudience)
  ));
  const validHttpsUrl = (value: string) => {
    if (value.length > 2048) return false;
    try {
      const url = new URL(value.trim());
      return url.protocol === 'https:' && Boolean(url.hostname) && !url.username && !url.password;
    } catch {
      return false;
    }
  };
  const canSubmit = title.trim().length >= 3 && body.trim().length >= 3 &&
    (!buttonEnabled || (buttonLabel.trim().length >= 2 && buttonLabel.trim().length <= 40)) &&
    (!buttonEnabled || buttonMode !== 'external' || validHttpsUrl(buttonUrl)) &&
    (!audience.startsWith('app_outdated') || Boolean(audienceCount.data)) &&
    !busy;

  useEffect(() => {
    if (!availableDestinations.some((destination) => destination.value === buttonTarget)) {
      setButtonTarget('Notifications');
    }
  }, [availableDestinations, buttonTarget]);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError('');
    setJobId('');
    const cleanTitle = title.trim();
    const cleanBody = body.trim();
    const cleanButtonLabel = buttonLabel.trim();
    const cleanButtonUrl = buttonUrl.trim();

    if (cleanTitle.length < 3 || cleanBody.length < 3) {
      setError('Le titre et le message doivent contenir au moins 3 caractères.');
      return;
    }
    if (buttonEnabled && (cleanButtonLabel.length < 2 || cleanButtonLabel.length > 40)) {
      setError('Le libellé du bouton doit contenir entre 2 et 40 caractères.');
      return;
    }
    if (buttonEnabled && buttonMode === 'external' && !validHttpsUrl(cleanButtonUrl)) {
      setError('Saisissez un lien HTTPS valide. Il ouvrira le navigateur ou l’application associée.');
      return;
    }

    const payload: AdminNotificationBroadcastInput = {
      audience,
      title: cleanTitle,
      body: cleanBody,
      popup: {
        imageKey,
        ...(buttonEnabled ? {
          buttonLabel: cleanButtonLabel,
          buttonTarget: buttonMode === 'external' ? 'ExternalUrl' : buttonTarget,
          ...(buttonMode === 'external' ? { buttonUrl: cleanButtonUrl } : {}),
        } : {}),
      },
    };

    try {
      const result = await broadcast.mutateAsync({ data: payload });
      setJobId(result.jobId);
      try {
        window.localStorage.setItem(LAST_BROADCAST_JOB_STORAGE_KEY, result.jobId);
      } catch {}
      setTitle('');
      setBody('');
      setButtonEnabled(false);
      setButtonLabel('');
      setButtonUrl('');
      setButtonMode('internal');
    } catch (submitError) {
      setError(errorMessage(submitError));
    }
  };

  return (
    <section className="teko-composer" aria-labelledby="teko-composer-title">
      <header className="teko-composer__header">
        <div className="teko-composer__heading-mark"><Megaphone size={19} strokeWidth={1.8} /></div>
        <div>
          <div className="teko-composer__eyebrow">CENTRE DE DIFFUSION <span>•</span> ADMINISTRATION</div>
          <h2 id="teko-composer-title">Envoyer une annonce</h2>
          <p>Chaque envoi comprend automatiquement une notification push et un pop-up dans TEKO. Les deux canaux ne se choisissent pas séparément ici.</p>
        </div>
        <div className="teko-composer__trust"><ShieldCheck size={15} /> Envoi sécurisé</div>
      </header>

      <div className="teko-composer__layout">
        <form className="teko-composer__form" onSubmit={submit} noValidate>
          <section className="teko-composer__section">
            <div className="teko-composer__step"><span>01</span><div><h3>Qui recevra ce message ?</h3><p>Choisissez une audience définie par TEKO.</p></div></div>
            <div className="teko-composer__audiences" role="radiogroup" aria-label="Audience">
              {audienceOptions.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  role="radio"
                  aria-checked={audience === option.value}
                  className={`teko-composer__audience${audience === option.value ? ' is-selected' : ''}`}
                  onClick={() => setAudience(option.value)}
                  disabled={busy}
                  data-testid={`button-audience-${option.value}`}
                >
                  <span className="teko-composer__radio">{audience === option.value && <span />}</span>
                  <span className="teko-composer__audience-copy"><strong>{option.title}</strong><small>{option.detail}</small></span>
                  {audience === option.value && <Check className="teko-composer__audience-check" size={15} />}
                </button>
              ))}
            </div>
            <div className="teko-composer__audience-estimate" role="status" data-testid="text-notification-audience-count">
              <strong>
                {audienceCount.isLoading
                  ? 'Calcul du nombre de comptes…'
                  : audienceCount.data
                    ? `${formatCount(audienceCount.data.recipients)} compte${audienceCount.data.recipients > 1 ? 's' : ''} éligible${audienceCount.data.recipients > 1 ? 's' : ''} · ${formatCount(audienceCount.data.pushDevices)} téléphone${audienceCount.data.pushDevices > 1 ? 's' : ''} inscrit${audienceCount.data.pushDevices > 1 ? 's' : ''} au push`
                    : 'Nombre de comptes indisponible'}
              </strong>
              {audienceCount.data && audienceCount.data.pushDevices === 0 && (
                <span>Aucun téléphone n’est actuellement autorisé et enregistré pour recevoir le push de cette cible.</span>
              )}
              {audienceCount.data && audienceCount.data.pushDevices > 0 && audienceCount.data.pushAccounts < audienceCount.data.recipients && (
                <span>Le push partira uniquement vers ces téléphones inscrits; les autres comptes verront l’annonce dans l’app à leur prochaine ouverture.</span>
              )}
              {audienceCount.error && (
                <span>{audienceCountFailureMessage(audienceCount.error)}</span>
              )}
              {audience.startsWith('app_outdated') && (
                <span>Calcul basé sur la dernière version/build liés au compte; les versions inconnues sont exclues. Le push est envoyé aux appareils autorisés de ce compte.</span>
              )}
              <button
                className="teko-composer__estimate-retry"
                type="button"
                onClick={() => void audienceCount.refetch()}
                disabled={audienceCount.isFetching || busy}
                data-testid="button-refresh-notification-audience-count"
              >
                <RefreshCw size={11} />{audienceCount.isFetching ? 'Actualisation…' : 'Actualiser le nombre'}
              </button>
            </div>
          </section>

          <section className="teko-composer__section">
            <div className="teko-composer__step"><span>02</span><div><h3>Deux canaux, un seul envoi</h3><p>Vous n’avez pas à choisir entre push et pop-up.</p></div></div>
            <div className="teko-composer__channels" aria-label="Canaux inclus dans chaque envoi" data-testid="notification-delivery-channels">
              <article className="teko-composer__channel-card">
                <span className="teko-composer__channel-icon"><Smartphone size={17} /></span>
                <div className="teko-composer__channel-copy">
                  <strong>Notification push</strong>
                  <p>Une alerte sur les téléphones inscrits qui autorisent les notifications. Elle peut arriver même si TEKO est fermé.</p>
                  <small>Titre et message uniquement</small>
                </div>
                <span className="teko-composer__channel-badge">INCLUSE</span>
              </article>
              <article className="teko-composer__channel-card">
                <span className="teko-composer__channel-icon is-popup"><MessageSquareText size={17} /></span>
                <div className="teko-composer__channel-copy">
                  <strong>Pop-up dans TEKO</strong>
                  <p>Une fenêtre dans l’application avec le visuel et le bouton définis ci-dessous.</p>
                  <small>Affiché au maximum deux fois par personne</small>
                </div>
                <span className="teko-composer__channel-badge">INCLUSE</span>
              </article>
            </div>
          </section>

          <section className="teko-composer__section">
            <div className="teko-composer__step"><span>03</span><div><h3>Rédigez le titre et le message</h3><p>Le même texte est utilisé dans les deux canaux.</p></div></div>
            <label className="teko-composer__label" htmlFor="teko-popup-title">Titre <span>Push + pop-up</span></label>
            <input
              id="teko-popup-title"
              className="teko-composer__input"
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              placeholder="Ex. Une belle nouveauté vous attend"
              maxLength={100}
              minLength={3}
              required
              disabled={busy}
              data-testid="input-popup-title"
            />
            <div className="teko-composer__count">{title.length}<span> / 100</span></div>
            <label className="teko-composer__label teko-composer__label--body" htmlFor="teko-popup-body">Message <span>Push + pop-up</span></label>
            <textarea
              id="teko-popup-body"
              className="teko-composer__input teko-composer__textarea"
              value={body}
              onChange={(event) => setBody(event.target.value)}
              placeholder="Détaillez l’information utile en quelques mots."
              rows={4}
              maxLength={400}
              minLength={3}
              required
              disabled={busy}
              data-testid="input-popup-body"
            />
            <div className="teko-composer__count">{body.length}<span> / 400</span></div>
          </section>

          <section className="teko-composer__section">
            <div className="teko-composer__step"><span>04</span><div><h3>Visuel du pop-up</h3><p>Le visuel apparaît dans TEKO, pas dans la notification push.</p></div></div>
            <div className="teko-composer__visual-group">
              <div className="teko-composer__group-label">ILLUSTRATIONS <span>3</span></div>
              <div className="teko-composer__visuals">
                {visuals.filter((visual) => visual.group === 'illustration').map((visual) => (
                  <button key={visual.key} type="button" className={`teko-composer__visual${imageKey === visual.key ? ' is-selected' : ''}`} onClick={() => setImageKey(visual.key)} aria-pressed={imageKey === visual.key} disabled={busy} data-testid={`button-visual-${visual.key}`}>
                    <img src={visual.image} alt="" /><span>{visual.label}</span>{imageKey === visual.key && <i><Check size={11} /></i>}
                  </button>
                ))}
              </div>
            </div>
            <div className="teko-composer__visual-group teko-composer__visual-group--icons">
              <div className="teko-composer__group-label">ICÔNES DE NOTIFICATION <span>3</span></div>
              <div className="teko-composer__visuals teko-composer__visuals--icons">
                {visuals.filter((visual) => visual.group === 'icon').map((visual) => (
                  <button key={visual.key} type="button" className={`teko-composer__visual teko-composer__visual--icon${imageKey === visual.key ? ' is-selected' : ''}`} onClick={() => setImageKey(visual.key)} aria-pressed={imageKey === visual.key} disabled={busy} data-testid={`button-visual-${visual.key}`}>
                    <span className="teko-composer__icon-art"><img src={visual.image} alt="" /></span><span>{visual.label}</span>{imageKey === visual.key && <i><Check size={11} /></i>}
                  </button>
                ))}
              </div>
            </div>
          </section>

          <section className="teko-composer__section teko-composer__cta-section">
            <div className="teko-composer__step"><span>05</span><div><h3>Bouton du pop-up <em>Facultatif</em></h3><p>Le bouton apparaît dans le pop-up, pas dans le push.</p></div></div>
            <label className={`teko-composer__toggle${buttonEnabled ? ' is-on' : ''}`}>
              <input type="checkbox" checked={buttonEnabled} onChange={(event) => setButtonEnabled(event.target.checked)} disabled={busy} data-testid="toggle-popup-cta" />
              <span className="teko-composer__toggle-track"><span /></span>
              <span className="teko-composer__toggle-copy"><strong>Afficher un bouton dans le pop-up</strong><small>Sans bouton, le pop-up reste informatif.</small></span>
            </label>
            {buttonEnabled ? (
              <div className="teko-composer__cta-fields">
                <div className="teko-composer__cta-field">
                  <label className="teko-composer__label" htmlFor="teko-button-label">Libellé du bouton</label>
                  <input id="teko-button-label" className="teko-composer__input" value={buttonLabel} onChange={(event) => setButtonLabel(event.target.value)} placeholder="Ex. Découvrir" maxLength={40} minLength={2} required disabled={busy} data-testid="input-popup-button-label" />
                  <div className="teko-composer__count">{buttonLabel.length}<span> / 40</span></div>
                </div>
                <div className="teko-composer__cta-field">
                  <label className="teko-composer__label" htmlFor="teko-button-mode">Type de destination</label>
                  <select id="teko-button-mode" className="teko-composer__input teko-composer__select" value={buttonMode} onChange={(event) => setButtonMode(event.target.value as ButtonMode)} disabled={busy} data-testid="select-popup-button-mode">
                    <option value="internal">Page dans l’application</option>
                    <option value="external">Lien HTTPS externe</option>
                  </select>
                  {buttonMode === 'internal' ? (
                    <>
                      <label className="teko-composer__label" htmlFor="teko-button-target">Page de destination</label>
                      <select id="teko-button-target" className="teko-composer__input teko-composer__select" value={buttonTarget} onChange={(event) => setButtonTarget(event.target.value as NonNullable<ButtonTarget>)} disabled={busy} data-testid="select-popup-button-target">
                        {availableDestinations.map((destination) => <option key={destination.value} value={destination.value}>{destination.label}</option>)}
                      </select>
                    </>
                  ) : (
                    <>
                      <label className="teko-composer__label" htmlFor="teko-button-url">Lien HTTPS</label>
                      <input id="teko-button-url" className="teko-composer__input" type="url" inputMode="url" autoCapitalize="none" autoCorrect="off" value={buttonUrl} onChange={(event) => setButtonUrl(event.target.value)} placeholder="https://exemple.com/page" maxLength={2048} required disabled={busy} data-testid="input-popup-button-url" />
                      <small className="teko-composer__destination-help">Le téléphone ouvrira le navigateur ou l’application associée à ce lien si elle est installée.</small>
                    </>
                  )}
                </div>
              </div>
            ) : (
              <div className="teko-composer__optional-empty"><span className="teko-composer__empty-line" />Aucun bouton ne sera affiché<span className="teko-composer__empty-line" /></div>
            )}
          </section>

          {error && <div className="teko-composer__feedback is-error" role="alert" data-testid="text-popup-error"><CircleAlert size={17} /><span>{error}</span></div>}
          {jobId && <div
            className={`teko-composer__feedback ${broadcastStatus.data?.status === 'queued' || broadcastStatus.isLoading ? 'is-pending' : broadcastStatus.data?.status === 'failed' || (broadcastStatus.data?.targetedTokens && broadcastStatus.data.failed) ? 'is-error' : 'is-success'}`}
            role="status"
            data-testid="text-popup-success"
          >
            {broadcastStatus.data?.status === 'queued' || broadcastStatus.isLoading
              ? <RefreshCw size={17} />
              : broadcastStatus.data?.status === 'failed' || (broadcastStatus.data?.targetedTokens && broadcastStatus.data.failed)
                ? <CircleAlert size={17} />
                : <Check size={17} />}
            <div>
              <strong>{broadcastStatus.data?.status === 'queued' || broadcastStatus.isLoading ? 'Envoi push + pop-up en cours.' : 'Résultat push + pop-up.'}</strong>{' '}
              {broadcastStatus.data
                ? broadcastResultMessage(broadcastStatus.data)
                : broadcastStatus.isError
                  ? 'Le statut du traitement n’a pas pu être récupéré. Actualisez pour réessayer.'
                  : 'Récupération du résultat auprès de l’API…'}
              {broadcastStatus.data && broadcastStatus.data.status !== 'queued' && broadcastStatus.data.pushErrors.length > 0 && (
                <ul className="teko-composer__push-errors">
                  {broadcastStatus.data.pushErrors.map((pushError) => (
                    <li key={pushError.code}>{pushFailureMessage(pushError.code)} ({formatCount(pushError.count)})</li>
                  ))}
                </ul>
              )}
              {(broadcastStatus.data?.status === 'queued' || broadcastStatus.isError) && <button
                type="button"
                className="teko-composer__estimate-retry"
                onClick={() => void broadcastStatus.refetch()}
                disabled={broadcastStatus.isFetching}
                data-testid="button-refresh-broadcast-status"
              >
                <RefreshCw size={11} />{broadcastStatus.isFetching ? 'Vérification…' : 'Vérifier le résultat'}
              </button>}
              <button
                type="button"
                className="teko-composer__estimate-retry"
                onClick={() => {
                  setJobId('');
                  try {
                    window.localStorage.removeItem(LAST_BROADCAST_JOB_STORAGE_KEY);
                  } catch {}
                }}
              >
                Masquer ce résultat
              </button>
              {' '}Référence&nbsp;: <code>{jobId}</code>
            </div>
          </div>}

          <div className="teko-composer__submit-row">
            <p><ShieldCheck size={15} /> Le pop-up s’affiche au maximum deux fois. Le push dépend des autorisations des téléphones.</p>
            <button className="teko-composer__submit" type="submit" disabled={!canSubmit} data-testid="button-send-popup">
              {busy ? <><span className="teko-composer__button-pulse" /> Mise en file des deux…</> : <><Send size={15} /> Envoyer push + pop-up</>}
              {!busy && <ChevronRight size={16} />}
            </button>
          </div>
        </form>

        <aside className="teko-composer__preview-column" aria-label="Aperçu en direct">
          <div className="teko-composer__preview-heading"><div><span className="teko-composer__preview-kicker">APERÇU EN DIRECT</span><h3>Les deux rendus</h3></div><span className="teko-composer__live"><i /> ACTUALISÉ</span></div>
          <div className="teko-composer__push-preview" aria-label="Aperçu de la notification push" data-testid="preview-notification-push">
            <div className="teko-composer__push-preview-head"><span><Bell size={13} /> TEKO</span><small>À l’instant</small></div>
            <strong>{title.trim() || <span className="teko-composer__placeholder">Votre titre</span>}</strong>
            <p>{body.trim() || <span className="teko-composer__placeholder">Votre message</span>}</p>
            <small className="teko-composer__push-preview-note">Sans visuel ni bouton</small>
          </div>
          <div className="teko-composer__popup-preview-label"><MessageSquareText size={13} /> Pop-up dans l’application TEKO</div>
          <div className="teko-composer__phone">
            <div className="teko-composer__phone-top"><span>9:41</span><span className="teko-composer__phone-status"><i /><i /><b /></span></div>
            <div className="teko-composer__phone-app"><span className="teko-composer__app-mark">T</span><strong>TEKO</strong><small>Maintenant</small></div>
            <div className="teko-composer__popup">
              <div className={`teko-composer__popup-art ${selectedVisual.group === 'icon' ? 'is-icon' : ''}`}><img src={selectedVisual.image} alt="" /></div>
              <div className="teko-composer__popup-brand"><span className="teko-composer__app-mark">T</span><strong>TEKO</strong><span>•</span><small>À l’instant</small></div>
              <h4>{title.trim() || <span className="teko-composer__placeholder">Votre titre apparaîtra ici</span>}</h4>
              <p>{body.trim() || <span className="teko-composer__placeholder">Votre message s’affichera dans cet espace de prévisualisation.</span>}</p>
              {buttonEnabled && buttonLabel.trim() ? <div className="teko-composer__popup-button">{buttonLabel.trim()}<ChevronRight size={13} /></div> : <div className="teko-composer__popup-no-button"><span />Pas de bouton d’action</div>}
            </div>
            <div className="teko-composer__phone-underlay"><div /><div /><div /></div>
            <div className="teko-composer__phone-home" />
          </div>
      <div className="teko-composer__preview-audience"><span className="teko-composer__audience-icon"><Bell size={14} /></span><div><small>DESTINATAIRES</small><strong>{audienceLabel(audience)}</strong><small>{audienceCount.data ? `${formatCount(audienceCount.data.recipients)} comptes estimés · ${formatCount(audienceCount.data.pushDevices)} téléphones inscrits` : audienceCount.isLoading ? 'Calcul du nombre…' : 'Nombre indisponible'}</small></div><Sparkles size={15} /></div>
          <p className="teko-composer__preview-note">Le pop-up s’affiche dans TEKO. Le push est reçu uniquement par les téléphones inscrits et autorisés.</p>
        </aside>
      </div>
    </section>
  );
}
