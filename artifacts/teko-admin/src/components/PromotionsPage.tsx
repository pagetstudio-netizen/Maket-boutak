import { useEffect, useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  ArrowDown, ArrowUp, Check, GripVertical, ImagePlus, Pencil, Plus, RefreshCw,
  Smartphone, Sparkles, Trash2, X,
} from 'lucide-react';
import bannerModeImage from '../../../teko-market/assets/ads/ad1.png';
import bannerElectronicsImage from '../../../teko-market/assets/ads/ad2.png';
import bannerCertifiedImage from '../../../teko-market/assets/ads/ad3.png';
import {
  getListAdminHomeBannersQueryKey,
  useCreateAdminHomeBanner,
  useDeleteAdminHomeBanner,
  useImportOfficialHomeBanners,
  useListAdminHomeBanners,
  useReorderAdminHomeBanners,
  useUpdateAdminHomeBanner,
  useUploadAdminHomeBannerImage,
} from '@workspace/api-client-react';
import type { AdminHomeBanner, AdminHomeBannerInput } from '@workspace/api-client-react';

type ActionType = AdminHomeBannerInput['actionType'];
type Draft = {
  title: string;
  description: string;
  imageAssetId: string;
  imageUrl: string;
  startsAt: string;
  endsAt: string;
  isActive: boolean;
  clickable: boolean;
  actionType: ActionType;
  actionTarget: string;
};
const ACTIONS: { value: ActionType; label: string }[] = [
  { value: 'none', label: 'Aucune redirection' }, { value: 'product', label: 'Produit' },
  { value: 'shop', label: 'Boutique' }, { value: 'category', label: 'Catégorie' },
  { value: 'promotion', label: 'Fenêtre TEKO' }, { value: 'page', label: 'Page TEKO' },
  { value: 'internal', label: 'Fonction TEKO' }, { value: 'external', label: 'Lien externe HTTPS' },
];
const INTERNAL_DESTINATIONS = [
  { value: 'Accueil', label: 'Accueil TEKO' },
  { value: 'Market', label: 'Explorer le marché' },
  { value: 'Cart', label: 'Panier' },
  { value: 'Commandes', label: 'Mes commandes' },
  { value: 'Favoris', label: 'Mes favoris' },
  { value: 'Profil', label: 'Mon profil' },
  { value: 'Support', label: 'Assistance' },
];
const PRODUCT_CATEGORIES = [
  'Mode', 'Pagnes', 'Électronique', 'Alimentation', 'Beauté', 'Maison',
  'Produits digitaux', 'Immobilier', 'Maisons & villas', 'Terrains & parcelles',
  'Auto & motos', 'Loisirs & papeterie', 'Animaux', 'Audio', 'Jeux vidéo',
];
const OFFICIAL_BANNERS = [
  { key: 'mode', title: 'Mode & Pagnes', image: bannerModeImage },
  { key: 'electronics', title: 'Électronique', image: bannerElectronicsImage },
  { key: 'certified', title: 'Vendeurs certifiés', image: bannerCertifiedImage },
] as const;
const emptyDraft = (): Draft => ({
  title: '', description: '', imageAssetId: '', imageUrl: '', startsAt: '', endsAt: '',
  isActive: true, clickable: false, actionType: 'none', actionTarget: '',
});
const localDate = (value: string | null) => {
  if (!value) return '';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '' : new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
};
const isoDate = (value: string) => value ? new Date(value).toISOString() : null;
const formatNumber = (value: number) => new Intl.NumberFormat('fr-FR').format(value);
const formatCtr = (value: number) => `${new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 2 }).format(value)} %`;
const formatDate = (value: string | null) => value
  ? new Intl.DateTimeFormat('fr-FR', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value))
  : '—';
const statusText: Record<string, string> = { active: 'En ligne', disabled: 'Désactivée', scheduled: 'Planifiée', expired: 'Expirée' };

