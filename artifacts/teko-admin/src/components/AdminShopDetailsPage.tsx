import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import './AdminShopDetailsPage.css';
import {
  ArrowLeft, BadgeCheck, Check, CircleAlert, Eye, EyeOff, MapPin, Package,
  RefreshCw, Save, ShieldCheck, Store, Trash2, UserRound, X,
} from 'lucide-react';
import {
  getGetAdminShopQueryKey,
  getListAdminProductsQueryKey,
  getListAdminShopsQueryKey,
  useGetAdminShop,
  useListAdminProducts,
  useRemoveAdminProduct,
  useUpdateAdminShop,
} from '@workspace/api-client-react';
import type { AdminProduct, AdminShop, AdminShopUpdateInput } from '@workspace/api-client-react';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';

type Props = {
  shopId: string;
  canManageShops: boolean;
  canReadProducts: boolean;
  canManageProducts: boolean;
  onBack: () => void;
};

const formatDate = (value?: string | null) => {
  if (!value) return '—';
  const parsed = Date.parse(value);
  return Number.isFinite(parsed)
    ? new Intl.DateTimeFormat('fr-FR', { dateStyle: 'medium', timeStyle: 'short' }).format(parsed)
    : value;
};
const formatPrice = (value: number) => `${new Intl.NumberFormat('fr-FR').format(value)} F CFA`;
const words = (value?: string | null) => value ? value.replaceAll('_', ' ').replace(/^\w/, (letter) => letter.toLocaleUpperCase('fr-FR')) : '—';

function errorText(error: unknown) {
  const value = error as { message?: string; status?: number; data?: { message?: string; error?: string }; response?: { status?: number; data?: { message?: string; error?: string } } };
  const payload = value?.data ?? value?.response?.data;
  if (value?.status === 401 || value?.status === 403 || value?.response?.status === 401 || value?.response?.status === 403) {
    return 'Accès refusé. Vérifiez votre session et vos habilitations.';
  }
  return payload?.message ?? payload?.error ?? value?.message ?? 'La demande n’a pas abouti. Réessayez.';
}

function Info({ label, value, testId, mono = false }: { label: string; value: string | number; testId: string; mono?: boolean }) {
  return <div className="shop-detail-info">
    <span>{label}</span>
    <strong className={mono ? 'mono' : undefined} data-testid={testId}>{value || '—'}</strong>
  </div>;
}

function ProductRemovalDialog({
  product, pending, error, onCancel, onConfirm,
}: {
  product: AdminProduct;
  pending: boolean;
  error: string;
  onCancel: () => void;
  onConfirm: (note: string) => void;
}) {
  const form = useForm<{ note: string }>({ defaultValues: { note: '' }, mode: 'onChange' });
  const submit = form.handleSubmit(({ note }) => onConfirm(note.trim()));
  return <div className="modal-backdrop" role="presentation">
    <Form {...form}>
    <form className="modal shop-remove-modal" role="dialog" aria-modal="true" aria-labelledby="shop-remove-title" onSubmit={submit}>
      <div className="shop-modal-icon"><CircleAlert size={19} /></div>
      <span className="eyebrow">Retrait du catalogue</span>
      <h2 id="shop-remove-title">Retirer « {product.name} » ?</h2>
      <p>Ce produit quittera les annonces publiques, ainsi que les paniers actifs et les favoris. Les commandes passées et leur historique seront conservés.</p>
      <FormField control={form.control} name="note" rules={{ required: 'Indiquez un motif.', minLength: { value: 5, message: 'Le motif doit contenir au moins cinq caractères.' }, maxLength: 500 }} render={({ field }) => (
        <FormItem className="form-label">
          <FormLabel>Motif administratif</FormLabel>
          <FormControl><textarea {...field} className="textarea" maxLength={500} data-testid={`input-product-removal-note-${product.id}`} /></FormControl>
          <FormMessage />
        </FormItem>
      )} />
      {error && <div className="form-error" role="alert" data-testid={`error-product-removal-${product.id}`}>{error}</div>}
      <div className="modal-actions">
        <button className="btn" type="button" onClick={onCancel} disabled={pending} data-testid={`button-cancel-product-removal-${product.id}`}>Annuler</button>
        <button className="btn btn-danger" type="submit" disabled={pending || !form.formState.isValid} data-testid={`button-confirm-product-removal-${product.id}`}>
          <Trash2 size={13} /> {pending ? 'Retrait en cours…' : 'Confirmer le retrait'}
        </button>
      </div>
    </form>
    </Form>
  </div>;
}

