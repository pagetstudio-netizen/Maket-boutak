import { useEffect, useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  AlertCircle, ArrowLeft, ArrowRight, BadgeCheck, Check, Clock3,
  Megaphone, RefreshCw, Search, ShieldCheck, Store, Tag,
} from 'lucide-react';
import {
  getGetAdminSellerAdsPricingQueryKey,
  getListAdminSellerAdsQueryKey,
  useActivateAdminSellerAd,
  useGetAdminSellerAdsPricing,
  useListAdminSellerAds,
  useUpdateAdminSellerAdsPricing,
} from '@workspace/api-client-react';
import type { AdminSellerAd, SellerAdsConfig } from '@workspace/api-client-react';

type Props = { canManage: boolean };
type StatusFilter = 'all' | 'pending_payment' | 'pending_review' | 'active' | 'stopped' | 'rejected' | 'expired';

const money = (value: number) => `${new Intl.NumberFormat('fr-FR').format(value)} F CFA`;
const date = (value?: string | null) => value
  ? new Intl.DateTimeFormat('fr-FR', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value))
  : '—';
const statusNames: Record<string, string> = {
  pending_payment: 'Paiement à vérifier',
  pending_review: 'En revue',
  active: 'Active',
  stopped: 'Arrêtée',
  rejected: 'Refusée',
  expired: 'Terminée',
};
const paymentNames: Record<string, string> = {
  pending: 'En attente',
  pending_payment: 'À vérifier',
  pending_manual_review: 'À vérifier manuellement',
  paid: 'Payé',
  verified: 'Vérifié',
  failed: 'Échec',
};
const errorMessage = (error: unknown) => {
  const value = error as { message?: string; status?: number; data?: { message?: string; error?: string }; response?: { status?: number; data?: { message?: string; error?: string } } };
  const status = value?.status ?? value?.response?.status;
  const payload = value?.data ?? value?.response?.data;
  if (status === 401 || status === 403) return 'Accès refusé. Vérifiez votre session et vos habilitations.';
  return payload?.message ?? payload?.error ?? value?.message ?? 'Le service est momentanément indisponible.';
};

function StatusPill({ value, payment = false }: { value: string; payment?: boolean }) {
  const normalized = value.toLowerCase();
  const tone = ['active', 'paid', 'verified'].includes(normalized)
    ? 'good'
    : ['pending_payment', 'pending_review', 'pending', 'requested'].includes(normalized)
      ? 'warn'
      : ['rejected', 'failed', 'stopped'].includes(normalized) ? 'bad' : 'neutral';
  return <span className={`ads-pill ads-pill-${tone}`} data-testid={`status-${payment ? 'payment' : 'campaign'}-${value}`}>
    <i />{(payment ? paymentNames : statusNames)[value] ?? value.replaceAll('_', ' ')}
  </span>;
}

