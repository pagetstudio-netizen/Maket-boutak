import { useEffect, useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  AlertCircle, AlertTriangle, Check, ChevronDown, ChevronUp, CircleDollarSign,
  CreditCard, Globe2, LockKeyhole, Plus, RefreshCw, Save, Settings2, ShieldCheck,
  Trash2, X,
} from 'lucide-react';
import {
  getGetAdminPaymentConfigQueryKey, useGetAdminPaymentConfig, useUpdateAdminPaymentConfig,
} from '@workspace/api-client-react';
import type {
  AdminPaymentConfig, AdminPaymentConfigResponse, AdminPaymentCountry, AdminPaymentOperator,
} from '@workspace/api-client-react';

type PaymentSettingsPageProps = { canManage: boolean };
type PaymentStatus = AdminPaymentCountry['status'];
type FlowKey = 'payment' | 'withdrawal';
type RemovalTarget = { kind: 'country'; countryCode: string; countryIndex: number } | { kind: 'operator'; countryCode: string; countryIndex: number; operatorIndex: number };

const statuses: PaymentStatus[] = ['active', 'inactive', 'maintenance', 'setup'];
const statusLabels: Record<PaymentStatus, string> = {
  active: 'Actif',
  inactive: 'Inactif',
  maintenance: 'Maintenance',
  setup: 'Configuration',
};
const statusTone: Record<PaymentStatus, string> = {
  active: 'status-good',
  inactive: 'status-neutral',
  maintenance: 'status-warn',
  setup: 'status-warn',
};

const emptyOperator = (): AdminPaymentOperator => ({
  id: '',
  name: '',
  detail: '',
  status: 'setup',
  acceptsPayment: false,
  acceptsWithdrawal: false,
  minPaymentXof: null,
  maxPaymentXof: null,
  minWithdrawalXof: null,
  maxWithdrawalXof: null,
});
const emptyCountry = (): AdminPaymentCountry => ({
  code: '',
  name: '',
  currency: '',
  status: 'setup',
  cashOnDeliveryEnabled: false,
  operators: [],
});
const cloneConfig = (config: AdminPaymentConfig): AdminPaymentConfig => ({
  ...config,
  countries: config.countries.map((country) => ({
    ...country,
    operators: country.operators.map((operator) => ({ ...operator })),
  })),
});
const errorMessage = (error: unknown) => {
  const value = error as { message?: string; data?: { message?: string; error?: string }; response?: { data?: { message?: string; error?: string } } };
  return value?.data?.message ?? value?.data?.error ?? value?.response?.data?.message ?? value?.response?.data?.error ?? value?.message ?? 'Le service est momentanément indisponible.';
};
const formatDate = (value: string | null | undefined) => {
  if (!value) return 'Non renseigné';
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? value : new Intl.DateTimeFormat('fr-FR', { dateStyle: 'medium', timeStyle: 'short' }).format(parsed);
};
const fieldClass = 'field';
const selectClass = 'select';

function StatusPill({ status }: { status: PaymentStatus }) {
  return <span className={`status-pill ${statusTone[status]}`} data-testid={`status-payment-${status}`}>{statusLabels[status]}</span>;
}

function NumberField({
  id, label, value, onChange, disabled, suffix = '%', min = 0, max, hint,
}: {
  id: string; label: string; value: number | null; onChange: (value: number | null) => void;
  disabled: boolean; suffix?: string; min?: number; max?: number; hint?: string;
}) {
  return <label className="form-label" htmlFor={id}>
    {label}
    <span style={{ display: 'flex', alignItems: 'center', position: 'relative', marginTop: 7 }}>
      <input
        id={id}
        className={fieldClass}
        type="number"
        min={min}
        max={max}
        step={suffix === '%' ? '0.01' : '1'}
        value={value ?? ''}
        disabled={disabled}
        onChange={(event) => onChange(event.target.value === '' ? null : Number(event.target.value))}
        data-testid={`input-${id}`}
      />
      <span className="mono" style={{ position: 'absolute', right: 12, color: 'hsl(var(--muted-foreground))', fontSize: 10, pointerEvents: 'none' }}>{suffix}</span>
    </span>
    {hint && <small style={{ display: 'block', marginTop: 5, color: 'hsl(var(--muted-foreground))', fontSize: 9, fontWeight: 400 }}>{hint}</small>}
  </label>;
}