function ShopEditor({ shop, canManage }: { shop: AdminShop; canManage: boolean }) {
  const queryClient = useQueryClient();
  const updateShop = useUpdateAdminShop();
  const form = useForm<{ name: string; description: string; note: string }>({
    defaultValues: { name: shop.name, description: shop.description ?? '', note: '' },
    mode: 'onChange',
  });
  const note = form.watch('note');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const invalidateShopLists = () => {
    void queryClient.invalidateQueries({ queryKey: getGetAdminShopQueryKey(shop.id) });
    void queryClient.invalidateQueries({ queryKey: getListAdminShopsQueryKey() });
  };
  const save = form.handleSubmit(({ name, description, note: reviewNote }) => {
    setMessage('');
    setError('');
    const data: AdminShopUpdateInput = {
      name: name.trim(),
      description: description.trim(),
      note: reviewNote.trim(),
    };
    updateShop.mutate({ id: shop.id, data }, {
      onSuccess: (updated) => {
        form.reset({ name: updated.name, description: updated.description ?? '', note: '' });
        setMessage('Les informations de la boutique ont été enregistrées.');
        invalidateShopLists();
      },
      onError: (reason) => setError(errorText(reason)),
    });
  });
  const changeVisibility = (visibility: 'public' | 'private') => {
    setMessage('');
    setError('');
    updateShop.mutate({ id: shop.id, data: { visibility, note: note.trim() } }, {
      onSuccess: () => {
        form.setValue('note', '');
        setMessage(visibility === 'private' ? 'La boutique est maintenant privée.' : 'La boutique est de nouveau publique.');
        invalidateShopLists();
      },
      onError: (reason) => setError(errorText(reason)),
    });
  };
  const changeCertification = (adminCertified: boolean) => {
    setMessage('');
    setError('');
    updateShop.mutate({ id: shop.id, data: { adminCertified, note: note.trim() } }, {
      onSuccess: () => {
        form.setValue('note', '');
        setMessage(adminCertified ? 'La certification administrateur a été appliquée.' : 'La certification administrateur a été révoquée.');
        invalidateShopLists();
      },
      onError: (reason) => setError(errorText(reason)),
    });
  };
  const busy = updateShop.isPending;
  const noteReady = note.trim().length >= 5;
  const visibility = shop.adminPrivate ? 'private' : shop.visibility;

  return <div className="shop-management-stack">
    <section className="surface section-card" aria-labelledby="shop-edit-heading">
      <div className="section-title">
        <div><span className="eyebrow">Fiche boutique</span><h2 id="shop-edit-heading">Informations et visibilité</h2><p>Les changements sont tracés avec le motif administratif fourni.</p></div>
        <span className={`status-pill ${visibility === 'public' ? 'status-good' : 'status-warn'}`} data-testid="status-shop-visibility">
          {visibility === 'public' ? <Eye size={12} /> : <EyeOff size={12} />} {visibility === 'public' ? 'Publique' : 'Privée'}
        </span>
      </div>
      {canManage ? <>
        <Form {...form}>
        <form className="shop-edit-form" onSubmit={save}>
          <FormField control={form.control} name="name" rules={{ required: 'Indiquez le nom de la boutique.', minLength: { value: 2, message: 'Le nom doit contenir au moins deux caractères.' }, maxLength: 120 }} render={({ field }) => (
            <FormItem className="form-label">
              <FormLabel>Nom de la boutique</FormLabel>
              <FormControl><input {...field} className="field" maxLength={120} data-testid="input-shop-name" /></FormControl>
              <FormMessage />
            </FormItem>
          )} />
          <FormField control={form.control} name="description" rules={{ maxLength: { value: 2000, message: 'La description ne peut pas dépasser 2000 caractères.' } }} render={({ field }) => (
            <FormItem className="form-label">
              <FormLabel>Description</FormLabel>
              <FormControl><textarea {...field} className="textarea" maxLength={2000} rows={4} data-testid="input-shop-description" /></FormControl>
              <FormMessage />
            </FormItem>
          )} />
          <FormField control={form.control} name="note" rules={{ required: 'Indiquez un motif.', minLength: { value: 5, message: 'Le motif doit contenir au moins cinq caractères.' }, maxLength: 500 }} render={({ field }) => (
            <FormItem className="form-label">
              <FormLabel>Motif administratif <span className="shop-label-hint">requis pour chaque action</span></FormLabel>
              <FormControl><textarea {...field} className="textarea" maxLength={500} placeholder="Décrivez brièvement la raison de votre décision." data-testid="input-shop-admin-note" /></FormControl>
              <FormMessage />
            </FormItem>
          )} />
          {(error || message) && <div className={error ? 'form-error' : 'form-success'} role={error ? 'alert' : 'status'} data-testid={error ? 'error-shop-update' : 'success-shop-update'}>{error || message}</div>}
          <div className="shop-action-bar">
            <button className="btn btn-primary" type="submit" disabled={busy || !form.formState.isValid} data-testid="button-save-shop">
              {busy ? <RefreshCw size={13} className="shop-spin" /> : <Save size={13} />} {busy ? 'Enregistrement…' : 'Enregistrer les informations'}
            </button>
            <button className="btn" type="button" onClick={() => changeVisibility(visibility === 'public' ? 'private' : 'public')} disabled={busy || !noteReady} data-testid="button-toggle-shop-visibility">
              {visibility === 'public' ? <EyeOff size={13} /> : <Eye size={13} />}
              {busy ? 'Mise à jour…' : visibility === 'public' ? 'Passer en privé' : 'Rendre publique'}
            </button>
          </div>
          <div className="shop-certification-control">
            <div>
              <strong><BadgeCheck size={15} /> Certification administrateur</strong>
              <span>Décision manuelle de confiance, indépendante de l’abonnement payant.</span>
              {shop.adminCertified && <small data-testid="text-admin-certification-audit">Attribuée {shop.adminCertifiedByName ? `par ${shop.adminCertifiedByName}` : ''}{shop.adminCertifiedAt ? ` · ${formatDate(shop.adminCertifiedAt)}` : ''}</small>}
            </div>
            <button className={shop.adminCertified ? 'btn btn-danger' : 'btn'} type="button" onClick={() => changeCertification(!shop.adminCertified)} disabled={busy || !noteReady} data-testid="button-toggle-admin-certification">
              {shop.adminCertified ? <X size={13} /> : <Check size={13} />}
              {shop.adminCertified ? 'Révoquer' : 'Certifier manuellement'}
            </button>
          </div>
        </form>
        </Form>
      </> : <div className="shop-readonly-note"><ShieldCheck size={15} /> Votre rôle permet de consulter cette boutique, mais pas de modifier ses informations ou ses décisions de confiance.</div>}
    </section>
    <section className="shop-certification-card" aria-label="État de certification payante">
      <div className="shop-certification-mark"><BadgeCheck size={17} /></div>
      <div className="shop-certification-copy">
        <span className="eyebrow">Abonnement vendeur</span>
        <strong data-testid="status-paid-certification">{shop.paidCertificationActive ? 'Certification payante active' : 'Aucun abonnement actif'}</strong>
        <span>{shop.paidCertificationActive ? `Expire le ${formatDate(shop.certificationExpiresAt)}` : 'Cette souscription payante est distincte de la certification administrateur.'}</span>
      </div>
      <span className={`status-pill ${shop.paidCertificationActive ? 'status-good' : 'status-neutral'}`}>{shop.paidCertificationActive ? 'Payée' : 'Inactive'}</span>
    </section>
  </div>;
}