function fromBanner(banner: AdminHomeBanner): Draft {
  return {
    title: banner.title, description: banner.description, imageAssetId: banner.imageAssetId,
    imageUrl: banner.imageUrl, startsAt: localDate(banner.startsAt), endsAt: localDate(banner.endsAt),
    isActive: banner.isActive, clickable: banner.clickable, actionType: banner.actionType,
    actionTarget: banner.actionTarget,
  };
}

export default function PromotionsPage({ canManage }: { canManage: boolean }) {
  const queryClient = useQueryClient();
  const bannersQuery = useListAdminHomeBanners({
    query: { queryKey: getListAdminHomeBannersQueryKey(), refetchOnMount: 'always' },
  });
  const createBanner = useCreateAdminHomeBanner();
  const updateBanner = useUpdateAdminHomeBanner();
  const deleteBanner = useDeleteAdminHomeBanner();
  const uploadImage = useUploadAdminHomeBannerImage();
  const importOfficialBanners = useImportOfficialHomeBanners();
  const reorderBanners = useReorderAdminHomeBanners();
  const items = bannersQuery.data?.items ?? [];
  const [draftOrder, setDraftOrder] = useState<string[] | null>(null);
  const [editing, setEditing] = useState<AdminHomeBanner | null | 'new'>(null);
  const [deleteTarget, setDeleteTarget] = useState<AdminHomeBanner | null>(null);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const busy = createBanner.isPending || updateBanner.isPending || deleteBanner.isPending || uploadImage.isPending || importOfficialBanners.isPending || reorderBanners.isPending;
  const orderedItems = useMemo(() => {
    if (!draftOrder) return items;
    const byId = new Map(items.map((item) => [item.id, item]));
    return draftOrder.map((id) => byId.get(id)).filter((item): item is AdminHomeBanner => Boolean(item));
  }, [draftOrder, items]);

  const refreshList = () => queryClient.invalidateQueries({ queryKey: getListAdminHomeBannersQueryKey() });
  const move = (id: string, direction: -1 | 1) => {
    const ids = (draftOrder ?? items.map((item) => item.id)).slice();
    const index = ids.indexOf(id);
    const next = index + direction;
    if (next < 0 || next >= ids.length) return;
    [ids[index], ids[next]] = [ids[next], ids[index]];
    setDraftOrder(ids);
    setNotice('');
  };
  const reorderByDrop = (source: string, target: string) => {
    if (!source || source === target) return;
    const ids = (draftOrder ?? items.map((item) => item.id)).slice();
    const from = ids.indexOf(source);
    const to = ids.indexOf(target);
    if (from < 0 || to < 0) return;
    ids.splice(to, 0, ...ids.splice(from, 1));
    setDraftOrder(ids);
    setNotice('');
  };
  const saveOrder = () => {
    if (!draftOrder?.length) return;
    setError('');
    reorderBanners.mutate({ data: { ids: draftOrder } }, {
      onSuccess: (result) => {
        queryClient.setQueryData(getListAdminHomeBannersQueryKey(), result);
        setDraftOrder(null);
        setNotice('Ordre du carrousel enregistré.');
        void refreshList();
      },
      onError: (reason) => setError(errorMessage(reason)),
    });
  };
  const toggleActive = (banner: AdminHomeBanner) => {
    if (!banner.isActive && !window.confirm(`Confirmer la publication de « ${banner.title} » sur l’accueil TEKO ?`)) return;
    setError('');
    updateBanner.mutate({ id: banner.id, data: payloadFromBanner(banner, { isActive: !banner.isActive }) }, {
      onSuccess: () => { void refreshList(); setNotice(banner.isActive ? 'Bannière désactivée.' : 'Bannière activée.'); },
      onError: (reason) => setError(errorMessage(reason)),
    });
  };
  const confirmDelete = () => {
    if (!deleteTarget) return;
    deleteBanner.mutate({ id: deleteTarget.id }, {
      onSuccess: () => {
        setDeleteTarget(null);
        setDraftOrder(null);
        setNotice('Bannière supprimée.');
        void refreshList();
      },
      onError: (reason) => setError(errorMessage(reason)),
    });
  };
  const importOriginalBanners = async () => {
    if (items.length || !window.confirm('Importer les trois véritables bannières TEKO déjà intégrées à l’application et les publier sur l’accueil ?')) return;
    setError('');
    try {
      const imageAssets = { mode: '', electronics: '', certified: '' };
      for (const banner of OFFICIAL_BANNERS) {
        const response = await fetch(banner.image);
        if (!response.ok) throw new Error(`Impossible de charger l’image « ${banner.title} ».`);
        const uploaded = await uploadImage.mutateAsync({ data: await response.blob() });
        imageAssets[banner.key] = uploaded.asset.id;
      }
      const result = await importOfficialBanners.mutateAsync({ data: { imageAssets } });
      queryClient.setQueryData(getListAdminHomeBannersQueryKey(), result);
      setNotice('Les trois bannières TEKO sont importées et modifiables.');
      void refreshList();
    } catch (reason) {
      setError(errorMessage(reason));
    }
  };

  return <div className="promo-page">
    <div className="promo-toolbar">
      <div className="promo-toolbar-copy"><span className="promo-live-mark" /><span>Carrousel d’accueil</span><span className="promo-count">{items.length} élément{items.length === 1 ? '' : 's'}</span></div>
      <div className="action-row">
        <button className="btn" onClick={() => { void bannersQuery.refetch(); }} disabled={bannersQuery.isFetching} data-testid="button-refresh-promotions"><RefreshCw size={13} /> Actualiser</button>
        {canManage && <button className="btn btn-primary" onClick={() => { setError(''); setEditing('new'); }} data-testid="button-create-promotion"><Plus size={14} /> Nouvelle bannière</button>}
      </div>
    </div>

    {notice && <div className="promo-flash" role="status" data-testid="status-promotions-success"><Check size={14} />{notice}<button onClick={() => setNotice('')} aria-label="Fermer le message" data-testid="button-dismiss-promotion-notice"><X size={13} /></button></div>}
    {error && <div className="page-error" role="alert" data-testid="status-promotions-error">{error}</div>}

    {bannersQuery.isLoading ? <div className="promo-skeleton surface" aria-label="Chargement des bannières" data-testid="state-promotions-loading">
      <div className="promo-skeleton-heading"><div className="skeleton" /><div className="skeleton" /></div>
      {[0, 1, 2].map((row) => <div className="promo-skeleton-row" key={row}><div className="skeleton promo-skeleton-image" /><div className="promo-skeleton-lines"><div className="skeleton" /><div className="skeleton" /><div className="skeleton" /></div></div>)}
    </div> : bannersQuery.isError ? <section className="surface promo-empty" data-testid="state-promotions-error">
      <div className="empty-mark"><RefreshCw size={18} /></div><h3>La liste n’est pas disponible</h3><p>Impossible de charger les bannières. Réessayez dans un instant.</p>
      <button className="btn" onClick={() => { void bannersQuery.refetch(); }} data-testid="button-retry-promotions"><RefreshCw size={13} /> Réessayer</button>
    </section> : items.length === 0 ? <section className="surface promo-empty" data-testid="state-promotions-empty">
      <div className="promo-empty-art"><Smartphone size={21} /><Sparkles size={14} /></div><span className="eyebrow">Carrousel disponible</span><h3>Aucune bannière n’est configurée.</h3><p>Les trois visuels ci-dessous sont les vraies bannières TEKO déjà présentes dans l’application, pas des exemples. Importez-les pour pouvoir les modifier ou ajoutez une nouvelle bannière.</p>
      <div className="promo-official-grid">{OFFICIAL_BANNERS.map((banner) => <div className="promo-official-card" key={banner.key}><img src={banner.image} alt={`Bannière TEKO ${banner.title}`} /><strong>{banner.title}</strong></div>)}</div>
      {canManage && <div className="action-row"><button className="btn" onClick={importOriginalBanners} disabled={busy} data-testid="button-import-official-banners"><ImagePlus size={14} /> {importOfficialBanners.isPending || uploadImage.isPending ? 'Importation…' : 'Importer les 3 bannières TEKO'}</button><button className="btn btn-primary" onClick={() => setEditing('new')} data-testid="button-create-first-promotion"><Plus size={14} /> Ajouter une bannière</button></div>}
    </section> : <>
      <div className="promo-metrics" data-testid="summary-promotion-totals">
        <div className="promo-metric"><span>Impressions</span><strong data-testid="value-promotion-impressions">{formatNumber(bannersQuery.data?.totals.impressions ?? 0)}</strong><small>Depuis la publication des bannières</small></div>
        <div className="promo-metric"><span>Clics</span><strong data-testid="value-promotion-clicks">{formatNumber(bannersQuery.data?.totals.clicks ?? 0)}</strong><small>Ouvertures de la destination configurée</small></div>
        <div className="promo-metric promo-metric-accent"><span>Taux de clic moyen</span><strong data-testid="value-promotion-ctr">{formatCtr(bannersQuery.data?.totals.ctr ?? 0)}</strong><small>CTR agrégé renvoyé par le service</small></div>
        <div className="promo-metric promo-metric-context"><span>Diffusion mobile</span><strong>TEKO</strong><small>Accueil · carrousel de bannières</small></div>
      </div>

      <section className="surface promo-list-panel">
        <div className="promo-list-head"><div><h2>Bannières de la page d’accueil</h2><p>Une bannière peut être informative, rediriger vers une page TEKO ou ouvrir un lien externe sécurisé. Les dates de programmation sont facultatives.</p></div>
          {canManage && <div className="action-row">{draftOrder && <button className="btn" onClick={() => setDraftOrder(null)} disabled={busy} data-testid="button-cancel-reorder">Annuler</button>}<button className="btn btn-primary" onClick={saveOrder} disabled={!draftOrder || busy} data-testid="button-save-reorder"><Check size={13} /> {reorderBanners.isPending ? 'Enregistrement…' : 'Enregistrer l’ordre'}</button></div>}
        </div>
        <div className="promo-list">
          {orderedItems.map((banner, index) => <article key={banner.id} className="promo-record" draggable={canManage} onDragStart={(event) => { event.dataTransfer.setData('text/plain', banner.id); event.dataTransfer.effectAllowed = 'move'; }} onDragOver={(event) => { if (canManage) event.preventDefault(); }} onDrop={(event) => { event.preventDefault(); if (canManage) reorderByDrop(event.dataTransfer.getData('text/plain'), banner.id); }} data-testid={`record-promotion-${banner.id}`}>
            <div className="promo-order">
              <span className="promo-order-number">{String(index + 1).padStart(2, '0')}</span>
              {canManage && <><GripVertical size={15} className="promo-grip" aria-hidden="true" /><button className="promo-move" onClick={() => move(banner.id, -1)} disabled={index === 0 || busy} aria-label={`Déplacer ${banner.title} vers le haut`} data-testid={`button-move-promotion-up-${banner.id}`}><ArrowUp size={13} /></button><button className="promo-move" onClick={() => move(banner.id, 1)} disabled={index === orderedItems.length - 1 || busy} aria-label={`Déplacer ${banner.title} vers le bas`} data-testid={`button-move-promotion-down-${banner.id}`}><ArrowDown size={13} /></button></>}
            </div>
            <div className="promo-image-frame">{banner.imageUrl ? <img src={banner.imageUrl} alt={`Aperçu de ${banner.title}`} data-testid={`image-promotion-${banner.id}`} /> : <div className="promo-image-fallback"><ImagePlus size={21} /></div>}</div>
            <div className="promo-record-main">
              <div className="promo-title-line"><h3 data-testid={`text-promotion-title-${banner.id}`}>{banner.title}</h3><span className={`status-pill ${banner.status === 'active' ? 'status-good' : banner.status === 'scheduled' ? 'status-warn' : banner.status === 'expired' ? 'status-neutral' : 'status-bad'}`} data-testid={`status-promotion-${banner.id}`}>{statusText[banner.status] ?? banner.status}</span></div>
              <p className="promo-description">{banner.description || 'Aucune description'}</p>
              <div className="promo-meta"><span>Début <strong>{formatDate(banner.startsAt)}</strong></span><span>Fin <strong>{formatDate(banner.endsAt)}</strong></span><span>Destination <strong>{actionLabel(banner.actionType, banner.actionTarget)}</strong></span></div>
              <div className="promo-performance"><span><strong>{formatNumber(banner.impressions)}</strong> impressions</span><span><strong>{formatNumber(banner.clicks)}</strong> clics</span><span><strong>{formatCtr(banner.ctr)}</strong> CTR</span><span className="promo-published">Publiée {formatDate(banner.publishedAt)}</span></div>
            </div>
            {canManage && <div className="promo-actions">
              <button className={`promo-toggle ${banner.isActive ? 'is-on' : ''}`} role="switch" aria-checked={banner.isActive} onClick={() => toggleActive(banner)} disabled={busy} data-testid={`toggle-promotion-active-${banner.id}`}><span />{banner.isActive ? 'Active' : 'Désactivée'}</button>
              <button className="btn btn-small" onClick={() => { setError(''); setEditing(banner); }} disabled={busy} data-testid={`button-edit-promotion-${banner.id}`}><Pencil size={12} /> Modifier</button>
              <button className="btn btn-small btn-danger" onClick={() => setDeleteTarget(banner)} disabled={busy} aria-label={`Supprimer ${banner.title}`} data-testid={`button-delete-promotion-${banner.id}`}><Trash2 size={12} /></button>
            </div>}
          </article>)}
        </div>
        <div className="promo-audit-note"><Sparkles size={14} /><span><strong>Ordre de diffusion maîtrisé.</strong> Les changements de statut et de position sont appliqués au carrousel après confirmation du service.</span></div>
      </section>
    </>}

    {editing && <PromotionEditor key={editing === 'new' ? 'new' : editing.id} banner={editing === 'new' ? null : editing} busy={busy} uploadImage={uploadImage} onClose={() => setEditing(null)} onSave={(data, id, onFailure) => {
      setError('');
      const done = () => { setEditing(null); setNotice(id ? 'Bannière mise à jour.' : 'Bannière ajoutée.'); void refreshList(); };
      if (id) updateBanner.mutate({ id, data }, { onSuccess: done, onError: (reason) => { const message = errorMessage(reason); setError(message); onFailure(message); } });
      else createBanner.mutate({ data }, { onSuccess: done, onError: (reason) => { const message = errorMessage(reason); setError(message); onFailure(message); } });
    }} onFailure={(message) => setError(message)} />}
    {deleteTarget && <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !deleteBanner.isPending) setDeleteTarget(null); }}><section className="modal promo-confirm" role="alertdialog" aria-modal="true" aria-labelledby="promo-delete-title" data-testid="dialog-delete-promotion">
      <span className="eyebrow">Suppression définitive</span><h2 id="promo-delete-title">Retirer cette bannière ?</h2><p><strong>{deleteTarget.title}</strong> ne sera plus affichée dans le carrousel. Cette action ne peut pas être annulée.</p>
      <div className="modal-actions"><button className="btn" onClick={() => setDeleteTarget(null)} disabled={deleteBanner.isPending} data-testid="button-cancel-delete-promotion">Conserver</button><button className="btn btn-danger" onClick={confirmDelete} disabled={deleteBanner.isPending} data-testid="button-confirm-delete-promotion"><Trash2 size={13} />{deleteBanner.isPending ? 'Suppression…' : 'Supprimer'}</button></div>
    </section></div>}
  </div>;
}