function ReviewCard({
  ad, canManage, busy, onActivate,
}: {
  ad: AdminSellerAd;
  canManage: boolean;
  busy: boolean;
  onActivate: (ad: AdminSellerAd, note: string) => void;
}) {
  const [verified, setVerified] = useState(false);
  const [note, setNote] = useState('');
  const eligible = ad.status === 'pending_payment' || ad.status === 'pending_review';
  return <article className="ads-review-card" data-testid={`review-card-${ad.id}`}>
    <div className="ads-review-top">
      <div className="ads-review-mark"><Megaphone size={16} /></div>
      <div className="ads-review-ident">
        <strong data-testid={`text-product-${ad.id}`}>{ad.targetType === 'shop' ? 'Boutique entière' : ad.productName}</strong>
        <span>{ad.shopName} <span className="ads-separator">/</span> {ad.ownerName}</span>
      </div>
      <StatusPill value={ad.status} />
    </div>
    <div className="ads-review-facts">
      <div><span>Formule</span><strong>{ad.durationDays} jours</strong></div>
      <div><span>Montant demandé</span><strong>{money(ad.priceXof)}</strong></div>
      <div><span>Demande reçue</span><strong>{date(ad.createdAt)}</strong></div>
    </div>
    <div className="ads-review-meta">
      <span><Store size={12} /> {ad.shopName}</span>
      <span>{ad.ownerEmail}</span>
      <span>{ad.paymentOperator || 'Opérateur non renseigné'} · {ad.payerPhone || 'Numéro non renseigné'}</span>
      <StatusPill value={ad.paymentStatus} payment />
    </div>
    {ad.reviewNote && <p className="ads-existing-note"><span>Note précédente</span>{ad.reviewNote}</p>}
    {eligible && canManage ? <form className="ads-review-form" onSubmit={(event) => {
      event.preventDefault();
      onActivate(ad, note.trim());
    }}>
      <label className="ads-verify-check">
        <input type="checkbox" checked={verified} onChange={(event) => setVerified(event.target.checked)} data-testid={`checkbox-verified-${ad.id}`} />
        <span><strong>Paiement vérifié</strong><small>Confirmation manuelle effectuée hors de TEKO.</small></span>
      </label>
      <label className="ads-field-label" htmlFor={`review-note-${ad.id}`}>Note de revue</label>
      <textarea
        id={`review-note-${ad.id}`}
        className="textarea ads-note-field"
        rows={2}
        maxLength={500}
        minLength={3}
        required
        value={note}
        onChange={(event) => setNote(event.target.value)}
        placeholder="Référence ou détail de vérification (3–500 caractères)"
        data-testid={`textarea-review-note-${ad.id}`}
      />
      <div className="ads-review-submit">
        <span>{note.trim().length}/500 caractères</span>
        <button type="submit" className="btn btn-primary" disabled={!verified || note.trim().length < 3 || busy} data-testid={`button-activate-${ad.id}`}>
          {busy ? 'Activation…' : <><Check size={13} /> Vérifier et activer</>}
        </button>
      </div>
    </form> : !canManage && eligible ? <div className="ads-readonly-note"><ShieldCheck size={14} /> Lecture seule — la validation du paiement est réservée aux administrateurs habilités.</div> : null}
  </article>;
}

