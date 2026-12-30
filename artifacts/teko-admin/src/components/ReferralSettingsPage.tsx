import { useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, Check, Gift, RefreshCw, Save, ShieldCheck, Sparkles } from 'lucide-react';
import {
  getGetAdminLoyaltyWheelConfigQueryKey,
  getGetAdminReferralConfigQueryKey,
  useGetAdminLoyaltyWheelConfig,
  useGetAdminReferralConfig,
  useUpdateAdminLoyaltyWheelConfig,
  useUpdateAdminReferralConfig,
} from '@workspace/api-client-react';
import type { LoyaltyWheelSegment, ReferralProgramConfigInput } from '@workspace/api-client-react';

type ReferralDraft = Record<keyof ReferralProgramConfigInput, string>;

function errorMessage(error: unknown) {
  const value = error as { message?: string; data?: { message?: string; error?: string } };
  return value?.data?.message || value?.data?.error || value?.message || 'Les paramètres du parrainage n’ont pas pu être enregistrés.';
}

const formatNumber = (value: number) => new Intl.NumberFormat('fr-FR').format(value);

export default function ReferralSettingsPage({ canManage }: { canManage: boolean }) {
  const queryClient = useQueryClient();
  const query = useGetAdminReferralConfig({
    query: { refetchInterval: 30_000, refetchOnWindowFocus: true },
  });
  const mutation = useUpdateAdminReferralConfig();
  const [draft, setDraft] = useState<ReferralDraft | null>(null);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const dirty = useRef(false);

  useEffect(() => {
    if (!query.data || dirty.current) return;
    setDraft({
      rewardCoins: String(query.data.config.rewardCoins),
      conversionCoins: String(query.data.config.conversionCoins),
      conversionXof: String(query.data.config.conversionXof),
    });
  }, [query.data]);

  const setField = (field: keyof ReferralProgramConfigInput, value: string) => {
    dirty.current = true;
    setNotice('');
    setError('');
    setDraft((current) => current ? { ...current, [field]: value } : current);
  };

  const parsed = draft && {
    rewardCoins: Number(draft.rewardCoins),
    conversionCoins: Number(draft.conversionCoins),
    conversionXof: Number(draft.conversionXof),
  };
  const invalid = !parsed || Object.values(parsed).some((value) => !Number.isSafeInteger(value) || value < 1)
    || parsed.rewardCoins > 1_000_000
    || parsed.conversionCoins > 1_000_000
    || parsed.conversionXof > 1_000_000_000;

  const save = () => {
    if (!parsed || !canManage || invalid || mutation.isPending) return;
    setError('');
    setNotice('');
    mutation.mutate(
      { data: { config: parsed } },
      {
        onSuccess: (saved) => {
          dirty.current = false;
          setDraft({
            rewardCoins: String(saved.config.rewardCoins),
            conversionCoins: String(saved.config.conversionCoins),
            conversionXof: String(saved.config.conversionXof),
          });
          setNotice('Les montants sont enregistrés et seront appliqués aux prochaines opérations.');
          queryClient.setQueryData(getGetAdminReferralConfigQueryKey(), saved);
          void queryClient.invalidateQueries({ queryKey: getGetAdminReferralConfigQueryKey() });
        },
        onError: (saveError) => setError(errorMessage(saveError)),
      },
    );
  };

  if (query.isLoading && !query.data) {
    return <div className="surface section-card" role="status">Chargement des paramètres de parrainage…</div>;
  }
  if (query.isError && !query.data) {
    return <div className="surface section-card support-settings-state" role="alert">
      <AlertTriangle size={18} />
      <span>Les paramètres ne sont pas accessibles. Vérifiez la connexion à l’API TEKO.</span>
      <button className="btn btn-small" onClick={() => void query.refetch()}><RefreshCw size={12} /> Réessayer</button>
    </div>;
  }
  if (!draft || !parsed) return null;

  return (
    <div className="support-settings-page" data-testid="referral-settings-page">
      <section className="surface support-settings-summary">
        <div className="support-settings-summary-icon"><Gift size={19} /></div>
        <div>
          <strong>Récompenses et conversion des Teko coins</strong>
          <p>Ces paramètres sont lus par l’API et l’application. Leur modification ne nécessite pas de nouvelle version mobile.</p>
        </div>
        <span className="status-pill status-good">Synchronisé par l’API</span>
      </section>

      <section className="surface section-card">
        <div className="section-title">
          <div><h2>Montants du programme</h2><p>Les changements s’appliquent uniquement aux nouvelles récompenses et conversions. L’historique déjà enregistré reste inchangé.</p></div>
          {query.data?.config.configurationVersion && <span className="status-pill status-neutral">Version {query.data.config.configurationVersion}</span>}
        </div>

        <div className="form-grid support-contact-fields">
          <label className="form-label" htmlFor="referral-reward-coins">Prime versée au parrain
            <span className="support-input-wrap"><Gift size={14} /><input id="referral-reward-coins" className="field" type="number" min={1} max={1_000_000} step={1} value={draft.rewardCoins} disabled={!canManage || mutation.isPending} onChange={(event) => setField('rewardCoins', event.target.value)} data-testid="input-referral-reward-coins" /></span>
            <small>Nombre de Teko coins crédités après la première commande éligible de la personne invitée.</small>
          </label>
          <label className="form-label" htmlFor="referral-conversion-coins">Minimum de coins par conversion
            <span className="support-input-wrap"><Gift size={14} /><input id="referral-conversion-coins" className="field" type="number" min={1} max={1_000_000} step={1} value={draft.conversionCoins} disabled={!canManage || mutation.isPending} onChange={(event) => setField('conversionCoins', event.target.value)} data-testid="input-referral-conversion-coins" /></span>
            <small>Nombre minimum de Teko coins que la personne peut convertir en une opération.</small>
          </label>
          <label className="form-label" htmlFor="referral-conversion-xof">Montant de référence en FCFA
            <span className="support-input-wrap"><span aria-hidden="true">F</span><input id="referral-conversion-xof" className="field" type="number" min={1} max={1_000_000_000} step={1} value={draft.conversionXof} disabled={!canManage || mutation.isPending} onChange={(event) => setField('conversionXof', event.target.value)} data-testid="input-referral-conversion-xof" /></span>
            <small>Montant versé pour le minimum configuré; les montants choisis sont calculés au prorata et arrondis au FCFA inférieur.</small>
          </label>
        </div>

        <div className="setup-checks" aria-live="polite">
          <span className="setup-check setup-check-ready"><span>✓</span>Prime actuelle : {formatNumber(parsed.rewardCoins)} coins</span>
          <span className="setup-check setup-check-ready"><span>✓</span>Taux de référence : {formatNumber(parsed.conversionCoins)} coins = {formatNumber(parsed.conversionXof)} FCFA</span>
        </div>
        {invalid && <div className="support-settings-error" role="alert">Saisissez des nombres entiers positifs dans les limites indiquées.</div>}
        {notice && <div className="support-settings-success" role="status"><Check size={15} />{notice}</div>}
        {error && <div className="support-settings-error" role="alert">{error}</div>}
        {!canManage && <div className="support-settings-warning" role="note"><ShieldCheck size={15} />Votre rôle ne permet pas de modifier ces montants.</div>}
        <footer className="support-settings-footer">
          <div className="support-settings-audit"><ShieldCheck size={14} /><span>Chaque modification est inscrite au journal d’audit.</span>
            {query.data?.updatedAt && <small>Dernière modification : {new Intl.DateTimeFormat('fr-FR', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(query.data.updatedAt))}{query.data.updatedByName ? ` · ${query.data.updatedByName}` : ''}</small>}
          </div>
          <button type="button" className="btn btn-primary" onClick={save} disabled={!canManage || !dirty.current || invalid || mutation.isPending} data-testid="button-save-referral-config">
            <Save size={14} />{mutation.isPending ? 'Enregistrement…' : 'Enregistrer les montants'}
          </button>
        </footer>
      </section>

      <LoyaltyWheelSettingsSection canManage={canManage} />
    </div>
  );
}