function PromotionEditor({ banner, busy, uploadImage, onClose, onSave, onFailure }: {
  banner: AdminHomeBanner | null;
  busy: boolean;
  uploadImage: ReturnType<typeof useUploadAdminHomeBannerImage>;
  onClose: () => void;
  onSave: (data: AdminHomeBannerInput, id: string | undefined, onFailure: (message: string) => void) => void;
  onFailure: (message: string) => void;
}) {
  const [draft, setDraft] = useState<Draft>(banner ? fromBanner(banner) : emptyDraft());
  const [file, setFile] = useState<File | null>(null);
  const [localPreview, setLocalPreview] = useState('');
  const [validation, setValidation] = useState('');
  const queryClient = useQueryClient();
  const preview = localPreview || draft.imageUrl;
  useEffect(() => () => { if (localPreview) URL.revokeObjectURL(localPreview); }, [localPreview]);
  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => setDraft((current) => ({ ...current, [key]: value }));
  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setValidation('');
    if (!draft.title.trim()) return setValidation('Le titre est obligatoire.');
    if (draft.title.trim().length > 120) return setValidation('Le titre ne peut pas dépasser 120 caractères.');
    if (draft.description.length > 500) return setValidation('La description ne peut pas dépasser 500 caractères.');
    if (!draft.imageAssetId && !file) return setValidation('Ajoutez une image JPEG, PNG ou WebP.');
    if (draft.startsAt && draft.endsAt && new Date(draft.startsAt) >= new Date(draft.endsAt)) return setValidation('La date de fin doit être postérieure à la date de début.');
    if (draft.clickable && draft.actionType === 'external') {
      try { if (new URL(draft.actionTarget).protocol !== 'https:') throw new Error(); }
      catch { return setValidation('Le lien externe doit être une URL HTTPS valide.'); }
    }
    if (draft.clickable && ['product', 'shop', 'category'].includes(draft.actionType) && !draft.actionTarget.trim()) return setValidation('Renseignez la cible de cette action.');
    if (draft.clickable && draft.actionType === 'promotion' && draft.actionTarget && !draft.actionTarget.trim()) return setValidation('La cible de promotion est invalide.');
    if (draft.clickable && ['page', 'internal'].includes(draft.actionType) && !INTERNAL_DESTINATIONS.some((destination) => destination.value === draft.actionTarget)) return setValidation('Choisissez une page TEKO disponible.');
    if (draft.clickable && draft.actionType === 'category' && !PRODUCT_CATEGORIES.includes(draft.actionTarget)) return setValidation('Choisissez une catégorie proposée.');
    if (draft.isActive && !banner?.isActive && !window.confirm(`Confirmer la publication de « ${draft.title.trim()} » sur l’accueil TEKO ?`)) return;
    try {
      let assetId = draft.imageAssetId;
      if (file) {
        const response = await uploadImage.mutateAsync({ data: file });
        assetId = response.asset.id;
        void queryClient.invalidateQueries({ queryKey: getListAdminHomeBannersQueryKey() });
      }
      const data: AdminHomeBannerInput = {
        title: draft.title.trim(), description: draft.description.trim(), imageAssetId: assetId,
        sortOrder: banner?.sortOrder ?? 0, isActive: draft.isActive,
        startsAt: isoDate(draft.startsAt), endsAt: isoDate(draft.endsAt),
        clickable: draft.clickable, actionType: draft.clickable ? draft.actionType : 'none',
        actionTarget: draft.clickable ? draft.actionTarget.trim() : '',
      };
      onSave(data, banner?.id, setValidation);
    } catch (reason) {
      const message = errorMessage(reason);
      setValidation(message);
      onFailure(message);
    }
  };
  const selectFile = (selected: File | undefined) => {
    if (!selected) return;
    if (selected.size > 5 * 1024 * 1024) {
      setValidation('L’image ne peut pas dépasser 5 Mo.');
      return;
    }
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(selected.type)) {
      setValidation('Format non pris en charge. Sélectionnez un fichier JPEG, PNG ou WebP.');
      return;
    }
    if (localPreview) URL.revokeObjectURL(localPreview);
    setFile(selected);
    setLocalPreview(URL.createObjectURL(selected));
    setValidation('');
  };
  return <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) onClose(); }}><section className="modal promo-editor" role="dialog" aria-modal="true" aria-labelledby="promo-editor-title" data-testid="dialog-promotion-editor">
    <div className="promo-editor-head"><div><span className="eyebrow">{banner ? 'Bannière existante' : 'Nouvelle bannière'}</span><h2 id="promo-editor-title">{banner ? 'Modifier la bannière' : 'Ajouter une bannière'}</h2></div><button className="btn btn-small" onClick={onClose} disabled={busy} aria-label="Fermer" data-testid="button-close-promotion-editor"><X size={14} /></button></div>
    <form onSubmit={submit}>
      <div className="promo-editor-layout">
        <div className="promo-editor-fields">
          <label className="form-label" htmlFor="promotion-title">Titre de la bannière</label><input className="field" id="promotion-title" maxLength={120} required value={draft.title} onChange={(event) => set('title', event.target.value)} placeholder="Ex. Mode & Pagnes" data-testid="input-promotion-title" />
          <label className="form-label" htmlFor="promotion-description">Description <span className="promo-optional">Facultative</span></label><textarea className="textarea" id="promotion-description" rows={3} maxLength={500} value={draft.description} onChange={(event) => set('description', event.target.value)} placeholder="Un message bref affiché avec la bannière" data-testid="input-promotion-description" />
          <div className="promo-date-grid"><div><label className="form-label" htmlFor="promotion-start">Début de diffusion <span className="promo-optional">Facultatif</span></label><input className="field" id="promotion-start" type="datetime-local" value={draft.startsAt} onChange={(event) => set('startsAt', event.target.value)} data-testid="input-promotion-start" /></div><div><label className="form-label" htmlFor="promotion-end">Fin de diffusion <span className="promo-optional">Facultatif</span></label><input className="field" id="promotion-end" type="datetime-local" value={draft.endsAt} onChange={(event) => set('endsAt', event.target.value)} data-testid="input-promotion-end" /></div></div>
          <div className="promo-switch-row"><label htmlFor="promotion-active"><strong>Bannière active</strong><small>La bannière apparaît si elle est active et dans sa période.</small></label><input id="promotion-active" type="checkbox" checked={draft.isActive} onChange={(event) => set('isActive', event.target.checked)} data-testid="toggle-promotion-editor-active" /></div>
          <div className="promo-switch-row"><label htmlFor="promotion-clickable"><strong>Bannière interactive</strong><small>Au toucher, ouvrir la destination associée.</small></label><input id="promotion-clickable" type="checkbox" checked={draft.clickable} onChange={(event) => { set('clickable', event.target.checked); if (!event.target.checked) set('actionType', 'none'); else if (draft.actionType === 'none') set('actionType', 'product'); }} data-testid="toggle-promotion-clickable" /></div>
          {draft.clickable && <div className="promo-action-fields"><label className="form-label" htmlFor="promotion-action">Type d’action</label><select id="promotion-action" className="field" value={draft.actionType} onChange={(event) => set('actionType', event.target.value as ActionType)} data-testid="select-promotion-action">{ACTIONS.filter((action) => action.value !== 'none').map((action) => <option key={action.value} value={action.value}>{action.label}</option>)}</select>
            {['page', 'internal'].includes(draft.actionType) ? <><label className="form-label" htmlFor="promotion-target">Page de destination</label><select className="field" id="promotion-target" value={draft.actionTarget} onChange={(event) => set('actionTarget', event.target.value)} data-testid="select-promotion-target"><option value="">Choisir une page TEKO</option>{INTERNAL_DESTINATIONS.map((destination) => <option key={destination.value} value={destination.value}>{destination.label}</option>)}</select></> :
              draft.actionType === 'category' ? <><label className="form-label" htmlFor="promotion-target">Catégorie</label><select className="field" id="promotion-target" value={draft.actionTarget} onChange={(event) => set('actionTarget', event.target.value)} data-testid="select-promotion-target"><option value="">Choisir une catégorie</option>{PRODUCT_CATEGORIES.map((category) => <option key={category} value={category}>{category}</option>)}</select></> :
              <><label className="form-label" htmlFor="promotion-target">{draft.actionType === 'external' ? 'URL HTTPS' : draft.actionType === 'promotion' ? 'Identifiant cible (facultatif)' : 'Identifiant cible'}</label><input className="field" id="promotion-target" value={draft.actionTarget} onChange={(event) => set('actionTarget', event.target.value)} required={draft.actionType !== 'promotion'} maxLength={2048} placeholder={draft.actionType === 'external' ? 'https://…' : draft.actionType === 'promotion' ? 'Laisser vide pour ouvrir la modale promotion' : 'Identifiant…'} data-testid="input-promotion-target" /></>}
            {draft.actionType === 'promotion' && <p className="promo-help">Ouvre une fenêtre promotionnelle dans l’application mobile. La cible peut rester vide.</p>}
          </div>}
          {validation && <div className="form-error" role="alert" data-testid="status-promotion-validation">{validation}</div>}
        </div>
        <aside className="promo-preview-column">
          <span className="form-label">Aperçu mobile</span>
          <div className="promo-phone"><div className="promo-phone-notch" /><div className="promo-phone-screen"><div className="promo-phone-top"><span>TEKO</span><span>Accueil</span></div>{preview ? <img src={preview} alt="Aperçu de la bannière" data-testid="image-promotion-preview" /> : <div className="promo-preview-empty"><ImagePlus size={22} /><span>L’image apparaîtra ici</span></div>}<strong>{draft.title || 'Titre de la bannière'}</strong><p>{draft.description || 'Votre message'}</p><div className="promo-preview-dots"><i /><i /><i /></div></div></div>
          <label className="btn promo-upload" htmlFor="promotion-image"><ImagePlus size={14} />{file ? 'Remplacer l’image' : draft.imageAssetId ? 'Choisir une nouvelle image' : 'Choisir une image'}<input id="promotion-image" type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => selectFile(event.target.files?.[0])} data-testid="input-promotion-image" /></label>
          <small className="promo-file-note">{file ? file.name : 'JPEG, PNG ou WebP · téléversée à l’enregistrement'}</small>
        </aside>
      </div>
      <div className="modal-actions promo-editor-actions"><button type="button" className="btn" onClick={onClose} disabled={busy} data-testid="button-cancel-promotion">Annuler</button><button type="submit" className="btn btn-primary" disabled={busy} data-testid="button-save-promotion">{busy ? 'Enregistrement…' : banner ? 'Enregistrer les modifications' : 'Ajouter la bannière'}</button></div>
    </form>
  </section></div>;
}