export default function SellerAdsManagementPage({ canManage }: Props) {
  const queryClient = useQueryClient();
  const [draftPrices, setDraftPrices] = useState<Record<3 | 7 | 14, string>>({ 3: '', 7: '', 14: '' });
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<StatusFilter>('all');
  const [page, setPage] = useState(1);
  const [priceMessage, setPriceMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [activationMessage, setActivationMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [activatingId, setActivatingId] = useState<string | null>(null);

  const pricing = useGetAdminSellerAdsPricing({
    query: { queryKey: getGetAdminSellerAdsPricingQueryKey(), refetchOnMount: 'always' },
  });
  const savePrices = useUpdateAdminSellerAdsPricing();
  const activateAd = useActivateAdminSellerAd();

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setSearch(searchInput.trim());
      setPage(1);
    }, 260);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    if (!pricing.data) return;
    setDraftPrices({
      3: String(pricing.data.config.plans.find((plan) => plan.days === 3)?.priceXof ?? ''),
      7: String(pricing.data.config.plans.find((plan) => plan.days === 7)?.priceXof ?? ''),
      14: String(pricing.data.config.plans.find((plan) => plan.days === 14)?.priceXof ?? ''),
    });
  }, [pricing.data]);

  const params = useMemo(() => ({
    status,
    search: search || undefined,
    page,
    pageSize: 10,
  }), [status, search, page]);
  const list = useListAdminSellerAds(params, {
    query: { queryKey: getListAdminSellerAdsQueryKey(params), refetchOnMount: 'always' },
  });
  const pendingParams = useMemo(() => ({ status: 'pending_payment' as const, page: 1, pageSize: 10 }), []);
  const pending = useListAdminSellerAds(pendingParams, {
    query: { queryKey: getListAdminSellerAdsQueryKey(pendingParams), refetchOnMount: 'always' },
  });
  const config = pricing.data?.config;
  const dirty = !!config && ([3, 7, 14] as const).some((days) => {
    const current = config.plans.find((plan) => plan.days === days)?.priceXof;
    return Number(draftPrices[days]) !== current;
  });
  const validPrices = ([3, 7, 14] as const).every((days) => {
    const value = Number(draftPrices[days]);
    return Number.isInteger(value) && value >= 1 && value <= 50_000_000;
  });
  const currentPage = list.data?.page ?? page;
  const totalPages = (list.data as (typeof list.data & { totalPages?: number }) | undefined)?.totalPages
    ?? Math.max(1, Math.ceil((list.data?.total ?? 0) / (list.data?.pageSize ?? 10)));

  const refreshLists = async () => {
    await queryClient.invalidateQueries({ queryKey: getListAdminSellerAdsQueryKey() });
  };
  const submitPrices = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!canManage || !config || !validPrices) return;
    setPriceMessage(null);
    const nextConfig: SellerAdsConfig = {
      ...config,
      plans: ([3, 7, 14] as const).map((days) => ({ days, priceXof: Number(draftPrices[days]) })),
    };
    savePrices.mutate({ data: { config: nextConfig } }, {
      onSuccess: async () => {
        setPriceMessage({ type: 'success', text: 'Les tarifs des campagnes ont été enregistrés.' });
        await queryClient.invalidateQueries({ queryKey: getGetAdminSellerAdsPricingQueryKey() });
      },
      onError: (error) => setPriceMessage({ type: 'error', text: errorMessage(error) }),
    });
  };

  const handleActivate = (ad: AdminSellerAd, note: string) => {
    if (!canManage || note.length < 3) return;
    setActivationMessage(null);
    setActivatingId(ad.id);
    activateAd.mutate({ id: ad.id, data: { paymentVerified: true, note } }, {
      onSuccess: async () => {
        setActivationMessage({ type: 'success', text: ad.targetType === 'shop'
          ? `Campagne de la boutique ${ad.shopName} activée.`
          : `Campagne de ${ad.productName} activée.` });
        setActivatingId(null);
        await Promise.all([
          refreshLists(),
          queryClient.invalidateQueries({ queryKey: getListAdminSellerAdsQueryKey(pendingParams) }),
        ]);
      },
      onError: (error) => {
        setActivationMessage({ type: 'error', text: errorMessage(error) });
        setActivatingId(null);
      },
    });
  };

  return <div className="ads-page">
    <style>{`
      .ads-page{display:grid;gap:18px;max-width:1480px;margin:0 auto;color:hsl(var(--foreground))}
      .ads-page-head{display:flex;align-items:flex-end;justify-content:space-between;gap:20px;margin-bottom:2px}
      .ads-page-head h1{margin:6px 0 6px;font:800 clamp(27px,3vw,36px)/1.08 'Manrope',sans-serif;letter-spacing:-.05em}
      .ads-page-head p{margin:0;color:hsl(var(--muted-foreground));font-size:12px}
      .ads-head-stamp{display:grid;gap:4px;border-left:2px solid hsl(var(--primary));padding:4px 0 4px 13px;min-width:160px}
      .ads-head-stamp span{font-size:9px;letter-spacing:.1em;text-transform:uppercase;color:hsl(var(--muted-foreground))}
      .ads-head-stamp strong{font:700 12px var(--app-font-mono)}
      .ads-section{padding:20px}
      .ads-section-head{display:flex;align-items:flex-start;justify-content:space-between;gap:14px;margin-bottom:16px}
      .ads-section-head h2{margin:0;font:700 15px 'Manrope',sans-serif;letter-spacing:-.025em}
      .ads-section-head p{margin:4px 0 0;color:hsl(var(--muted-foreground));font-size:10px;line-height:1.5}
      .ads-section-kicker{display:flex;align-items:center;gap:7px;color:hsl(var(--muted-foreground));font-size:9px;letter-spacing:.1em;text-transform:uppercase;font-weight:700}
      .ads-section-kicker svg{color:hsl(var(--primary))}
      .ads-pricing{display:grid;grid-template-columns:minmax(190px,.8fr) minmax(0,2fr);overflow:hidden}
      .ads-price-aside{padding:21px;background:linear-gradient(145deg,hsl(var(--primary)/.08),transparent 85%);border-right:1px solid hsl(var(--border));display:flex;flex-direction:column;justify-content:space-between;gap:20px}
      .ads-price-aside h2{margin:8px 0 5px;font:700 17px 'Manrope',sans-serif;letter-spacing:-.03em}
      .ads-price-aside p{font-size:10px;line-height:1.55;color:hsl(var(--muted-foreground));margin:0}
      .ads-config-meta{border-top:1px solid hsl(var(--border));padding-top:12px;display:grid;gap:5px}
      .ads-config-meta span{font-size:9px;color:hsl(var(--muted-foreground))}
      .ads-config-meta strong{font-size:10px}
      .ads-price-editor{padding:18px 22px}
      .ads-price-inputs{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px}
      .ads-price-plan{border:1px solid hsl(var(--border));border-radius:9px;padding:12px;background:hsl(var(--background)/.45);min-width:0}
      .ads-plan-top{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:11px}
      .ads-plan-top strong{font:700 13px 'Manrope',sans-serif}
      .ads-plan-top span{font-size:8px;text-transform:uppercase;letter-spacing:.08em;color:hsl(var(--muted-foreground));background:hsl(var(--muted));border-radius:99px;padding:4px 6px}
      .ads-price-wrap{display:flex;align-items:center;gap:6px}
      .ads-price-wrap .field{font:700 15px var(--app-font-mono);padding:9px 9px;min-width:0}
      .ads-price-wrap small{font-size:8px;color:hsl(var(--muted-foreground));white-space:nowrap}
      .ads-price-footer{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-top:13px}
      .ads-price-footnote{font-size:9px;color:hsl(var(--muted-foreground));line-height:1.45}
      .ads-feedback{display:flex;align-items:center;gap:8px;padding:9px 11px;border-radius:8px;font-size:10px;margin:0 0 13px}
      .ads-feedback.success{color:#148045;background:#e5f5ec;border:1px solid #14804522}
      .ads-feedback.error{color:#843c34;background:#fff3f1;border:1px solid #d98c83}
      .ads-feedback svg{flex:none}
      .ads-review-section{border-color:#d9c58e;background:linear-gradient(155deg,#fffaf0 0%,hsl(var(--card)) 38%)}
      .ads-review-section .ads-section-head{align-items:center}
      .ads-pending-count{display:inline-flex;align-items:center;gap:6px;border:1px solid #d7bb6d;background:#fff3cf;color:#815a00;padding:6px 9px;border-radius:99px;font-size:9px;font-weight:700;white-space:nowrap}
      .ads-review-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}
      .ads-review-card{border:1px solid hsl(var(--border));border-radius:10px;background:hsl(var(--card));padding:15px;min-width:0}
      .ads-review-top{display:flex;align-items:center;gap:10px}
      .ads-review-mark{width:32px;height:32px;display:grid;place-items:center;border-radius:9px;background:hsl(var(--primary)/.09);color:hsl(var(--primary));flex:none}
      .ads-review-ident{min-width:0;flex:1}
      .ads-review-ident strong,.ads-review-ident span{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
      .ads-review-ident strong{font-size:11px}
      .ads-review-ident span{font-size:9px;color:hsl(var(--muted-foreground));margin-top:3px}
      .ads-separator{padding:0 3px;color:hsl(var(--border))}
      .ads-review-facts{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:9px;padding:13px 0 11px;margin-top:10px;border-bottom:1px solid hsl(var(--border))}
      .ads-review-facts div{display:grid;gap:5px;min-width:0}
      .ads-review-facts span{font-size:8px;color:hsl(var(--muted-foreground));text-transform:uppercase;letter-spacing:.07em}
      .ads-review-facts strong{font-size:10px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      .ads-review-meta{display:flex;align-items:center;gap:9px;flex-wrap:wrap;margin-top:10px}
      .ads-review-meta>span:not(.ads-pill){display:flex;align-items:center;gap:5px;font-size:9px;color:hsl(var(--muted-foreground))}
      .ads-review-meta>span:nth-child(2){overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:210px}
      .ads-review-form{border-top:1px solid hsl(var(--border));margin-top:13px;padding-top:12px}
      .ads-verify-check{display:flex;align-items:center;gap:9px;padding:9px 10px;border:1px solid hsl(var(--primary)/.2);background:hsl(var(--primary)/.04);border-radius:8px;cursor:pointer}
      .ads-verify-check input{width:16px;height:16px;accent-color:hsl(var(--primary));flex:none}
      .ads-verify-check span{display:grid;gap:3px}
      .ads-verify-check strong{font-size:10px}
      .ads-verify-check small{font-size:8px;color:hsl(var(--muted-foreground))}
      .ads-field-label{display:block;font-size:9px;font-weight:700;margin:11px 0 5px}
      .ads-note-field{resize:vertical;min-height:55px;font-size:10px}
      .ads-review-submit{display:flex;justify-content:space-between;align-items:center;gap:8px;margin-top:9px}
      .ads-review-submit>span{font-size:8px;color:hsl(var(--muted-foreground))}
      .ads-readonly-note{display:flex;gap:7px;align-items:center;margin-top:12px;padding:9px;border-radius:7px;color:hsl(var(--muted-foreground));background:hsl(var(--muted)/.5);font-size:9px}
      .ads-existing-note{margin:10px 0 0;padding:8px 9px;border-left:2px solid hsl(var(--accent));background:hsl(var(--muted)/.35);font-size:9px;color:hsl(var(--muted-foreground));line-height:1.5}
      .ads-existing-note span{font-weight:700;color:hsl(var(--foreground));margin-right:5px}
      .ads-pill{display:inline-flex;align-items:center;gap:5px;border-radius:99px;padding:4px 7px;font-size:8px;font-weight:700;text-transform:uppercase;letter-spacing:.045em;white-space:nowrap;background:hsl(var(--muted));color:hsl(var(--muted-foreground))}
      .ads-pill i{width:5px;height:5px;border-radius:50%;background:currentColor}
      .ads-pill-good{background:#e5f5ec;color:#148045}.ads-pill-warn{background:#fff2d4;color:#946500}.ads-pill-bad{background:#fbe9e7;color:#b03b30}.ads-pill-neutral{background:#e9efec;color:#53675c}
      .ads-toolbar{display:flex;align-items:center;gap:9px;flex-wrap:wrap;margin-bottom:13px}
      .ads-search{position:relative;flex:1 1 220px;max-width:390px}
      .ads-search svg{position:absolute;left:11px;top:10px;color:hsl(var(--muted-foreground))}
      .ads-search .field{padding-left:34px}
      .ads-toolbar .select{font-size:10px;min-width:165px}
      .ads-result-count{margin-left:auto;color:hsl(var(--muted-foreground));font-size:9px}
      .ads-table-wrap{overflow:auto;border:1px solid hsl(var(--border));border-radius:9px}
      .ads-table{width:100%;border-collapse:collapse;min-width:840px}
      .ads-table th{text-align:left;padding:10px 12px;background:hsl(var(--muted)/.65);color:hsl(var(--muted-foreground));font-size:8px;letter-spacing:.11em;text-transform:uppercase;font-weight:700;white-space:nowrap}
      .ads-table td{padding:11px 12px;border-top:1px solid hsl(var(--border));font-size:10px;vertical-align:middle}
      .ads-table tbody tr:hover{background:hsl(var(--primary)/.025)}
      .ads-cell-main{font-weight:700;font-size:10px;display:block}
      .ads-cell-sub{font-size:8px;color:hsl(var(--muted-foreground));display:block;margin-top:3px}
      .ads-pagination{display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;margin-top:12px;color:hsl(var(--muted-foreground));font-size:9px}
      .ads-pagination-controls{display:flex;align-items:center;gap:6px}
      .ads-page-number{font:10px var(--app-font-mono);padding:0 5px}
      .ads-state{padding:30px 16px;text-align:center;color:hsl(var(--muted-foreground));font-size:10px}
      .ads-state h3{margin:7px 0 4px;font:700 13px 'Manrope',sans-serif;color:hsl(var(--foreground))}
      .ads-state p{margin:0 0 10px;font-size:9px}
      .ads-state-icon{margin:auto;width:34px;height:34px;display:grid;place-items:center;background:hsl(var(--primary)/.08);border-radius:10px;color:hsl(var(--primary))}
      .ads-skeleton-list{display:grid;gap:10px;padding:14px}
      .ads-skeleton-row{display:grid;grid-template-columns:1.2fr 1fr .7fr .8fr;gap:14px}
      .ads-empty-queue{display:flex;align-items:center;gap:10px;padding:14px;border:1px dashed hsl(var(--border));border-radius:9px;color:hsl(var(--muted-foreground));font-size:10px}
      .ads-empty-queue svg{color:hsl(var(--primary));flex:none}
      @media(max-width:850px){.ads-pricing{grid-template-columns:1fr}.ads-price-aside{border-right:0;border-bottom:1px solid hsl(var(--border));gap:15px}.ads-review-grid{grid-template-columns:1fr}}
      @media(max-width:620px){.ads-page-head{align-items:flex-start;flex-direction:column}.ads-head-stamp{border-left:0;border-top:1px solid hsl(var(--border));padding:9px 0 0}.ads-section{padding:15px}.ads-price-inputs{grid-template-columns:1fr}.ads-price-editor{padding:15px}.ads-price-footer{align-items:flex-start;flex-direction:column}.ads-price-footer .btn{width:100%}.ads-section-head{align-items:flex-start;flex-direction:column}.ads-result-count{margin:0;width:100%}.ads-review-facts{gap:6px}.ads-review-facts strong{font-size:9px}.ads-review-submit .btn{padding:8px 9px;font-size:9px}}
    `}</style>

    <header className="ads-page-head">
      <div>
        <span className="eyebrow">Campagnes sponsorisées · Finance</span>
        <h1>Publicité vendeurs</h1>
        <p>Vérifier les paiements, activer les campagnes et garder les tarifs sous contrôle.</p>
      </div>
      <div className="ads-head-stamp" data-testid="text-ads-access">
        <span>Accès de cette session</span>
        <strong>{canManage ? 'Gestion autorisée' : 'Lecture financière'}</strong>
      </div>
    </header>

    <section className="surface ads-pricing" aria-labelledby="ads-prices-title">
      <div className="ads-price-aside">
        <div>
          <span className="ads-section-kicker"><Tag size={13} /> Grille tarifaire</span>
          <h2 id="ads-prices-title">Prix des campagnes</h2>
          <p>Montants facturés aux vendeurs selon la durée de mise en avant du produit.</p>
        </div>
        <div className="ads-config-meta" data-testid="text-pricing-audit">
          <span>Dernière mise à jour</span>
          <strong>{pricing.isLoading ? 'Chargement…' : date(pricing.data?.updatedAt)}</strong>
          <span>Par {pricing.data?.updatedByName || '—'}</span>
        </div>
      </div>
      <div className="ads-price-editor">
        {pricing.isError ? <div className="ads-state">
          <div className="ads-state-icon"><AlertCircle size={16} /></div>
          <h3>Tarifs indisponibles</h3>
          <p>{errorMessage(pricing.error)}</p>
          <button className="btn btn-small" onClick={() => pricing.refetch()} data-testid="button-retry-pricing"><RefreshCw size={12} /> Réessayer</button>
        </div> : pricing.isLoading ? <div className="ads-skeleton-list" aria-label="Chargement des tarifs">
          <div className="ads-skeleton-row">{[1, 2, 3].map((item) => <div className="skeleton" key={item} style={{ height: 62 }} />)}</div>
          <div className="skeleton" style={{ height: 34, width: 160, marginLeft: 'auto' }} />
        </div> : <>
          {priceMessage && <div className={`ads-feedback ${priceMessage.type}`} role={priceMessage.type === 'error' ? 'alert' : 'status'} data-testid="feedback-pricing">
            {priceMessage.type === 'success' ? <BadgeCheck size={14} /> : <AlertCircle size={14} />}{priceMessage.text}
          </div>}
          <form onSubmit={submitPrices}>
            <div className="ads-price-inputs">
              {([3, 7, 14] as const).map((days) => <label className="ads-price-plan" key={days}>
                <span className="ads-plan-top"><strong>{days} jours</strong><span>{days === 7 ? 'Populaire' : 'Durée fixe'}</span></span>
                <span className="ads-price-wrap">
                  <input
                    className="field"
                    type="number"
                    min={1}
                    max={50_000_000}
                    step={1}
                    required
                    disabled={!canManage}
                    value={draftPrices[days]}
                    onChange={(event) => { setDraftPrices((current) => ({ ...current, [days]: event.target.value })); setPriceMessage(null); }}
                    aria-label={`Prix du plan ${days} jours en FCFA`}
                    data-testid={`input-price-${days}`}
                  />
                  <small>F CFA</small>
                </span>
              </label>)}
            </div>
            <div className="ads-price-footer">
              <span className="ads-price-footnote">
                {canManage ? 'Prix en FCFA. Toute modification s’applique aux prochaines demandes.' : 'Consultation seule · contactez un administrateur habilité pour modifier les prix.'}
              </span>
              {canManage && <button className="btn btn-primary" type="submit" disabled={!dirty || !validPrices || savePrices.isPending} data-testid="button-save-prices">
                {savePrices.isPending ? 'Enregistrement…' : <><Check size={13} /> Enregistrer les tarifs</>}
              </button>}
            </div>
          </form>
        </>}
      </div>
    </section>

    <section className="surface ads-section ads-review-section" aria-labelledby="ads-review-title">
      <div className="ads-section-head">
        <div>
          <span className="ads-section-kicker"><Clock3 size={13} /> Revue manuelle · paiement</span>
          <h2 id="ads-review-title" style={{ marginTop: 6 }}>À vérifier avant activation</h2>
          <p>Une campagne ne démarre qu’après confirmation explicite du paiement et ajout d’une note de revue.</p>
        </div>
        {!pending.isLoading && !pending.isError && <span className="ads-pending-count" data-testid="text-pending-count">
          {pending.data?.total ?? 0} demande{(pending.data?.total ?? 0) === 1 ? '' : 's'} en attente
        </span>}
      </div>
      {activationMessage && <div className={`ads-feedback ${activationMessage.type}`} role={activationMessage.type === 'error' ? 'alert' : 'status'} data-testid="feedback-activation">
        {activationMessage.type === 'success' ? <BadgeCheck size={14} /> : <AlertCircle size={14} />}{activationMessage.text}
      </div>}
      {pending.isLoading ? <div className="ads-skeleton-list" aria-label="Chargement des demandes de paiement">
        {[1, 2].map((item) => <div className="skeleton" key={item} style={{ height: 142 }} />)}
      </div> : pending.isError ? <div className="ads-state">
        <div className="ads-state-icon"><AlertCircle size={16} /></div><h3>File de revue indisponible</h3><p>{errorMessage(pending.error)}</p>
        <button className="btn btn-small" onClick={() => pending.refetch()} data-testid="button-retry-pending"><RefreshCw size={12} /> Réessayer</button>
      </div> : pending.data?.items?.length ? <div className="ads-review-grid">
        {pending.data.items.map((ad) => <ReviewCard key={ad.id} ad={ad} canManage={canManage} busy={activatingId === ad.id} onActivate={handleActivate} />)}
      </div> : <div className="ads-empty-queue" data-testid="empty-pending-queue"><BadgeCheck size={16} /><span>Aucun paiement en attente de vérification. Les nouvelles demandes apparaîtront ici.</span></div>}
    </section>

    <section className="surface ads-section" aria-labelledby="ads-list-title">
      <div className="ads-section-head">
        <div>
          <span className="ads-section-kicker"><Megaphone size={13} /> Registre des campagnes</span>
          <h2 id="ads-list-title" style={{ marginTop: 6 }}>Demandes et historique</h2>
          <p>Les campagnes actives et terminées restent distinctes de la file de paiement ci-dessus.</p>
        </div>
      </div>
      <div className="ads-toolbar">
        <label className="ads-search">
          <Search size={14} />
          <input className="field" type="search" placeholder="Vendeur, boutique ou produit…" value={searchInput} onChange={(event) => setSearchInput(event.target.value)} aria-label="Rechercher une campagne" data-testid="input-search-ads" />
        </label>
        <select
          className="select"
          value={status}
          onChange={(event) => { setStatus(event.target.value as StatusFilter); setPage(1); }}
          aria-label="Filtrer par statut"
          data-testid="select-ads-status"
        >
          <option value="all">Tous les statuts</option>
          <option value="pending_payment">Paiement à vérifier</option>
          <option value="pending_review">En revue</option>
          <option value="active">Actives</option>
          <option value="stopped">Arrêtées</option>
          <option value="rejected">Refusées</option>
          <option value="expired">Terminées</option>
        </select>
        {!list.isLoading && !list.isError && <span className="ads-result-count" data-testid="text-ads-result-count">{list.data?.total ?? 0} résultat{(list.data?.total ?? 0) === 1 ? '' : 's'}</span>}
      </div>

      {list.isLoading ? <div className="ads-table-wrap"><div className="ads-skeleton-list">
        {[1, 2, 3, 4].map((item) => <div className="ads-skeleton-row" key={item}>{[1, 2, 3, 4].map((cell) => <div className="skeleton" key={cell} style={{ height: 14 }} />)}</div>)}
      </div></div> : list.isError ? <div className="ads-state" role="alert">
        <div className="ads-state-icon"><AlertCircle size={16} /></div><h3>Impossible de charger le registre</h3><p>{errorMessage(list.error)}</p>
        <button className="btn btn-small" onClick={() => list.refetch()} data-testid="button-retry-ads-list"><RefreshCw size={12} /> Réessayer</button>
      </div> : list.data?.items?.length ? <>
        <div className="ads-table-wrap">
          <table className="ads-table">
           <thead><tr><th>Vendeur / boutique</th><th>Cible</th><th>Durée</th><th>Montant</th><th>Paiement</th><th>Campagne</th><th>Date de demande</th></tr></thead>
            <tbody>
              {list.data.items.map((ad) => <tr key={ad.id} data-testid={`row-ad-${ad.id}`}>
                <td><span className="ads-cell-main" data-testid={`text-seller-${ad.id}`}>{ad.ownerName}</span><span className="ads-cell-sub">{ad.shopName} · {ad.ownerEmail}</span></td>
                <td>
                  <span className="ads-cell-main">{ad.targetType === 'shop' ? 'Boutique entière' : ad.productName}</span>
                  <span className="ads-cell-sub">{ad.productId ? `Réf. ${ad.productId}` : 'Campagne boutique · 3 produits'}</span>
                </td>
                <td>{ad.durationDays} jours</td>
                <td><span className="ads-cell-main" data-testid={`text-amount-${ad.id}`}>{money(ad.priceXof)}</span></td>
       <td>
         <StatusPill value={ad.paymentStatus} payment />
         <span className="ads-cell-sub">{ad.paymentOperator || 'Opérateur non renseigné'} · {ad.payerPhone || 'Numéro non renseigné'}</span>
       </td>
                <td><StatusPill value={ad.status} /></td>
                <td><span data-testid={`text-created-${ad.id}`}>{date(ad.createdAt)}</span></td>
              </tr>)}
            </tbody>
          </table>
        </div>
        <div className="ads-pagination">
          <span data-testid="text-pagination-summary">Page {currentPage} sur {totalPages} · {list.data?.total ?? 0} demandes</span>
          <div className="ads-pagination-controls">
            <button className="btn btn-small" onClick={() => setPage((value) => Math.max(1, value - 1))} disabled={page <= 1 || list.isFetching} aria-label="Page précédente" data-testid="button-page-previous"><ArrowLeft size={12} /> Précédente</button>
            <span className="ads-page-number">{currentPage}</span>
            <button className="btn btn-small" onClick={() => setPage((value) => Math.min(totalPages, value + 1))} disabled={page >= totalPages || list.isFetching} aria-label="Page suivante" data-testid="button-page-next">Suivante <ArrowRight size={12} /></button>
          </div>
        </div>
      </> : <div className="ads-state" data-testid="empty-ads-list">
        <div className="ads-state-icon"><Search size={16} /></div><h3>Aucune campagne trouvée</h3><p>Essayez une autre recherche ou modifiez le filtre de statut.</p>
      </div>}
    </section>
  </div>;
}