function ToggleRow({
  label, detail, checked, onChange, disabled, testId,
}: {
  label: string; detail: string; checked: boolean; onChange: (checked: boolean) => void; disabled: boolean; testId: string;
}) {
  return <label className="vi-switch-row" style={{ cursor: disabled ? 'default' : 'pointer' }}>
    <span><strong>{label}</strong><small>{detail}</small></span>
    <input type="checkbox" checked={checked} disabled={disabled} onChange={(event) => onChange(event.target.checked)} data-testid={testId} />
  </label>;
}

function PaymentSkeleton() {
  return <div className="vi-page" aria-label="Chargement de la configuration des paiements" data-testid="loading-payment-settings">
    <div className="surface section-card"><div className="skeleton" style={{ width: 220, height: 18, marginBottom: 12 }} /><div className="skeleton" style={{ width: '62%', height: 12 }} /></div>
    <div className="metric-grid">{[0, 1, 2].map((item) => <div className="surface metric" key={item}><div className="skeleton" style={{ width: '60%', height: 12 }} /><div className="skeleton" style={{ width: '38%', height: 27, marginTop: 18 }} /></div>)}</div>
    <div className="surface section-card">{[0, 1, 2, 3].map((item) => <div className="skeleton" key={item} style={{ height: 42, margin: '12px 0' }} />)}</div>
  </div>;
}