function payloadFromBanner(banner: AdminHomeBanner, changes: Partial<AdminHomeBannerInput>): AdminHomeBannerInput {
  return {
    title: banner.title, description: banner.description, imageAssetId: banner.imageAssetId,
    sortOrder: banner.sortOrder, isActive: banner.isActive, startsAt: banner.startsAt, endsAt: banner.endsAt,
    clickable: banner.clickable, actionType: banner.actionType, actionTarget: banner.actionTarget,
    ...changes,
  };
}
function actionLabel(type: string, target: string) {
  if (type === 'none') return 'Aucune redirection';
  if (type === 'category') return `Catégorie · ${target}`;
  if (type === 'product') return `Produit · ${target}`;
  if (type === 'shop') return `Boutique · ${target}`;
  if (type === 'promotion') return 'Fenêtre TEKO';
  if (type === 'external') {
    try { return new URL(target).hostname; } catch { return target || 'Lien externe'; }
  }
  const page = INTERNAL_DESTINATIONS.find((destination) => destination.value === target)?.label;
  return page ? `${ACTIONS.find((action) => action.value === type)?.label ?? 'Page TEKO'} · ${page}` : target;
}
function errorMessage(error: unknown) {
  const value = error as { message?: string; data?: { message?: string; error?: string }; response?: { data?: { message?: string; error?: string } } };
  return value?.data?.message ?? value?.data?.error ?? value?.response?.data?.message ?? value?.message ?? 'Une erreur est survenue. Vérifiez la connexion puis réessayez.';
}