function ProductList({ shopId, canReadProducts, canManageProducts }: { shopId: string; canReadProducts: boolean; canManageProducts: boolean }) {
  const queryClient = useQueryClient();
  const [page, setPage] = useState(1);
  const pageSize = 20;
  const params = { shopId, page, pageSize };
  const productsQuery = useListAdminProducts(params, {
    query: { queryKey: getListAdminProductsQueryKey(params), enabled: canReadProducts },
  });
  const removeProduct = useRemoveAdminProduct();
  const [selected, setSelected] = useState<AdminProduct | null>(null);
  const [actionError, setActionError] = useState('');
  const [success, setSuccess] = useState('');
  const products = productsQuery.data?.items ?? [];

  const confirmRemoval = (note: string) => {
    if (!selected) return;
    setActionError('');
    removeProduct.mutate({ id: selected.id, data: { note } }, {
      onSuccess: () => {
        if (products.length === 1 && page > 1) setPage((current) => Math.max(1, current - 1));
        setSelected(null);
        setSuccess('Le produit a été retiré du catalogue public.');
        void queryClient.invalidateQueries({ queryKey: getListAdminProductsQueryKey() });
        void queryClient.invalidateQueries({ queryKey: getGetAdminShopQueryKey(shopId) });
        void queryClient.invalidateQueries({ queryKey: getListAdminShopsQueryKey() });
      },
      onError: (reason) => setActionError(errorText(reason)),
    });
  };

  return <section className="surface section-card shop-products-section">
    <div className="section-title">
      <div><span className="eyebrow">Catalogue associé</span><h2><Package size={17} /> Produits de la boutique</h2><p>{canReadProducts ? `${productsQuery.data?.total ?? products.length} produit${(productsQuery.data?.total ?? products.length) === 1 ? '' : 's'} au total` : 'La lecture du catalogue requiert une habilitation distincte.'}</p></div>
      {canReadProducts && <span className="shop-count-badge" data-testid="text-shop-product-count">{productsQuery.data?.total ?? products.length} produits</span>}
    </div>
    {success && <div className="status-message" role="status" data-testid="success-product-removal">{success}</div>}
    {!canReadProducts ? <div className="shop-readonly-note"><ShieldCheck size={15} /> Votre rôle ne permet pas de consulter les produits de cette boutique.</div>
      : productsQuery.isLoading ? <div className="shop-product-skeleton" aria-label="Chargement des produits">{[0, 1, 2].map((item) => <div className="shop-product-skeleton-row" key={item}><div className="skeleton" /><div className="skeleton" /><div className="skeleton" /></div>)}</div>
        : productsQuery.isError ? <div className="error-state surface shop-inline-state" role="alert" data-testid="error-shop-products">
          <div className="empty-mark"><CircleAlert size={18} /></div><h3>Catalogue indisponible</h3><p>{errorText(productsQuery.error)}</p>
          <button className="btn" type="button" onClick={() => void productsQuery.refetch()} data-testid="button-retry-shop-products"><RefreshCw size={13} /> Réessayer</button>
        </div>
          : products.length === 0 ? <div className="empty-state surface shop-inline-state" data-testid="empty-shop-products">
            <div className="empty-mark"><Package size={18} /></div><h3>Aucun produit associé</h3><p>Les produits enregistrés pour cette boutique apparaîtront ici.</p>
          </div>
            : <div className="shop-product-list" data-testid="list-shop-products">
              {products.map((product) => <article className="shop-product-row" key={product.id} data-testid={`card-shop-product-${product.id}`}>
                <div className="shop-product-symbol"><Package size={16} /></div>
                <div className="shop-product-name">
                  <strong data-testid={`text-product-name-${product.id}`}>{product.name}</strong>
                  <span>{product.category || 'Sans catégorie'} <i /> {words(product.productType)}</span>
                </div>
                <div className="shop-product-meta"><span>Prix</span><strong data-testid={`text-product-price-${product.id}`}>{formatPrice(product.priceXof)}</strong></div>
                <div className="shop-product-meta"><span>Stock</span><strong data-testid={`text-product-stock-${product.id}`}>{product.stock ?? '—'}</strong></div>
                <span className={`status-pill ${product.status === 'published' ? 'status-good' : product.status === 'pending' || product.status === 'pending_review' ? 'status-warn' : 'status-neutral'}`} data-testid={`status-product-${product.id}`}>{words(product.status)}</span>
                {canManageProducts && product.status !== 'removed' && <button className="btn btn-small btn-danger shop-product-remove" type="button" onClick={() => { setActionError(''); setSelected(product); }} data-testid={`button-remove-product-${product.id}`} aria-label={`Retirer ${product.name}`}>
                  <Trash2 size={12} /> Retirer
                </button>}
              </article>)}
            </div>}
    {selected && <ProductRemovalDialog product={selected} pending={removeProduct.isPending} error={actionError} onCancel={() => setSelected(null)} onConfirm={confirmRemoval} />}
    {canReadProducts && productsQuery.data && productsQuery.data.total > 0 && <div className="pagination shop-product-pagination">
      <span>Page {page} sur {Math.max(1, Math.ceil(productsQuery.data.total / pageSize))} · {productsQuery.data.total} produits</span>
      <div className="action-row">
        <button className="btn btn-small" type="button" onClick={() => setPage((current) => Math.max(1, current - 1))} disabled={page <= 1 || productsQuery.isFetching} data-testid="button-products-previous">Précédent</button>
        <button className="btn btn-small" type="button" onClick={() => setPage((current) => current + 1)} disabled={page >= Math.ceil(productsQuery.data.total / pageSize) || productsQuery.isFetching} data-testid="button-products-next">Suivant</button>
      </div>
    </div>}
  </section>;
}