export default function PaymentSettingsPage({ canManage }: PaymentSettingsPageProps) {
  const queryClient = useQueryClient();
  const queryKey = getGetAdminPaymentConfigQueryKey();
  const query = useGetAdminPaymentConfig({ query: { queryKey } });
  const update = useUpdateAdminPaymentConfig();
  const response = query.data as AdminPaymentConfigResponse | undefined;
  const [draft, setDraft] = useState<AdminPaymentConfig | null>(null);
  const [expandedCountry, setExpandedCountry] = useState<string | null>(null);
  const [removal, setRemoval] = useState<RemovalTarget | null>(null);
  const [formError, setFormError] = useState('');
  const [saveMessage, setSaveMessage] = useState('');

  useEffect(() => {
    if (response?.config) setDraft((current) => current ?? cloneConfig(response.config));
  }, [response]);

  const isDirty = useMemo(() => Boolean(draft && response?.config && JSON.stringify(draft) !== JSON.stringify(response.config)), [draft, response?.config]);
  const countries = draft?.countries ?? [];
  const validationErrors = useMemo(() => validateConfig(draft), [draft]);
  const canSave = canManage && isDirty && validationErrors.length === 0 && !update.isPending;

  function patchConfig(patch: Partial<AdminPaymentConfig>) {
    setSaveMessage('');
    setFormError('');
    setDraft((current) => current ? { ...current, ...patch } : current);
  }
  function patchOperator(countryIndex: number, operatorIndex: number, patch: Partial<AdminPaymentOperator>) {
    if (!draft) return;
    patchConfig({
      countries: draft.countries.map((country, index) => index !== countryIndex ? country : {
        ...country,
        operators: country.operators.map((operator, index) => index === operatorIndex ? { ...operator, ...patch } : operator),
      }),
    });
  }
  function save() {
    if (!draft || !canManage) return;
    setFormError('');
    setSaveMessage('');
    const errors = validateConfig(draft);
    if (errors.length) {
      setFormError(errors[0]);
      return;
    }
    update.mutate({ data: { config: draft } }, {
      onSuccess: (saved) => {
        const next = saved as AdminPaymentConfigResponse;
        if (next?.config) {
          setDraft(cloneConfig(next.config));
          queryClient.setQueryData(queryKey, next);
        } else {
          queryClient.setQueryData(queryKey, { ...response, config: draft });
          void queryClient.invalidateQueries({ queryKey });
        }
        setSaveMessage('Configuration enregistrée. Les traitements restent manuels.');
      },
      onError: (error) => setFormError(errorMessage(error)),
    });
  }
  function addCountry() {
    if (!draft || !canManage) return;
    const next = emptyCountry();
    setDraft({ ...draft, countries: [...draft.countries, next] });
    setExpandedCountry(`country-${draft.countries.length}`);
  }
  function setCountryField(index: number, patch: Partial<AdminPaymentCountry>) {
    if (!draft) return;
    const next = [...draft.countries];
    next[index] = { ...next[index], ...patch };
    patchConfig({ countries: next });
  }
  function addOperator(countryIndex: number) {
    if (!draft || !canManage) return;
    const nextCountries = [...draft.countries];
    const country = nextCountries[countryIndex];
    const limitTemplate = country.operators.find((operator) => operator.status === 'active') || country.operators[0];
    const nextOperator = {
      ...emptyOperator(),
      ...(limitTemplate ? {
        minPaymentXof: limitTemplate.minPaymentXof,
        maxPaymentXof: limitTemplate.maxPaymentXof,
        minWithdrawalXof: limitTemplate.minWithdrawalXof,
        maxWithdrawalXof: limitTemplate.maxWithdrawalXof,
      } : {}),
    };
    nextCountries[countryIndex] = { ...country, operators: [...country.operators, nextOperator] };
    patchConfig({ countries: nextCountries });
  }
  function removeConfirmed() {
    if (!draft || !removal) return;
    if (removal.kind === 'country') {
      patchConfig({ countries: draft.countries.filter((_, index) => index !== removal.countryIndex) });
      if (expandedCountry === removal.countryCode) setExpandedCountry(null);
    } else {
      patchConfig({
      countries: draft.countries.map((country, countryIndex) => countryIndex === removal.countryIndex
          ? { ...country, operators: country.operators.filter((_, operatorIndex) => operatorIndex !== removal.operatorIndex) }
          : country),
      });
    }
    setRemoval(null);
  }

  if (query.isLoading || (query.isFetching && !response && !query.isError)) return <PaymentSkeleton />;
  if (query.isError || !response || !draft) return <div className="vi-page" data-testid="error-payment-settings">
    <div className="vi-page-head"><div><span className="eyebrow">Configuration financière</span><h1>Paramètres de paiement</h1><p>Les paramètres enregistrés n’ont pas pu être chargés.</p></div></div>
    <div className="surface error-state"><div className="empty-mark"><AlertCircle size={19} /></div><h3>Configuration indisponible</h3><p>{query.error ? errorMessage(query.error) : 'Aucune configuration valide n’a été retournée par le service.'}</p><button className="btn" onClick={() => query.refetch()} data-testid="button-retry-payment-settings"><RefreshCw size={13} /> Réessayer</button></div>
  </div>;

  return <main className="vi-page" data-testid="page-payment-settings">
    <header className="vi-page-head">
      <div><span className="eyebrow">Configuration financière · TEKO</span><h1>Paramètres de paiement</h1><p>Définissez les frais et les disponibilités. Toute opération reste vérifiée et exécutée manuellement.</p></div>
      <div className="vi-version" data-testid="text-payment-config-version">
        <span>Version de configuration</span><strong>v{draft.configurationVersion}</strong>
        <small>Modifiée le {formatDate(response.updatedAt)} · {response.updatedByName || 'Administrateur non renseigné'}</small>
      </div>
    </header>

    <div className="notice-card" role="note" data-testid="notice-manual-payment-processing">
      <LockKeyhole size={16} />
      <div><strong>Traitement manuel · aucun prestataire connecté</strong><span>Cette configuration ne déclenche ni encaissement ni versement. Aucun fournisseur de paiement n’est intégré à ce stade.</span></div>
    </div>

    {!canManage && <div className="vi-feedback" role="status" data-testid="status-read-only-payment-settings"><LockKeyhole size={15} /><span>Consultation seule : votre rôle ne permet pas de modifier ces paramètres.</span></div>}
    {saveMessage && <div className="vi-feedback" role="status" data-testid="status-payment-save-success"><Check size={15} /><span>{saveMessage}</span></div>}
    {formError && <div className="vi-feedback is-error" role="alert" data-testid="error-payment-validation"><AlertCircle size={15} /><span>{formError}</span><button type="button" onClick={() => setFormError('')} aria-label="Fermer le message" data-testid="button-dismiss-payment-error"><X size={14} /></button></div>}

    <section className="surface vi-control" aria-labelledby="fees-heading" data-testid="section-payment-fees">
      <div className="vi-control-summary">
        <div><div className="vi-control-kicker"><CircleDollarSign size={14} /> Frais de la marketplace</div><h2 id="fees-heading">Règles de commission</h2><p>Valeurs exprimées en pourcentage. Vérifiez chaque changement avant de l’enregistrer.</p></div>
        <div className="vi-current"><span>Collection vendeur</span><strong data-testid="text-seller-collection-fee">{draft.sellerCollectionFeePercent}%</strong><small>Distincte des frais de retrait</small></div>
      </div>
      <div className="vi-switches" style={{ alignContent: 'center', padding: '12px 22px' }}>
        <NumberField id="protection-fee-percent" label="Frais de protection" value={draft.protectionFeePercent} disabled={!canManage} onChange={(value) => value !== null && patchConfig({ protectionFeePercent: value })} hint="Part appliquée au titre de la protection des commandes." />
        <div className="form-grid" style={{ gap: '0 16px' }}>
          <NumberField id="seller-withdrawal-fee-percent" label="Frais de retrait vendeur" value={draft.sellerWithdrawalFeePercent} disabled={!canManage} onChange={(value) => value !== null && patchConfig({ sellerWithdrawalFeePercent: value })} hint="Frais associés au retrait des fonds." />
          <NumberField id="seller-collection-fee-percent" label="Frais de collecte vendeur" value={draft.sellerCollectionFeePercent} disabled={!canManage} onChange={(value) => value !== null && patchConfig({ sellerCollectionFeePercent: value })} hint="Actuellement à 0 % signifie aucun frais de collecte configuré." />
        </div>
      </div>
    </section>

    <section className="surface vi-history" style={{ padding: 20 }} aria-labelledby="countries-heading" data-testid="section-payment-countries">
      <div className="vi-section-head">
       <div><span className="eyebrow">Couverture géographique</span><h2 id="countries-heading"><Globe2 size={17} /> Pays et opérateurs</h2><p>Les éléments en configuration ou inactifs ne sont pas présentés comme disponibles. Les transactions sont actuellement enregistrées en XOF ; les autres devises restent en préparation.</p></div>
        {canManage && <button className="btn btn-primary" type="button" onClick={addCountry} data-testid="button-add-payment-country"><Plus size={14} /> Ajouter un pays</button>}
      </div>
      <div className="payment-status-legend" data-testid="text-payment-status-legend">
        <span><i className="payment-status-dot usable" />Actif : configuration déclarée active</span>
        <span><i className="payment-status-dot pending" />Configuration / maintenance : non utilisable</span>
        <span><i className="payment-status-dot off" />Inactif : désactivé</span>
      </div>
      {countries.length === 0 ? <div className="empty-state" data-testid="empty-payment-countries"><div className="empty-mark"><Globe2 size={18} /></div><h3>Aucun pays configuré</h3><p>Ajoutez un pays pour commencer. Il peut être enregistré sans opérateur.</p></div> : <div className="payment-country-list">
        {countries.map((country, index) => {
          const key = `country-${index}`;
          const expanded = expandedCountry === key;
          return <article className={`payment-country ${country.status !== 'active' ? 'is-not-active' : ''}`} key={key} data-testid={`card-payment-country-${key}`}>
            <div className="payment-country-top">
              <button className="payment-country-toggle" type="button" onClick={() => setExpandedCountry(expanded ? null : key)} aria-expanded={expanded} data-testid={`button-toggle-payment-country-${key}`}>
                <span className="payment-country-mark"><Globe2 size={16} /></span>
                <span className="payment-country-name"><strong>{country.name || 'Nouveau pays'}</strong><small className="mono">{country.code || 'CODE'} · {country.currency || 'DEVISE'} · {country.operators.length} opérateur{country.operators.length === 1 ? '' : 's'}</small></span>
                <StatusPill status={country.status} />
                {expanded ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
              </button>
              {canManage && <button className="btn btn-small btn-danger payment-delete" type="button" aria-label={`Supprimer ${country.name || 'ce pays'}`} onClick={() => setRemoval({ kind: 'country', countryCode: country.code || key, countryIndex: index })} data-testid={`button-delete-payment-country-${key}`}><Trash2 size={13} /><span>Supprimer</span></button>}
            </div>
            {expanded && <div className="payment-country-body">
              <div className="form-grid payment-country-fields">
                <label className="form-label" htmlFor={`country-name-${key}`}>Nom du pays<input id={`country-name-${key}`} className={fieldClass} value={country.name} disabled={!canManage} maxLength={80} onChange={(event) => setCountryField(index, { name: event.target.value })} data-testid={`input-country-name-${key}`} /></label>
                <label className="form-label" htmlFor={`country-code-${key}`}>Code ISO à 2 lettres<input id={`country-code-${key}`} className={fieldClass} value={country.code} disabled={!canManage} maxLength={2} autoCapitalize="characters" onChange={(event) => setCountryField(index, { code: event.target.value.toUpperCase() })} data-testid={`input-country-code-${key}`} /></label>
                <label className="form-label" htmlFor={`country-currency-${key}`}>Devise ISO à 3 lettres<input id={`country-currency-${key}`} className={fieldClass} value={country.currency} disabled={!canManage} maxLength={3} autoCapitalize="characters" onChange={(event) => setCountryField(index, { currency: event.target.value.toUpperCase() })} data-testid={`input-country-currency-${key}`} /></label>
                <label className="form-label" htmlFor={`country-status-${key}`}>État de configuration<select id={`country-status-${key}`} className={selectClass} value={country.status} disabled={!canManage} onChange={(event) => setCountryField(index, { status: event.target.value as PaymentStatus })} data-testid={`select-country-status-${key}`}>{statuses.map((status) => <option key={status} value={status}>{statusLabels[status]}</option>)}</select></label>
              </div>
              <div className="payment-cod">
                <ToggleRow label="Paiement à la livraison (COD)" detail="Autoriser ce mode dans la configuration du pays." checked={country.cashOnDeliveryEnabled} disabled={!canManage} onChange={(checked) => setCountryField(index, { cashOnDeliveryEnabled: checked })} testId={`toggle-country-cod-${key}`} />
              </div>
              <div className="payment-operators-heading">
                <div><h3><CreditCard size={15} /> Opérateurs déclarés</h3><p>Aucune connexion opérateur n’est créée par ces réglages.</p></div>
                {canManage && <button className="btn btn-small" type="button" onClick={() => addOperator(index)} data-testid={`button-add-payment-operator-${key}`}><Plus size={13} /> Ajouter un opérateur</button>}
              </div>
              {country.operators.length === 0 ? <div className="payment-operator-empty" data-testid={`empty-payment-operators-${key}`}><Settings2 size={14} /><span>Aucun opérateur. Ce pays peut être enregistré tel quel.</span></div> : <div className="payment-operator-list">
                {country.operators.map((operator, operatorIndex) => <OperatorEditor
                  key={`operator-${operatorIndex}`}
                  operator={operator}
                  countryCode={country.code || key}
                  canManage={canManage}
                  onChange={(patch) => patchOperator(index, operatorIndex, patch)}
                  onRemove={() => setRemoval({ kind: 'operator', countryCode: country.code || key, countryIndex: index, operatorIndex })}
                />)}
              </div>}
            </div>}
          </article>;
        })}
      </div>}
      {canManage && <div className="payment-save-bar">
        <div className="payment-save-context" data-testid="text-payment-save-state">{isDirty ? <><span className="payment-unsaved-dot" />Modifications non enregistrées</> : <><Check size={13} />Configuration à jour</>}</div>
        <button className="btn btn-primary" type="button" onClick={save} disabled={!canSave} data-testid="button-save-payment-settings"><Save size={14} />{update.isPending ? 'Enregistrement…' : 'Enregistrer la configuration'}</button>
      </div>}
    </section>

    <div className="payment-audit-note" data-testid="notice-payment-history-preserved"><ShieldCheck size={15} /><span>Supprimer un pays ou un opérateur modifie uniquement la configuration courante. Les commandes et retraits historiques sont conservés.</span></div>
    {validationErrors.length > 0 && canManage && <div className="payment-validation-summary" role="status" data-testid="text-payment-validation-summary"><AlertTriangle size={14} /><span>{validationErrors.length} point{validationErrors.length > 1 ? 's' : ''} à corriger avant l’enregistrement. {validationErrors[0]}</span></div>}

    {removal && <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setRemoval(null); }}>
      <div className="modal" role="alertdialog" aria-modal="true" aria-labelledby="payment-delete-title" data-testid="dialog-confirm-payment-delete">
        <div className="payment-confirm-mark"><AlertTriangle size={19} /></div>
        <h2 id="payment-delete-title">{removal.kind === 'country' ? 'Supprimer ce pays ?' : 'Supprimer cet opérateur ?'}</h2>
        <p>Cette action retire l’entrée de la configuration qui sera enregistrée. Les commandes et retraits historiques restent inchangés. Vous pourrez annuler avant d’enregistrer.</p>
        <div className="modal-actions"><button className="btn" type="button" onClick={() => setRemoval(null)} data-testid="button-cancel-payment-delete">Annuler</button><button className="btn btn-danger" type="button" onClick={removeConfirmed} data-testid="button-confirm-payment-delete"><Trash2 size={13} /> Supprimer de la configuration</button></div>
      </div>
    </div>}

    <style>{`
      .payment-status-legend{display:flex;flex-wrap:wrap;gap:8px 18px;padding:0 0 14px;color:hsl(var(--muted-foreground));font-size:9px}
      .payment-status-legend span{display:inline-flex;align-items:center;gap:7px}
      .payment-status-dot{width:7px;height:7px;border-radius:50%;background:#9aa79f}
      .payment-status-dot.usable{background:#168447}.payment-status-dot.pending{background:#c58b20}.payment-status-dot.off{background:#7c8981}
      .payment-country-list{display:grid;gap:9px}
      .payment-country{border:1px solid hsl(var(--border));border-radius:10px;background:hsl(var(--card));overflow:hidden}
      .payment-country.is-not-active{background:hsl(var(--muted)/.22)}
      .payment-country-top{display:flex;align-items:center;gap:8px;padding:6px 12px}
      .payment-country-toggle{flex:1;min-width:0;display:flex;align-items:center;gap:11px;text-align:left;color:hsl(var(--foreground));background:none;border:0;padding:7px 0}
      .payment-country-mark{width:31px;height:31px;display:grid;place-items:center;border-radius:8px;background:hsl(var(--primary)/.08);color:hsl(var(--primary));flex:none}
      .payment-country-name{display:grid;gap:4px;min-width:0;flex:1}
      .payment-country-name strong{font-size:12px}.payment-country-name small{font-size:9px;color:hsl(var(--muted-foreground))}
      .payment-delete{flex:none}.payment-country-body{padding:15px 17px 17px;border-top:1px solid hsl(var(--border))}
      .payment-country-fields{gap:0 15px}.payment-country-fields .field,.payment-country-fields .select{width:100%;margin-top:7px}
      .payment-cod{border:1px solid hsl(var(--border));border-radius:9px;padding:0 12px;margin:4px 0 19px;background:hsl(var(--muted)/.22)}
      .payment-cod .vi-switch-row{border:0}
      .payment-operators-heading{display:flex;justify-content:space-between;align-items:center;gap:12px;margin-bottom:11px}
      .payment-operators-heading h3{display:flex;align-items:center;gap:7px;margin:0;font:700 12px 'Manrope',sans-serif}
      .payment-operators-heading p{margin:4px 0 0;color:hsl(var(--muted-foreground));font-size:9px}
      .payment-operator-empty{display:flex;align-items:center;gap:8px;padding:13px;border:1px dashed hsl(var(--border));border-radius:8px;color:hsl(var(--muted-foreground));font-size:10px}
      .payment-operator-list{display:grid;gap:10px}
      .payment-operator{border:1px solid hsl(var(--border));border-radius:9px;background:hsl(var(--background)/.58);padding:14px}
      .payment-operator-head{display:flex;align-items:center;gap:9px;margin-bottom:5px}
      .payment-operator-title{display:grid;gap:3px;flex:1;min-width:0}.payment-operator-title strong{font-size:11px}
      .payment-operator-title small{font:9px var(--app-font-mono);color:hsl(var(--muted-foreground))}
      .payment-flow-grid{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin:13px 0}
      .payment-flow{border:1px solid hsl(var(--border));border-radius:8px;background:hsl(var(--card));padding:0 11px}
      .payment-flow .vi-switch-row{padding:10px 0}.payment-flow .vi-switch-row small{max-width:210px}
      .payment-limits{display:grid;grid-template-columns:1fr 1fr;gap:0 12px;padding-top:5px}
      .payment-limits .form-label{margin-top:9px}
      .payment-operator-detail{grid-column:1/-1}
      .payment-save-bar{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;margin-top:17px;padding-top:15px;border-top:1px solid hsl(var(--border))}
      .payment-save-context{display:flex;align-items:center;gap:7px;color:hsl(var(--muted-foreground));font-size:10px}
      .payment-unsaved-dot{width:7px;height:7px;background:#bd8120;border-radius:50%}
      .payment-audit-note{display:flex;gap:9px;align-items:flex-start;padding:12px 15px;border:1px solid hsl(var(--border));border-radius:9px;background:hsl(var(--muted)/.28);color:hsl(var(--muted-foreground));font-size:10px;line-height:1.55}
      .payment-audit-note svg{flex:none;color:hsl(var(--primary))}
      .payment-validation-summary{display:flex;gap:8px;align-items:flex-start;color:#946000;background:#fff7e9;border:1px solid #d99a4b55;border-radius:8px;padding:10px 12px;font-size:10px}
      .payment-validation-summary svg{flex:none}
      .payment-confirm-mark{width:38px;height:38px;border-radius:10px;display:grid;place-items:center;color:#946000;background:#fff3d4;margin-bottom:13px}
      @media(max-width:700px){.payment-flow-grid{grid-template-columns:1fr}.payment-operator-head{flex-wrap:wrap}.payment-operator-head>.status-pill{margin-left:auto}.payment-country-top{align-items:flex-start}.payment-delete span{display:none}.payment-country-top .payment-delete{padding:7px}.payment-country-fields{grid-template-columns:1fr}.payment-country-fields .span-2{grid-column:auto}}
      @media(max-width:480px){.payment-save-bar{align-items:stretch}.payment-save-bar .btn{width:100%}.payment-operators-heading{align-items:flex-start;flex-direction:column}.payment-limits{grid-template-columns:1fr}.payment-country-top{gap:4px}.payment-country-toggle{gap:7px}.payment-country-name{max-width:calc(100vw - 160px)}}
    `}</style>
  </main>;
}