function LoyaltyWheelSettingsSection({ canManage }: { canManage: boolean }) {
  const queryClient = useQueryClient();
  const query = useGetAdminLoyaltyWheelConfig({
    query: { refetchInterval: 30_000, refetchOnWindowFocus: true },
  });
  const mutation = useUpdateAdminLoyaltyWheelConfig();
  const [enabled, setEnabled] = useState(true);
  const [segments, setSegments] = useState<LoyaltyWheelSegment[]>([]);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const dirty = useRef(false);

  useEffect(() => {
    if (!query.data || dirty.current) return;
    setEnabled(query.data.config.enabled);
    setSegments(query.data.config.segments);
  }, [query.data]);

  const updateSegment = (index: number, patch: Partial<LoyaltyWheelSegment>) => {
    dirty.current = true;
    setNotice('');
    setError('');
    setSegments((current) => current.map((seg, i) => (i === index ? { ...seg, ...patch } : seg)));
  };

  const totalWeight = segments.reduce((sum, seg) => sum + (Number(seg.weight) || 0), 0);
  const invalid = segments.length < 2 || segments.some((seg) => (
    !Number.isSafeInteger(seg.coins) || seg.coins < 1 || seg.coins > 1_000_000
    || !Number.isSafeInteger(seg.weight) || seg.weight < 1 || seg.weight > 10_000
    || !seg.label.trim()
  ));

  const save = () => {
    if (!canManage || invalid || mutation.isPending) return;
    setError('');
    setNotice('');
    mutation.mutate(
      { data: { config: { enabled, segments } } },
      {
        onSuccess: (saved) => {
          dirty.current = false;
          setEnabled(saved.config.enabled);
          setSegments(saved.config.segments);
          setNotice('La configuration de la roue de fidélité a été enregistrée.');
          queryClient.setQueryData(getGetAdminLoyaltyWheelConfigQueryKey(), saved);
          void queryClient.invalidateQueries({ queryKey: getGetAdminLoyaltyWheelConfigQueryKey() });
        },
        onError: (saveError) => setError(errorMessage(saveError)),
      },
    );
  };

  if (query.isLoading && !query.data) {
    return <section className="surface section-card" role="status">Chargement de la roue de fidélité…</section>;
  }
  if (query.isError && !query.data) {
    return <section className="surface section-card support-settings-state" role="alert">
      <AlertTriangle size={18} />
      <span>La configuration de la roue de fidélité est indisponible.</span>
      <button className="btn btn-small" onClick={() => void query.refetch()}><RefreshCw size={12} /> Réessayer</button>
    </section>;
  }

  return (
    <section className="surface section-card" data-testid="loyalty-wheel-settings-section">
      <div className="section-title">
        <div>
          <h2><Sparkles size={16} style={{ verticalAlign: 'middle', marginRight: 6 }} />Roue de fidélité TEKO</h2>
          <p>Un tour est débloqué après chaque commande payée et confirmée reçue. Les gains créditent directement le portefeuille Teko coins.</p>
        </div>
        {query.data?.config.configurationVersion && <span className="status-pill status-neutral">Version {query.data.config.configurationVersion}</span>}
      </div>

      <label style={{ display: 'flex', alignItems: 'center', gap: 10, fontWeight: 700, marginBottom: 14 }}>
        <input
          type="checkbox"
          checked={enabled}
          disabled={!canManage || mutation.isPending}
          onChange={(event) => {
            dirty.current = true;
            setNotice('');
            setError('');
            setEnabled(event.target.checked);
          }}
        />
        Activer la roue de fidélité côté client
      </label>

      <div style={{ display: 'grid', gap: 10 }}>
        {segments.map((segment, index) => {
          const probability = totalWeight > 0 ? Math.round((segment.weight / totalWeight) * 1000) / 10 : 0;
          return (
            <div key={segment.id} style={{ display: 'grid', gridTemplateColumns: '18px 1fr 1fr 1fr 72px', gap: 10, alignItems: 'center' }}>
              <span style={{ width: 16, height: 16, borderRadius: 4, background: segment.color, border: '1px solid #d0d7d3', display: 'inline-block' }} />
              <input
                className="field"
                value={segment.label}
                disabled={!canManage || mutation.isPending}
                onChange={(event) => updateSegment(index, { label: event.target.value })}
                aria-label={`Libellé segment ${index + 1}`}
              />
              <input
                className="field"
                type="number"
                min={1}
                max={1_000_000}
                step={1}
                value={segment.coins}
                disabled={!canManage || mutation.isPending}
                onChange={(event) => {
                  const coins = Number(event.target.value);
                  updateSegment(index, { coins, label: Number.isSafeInteger(coins) && coins > 0 ? `+${coins}` : segment.label });
                }}
                aria-label={`Teko coins segment ${index + 1}`}
              />
              <input
                className="field"
                type="number"
                min={1}
                max={10_000}
                step={1}
                value={segment.weight}
                disabled={!canManage || mutation.isPending}
                onChange={(event) => updateSegment(index, { weight: Number(event.target.value) })}
                aria-label={`Poids segment ${index + 1}`}
              />
              <small style={{ textAlign: 'right', fontWeight: 700 }}>{probability} %</small>
            </div>
          );
        })}
      </div>

      {invalid && <div className="support-settings-error" role="alert">Chaque segment doit avoir un libellé, des Teko coins positifs et un poids valide.</div>}
      {notice && <div className="support-settings-success" role="status"><Check size={15} />{notice}</div>}
      {error && <div className="support-settings-error" role="alert">{error}</div>}
      <footer className="support-settings-footer">
        <div className="support-settings-audit"><ShieldCheck size={14} /><span>Poids total : {formatNumber(totalWeight)} · Tirage strictement exécuté côté serveur.</span></div>
        <button type="button" className="btn btn-primary" onClick={save} disabled={!canManage || !dirty.current || invalid || mutation.isPending} data-testid="button-save-loyalty-wheel">
          <Save size={14} />{mutation.isPending ? 'Enregistrement…' : 'Enregistrer la roue'}
        </button>
      </footer>
    </section>
  );
}