export default function AdminShopDetailsPage({ shopId, canManageShops, canReadProducts, canManageProducts, onBack }: Props) {
  const shopQuery = useGetAdminShop(shopId, { query: { queryKey: getGetAdminShopQueryKey(shopId) } });
  const shop = shopQuery.data;

  return <main className="admin-shop-details-page" data-testid="admin-shop-details">
    <div className="shop-detail-back-row">
      <button className="btn" type="button" onClick={onBack} data-testid="button-back-to-shops"><ArrowLeft size={14} /> Retour aux boutiques</button>
      {shopQuery.isError && <button className="btn btn-small" type="button" onClick={() => void shopQuery.refetch()} data-testid="button-retry-shop"><RefreshCw size={12} /> Réessayer</button>}
    </div>
    {shopQuery.isLoading ? <div className="surface section-card shop-detail-loading" aria-label="Chargement de la boutique">
      <div className="skeleton shop-loading-title" /><div className="skeleton shop-loading-line" />
      <div className="shop-loading-grid">{[0, 1, 2, 3].map((item) => <div className="skeleton" key={item} />)}</div>
    </div>
      : shopQuery.isError ? <div className="surface error-state shop-page-state" role="alert" data-testid="error-shop-detail">
        <div className="empty-mark"><CircleAlert size={19} /></div><h3>Impossible de charger la boutique</h3><p>{errorText(shopQuery.error)}</p>
        <button className="btn" type="button" onClick={() => void shopQuery.refetch()} data-testid="button-retry-shop-detail"><RefreshCw size={13} /> Réessayer</button>
      </div>
        : !shop ? <div className="surface empty-state shop-page-state" data-testid="empty-shop-detail"><div className="empty-mark"><Store size={19} /></div><h3>Boutique introuvable</h3><p>Aucune fiche ne correspond à cet identifiant.</p></div>
          : <>
            <header className="shop-detail-hero">
              <div className="shop-hero-topline"><span className="eyebrow">Marketplace · Dossier vendeur</span><span className="mono shop-id" data-testid="text-shop-id">{shop.id}</span></div>
              <div className="shop-hero-main">
                <div className="shop-hero-icon"><Store size={23} /></div>
                <div className="shop-hero-title">
                  <h1 data-testid="text-shop-name">{shop.name}</h1>
                  <p>{shop.description || 'Aucune description renseignée.'}</p>
                </div>
                <div className="shop-hero-badges">
                  <span className={`status-pill ${shop.status === 'active' || shop.status === 'published' ? 'status-good' : 'status-warn'}`} data-testid="status-shop-account">{words(shop.status)}</span>
                  <span className={`status-pill ${shop.adminPrivate || shop.visibility === 'private' ? 'status-warn' : 'status-neutral'}`} data-testid="status-shop-publication">{shop.adminPrivate || shop.visibility === 'private' ? 'Privée' : 'Publique'}</span>
                </div>
              </div>
              <div className="shop-hero-stats">
                <div><span>Produits</span><strong data-testid="text-shop-product-total">{shop.productCount}</strong></div>
                <div><span>Ville</span><strong data-testid="text-shop-city"><MapPin size={13} /> {shop.city || 'Non renseignée'}</strong></div>
                <div><span>KYC vendeur</span><strong data-testid="status-shop-kyc">{words(shop.kycStatus)}</strong></div>
                <div><span>Créée le</span><strong data-testid="text-shop-created">{formatDate(shop.createdAt)}</strong></div>
              </div>
            </header>

            <section className="surface section-card shop-owner-section">
              <div className="section-title">
                <div><span className="eyebrow">Identité du vendeur</span><h2><UserRound size={17} /> Propriétaire</h2><p>Les coordonnées du propriétaire restent distinctes de la boutique.</p></div>
                <span className="shop-owner-avatar" aria-hidden="true">{shop.ownerName.trim().slice(0, 1).toLocaleUpperCase('fr-FR') || 'V'}</span>
              </div>
              <div className="shop-owner-grid">
                <Info label="Nom du propriétaire" value={shop.ownerName} testId="text-shop-owner-name" />
                <Info label="Adresse e-mail" value={shop.ownerEmail} testId="text-shop-owner-email" />
                <Info label="Téléphone" value={shop.ownerPhone || '—'} testId="text-shop-owner-phone" />
                <Info label="Identifiant vendeur" value={shop.ownerId} testId="text-shop-owner-id" mono />
                <Info label="Contact résumé" value={shop.contactSummary || 'Aucun résumé de contact'} testId="text-shop-contact-summary" />
              </div>
            </section>

            <ShopEditor key={shop.id} shop={shop} canManage={canManageShops} />
            <ProductList shopId={shopId} canReadProducts={canReadProducts} canManageProducts={canManageProducts} />
            <footer className="shop-detail-footer">
              <span>Mis à jour le <strong data-testid="text-shop-updated">{formatDate(shop.updatedAt)}</strong></span>
              {shop.adminPrivate && <span data-testid="text-shop-private-audit">Privée par {shop.adminPrivateByName || 'un administrateur'}{shop.adminPrivateAt ? ` · ${formatDate(shop.adminPrivateAt)}` : ''}</span>}
            </footer>
          </>}
  </main>;
}