function OperatorEditor({
  operator, countryCode, canManage, onChange, onRemove,
}: {
  operator: AdminPaymentOperator; countryCode: string; canManage: boolean;
  onChange: (patch: Partial<AdminPaymentOperator>) => void; onRemove: () => void;
}) {
  const key = operator.id || `new-${countryCode}`;
  return <section className={`payment-operator ${operator.status !== 'active' ? 'is-not-active' : ''}`} data-testid={`card-payment-operator-${countryCode}-${key}`}>
    <div className="payment-operator-head">
      <div className="payment-operator-title"><strong>{operator.name || 'Nouvel opérateur'}</strong><small>{operator.id || 'identifiant-à-définir'}</small></div>
      <StatusPill status={operator.status} />
      {canManage && <button type="button" className="btn btn-small btn-danger" onClick={onRemove} aria-label={`Supprimer ${operator.name || 'cet opérateur'}`} data-testid={`button-delete-payment-operator-${countryCode}-${key}`}><Trash2 size={12} /></button>}
    </div>
    <div className="form-grid payment-limits">
      <label className="form-label" htmlFor={`operator-name-${countryCode}-${key}`}>Nom<input id={`operator-name-${countryCode}-${key}`} className={fieldClass} value={operator.name} disabled={!canManage} maxLength={100} onChange={(event) => onChange({ name: event.target.value })} data-testid={`input-operator-name-${countryCode}-${key}`} /></label>
      <label className="form-label" htmlFor={`operator-id-${countryCode}-${key}`}>Identifiant stable (slug)<input id={`operator-id-${countryCode}-${key}`} className={fieldClass} value={operator.id} disabled={!canManage} maxLength={60} onChange={(event) => onChange({ id: event.target.value.toLowerCase().replace(/[^a-z0-9_-]/g, '-') })} data-testid={`input-operator-id-${countryCode}-${key}`} /></label>
      <label className="form-label payment-operator-detail" htmlFor={`operator-detail-${countryCode}-${key}`}>Détail descriptif<input id={`operator-detail-${countryCode}-${key}`} className={fieldClass} value={operator.detail} disabled={!canManage} maxLength={120} onChange={(event) => onChange({ detail: event.target.value })} data-testid={`input-operator-detail-${countryCode}-${key}`} /></label>
      <label className="form-label" htmlFor={`operator-status-${countryCode}-${key}`}>État de configuration<select id={`operator-status-${countryCode}-${key}`} className={selectClass} value={operator.status} disabled={!canManage} onChange={(event) => onChange({ status: event.target.value as PaymentStatus })} data-testid={`select-operator-status-${countryCode}-${key}`}>{statuses.map((status) => <option key={status} value={status}>{statusLabels[status]}</option>)}</select></label>
    </div>
    <div className="payment-flow-grid">
      <div className="payment-flow"><ToggleRow label="Paiements entrants" detail="Disponibilité de paiement déclarée pour cet opérateur." checked={operator.acceptsPayment} disabled={!canManage} onChange={(checked) => onChange({ acceptsPayment: checked })} testId={`toggle-operator-payment-${countryCode}-${key}`} />
        <div className="payment-limits">
          <NumberField id={`operator-payment-min-${countryCode}-${key}`} label="Minimum paiement" value={operator.minPaymentXof} suffix="XOF" disabled={!canManage} onChange={(value) => onChange({ minPaymentXof: value })} hint="Le client sera averti si le total est inférieur." />
          <NumberField id={`operator-payment-max-${countryCode}-${key}`} label="Maximum paiement" value={operator.maxPaymentXof} suffix="XOF" disabled={!canManage} onChange={(value) => onChange({ maxPaymentXof: value })} hint="Le total de commande ne peut pas dépasser cette limite." />
        </div>
      </div>
      <div className="payment-flow"><ToggleRow label="Retraits vendeurs" detail="Disponibilité de retrait déclarée pour cet opérateur." checked={operator.acceptsWithdrawal} disabled={!canManage} onChange={(checked) => onChange({ acceptsWithdrawal: checked })} testId={`toggle-operator-withdrawal-${countryCode}-${key}`} />
        <div className="payment-limits">
          <NumberField id={`operator-withdrawal-min-${countryCode}-${key}`} label="Minimum retrait" value={operator.minWithdrawalXof} suffix="XOF" disabled={!canManage} onChange={(value) => onChange({ minWithdrawalXof: value })} hint="Le vendeur sera averti si le montant est inférieur." />
          <NumberField id={`operator-withdrawal-max-${countryCode}-${key}`} label="Maximum retrait" value={operator.maxWithdrawalXof} suffix="XOF" disabled={!canManage} onChange={(value) => onChange({ maxWithdrawalXof: value })} hint="Limite appliquée à chaque demande de retrait." />
        </div>
      </div>
    </div>
  </section>;
}

function validateConfig(config: AdminPaymentConfig | null): string[] {
  if (!config) return [];
  const errors: string[] = [];
  for (const [label, value] of [
    ['Frais de protection', config.protectionFeePercent],
    ['Frais de retrait vendeur', config.sellerWithdrawalFeePercent],
    ['Frais de collecte vendeur', config.sellerCollectionFeePercent],
  ] as const) {
    if (!Number.isFinite(value) || value < 0 || value > 100 || Math.round(value * 100) !== value * 100) errors.push(`${label} : indiquez un pourcentage entre 0 et 100 avec deux décimales au maximum.`);
  }
  if (config.countries.length > 100) errors.push('La configuration ne peut pas contenir plus de 100 pays.');
  const countryCodes = new Set<string>();
  const allOperatorIds = new Set<string>();
  config.countries.forEach((country) => {
    const name = country.name.trim();
    const code = country.code.trim();
    const currency = country.currency.trim();
    if (name.length < 2 || name.length > 80) errors.push(`Le nom du pays ${code || 'sans code'} doit contenir entre 2 et 80 caractères.`);
    if (!/^[A-Z]{2}$/.test(code)) errors.push(`${name || 'Un pays'} doit avoir un code ISO à 2 lettres majuscules.`);
    if (!/^[A-Z]{3}$/.test(currency)) errors.push(`${name || code || 'Un pays'} doit avoir une devise ISO à 3 lettres majuscules.`);
    if (country.status === 'active' && currency !== 'XOF') errors.push(`${name || code} ne peut pas être activé tant que TEKO ne prend pas en charge la devise ${currency}.`);
    if (code && countryCodes.has(code)) errors.push(`Le code pays ${code} est utilisé plusieurs fois.`);
    countryCodes.add(code);
    if (country.operators.length > 30) errors.push(`${name || code} dépasse la limite de 30 opérateurs.`);
    country.operators.forEach((operator) => {
      if (!/^[a-z0-9][a-z0-9_-]+$/.test(operator.id) || operator.id.length < 2 || operator.id.length > 60) errors.push(`${name || code} : chaque opérateur doit avoir un identifiant slug d’au moins 2 caractères.`);
      if (operator.id === 'cash') errors.push(`${name || code} : l’identifiant « cash » est réservé au paiement à la livraison.`);
      if (allOperatorIds.has(operator.id)) errors.push(`L’identifiant opérateur « ${operator.id} » est déjà utilisé.`);
      allOperatorIds.add(operator.id);
      if (operator.name.trim().length < 2 || operator.name.length > 100) errors.push(`${name || code} : le nom de l’opérateur doit contenir entre 2 et 100 caractères.`);
      if (operator.detail.length > 120) errors.push(`${name || code} : le détail d’un opérateur ne peut pas dépasser 120 caractères.`);
      for (const [label, value] of [
        ['minimum paiement', operator.minPaymentXof], ['maximum paiement', operator.maxPaymentXof],
        ['minimum retrait', operator.minWithdrawalXof], ['maximum retrait', operator.maxWithdrawalXof],
      ] as const) if (value !== null && (!Number.isFinite(value) || value < 0)) errors.push(`${name || code} : le ${label} doit être un montant positif ou vide.`);
      if (operator.minPaymentXof !== null && operator.maxPaymentXof !== null && operator.minPaymentXof > operator.maxPaymentXof) errors.push(`${name || code} : le minimum de paiement dépasse le maximum.`);
      if (operator.minWithdrawalXof !== null && operator.maxWithdrawalXof !== null && operator.minWithdrawalXof > operator.maxWithdrawalXof) errors.push(`${name || code} : le minimum de retrait dépasse le maximum.`);
    });
  });
  return errors;
}
