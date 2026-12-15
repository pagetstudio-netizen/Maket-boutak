import { useEffect, useState, type FormEvent } from 'react';
import { QueryClient, QueryClientProvider, useQueryClient } from '@tanstack/react-query';
import { Link, Route, Switch, useLocation, Router as WouterRouter } from 'wouter';
import {
  Activity, AlertCircle, ArrowRight, BadgeCheck, BarChart3, Bell, Check,
  CreditCard, Download, FileSearch, Fingerprint, LayoutDashboard, LockKeyhole, LogOut,
  Menu, PanelTop, RefreshCw, Search, Shield, ShieldAlert, ShieldCheck, Ban,
  Store, ShoppingBag, Users, Wallet, X,
} from 'lucide-react';
import {
  useAdminLogin, useGetAdminSession, useAdminLogout, useGetAdminDashboard,
  useListAdminUsers, useSetAdminUserStatus, useListAdminShops, useSetAdminShopStatus,
  useListAdminProducts, useSetAdminProductStatus, useListAdminOrders, useSetAdminOrderPayment,
  useGetAdminFinance, useListAdminWithdrawals, useSetAdminWithdrawalStatus,
  useListAdminReports, useSetAdminReportStatus, useListAdminKyc, useReviewAdminKyc,
  useGetAdminKycFile, useListAdminCertifications, useConfirmAdminCertificationPayment,
  useListAdminAuditEvents, useListAdminNotifications, useMarkAdminNotificationRead,
  useListAdminAccounts, useCreateAdminAccount, useUpdateAdminAccountRole, useListAdminRefunds,
  useListAdminSecurityEvents, useListAdminIpBlocks, useCreateAdminIpBlock, useUnblockAdminIp,
  useListAdminFinanceTransactions, useListAdminWithdrawalAccounts, useSaveAdminWithdrawalAccount,
  useAdjustAdminSellerBalance,
  useGetAdminPanelAccess,
  getGetAdminSessionQueryKey, getGetAdminDashboardQueryKey,
  getGetAdminPanelAccessQueryKey,
  getListAdminUsersQueryKey, getListAdminShopsQueryKey, getListAdminProductsQueryKey,
  getListAdminOrdersQueryKey, getGetAdminFinanceQueryKey, getListAdminWithdrawalsQueryKey,
  getListAdminReportsQueryKey, getListAdminKycQueryKey, getListAdminCertificationsQueryKey,
  getListAdminAuditEventsQueryKey, getGetAdminKycFileQueryKey,
  getListAdminNotificationsQueryKey,
  getListAdminAccountsQueryKey, getListAdminRefundsQueryKey,
  getListAdminSecurityEventsQueryKey, getListAdminIpBlocksQueryKey,
  getListAdminFinanceTransactionsQueryKey, getListAdminWithdrawalAccountsQueryKey,
  setAuthTokenGetter,
} from '@workspace/api-client-react';
import type {
  AdminAccount, AdminAuditEvent, AdminCertification, AdminFinanceTransaction, AdminIpBlock,
  AdminKycSubmission, AdminNotification, AdminReport, AdminSecurityEvent, AdminWithdrawal,
  AdminWithdrawalAccount,
} from '@workspace/api-client-react';
import logo from '@/assets/teko-logo.png';

const ADMIN_TOKEN_KEY = 'teko-admin-session-token';
setAuthTokenGetter(() => window.sessionStorage.getItem(ADMIN_TOKEN_KEY));

const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: 1, refetchOnWindowFocus: true, staleTime: 15_000 } },
});

type IconType = typeof LayoutDashboard;
type NavItem = { title: string; href: string; icon: IconType; group: string };
const navItems: NavItem[] = [
  { title: 'Vue d’ensemble', href: '/', icon: LayoutDashboard, group: 'Pilotage' },
  { title: 'Notifications', href: '/notifications', icon: Bell, group: 'Pilotage' },
  { title: 'Comptes', href: '/users', icon: Users, group: 'Marketplace' },
  { title: 'Boutiques', href: '/shops', icon: Store, group: 'Marketplace' },
  { title: 'Produits', href: '/products', icon: ShoppingBag, group: 'Marketplace' },
  { title: 'Commandes', href: '/orders', icon: PanelTop, group: 'Marketplace' },
  { title: 'Finance', href: '/finance', icon: BarChart3, group: 'Trésorerie' },
  { title: 'Remboursements', href: '/refunds', icon: CreditCard, group: 'Trésorerie' },
  { title: 'Retraits', href: '/withdrawals', icon: Wallet, group: 'Trésorerie' },
  { title: 'Sécurité', href: '/security', icon: ShieldAlert, group: 'Sécurité' },
  { title: 'Signalements', href: '/reports', icon: AlertCircle, group: 'Confiance & conformité' },
  { title: 'Vérifications KYC', href: '/kyc', icon: Fingerprint, group: 'Confiance & conformité' },
  { title: 'Certifications', href: '/certifications', icon: BadgeCheck, group: 'Confiance & conformité' },
  { title: 'Journal d’audit', href: '/activity', icon: Activity, group: 'Confiance & conformité' },
  { title: 'Administrateurs', href: '/admins', icon: ShieldCheck, group: 'Confiance & conformité' },
];
const rolePermissions: Record<string, string[]> = {
  super_admin: ['*'],
  operations: ['dashboard.read', 'shops.read', 'shops.manage', 'products.read', 'products.manage', 'orders.read', 'reports.read', 'reports.manage', 'audit.read', 'security.read'],
  finance: ['dashboard.read', 'orders.read', 'finance.read', 'finance.manage', 'withdrawals.read', 'withdrawals.manage', 'certifications.read', 'certifications.manage', 'audit.read'],
  kyc_reviewer: ['dashboard.read', 'kyc.read', 'kyc.manage', 'audit.read'],
  auditor: ['dashboard.read', 'users.read', 'shops.read', 'products.read', 'orders.read', 'finance.read', 'withdrawals.read', 'reports.read', 'kyc.read', 'certifications.read', 'audit.read', 'security.read'],
};
const pageReadPermission: Record<string, string> = {
  '/notifications': 'dashboard.read', '/users': 'users.read', '/shops': 'shops.read',
  '/products': 'products.read', '/orders': 'orders.read', '/finance': 'finance.read',
  '/refunds': 'finance.read', '/withdrawals': 'withdrawals.read', '/reports': 'reports.read', '/kyc': 'kyc.read',
  '/certifications': 'certifications.read', '/activity': 'audit.read', '/admins': 'admins.manage',
  '/security': 'security.read',
};
const pageManagePermission: Record<string, string> = {
  '/users': 'users.manage', '/shops': 'shops.manage', '/products': 'products.manage',
  '/orders': 'finance.manage', '/finance': 'finance.manage', '/withdrawals': 'withdrawals.manage',
  '/refunds': 'finance.manage', '/reports': 'reports.manage', '/kyc': 'kyc.manage', '/certifications': 'certifications.manage', '/admins': 'admins.manage',
  '/security': 'security.manage',
};
const hasPermission = (role: string, permission: string) => rolePermissions[role]?.includes('*') || rolePermissions[role]?.includes(permission) || false;
const canReadPage = (role: string, href: string) => href === '/' || hasPermission(role, pageReadPermission[href] || 'dashboard.read');
const canManagePage = (role: string, href: string) => hasPermission(role, pageManagePermission[href] || '');

const pageMeta: Record<string, { title: string; subtitle: string; kicker: string }> = {
  '/notifications': { title: 'Notifications', subtitle: 'Suivre les demandes et événements qui attendent une revue.', kicker: 'Boîte de réception administrateur' },
  '/users': { title: 'Comptes', subtitle: 'Rechercher les membres et suivre l’état de leurs accès.', kicker: 'Annuaire marketplace' },
  '/shops': { title: 'Boutiques', subtitle: 'Modérer la présence des vendeurs sur le marché.', kicker: 'Revue des vendeurs' },
  '/products': { title: 'Produits', subtitle: 'Examiner les fiches publiées et les mises en attente.', kicker: 'Catalogue' },
  '/orders': { title: 'Commandes', subtitle: 'Inspecter les commandes et leurs références de paiement.', kicker: 'Opérations de commande' },
  '/finance': { title: 'Finance', subtitle: 'Lire les flux de paiement, commissions, remboursements et soldes.', kicker: 'Contrôle financier' },
  '/security': { title: 'Sécurité', subtitle: 'Suivre les événements de sécurité et gérer les blocages exacts d’adresses IP.', kicker: 'Surveillance & accès' },
  '/refunds': { title: 'Remboursements', subtitle: 'Traiter les demandes après vérification effective de l’opération.', kicker: 'Revue financière manuelle' },
  '/withdrawals': { title: 'Retraits', subtitle: 'Traiter les demandes de versement avec confirmation opérateur.', kicker: 'File de paiement manuelle' },
  '/reports': { title: 'Signalements', subtitle: 'Qualifier les problèmes remontés par les clients.', kicker: 'Assistance & litiges' },
  '/kyc': { title: 'Vérifications KYC', subtitle: 'Examiner les justificatifs via l’accès privé audité.', kicker: 'Données sensibles' },
  '/certifications': { title: 'Certifications', subtitle: 'Vérifier les paiements d’abonnement vendeur.', kicker: 'Abonnements vendeurs' },
  '/activity': { title: 'Journal d’audit', subtitle: 'Consulter les décisions et événements administratifs tracés.', kicker: 'Traçabilité' },
  '/admins': { title: 'Administrateurs', subtitle: 'Attribuer les rôles nécessaires et révoquer les accès avec traçabilité.', kicker: 'Gestion des habilitations' },
};

const money = (value: unknown) => typeof value === 'number' ? `${new Intl.NumberFormat('fr-FR').format(value)} F CFA` : '—';
const date = (value: unknown) => typeof value === 'string' && value ? new Intl.DateTimeFormat('fr-FR', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value)) : '—';
const titleCase = (value: unknown) => String(value ?? '—').replaceAll('_', ' ').replace(/^\w/, (letter) => letter.toLocaleUpperCase('fr-FR'));
const labelMap: Record<string, string> = {
  pending: 'En attente', pending_payment: 'Paiement attendu', published: 'Publié', paused: 'Suspendu',
  rejected: 'Refusé', active: 'Actif', disabled: 'Désactivé', paid: 'Payé', failed: 'Échec',
  refunded: 'Remboursé', requested: 'Demandé', processing: 'En traitement', completed: 'Terminé',
  manual_pending: 'À rembourser',
  order_credit: 'Crédit commande', order_refund: 'Débit remboursement',
  withdrawal_reserve: 'Retrait réservé', withdrawal_release: 'Retrait libéré',
  admin_adjustment: 'Ajustement administrateur',
  investigating: 'En examen', resolved: 'Résolu', dismissed: 'Classé', approved: 'Validé',
  expired: 'Expiré', cancelled: 'Annulé', draft: 'Brouillon',
};
const statusLabel = (status: unknown) => labelMap[String(status)] ?? titleCase(status);
const statusClass = (status: unknown) => {
  const v = String(status).toLowerCase();
  if (['active', 'published', 'paid', 'completed', 'approved', 'resolved'].includes(v)) return 'status-good';
  if (['pending', 'pending_payment', 'requested', 'processing', 'investigating', 'draft'].includes(v)) return 'status-warn';
  if (['disabled', 'rejected', 'failed', 'refunded', 'dismissed', 'cancelled'].includes(v)) return 'status-bad';
  return 'status-neutral';
};
const friendlyError = (error: unknown) => {
  const value = error as { message?: string; status?: number; data?: { message?: string; error?: string }; response?: { status?: number; data?: { message?: string; error?: string } } };
  const status = value?.status ?? value?.response?.status;
  const payload = value.data ?? value.response?.data;
  if (payload?.error === 'IP_BLOCKED' && payload.message) return payload.message;
  if (status === 401 || status === 403) return 'Accès refusé. Vérifiez votre session et vos habilitations.';
  return payload?.message ?? payload?.error ?? value?.message ?? 'Le service est momentanément indisponible.';
};

function StatePanel({ mode, onRetry }: { mode: 'loading' | 'error' | 'empty'; onRetry?: () => void }) {
  if (mode === 'loading') return <div className="surface">{Array.from({ length: 5 }, (_, index) => <div className="skeleton-row" key={index}>{Array.from({ length: 4 }, (_, cell) => <div className="skeleton" key={cell} />)}</div>)}</div>;
  if (mode === 'error') return <div className="surface error-state"><div className="empty-mark"><ShieldAlert size={19} /></div><h3>Impossible de charger ces données</h3><p>Le service est indisponible ou votre rôle ne permet pas cette lecture.</p>{onRetry && <button className="btn" onClick={onRetry} data-testid="button-retry"><RefreshCw size={13} /> Réessayer</button>}</div>;
  return <div className="surface empty-state"><div className="empty-mark"><FileSearch size={19} /></div><h3>Aucun résultat à afficher</h3><p>La réponse de l’API ne contient aucun enregistrement pour ces critères.</p></div>;
}

function Login({ onLoggedIn, sessionLoading }: { onLoggedIn: (session: { token: string; user: { name: string; email: string; role: string; adminRole: string }; expiresAt: string }) => void; sessionLoading: boolean }) {
  const login = useAdminLogin();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const submit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError('');
    login.mutate({ data: { email: email.trim(), password } }, {
      onSuccess: (session) => {
        window.sessionStorage.setItem(ADMIN_TOKEN_KEY, session.token);
        onLoggedIn(session);
      },
      onError: (reason) => setError(friendlyError(reason)),
    });
  };
  return <main className="auth-wrap">
    <section className="auth-story">
      <div className="auth-brand"><img src={logo} alt="TEKO" /><span>Console<br />Administration</span></div>
      <div className="auth-message"><span className="eyebrow">Espace opérations sécurisé</span><h1>La confiance<br />se pilote ici.</h1><p>Un poste de contrôle pour les comptes, les vendeurs, les paiements et chaque décision qui protège le marché TEKO.</p></div>
      <div className="auth-footer">TEKO · Administration interne · Accès réservé aux personnes habilitées</div>
    </section>
    <section className="auth-panel"><form className="auth-form" onSubmit={submit}>
      <span className="eyebrow">Accès administrateur</span><h2>Connexion</h2><p>Utilisez vos identifiants d’administration TEKO.</p>
      <label className="form-label" htmlFor="admin-email">Adresse e-mail</label><input id="admin-email" className="field" type="email" autoComplete="username" required maxLength={254} value={email} onChange={(event) => setEmail(event.target.value)} placeholder="nom@teko.tg" data-testid="input-email" />
      <label className="form-label" htmlFor="admin-password">Mot de passe</label><input id="admin-password" className="field" type="password" autoComplete="current-password" required minLength={8} maxLength={200} value={password} onChange={(event) => setPassword(event.target.value)} placeholder="Votre mot de passe" data-testid="input-password" />
      {error && <div role="alert" className="form-error">{error}</div>}
      <button className="btn btn-primary" style={{ width: '100%', marginTop: 22, padding: 12 }} disabled={login.isPending || sessionLoading} data-testid="button-login">{login.isPending || sessionLoading ? 'Vérification en cours…' : 'Ouvrir la session'} <ArrowRight size={14} /></button>
      <div className="confidential-note"><LockKeyhole size={15} /><span>Session protégée. Les accès et actions sensibles sont enregistrés dans le journal d’audit.</span></div>
    </form></section>
  </main>;
}

type ActionDraft = { id: string; entity: string; title: string; status: string; current?: string; requiresReference?: boolean };

function PrivateFileDialog({ submissionId, kind, onClose }: { submissionId: string; kind: 'documentFront' | 'documentBack' | 'selfieWithDocument'; onClose: () => void }) {
  const file = useGetAdminKycFile(submissionId, kind, { query: { queryKey: getGetAdminKycFileQueryKey(submissionId, kind) } });
  const [url, setUrl] = useState('');
  useEffect(() => {
    if (file.data) {
      const next = URL.createObjectURL(file.data);
      setUrl(next);
      return () => URL.revokeObjectURL(next);
    }
    return undefined;
  }, [file.data]);
  const fileLabel = kind === 'documentFront' ? 'Recto de la pièce' : kind === 'documentBack' ? 'Verso de la pièce' : 'Selfie avec pièce';
  return <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}><div className="modal" role="dialog" aria-modal="true">
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}><div><span className="eyebrow">Pièce privée · accès audité</span><h2>{fileLabel}</h2></div><button className="btn btn-small" onClick={onClose} aria-label="Fermer"><X size={14} /></button></div>
    {file.isLoading ? <div className="skeleton" style={{ height: 180, marginTop: 16 }} /> : file.isError ? <div className="page-error" style={{ marginTop: 16 }}>{friendlyError(file.error)} La tentative de lecture reste journalisée côté serveur.</div> : url ? <img className="file-preview" src={url} alt={fileLabel} /> : <p>Fichier indisponible.</p>}
    <p>Ce document est chargé uniquement depuis le point d’accès privé audité. Ne téléchargez ni ne partagez cette pièce hors du processus de revue.</p>
    <div className="modal-actions"><button className="btn" onClick={onClose}>Fermer</button></div>
  </div></div>;
}

function Dashboard({ onNavigate }: { onNavigate: (href: string) => void }) {
  const [period, setPeriod] = useState<'7d' | '30d' | '90d'>('30d');
  const dashboard = useGetAdminDashboard({ period }, { query: { queryKey: getGetAdminDashboardQueryKey({ period }) } });
  const data = dashboard.data;
  const values = data?.series ?? [];
  const maxOrders = Math.max(1, ...values.map((point) => point.orders));
  const maxGross = Math.max(1, ...values.map((point) => point.grossXof));
  const totals = data?.totals;
  const metrics = [
    { name: 'Membres', value: totals?.users, note: `${totals?.sellers ?? '—'} vendeurs`, icon: Users },
    { name: 'Commandes', value: totals?.orders, note: 'Total de la période', icon: ShoppingBag },
    { name: 'Paiements à revoir', value: totals?.pendingPayments, note: 'Vérification manuelle', icon: CreditCard, href: '/finance' },
    { name: 'KYC en attente', value: totals?.pendingKyc, note: 'Dossiers à examiner', icon: Fingerprint, href: '/kyc' },
    { name: 'Signalements', value: totals?.pendingReports, note: 'À qualifier', icon: AlertCircle, href: '/reports' },
    { name: 'Retraits', value: totals?.pendingWithdrawals, note: 'File opérateur', icon: Wallet, href: '/withdrawals' },
    { name: 'Boutiques', value: totals?.shops, note: `${totals?.products ?? '—'} produits`, icon: Store, href: '/shops' },
    { name: 'Certifications actives', value: totals?.activeCertifications, note: 'Abonnements validés', icon: BadgeCheck, href: '/certifications' },
  ];
  return <><div className="page-head"><div><span className="eyebrow">Poste de contrôle · TEKO</span><h1>Bonjour, équipe.</h1><p>Voici l’activité réelle de votre marketplace. Les décisions restent entre vos mains.</p></div><select className="select" value={period} onChange={(event) => setPeriod(event.target.value as '7d' | '30d' | '90d')} aria-label="Période" data-testid="select-dashboard-period"><option value="7d">7 derniers jours</option><option value="30d">30 derniers jours</option><option value="90d">90 derniers jours</option></select></div>
    {dashboard.isError ? <div className="page-error">{friendlyError(dashboard.error)} <button className="btn btn-small" onClick={() => dashboard.refetch()}>Réessayer</button></div> : null}
    <div className="metric-grid">{metrics.map((item) => <button className="surface metric" key={item.name} onClick={() => item.href && onNavigate(item.href)} disabled={!item.href} style={{ textAlign: 'left', cursor: item.href ? 'pointer' : 'default' }} data-testid={`metric-${item.name.toLowerCase().replaceAll(' ', '-')}`}><span className="metric-label">{item.name}</span><span className="metric-value">{dashboard.isLoading ? '—' : item.value ?? '—'}</span><span className="metric-foot">{item.note}</span><item.icon size={15} style={{ position: 'absolute', right: 18, top: 18, color: 'hsl(var(--primary))' }} /></button>)}</div>
    <div className="grid-two">
      <section className="surface section-card"><div className="section-title"><div><h2>Commandes & volume brut</h2><p>Valeurs renvoyées par la période sélectionnée</p></div><span className="status-pill status-neutral">{period}</span></div>
        {dashboard.isLoading ? <div style={{ display: 'grid', gap: 12 }}>{[1, 2, 3, 4].map((n) => <div className="skeleton" key={n} style={{ height: 28 }} />)}</div> : values.length ? <><div style={{ display: 'flex', gap: 15, fontSize: 10, color: 'hsl(var(--muted-foreground))' }}><span><i style={{ display: 'inline-block', width: 8, height: 8, background: 'hsl(var(--primary))', marginRight: 5 }} />Commandes</span><span><i style={{ display: 'inline-block', width: 8, height: 8, background: 'hsl(var(--accent))', marginRight: 5 }} />Volume brut</span></div><div className="bar-chart">{values.map((point, index) => <div className="bar-pair" key={point.date} title={`${date(point.date)} · ${point.orders} commandes · ${money(point.grossXof)}`}><div className="bar" style={{ height: `${Math.max(5, point.orders / maxOrders * 83)}%`, animationDelay: `${index * 25}ms` }} /><div className="bar gross" style={{ height: `${Math.max(5, point.grossXof / maxGross * 83)}%`, animationDelay: `${index * 25 + 25}ms` }} /></div>)}</div><div className="chart-labels">{values.filter((_, index) => index === 0 || index === values.length - 1 || index % Math.max(1, Math.floor(values.length / 5)) === 0).map((point) => <span key={point.date}>{new Intl.DateTimeFormat('fr-FR', { day: '2-digit', month: 'short' }).format(new Date(point.date))}</span>)}</div></> : <div className="empty-state"><p>Aucune série disponible pour cette période.</p></div>}
      </section>
      <section className="surface section-card"><div className="section-title"><div><h2>Dernières décisions</h2><p>Extrait du journal d’activité</p></div><button className="btn btn-small" onClick={() => onNavigate('/activity')}>Tout voir <ArrowRight size={12} /></button></div>
        {dashboard.isLoading ? [1, 2, 3].map((n) => <div className="skeleton" key={n} style={{ height: 32, marginBottom: 13 }} />) : data?.recentActivity?.length ? data.recentActivity.slice(0, 5).map((event) => <AuditRow event={event} key={event.id} />) : <div className="empty-state"><p>Aucune activité récente retournée par le service.</p></div>}
      </section>
    </div>
    <section className="surface section-card" style={{ marginTop: 14 }}><div className="section-title"><div><h2>Files de travail</h2><p>Accès direct aux décisions qui attendent une revue.</p></div></div><div className="action-row">{[['/kyc', 'Dossiers KYC', Fingerprint], ['/withdrawals', 'Retraits', Wallet], ['/reports', 'Signalements', AlertCircle], ['/finance', 'Paiements', CreditCard]].map(([href, label, Icon]) => { const I = Icon as IconType; return <button key={String(href)} className="btn" onClick={() => onNavigate(String(href))}><I size={13} />{String(label)}<ArrowRight size={12} /></button>; })}</div></section>
  </>;
}

function AuditRow({ event }: { event: AdminAuditEvent }) {
  const location = [event.city, event.country].filter(Boolean).join(', ');
  const trace = [event.ipAddress, location].filter(Boolean).join(' · ');
  return <div className="event-row"><span className="event-dot" /><div className="event-copy"><strong>{titleCase(event.eventType)} · {titleCase(event.entityType)}</strong><span>{event.actorName ?? event.actorEmail ?? 'Opérateur'} · référence {event.entityId}{trace ? ` · ${trace}` : ''}</span></div><time className="event-date">{date(event.createdAt)}</time></div>;
}

function Console() {
  const [location, setLocation] = useLocation();
  const panelAccess = useGetAdminPanelAccess({
    query: {
      queryKey: getGetAdminPanelAccessQueryKey(),
      retry: false,
      refetchOnMount: 'always',
      refetchOnWindowFocus: false,
      staleTime: 0,
    },
  });
  const panelAllowed = panelAccess.data?.allowed === true;
  const session = useGetAdminSession({
    query: {
      queryKey: getGetAdminSessionQueryKey(),
      retry: false,
      enabled: panelAllowed,
    },
  });
  const logout = useAdminLogout();
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState('all');
  const [roleFilter, setRoleFilter] = useState('all');
  const [paymentFilter, setPaymentFilter] = useState('all');
  const [readFilter, setReadFilter] = useState<'all' | 'unread' | 'read'>('unread');
  const [financePeriod, setFinancePeriod] = useState<'7d' | '30d' | '90d'>('30d');
  const [draft, setDraft] = useState<ActionDraft | null>(null);
  const [reason, setReason] = useState('');
  const [reference, setReference] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<'mixx' | 'moov' | 'wallet'>('mixx');
  const [amount, setAmount] = useState('5000');
  const [notice, setNotice] = useState('');
  const [privateFile, setPrivateFile] = useState<{ id: string; kind: 'documentFront' | 'documentBack' | 'selfieWithDocument' } | null>(null);
  const [showMobileNav, setShowMobileNav] = useState(false);
  const loginRoute = location === '/login';
  const authenticated = Boolean(session.data?.user);
  const adminRole = session.data?.user.adminRole ?? '';
  const visibleNavItems = navItems.filter((item) => canReadPage(adminRole, item.href));
  const activePage = location === '/' || location === '/login' ? location : location;
  const pageSearch = search.trim() || undefined;
  const pageParams: any = { search: pageSearch, page, pageSize: 25, status: statusFilter === 'all' ? undefined : statusFilter };
  const usersParams: any = { ...pageParams, role: roleFilter === 'all' ? undefined : roleFilter };
  const ordersParams: any = { ...pageParams, paymentStatus: paymentFilter };
  const notificationsParams = { ...pageParams, status: undefined, readStatus: readFilter };
  const refundsParams: any = { ...pageParams, status: statusFilter };
  const adminParams = { search: pageSearch, page, pageSize: 25 };

  const users = useListAdminUsers(usersParams, { query: { enabled: authenticated && location === '/users', queryKey: getListAdminUsersQueryKey(usersParams) } });
  const shops = useListAdminShops(pageParams, { query: { enabled: authenticated && location === '/shops', queryKey: getListAdminShopsQueryKey(pageParams) } });
  const products = useListAdminProducts(pageParams, { query: { enabled: authenticated && location === '/products', queryKey: getListAdminProductsQueryKey(pageParams) } });
  const orders = useListAdminOrders(ordersParams, { query: { enabled: authenticated && location === '/orders', queryKey: getListAdminOrdersQueryKey(ordersParams) } });
  const financeParams = { period: financePeriod, search: pageSearch, page, pageSize: 25 };
  const finance = useGetAdminFinance(financeParams, { query: { enabled: authenticated && location === '/finance', queryKey: getGetAdminFinanceQueryKey(financeParams) } });
  const withdrawals = useListAdminWithdrawals(pageParams, { query: { enabled: authenticated && location === '/withdrawals', queryKey: getListAdminWithdrawalsQueryKey(pageParams) } });
  const reports = useListAdminReports(pageParams, { query: { enabled: authenticated && location === '/reports', queryKey: getListAdminReportsQueryKey(pageParams) } });
  const kyc = useListAdminKyc(pageParams, { query: { enabled: authenticated && location === '/kyc', queryKey: getListAdminKycQueryKey(pageParams) } });
  const certifications = useListAdminCertifications(pageParams, { query: { enabled: authenticated && location === '/certifications', queryKey: getListAdminCertificationsQueryKey(pageParams) } });
  const audit = useListAdminAuditEvents(pageParams, { query: { enabled: authenticated && location === '/activity', queryKey: getListAdminAuditEventsQueryKey(pageParams) } });
  const notifications = useListAdminNotifications(notificationsParams, { query: { enabled: authenticated && location === '/notifications', queryKey: getListAdminNotificationsQueryKey(notificationsParams) } });
  const refunds = useListAdminRefunds(refundsParams, { query: { enabled: authenticated && location === '/refunds', queryKey: getListAdminRefundsQueryKey(refundsParams) } });
  const admins = useListAdminAccounts(adminParams, { query: { enabled: authenticated && location === '/admins', queryKey: getListAdminAccountsQueryKey(adminParams) } });

  const setUserStatus = useSetAdminUserStatus();
  const setShopStatus = useSetAdminShopStatus();
  const setProductStatus = useSetAdminProductStatus();
  const setOrderPayment = useSetAdminOrderPayment();
  const setWithdrawalStatus = useSetAdminWithdrawalStatus();
  const setReportStatus = useSetAdminReportStatus();
  const reviewKyc = useReviewAdminKyc();
  const confirmCertification = useConfirmAdminCertificationPayment();
  const markNotificationRead = useMarkAdminNotificationRead();
  const updateAdminRole = useUpdateAdminAccountRole();
  const busy = [setUserStatus, setShopStatus, setProductStatus, setOrderPayment, setWithdrawalStatus, setReportStatus, reviewKyc, confirmCertification, updateAdminRole].some((mutation) => mutation.isPending);

  useEffect(() => { setSearch(''); setNotice(''); setDraft(null); setPage(1); setStatusFilter(location === '/refunds' ? 'manual_pending' : 'all'); setRoleFilter('all'); setPaymentFilter('all'); }, [location]);
  useEffect(() => { setPage(1); }, [search, statusFilter, roleFilter, paymentFilter, readFilter]);
  useEffect(() => {
    if (authenticated && location !== '/' && location !== '/login' && !canReadPage(adminRole, location)) setLocation('/');
  }, [authenticated, adminRole, location, setLocation]);
  useEffect(() => {
    if (session.isError) {
      window.sessionStorage.removeItem(ADMIN_TOKEN_KEY);
      if (!loginRoute && location !== '/login') setLocation('/login');
    }
  }, [session.isError, loginRoute, location, setLocation]);

  const invalidateFor = (entity: string) => {
    const keys: Record<string, readonly unknown[]> = {
      user: getListAdminUsersQueryKey(), shop: getListAdminShopsQueryKey(),
      product: getListAdminProductsQueryKey(), order: getListAdminOrdersQueryKey(),
      finance: getGetAdminFinanceQueryKey(), withdrawal: getListAdminWithdrawalsQueryKey(),
      report: getListAdminReportsQueryKey(), kyc: getListAdminKycQueryKey(),
      certification: getListAdminCertificationsQueryKey(), audit: getListAdminAuditEventsQueryKey(),
      notifications: getListAdminNotificationsQueryKey(),
      refunds: getListAdminRefundsQueryKey(), admins: getListAdminAccountsQueryKey(),
    };
    if (keys[entity]) void queryClient.invalidateQueries({ queryKey: keys[entity] });
    void queryClient.invalidateQueries({ queryKey: getGetAdminDashboardQueryKey() });
    void queryClient.invalidateQueries({ queryKey: getListAdminAuditEventsQueryKey() });
  };
  const startAction = (action: ActionDraft) => { setReason(''); setReference(''); setNotice(''); setDraft(action); };
  const openReview = (entity: string, id: string, title: string, current = '') => {
    let status = '';
    if (entity === 'user') status = current === 'disabled' ? 'active' : 'disabled';
    if (entity === 'shop' || entity === 'product') status = current === 'published' ? 'paused' : 'published';
    if (entity === 'order') status = current === 'paid' ? 'refunded' : 'paid';
    if (entity === 'withdrawal') status = 'completed';
    if (entity === 'report') status = 'investigating';
    if (entity === 'kyc') status = 'approved';
    if (entity === 'certification') status = 'payment_verified';
    if (entity === 'admin') status = current.split('|')[0] || 'operations';
    startAction({ entity, id, title, status, current, requiresReference: entity === 'order' || entity === 'withdrawal' || entity === 'certification' });
  };
  const confirmAction = (selectedStatus: string, selectedActive = true) => {
    if (!draft) return;
    const id = draft.id;
    const onSuccess = () => { invalidateFor(draft.entity); setDraft(null); setNotice('Décision transmise et enregistrée.'); };
    const onError = (error: unknown) => { setNotice(friendlyError(error)); };
    if (draft.entity === 'user') setUserStatus.mutate({ id, data: { status: selectedStatus as 'active' | 'disabled', note: reason } }, { onSuccess, onError });
    if (draft.entity === 'shop') setShopStatus.mutate({ id, data: { status: selectedStatus as 'published' | 'paused' | 'rejected', note: reason } }, { onSuccess, onError });
    if (draft.entity === 'product') setProductStatus.mutate({ id, data: { status: selectedStatus as 'published' | 'paused' | 'rejected', note: reason } }, { onSuccess, onError });
    if (draft.entity === 'order') setOrderPayment.mutate({ id, data: { paymentStatus: selectedStatus as 'paid' | 'failed' | 'refunded', note: reason, paymentConfirmed: selectedStatus === 'paid', refundExecuted: selectedStatus === 'refunded', providerReference: reference.trim() || undefined } }, { onSuccess, onError });
    if (draft.entity === 'withdrawal') setWithdrawalStatus.mutate({ id, data: { status: selectedStatus as 'processing' | 'completed' | 'rejected', note: reason, transferConfirmed: selectedStatus === 'completed', transferReference: reference.trim() || undefined } }, { onSuccess, onError });
    if (draft.entity === 'report') setReportStatus.mutate({ id, data: { status: selectedStatus as 'investigating' | 'resolved' | 'dismissed', note: reason } }, { onSuccess, onError });
    if (draft.entity === 'kyc') reviewKyc.mutate({ id, data: { status: selectedStatus as 'approved' | 'rejected', reviewNote: reason } }, { onSuccess, onError });
    if (draft.entity === 'certification') confirmCertification.mutate({ id, data: { paymentMethod, paymentVerified: true, amountXof: Number(amount), providerReference: reference.trim(), note: reason } }, { onSuccess, onError });
    if (draft.entity === 'admin') updateAdminRole.mutate({ id, data: { adminRole: selectedStatus as 'super_admin' | 'operations' | 'finance' | 'kyc_reviewer' | 'auditor', active: selectedActive, note: reason } }, { onSuccess, onError });
  };

  if (panelAccess.isLoading) return <div style={{ minHeight: '100dvh', display: 'grid', placeItems: 'center', color: 'hsl(var(--muted-foreground))' }}><div style={{ width: 260 }}><div className="skeleton" style={{ height: 48, marginBottom: 15 }} /><div className="skeleton" style={{ height: 13, width: '65%' }} /><p style={{ fontSize: 11 }}>Vérification de l’accès administrateur…</p></div></div>;
  if (!panelAllowed) return <NotFoundPage />;
  if (loginRoute || (!authenticated && session.isError)) return <Login sessionLoading={session.isLoading} onLoggedIn={(authSession) => { queryClient.setQueryData(getGetAdminSessionQueryKey(), { user: authSession.user, expiresAt: authSession.expiresAt }); setLocation('/'); }} />;
  if (session.isLoading || (!authenticated && !session.isError)) return <div style={{ minHeight: '100dvh', display: 'grid', placeItems: 'center', color: 'hsl(var(--muted-foreground))' }}><div style={{ width: 260 }}><div className="skeleton" style={{ height: 48, marginBottom: 15 }} /><div className="skeleton" style={{ height: 13, width: '65%' }} /><p style={{ fontSize: 11 }}>Vérification de la session administrateur…</p></div></div>;

  const pageMetaEntry = pageMeta[activePage];
  if (!pageMetaEntry && activePage !== '/') return <NotFoundPage />;
  const onRetry = () => {
    const activeQuery = { '/users': users, '/shops': shops, '/products': products, '/orders': orders, '/finance': finance, '/refunds': refunds, '/withdrawals': withdrawals, '/reports': reports, '/kyc': kyc, '/certifications': certifications, '/activity': audit, '/notifications': notifications, '/admins': admins }[location];
    void activeQuery?.refetch();
  };

  const currentItems: any[] = location === '/users' ? users.data?.items ?? [] : location === '/shops' ? shops.data?.items ?? [] : location === '/products' ? products.data?.items ?? [] : location === '/orders' ? orders.data?.items ?? [] : location === '/finance' ? finance.data?.payments ?? [] : location === '/refunds' ? refunds.data?.items ?? [] : location === '/withdrawals' ? withdrawals.data?.items ?? [] : location === '/reports' ? reports.data?.items ?? [] : location === '/kyc' ? kyc.data?.items ?? [] : location === '/certifications' ? certifications.data?.items ?? [] : location === '/activity' ? audit.data?.items ?? [] : location === '/notifications' ? notifications.data?.items ?? [] : location === '/admins' ? admins.data?.items ?? [] : [];
  const currentQuery = { '/users': users, '/shops': shops, '/products': products, '/orders': orders, '/finance': finance, '/refunds': refunds, '/withdrawals': withdrawals, '/reports': reports, '/kyc': kyc, '/certifications': certifications, '/activity': audit, '/notifications': notifications, '/admins': admins }[location];
  const dataError = currentQuery?.isError ? friendlyError(currentQuery.error) : '';
  const pageError = dataError ? dataError : notice && draft ? notice : '';
  const statusFilters: Record<string, { value: string; label: string }[]> = {
    '/users': [{ value: 'active', label: 'Actifs' }, { value: 'disabled', label: 'Désactivés' }],
    '/shops': [{ value: 'pending', label: 'En attente' }, { value: 'published', label: 'Publiés' }, { value: 'paused', label: 'Suspendus' }, { value: 'rejected', label: 'Refusés' }, { value: 'draft', label: 'Brouillons' }],
    '/products': [{ value: 'pending', label: 'En attente' }, { value: 'published', label: 'Publiés' }, { value: 'paused', label: 'Suspendus' }, { value: 'rejected', label: 'Refusés' }, { value: 'draft', label: 'Brouillons' }],
    '/orders': [{ value: 'Commande reçue', label: 'Nouvelle' }, { value: 'En préparation', label: 'En préparation' }, { value: 'En livraison', label: 'En livraison' }, { value: 'Livrée', label: 'Livrée' }],
    '/refunds': [{ value: 'manual_pending', label: 'À rembourser' }, { value: 'completed', label: 'Remboursés' }, { value: 'not_required', label: 'Non dus' }],
    '/withdrawals': [{ value: 'requested', label: 'Demandés' }, { value: 'processing', label: 'En traitement' }, { value: 'completed', label: 'Terminés' }, { value: 'rejected', label: 'Refusés' }],
    '/reports': [{ value: 'pending', label: 'En attente' }, { value: 'investigating', label: 'En examen' }, { value: 'resolved', label: 'Résolus' }, { value: 'dismissed', label: 'Classés' }],
    '/kyc': [{ value: 'pending', label: 'En attente' }, { value: 'approved', label: 'Validés' }, { value: 'rejected', label: 'Refusés' }],
    '/certifications': [{ value: 'pending_payment', label: 'Paiement attendu' }, { value: 'active', label: 'Actifs' }, { value: 'expired', label: 'Expirés' }, { value: 'cancelled', label: 'Annulés' }],
  };

  return <div className="admin-shell">
    <aside className="sidebar">
      <Link href="/" className="brand"><img src={logo} alt="TEKO" /><span className="brand-copy">Console<br />administration</span></Link>
      {['Pilotage', 'Marketplace', 'Trésorerie', 'Confiance & conformité'].map((group) => {
        const items = visibleNavItems.filter((item) => item.group === group);
        return items.length ? <div key={group}><div className="nav-group">{group}</div>{items.map((item) => <NavLink key={item.href} item={item} current={location} />)}</div> : null;
      })}
       <div className="sidebar-bottom"><div style={{ display: 'flex', gap: 9, alignItems: 'center', marginBottom: 14 }}><div style={{ width: 30, height: 30, borderRadius: 9, background: '#ffffff18', display: 'grid', placeItems: 'center', color: '#b8e5c7' }}><ShieldCheck size={15} /></div><div style={{ minWidth: 0 }}><div style={{ fontSize: 11, fontWeight: 700 }}>{session.data?.user.name ?? 'Administrateur'}</div><div style={{ color: '#92a99c', fontSize: 9 }}>{session.data?.user.adminRole ?? 'Console'}</div></div></div><button className="nav-link" style={{ border: 0, background: 'transparent', width: '100%', textAlign: 'left' }} onClick={() => logout.mutate(undefined, { onSuccess: () => { window.sessionStorage.removeItem(ADMIN_TOKEN_KEY); queryClient.clear(); setLocation('/login'); }, onError: (error) => setNotice(friendlyError(error)) })} disabled={logout.isPending} data-testid="button-logout"><LogOut size={15} />{logout.isPending ? 'Fermeture…' : 'Fermer la session'}</button></div>
    </aside>
    <div className="main-area">
      <header className="topbar"><div><span className="crumb">TEKO / {pageMetaEntry?.kicker ?? 'Pilotage'}</span></div><div className="top-actions"><span className="status-pill status-good"><Shield size={11} /> Session active</span><span className="mono" style={{ fontSize: 10, color: 'hsl(var(--muted-foreground))' }}>{session.data?.user.adminRole ?? 'Console'}</span><button className="btn btn-small" onClick={() => setShowMobileNav(!showMobileNav)} aria-label="Afficher le menu" data-testid="button-mobile-menu"><Menu size={14} /></button></div></header>
       {showMobileNav && <nav className="mobile-nav">{visibleNavItems.map((item) => <NavLink key={item.href} item={item} current={location} onClick={() => setShowMobileNav(false)} />)}</nav>}
      <main className="content">
         {location === '/' ? <Dashboard onNavigate={(href) => { if (canReadPage(adminRole, href)) setLocation(href); }} /> : <><div className="page-head"><div><span className="eyebrow">{pageMetaEntry.kicker}</span><h1>{pageMetaEntry.title}</h1><p>{pageMetaEntry.subtitle}</p></div>{location === '/activity' && <span className="status-pill status-neutral"><LockKeyhole size={10} /> Traçabilité activée</span>}</div>
          {pageError && <div className="page-error" role="alert">{pageError}{dataError && <button className="btn btn-small" style={{ marginLeft: 9 }} onClick={onRetry}>Réessayer</button>}</div>}
          {location === '/finance' && finance.data && <FinanceTotals totals={finance.data.totals} />}
           {location === '/admins' && <CreateAdminAccountForm />}
          {location === '/security' ? <SecurityCenter search={pageSearch} page={page} setPage={setPage} canManage={canManagePage(adminRole, '/security')} /> : <>
           <div className="toolbar">
             <div className="search-field"><Search size={14} /><input className="field" type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder={location === '/kyc' ? 'Nom, e-mail ou téléphone' : 'Rechercher dans les résultats…'} aria-label="Rechercher" data-testid={`input-search-${location.slice(1)}`} /></div>
             {statusFilters[location] && <select className="select" aria-label="Filtrer par statut" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}><option value="all">Tous les statuts</option>{statusFilters[location].map((option) => <option value={option.value} key={option.value}>{option.label}</option>)}</select>}
             {location === '/users' && <select className="select" aria-label="Filtrer par rôle" value={roleFilter} onChange={(event) => setRoleFilter(event.target.value)}><option value="all">Tous les rôles</option><option value="Client">Clients</option><option value="Vendeur">Vendeurs</option></select>}
             {location === '/orders' && <select className="select" aria-label="Filtrer par paiement" value={paymentFilter} onChange={(event) => setPaymentFilter(event.target.value)}><option value="all">Tous les paiements</option><option value="pending">En attente</option><option value="paid">Payés</option><option value="failed">Échoués</option><option value="refunded">Remboursés</option></select>}
             {location === '/notifications' && <select className="select" aria-label="Filtrer les notifications" value={readFilter} onChange={(event) => setReadFilter(event.target.value as 'all' | 'unread' | 'read')}><option value="unread">Non lues</option><option value="read">Lues</option><option value="all">Toutes</option></select>}
             {location === '/finance' && <select className="select" aria-label="Période financière" value={financePeriod} onChange={(event) => setFinancePeriod(event.target.value as '7d' | '30d' | '90d')}><option value="7d">7 derniers jours</option><option value="30d">30 derniers jours</option><option value="90d">90 derniers jours</option></select>}
             {location === '/finance' && <button className="btn" onClick={() => downloadFinanceCsv(finance.data?.payments ?? [])} disabled={!finance.data?.payments?.length}><Download size={12} /> Exporter CSV</button>}
             {location === '/kyc' && <span className="status-pill status-warn"><LockKeyhole size={10} /> Informations confidentielles</span>}
             <button className="btn" onClick={onRetry}><RefreshCw size={12} /> Actualiser</button>
           </div>
           {currentQuery?.isLoading ? <StatePanel mode="loading" /> : currentQuery?.isError ? <StatePanel mode="error" onRetry={onRetry} /> : currentItems.length === 0 ? <StatePanel mode="empty" /> : location === '/activity' ? <AuditList events={audit.data?.items ?? []} /> : location === '/notifications' ? <AdminNotificationsList items={notifications.data?.items ?? []} busy={markNotificationRead.isPending} onMarkRead={(id) => markNotificationRead.mutate({ id }, { onSuccess: () => { invalidateFor('notifications'); setNotice('Notification marquée comme lue.'); }, onError: (error) => setNotice(friendlyError(error)) })} /> : <RecordsTable route={location} items={currentItems} adminRole={adminRole} onAction={openReview} onViewFile={setPrivateFile} />}
           {!currentQuery?.isLoading && currentItems.length > 0 && <div className="pagination"><span>{currentItems.length} élément{currentItems.length > 1 ? 's' : ''} affiché{currentItems.length > 1 ? 's' : ''} · total API {pageTotal(location, { users, shops, products, orders, refunds, withdrawals, reports, kyc, certifications, audit, finance, notifications, admins })}</span><span>Page {page} / {Math.max(1, Math.ceil(Number(pageTotal(location, { users, shops, products, orders, refunds, withdrawals, reports, kyc, certifications, audit, finance, notifications, admins }) || 0) / 25))}</span><div className="action-row"><button className="btn btn-small" onClick={() => setPage(Math.max(1, page - 1))} disabled={page <= 1}>Précédent</button><button className="btn btn-small" onClick={() => setPage(page + 1)} disabled={page >= Math.max(1, Math.ceil(Number(pageTotal(location, { users, shops, products, orders, refunds, withdrawals, reports, kyc, certifications, audit, finance, notifications, admins }) || 0) / 25))}>Suivant</button></div></div>}
          {location === '/finance' && finance.data?.events?.length ? <section className="surface section-card" style={{ marginTop: 16 }}><div className="section-title"><div><h2>Événements financiers</h2><p>Historique renvoyé par le service financier.</p></div></div><AuditList events={finance.data.events.map((item) => ({ id: item.id, actorName: item.actorName, actorEmail: undefined, eventType: item.type, entityType: 'paiement', entityId: item.orderReference, data: { note: item.note, previousStatus: item.previousStatus, nextStatus: item.nextStatus }, createdAt: item.createdAt }))} /></section> : null}
          {location === '/finance' && <FinanceInvestigation search={pageSearch} page={page} setPage={setPage} canManage={canManagePage(adminRole, '/finance')} />}
          </>}
        </>}
      </main>
    </div>
    {draft && <ActionDialog draft={draft} reason={reason} setReason={setReason} reference={reference} setReference={setReference} paymentMethod={paymentMethod} setPaymentMethod={setPaymentMethod} amount={amount} setAmount={setAmount} busy={busy} error={notice} onClose={() => setDraft(null)} onConfirm={confirmAction} />}
    {privateFile && <PrivateFileDialog submissionId={privateFile.id} kind={privateFile.kind} onClose={() => setPrivateFile(null)} />}
  </div>;
}

function NavLink({ item, current, onClick }: { item: NavItem; current: string; onClick?: () => void }) {
  const Icon = item.icon;
  return <Link href={item.href} onClick={onClick} className={`nav-link ${current === item.href ? 'active' : ''}`} data-testid={`link-${item.href === '/' ? 'dashboard' : item.href.slice(1)}`}><Icon size={15} strokeWidth={1.8} /><span>{item.title}</span></Link>;
}

function pageTotal(location: string, pages: Record<string, any>) {
  const page = pages[location];
  if (location === '/finance') return page.data?.page?.total ?? page.data?.payments?.length ?? '—';
  return page?.data?.total ?? '—';
}

function downloadFinanceCsv(payments: unknown[]) {
  const columns: Array<[string, string]> = [
    ['Référence commande', 'orderReference'],
    ['Référence transaction', 'transactionReference'],
    ['Référence paiement', 'paymentReference'],
    ['Référence remboursement', 'refundReference'],
    ['Acheteur', 'buyerName'],
    ['Canal', 'paymentMethod'],
    ['Statut paiement', 'paymentStatus'],
    ['Statut remboursement', 'refundStatus'],
    ['Montant XOF', 'totalXof'],
    ['Commission XOF', 'platformFeesXof'],
    ['Date', 'createdAt'],
  ];
  const escape = (value: unknown) => `"${String(value ?? '').replaceAll('"', '""')}"`;
  const csv = `\uFEFF${columns.map(([label]) => escape(label)).join(',')}\r\n${payments.map((payment) => {
    const record = payment as Record<string, unknown>;
    return columns.map(([, key]) => escape(record[key])).join(',');
  }).join('\r\n')}`;
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = `teko-finance-${new Date().toISOString().slice(0, 10)}.csv`;
  link.click();
  URL.revokeObjectURL(url);
}

function AdminNotificationsList({ items, busy, onMarkRead }: { items: AdminNotification[]; busy: boolean; onMarkRead: (id: string) => void }) {
  return <div className="notification-list">{items.map((item) => {
    const reference = ['orderReference', 'transactionReference', 'paymentReference', 'refundReference']
      .map((key) => item.data?.[key])
      .find((value): value is string => typeof value === 'string' && value.startsWith('TEKO-'));
    return <article className="surface notification-card" key={item.id}>
      <div className="notification-card-head">
        <span className={`status-pill ${item.readAt ? 'status-neutral' : 'status-warn'}`}>{item.readAt ? 'Lue' : 'Non lue'} · {titleCase(item.category)}</span>
        <time className="event-date">{date(item.createdAt)}</time>
      </div>
      <h3>{item.title}</h3>
      <p>{item.body}</p>
      {reference && <div className="cell-sub mono">Référence TEKO · {reference}</div>}
      {item.entityId && <div className="cell-sub mono">Identifiant interne · {item.entityId}</div>}
      {!item.readAt && <button className="btn btn-small" onClick={() => onMarkRead(item.id)} disabled={busy} data-testid={`button-notification-read-${item.id}`}><Check size={12} /> Marquer comme lue</button>}
    </article>;
  })}</div>;
}

function CreateAdminAccountForm() {
  const queryClient = useQueryClient();
  const createAdmin = useCreateAdminAccount();
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<'operations' | 'finance' | 'kyc_reviewer' | 'auditor' | 'super_admin'>('operations');
  const [note, setNote] = useState('');
  const [message, setMessage] = useState('');
  const submit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setMessage('');
    createAdmin.mutate({ data: { email: email.trim(), adminRole: role, note: note.trim() } }, {
      onSuccess: () => {
        setEmail('');
        setNote('');
        setMessage('Accès administrateur accordé. Le compte doit se connecter avec son mot de passe TEKO existant.');
        void queryClient.invalidateQueries({ queryKey: getListAdminAccountsQueryKey() });
      },
      onError: (error) => setMessage(friendlyError(error)),
    });
  };
  return <section className="surface section-card" style={{ marginBottom: 14 }}>
    <div className="section-title"><div><h2>Ajouter un administrateur</h2><p>Le compte doit déjà être inscrit et actif sur TEKO. Aucun mot de passe n’est créé ici.</p></div><ShieldCheck size={16} color="hsl(var(--primary))" /></div>
    <form className="form-grid" onSubmit={submit}>
      <div><label className="form-label" htmlFor="admin-account-email">E-mail du compte TEKO</label><input id="admin-account-email" className="field" type="email" required maxLength={254} value={email} onChange={(event) => setEmail(event.target.value)} /></div>
      <div><label className="form-label" htmlFor="admin-account-role">Rôle</label><select id="admin-account-role" className="select" style={{ width: '100%' }} value={role} onChange={(event) => setRole(event.target.value as typeof role)}><option value="operations">Opérations</option><option value="finance">Finance</option><option value="kyc_reviewer">Revue KYC</option><option value="auditor">Audit en lecture seule</option><option value="super_admin">Super administrateur</option></select></div>
      <div className="span-2"><label className="form-label" htmlFor="admin-account-note">Motif d’attribution</label><input id="admin-account-note" className="field" minLength={5} maxLength={500} required value={note} onChange={(event) => setNote(event.target.value)} placeholder="Expliquez pourquoi ce rôle est nécessaire." /></div>
      {message && <div className="span-2" role="status">{message}</div>}
      <div className="span-2"><button className="btn btn-primary" disabled={createAdmin.isPending || note.trim().length < 5}><Check size={12} /> {createAdmin.isPending ? 'Attribution…' : 'Accorder l’accès'}</button></div>
    </form>
  </section>;
}

function FinanceTotals({ totals }: { totals: { grossOrdersXof: number; platformFeesXof: number; pendingPaymentXof: number; verifiedPaymentXof: number; refundsXof: number; pendingRefundsXof: number; pendingPayoutXof: number; completedPayoutXof: number; sellerAvailableXof: number; referralCommissionsXof: number } }) {
  const cards = [
    ['Volume commandes', totals.grossOrdersXof], ['Commissions plateforme', totals.platformFeesXof],
    ['Paiements en attente', totals.pendingPaymentXof], ['Paiements vérifiés', totals.verifiedPaymentXof],
    ['Remboursements terminés', totals.refundsXof], ['Remboursements en attente', totals.pendingRefundsXof], ['Retraits en attente', totals.pendingPayoutXof],
    ['Retraits terminés', totals.completedPayoutXof], ['Disponible vendeurs', totals.sellerAvailableXof],
    ['Commissions de parrainage', totals.referralCommissionsXof],
  ];
  return <div className="metric-grid" style={{ marginBottom: 18 }}>{cards.map(([name, value]) => <div className="surface metric" key={String(name)}><span className="metric-label">{String(name)}</span><span className="metric-value" style={{ fontSize: 20 }}>{money(value)}</span><span className="metric-foot">Données comptables API</span></div>)}</div>;
}

const routeFields: Record<string, { key: string; label: string }[]> = {
  '/users': [{ key: 'name', label: 'Compte' }, { key: 'role', label: 'Rôle' }, { key: 'status', label: 'Accès' }, { key: 'kycStatus', label: 'KYC' }, { key: 'createdAt', label: 'Créé le' }, { key: 'orderCount', label: 'Commandes' }],
  '/shops': [{ key: 'name', label: 'Boutique' }, { key: 'ownerName', label: 'Responsable' }, { key: 'city', label: 'Ville' }, { key: 'status', label: 'Statut' }, { key: 'kycStatus', label: 'KYC' }, { key: 'productCount', label: 'Produits' }],
  '/products': [{ key: 'name', label: 'Produit' }, { key: 'shopName', label: 'Boutique' }, { key: 'sellerName', label: 'Vendeur' }, { key: 'category', label: 'Catégorie' }, { key: 'priceXof', label: 'Prix' }, { key: 'status', label: 'Statut' }],
  '/orders': [{ key: 'orderReference', label: 'Commande / transaction' }, { key: 'buyerName', label: 'Acheteur' }, { key: 'itemSummary', label: 'Articles' }, { key: 'totalXof', label: 'Montant' }, { key: 'paymentStatus', label: 'Paiement' }, { key: 'createdAt', label: 'Date' }],
  '/refunds': [{ key: 'orderReference', label: 'Commande / remboursement' }, { key: 'buyerName', label: 'Acheteur' }, { key: 'itemSummary', label: 'Articles' }, { key: 'totalXof', label: 'Montant' }, { key: 'refundStatus', label: 'Remboursement' }, { key: 'createdAt', label: 'Date' }],
  '/finance': [{ key: 'orderReference', label: 'Commande / transaction' }, { key: 'buyerName', label: 'Acheteur' }, { key: 'paymentMethod', label: 'Canal' }, { key: 'totalXof', label: 'Montant' }, { key: 'platformFeesXof', label: 'Commission' }, { key: 'paymentStatus', label: 'Paiement' }],
  '/withdrawals': [{ key: 'sellerName', label: 'Vendeur' }, { key: 'shopName', label: 'Boutique' }, { key: 'maskedPhone', label: 'Téléphone' }, { key: 'amountXof', label: 'Demandé' }, { key: 'payoutXof', label: 'Versement net' }, { key: 'status', label: 'Statut' }],
  '/reports': [{ key: 'orderReference', label: 'Commande' }, { key: 'reporterName', label: 'Signalant' }, { key: 'issues', label: 'Motifs' }, { key: 'status', label: 'Statut' }, { key: 'createdAt', label: 'Reçu le' }],
  '/kyc': [{ key: 'accountName', label: 'Compte' }, { key: 'fullName', label: 'Identité déclarée' }, { key: 'documentType', label: 'Document' }, { key: 'phone', label: 'Téléphone' }, { key: 'status', label: 'Statut' }, { key: 'createdAt', label: 'Déposé le' }],
  '/certifications': [{ key: 'sellerName', label: 'Vendeur' }, { key: 'shopName', label: 'Boutique' }, { key: 'amountXof', label: 'Montant' }, { key: 'paymentMethod', label: 'Canal' }, { key: 'paymentStatus', label: 'Paiement' }, { key: 'status', label: 'Abonnement' }],
  '/admins': [{ key: 'name', label: 'Administrateur' }, { key: 'email', label: 'E-mail' }, { key: 'adminRole', label: 'Rôle' }, { key: 'active', label: 'Accès' }, { key: 'createdAt', label: 'Ajouté le' }],
};

function RecordsTable({ route, items, adminRole, onAction, onViewFile }: { route: string; items: Record<string, unknown>[]; adminRole: string; onAction: (entity: string, id: string, title: string, current?: string) => void; onViewFile: (value: { id: string; kind: 'documentFront' | 'documentBack' | 'selfieWithDocument' }) => void }) {
  const fields = routeFields[route] ?? [];
  const canManage = canManagePage(adminRole, route);
  const canViewKycFiles = route === '/kyc' && hasPermission(adminRole, 'kyc.manage');
  const actionEntity: Record<string, string> = { '/users': 'user', '/shops': 'shop', '/products': 'product', '/orders': 'order', '/refunds': 'order', '/finance': 'order', '/withdrawals': 'withdrawal', '/reports': 'report', '/kyc': 'kyc', '/certifications': 'certification', '/admins': 'admin' };
  const format = (key: string, value: unknown) => {
    if (key.toLowerCase().includes('xof')) return money(value);
    if (key.endsWith('At')) return date(value);
    if (key === 'issues' && Array.isArray(value)) return value.join(', ');
    if (['status', 'paymentStatus', 'refundStatus', 'kycStatus', 'role', 'adminRole', 'paymentMethod', 'documentType'].includes(key)) return statusLabel(value);
    if (key === 'active') return value === true ? 'Actif' : 'Désactivé';
    if (key === 'orderReference') return String(value ?? '—');
    return value === null || value === undefined || value === '' ? '—' : String(value);
  };
  const actionLabel: Record<string, string> = { '/users': 'Changer accès', '/shops': 'Modérer', '/products': 'Modérer', '/orders': 'Revoir paiement', '/refunds': 'Traiter remboursement', '/finance': 'Revoir paiement', '/withdrawals': 'Traiter', '/reports': 'Examiner', '/kyc': 'Examiner', '/certifications': 'Confirmer paiement', '/admins': 'Modifier accès' };
  return <div className="surface" style={{ padding: 14 }}><div className="table-wrap"><table><thead><tr>{fields.map((field) => <th key={field.key}>{field.label}</th>)}{canViewKycFiles && <th>Pièces privées</th>}{canManage && <th>Action</th>}</tr></thead><tbody>{items.map((item, index) => {
     const id = String(item.id ?? item.userId ?? item.orderId ?? index);
     const title = String(item.name ?? item.accountName ?? item.orderReference ?? item.sellerName ?? item.id ?? 'Enregistrement');
     const current = route === '/admins'
       ? `${String(item.adminRole ?? 'operations')}|${item.active === true ? 'active' : 'disabled'}`
       : route === '/refunds'
         ? String(item.paymentStatus ?? '')
         : String(item.status ?? item.paymentStatus ?? '');
     return <tr key={id} data-testid={`row-${route.slice(1)}-${id}`}>{fields.map((field) => {
      const value = item[field.key];
       const isStatus = ['status', 'paymentStatus', 'refundStatus', 'kycStatus', 'adminRole', 'active'].includes(field.key);
       const displayStatus = field.key === 'active' ? (value === true ? 'active' : 'disabled') : value;
       return <td key={field.key} data-testid={`cell-${field.key}-${id}`}>{isStatus ? <span className={`status-pill ${statusClass(displayStatus)}`}>{statusLabel(displayStatus)}</span> : field.key === 'orderReference' ? <div><div className="cell-title mono">{String(value ?? '—')}</div><div className="cell-sub">Transaction · {String(item.transactionReference ?? '—')}</div><div className="cell-sub">Paiement · {String(item.paymentReference ?? '—')}</div>{item.refundReference ? <div className="cell-sub">Remboursement · {String(item.refundReference)}</div> : null}</div> : field.key === 'name' || field.key === 'accountName' || field.key === 'sellerName' ? <div><div className="cell-title">{format(field.key, value)}</div><div className="cell-sub">{String(item.email ?? item.ownerEmail ?? item.sellerEmail ?? '')}</div></div> : <span>{format(field.key, value)}</span>}</td>;
     })}{canViewKycFiles && <td><KycFileButtons submission={item as unknown as AdminKycSubmission} onView={onViewFile} /></td>}
       {canManage && <td><div className="action-row"><button className="btn btn-small" onClick={() => onAction(actionEntity[route], id, title, current)} data-testid={`button-review-${id}`}>{actionLabel[route] ?? 'Examiner'} <ArrowRight size={11} /></button></div></td>}
    </tr>;
  })}</tbody></table></div></div>;
}

function KycFileButtons({ submission, onView }: { submission: AdminKycSubmission; onView: (value: { id: string; kind: 'documentFront' | 'documentBack' | 'selfieWithDocument' }) => void }) {
  const names: Record<string, 'documentFront' | 'documentBack' | 'selfieWithDocument'> = { documentFront: 'documentFront', documentBack: 'documentBack', selfieWithDocument: 'selfieWithDocument' };
  return <div className="action-row">{submission.fileKinds.map((kind) => <button key={kind} className="btn btn-small" title="Ouvrir via le point d’accès privé audité" onClick={() => onView({ id: submission.id, kind: names[kind] })} data-testid={`button-kyc-file-${submission.id}-${kind}`}><FileSearch size={11} />{kind === 'documentFront' ? 'Recto' : kind === 'documentBack' ? 'Verso' : 'Selfie'}</button>)}</div>;
}

function AuditList({ events }: { events: AdminAuditEvent[] }) {
  return <div className="surface section-card">{events.map((event) => <AuditRow event={event} key={event.id} />)}</div>;
}

function SecurityCenter({ search, page, setPage, canManage }: { search?: string; page: number; setPage: (page: number) => void; canManage: boolean }) {
  const queryClient = useQueryClient();
  const [ipAddress, setIpAddress] = useState('');
  const [blockReason, setBlockReason] = useState('');
  const [unblockReason, setUnblockReason] = useState('');
  const [severity, setSeverity] = useState<'all' | 'info' | 'low' | 'medium' | 'high' | 'critical'>('all');
  const [blockState, setBlockState] = useState<'active' | 'all' | 'unblocked'>('active');
  const eventsParams = { search, severity, type: 'all', page, pageSize: 25 };
  const blocksParams = { search, state: blockState, page: 1, pageSize: 100 };
  const events = useListAdminSecurityEvents(eventsParams, {
    query: { queryKey: getListAdminSecurityEventsQueryKey(eventsParams) },
  });
  const blocks = useListAdminIpBlocks(blocksParams, {
    query: { queryKey: getListAdminIpBlocksQueryKey(blocksParams) },
  });
  const createBlock = useCreateAdminIpBlock();
  const unblock = useUnblockAdminIp();
  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: getListAdminSecurityEventsQueryKey() });
    void queryClient.invalidateQueries({ queryKey: getListAdminIpBlocksQueryKey() });
  };
  const submitBlock = (event: FormEvent) => {
    event.preventDefault();
    createBlock.mutate({ data: { ipAddress: ipAddress.trim(), reason: blockReason.trim() } }, {
      onSuccess: () => {
        setIpAddress('');
        setBlockReason('');
        refresh();
      },
    });
  };
  const submitUnblock = (id: string) => {
    if (unblockReason.trim().length < 3) return;
    unblock.mutate({ id, data: { reason: unblockReason.trim() } }, {
      onSuccess: () => {
        setUnblockReason('');
        refresh();
      },
    });
  };
  const eventItems = events.data?.items ?? [];
  const blockItems = blocks.data?.items ?? [];
  return <div className="security-center">
    <div className="notice-card"><ShieldAlert size={17} /><div><strong>Événements visibles depuis l’API TEKO</strong><span>La ville et le pays ne s’affichent que si le proxy de confiance les fournit. L’adresse IP exacte est bloquée; aucune localisation GPS n’est collectée.</span></div></div>
    <section className="surface section-card">
      <div className="section-title"><div><h2>Adresses IP bloquées</h2><p>Bloquez une adresse IPv4 ou IPv6 exacte, puis débloquez-la avec un motif.</p></div><div className="action-row"><select className="select" aria-label="Historique des blocages IP" value={blockState} onChange={(event) => setBlockState(event.target.value as typeof blockState)}><option value="active">Actives</option><option value="all">Tout l’historique</option><option value="unblocked">Débloquées</option></select><span className="status-pill status-warn"><Ban size={10} /> {blocks.data?.total ?? blockItems.length}</span></div></div>
      {canManage && <form className="block-ip-form" onSubmit={submitBlock}>
        <div><label className="form-label" htmlFor="security-ip">Adresse IP</label><input id="security-ip" className="field" value={ipAddress} onChange={(event) => setIpAddress(event.target.value)} placeholder="Ex. 203.0.113.8 ou 2001:db8::1" maxLength={45} /></div>
        <div><label className="form-label" htmlFor="security-block-reason">Motif obligatoire</label><input id="security-block-reason" className="field" value={blockReason} onChange={(event) => setBlockReason(event.target.value)} placeholder="Motif du blocage" maxLength={500} /></div>
        <button className="btn btn-danger" type="submit" disabled={createBlock.isPending || ipAddress.trim().length < 3 || blockReason.trim().length < 5}>{createBlock.isPending ? 'Blocage…' : 'Bloquer l’adresse'}</button>
      </form>}
      {createBlock.isError && <p className="form-error">{friendlyError(createBlock.error)}</p>}
      {unblock.isError && <p className="form-error">{friendlyError(unblock.error)}</p>}
      <div className="toolbar"><div className="search-field"><Search size={14} /><input className="field" value={unblockReason} onChange={(event) => setUnblockReason(event.target.value)} placeholder="Motif du déblocage" aria-label="Motif du déblocage" maxLength={500} /></div></div>
      {blocks.isLoading ? <StatePanel mode="loading" /> : blocks.isError ? <StatePanel mode="error" onRetry={() => void blocks.refetch()} /> : blockItems.length === 0 ? <StatePanel mode="empty" /> : <div className="table-wrap"><table><thead><tr><th>Adresse</th><th>Motif</th><th>Bloquée par</th><th>Date</th><th>État / déblocage</th>{canManage && <th>Action</th>}</tr></thead><tbody>{blockItems.map((item: AdminIpBlock) => <tr key={item.id}><td className="mono">{item.ipAddress}</td><td>{item.reason}</td><td>{item.blockedByName}</td><td>{date(item.createdAt)}</td><td>{item.active ? <span className="status-pill status-bad">Bloquée</span> : <><span className="status-pill status-neutral">Débloquée</span><div className="cell-sub">{item.unblockedByName} · {date(item.unblockedAt)}</div><div className="cell-sub">{item.unblockReason}</div></>}</td>{canManage && <td>{item.active && <button className="btn btn-small" onClick={() => submitUnblock(item.id)} disabled={unblock.isPending || unblockReason.trim().length < 3}>Débloquer</button>}</td>}</tr>)}</tbody></table></div>}
    </section>
    <section className="surface section-card">
      <div className="section-title"><div><h2>Journal de sécurité</h2><p>Connexions, tentatives refusées, limitation de débit, blocages et actions sensibles.</p></div><select className="select" aria-label="Filtrer par gravité" value={severity} onChange={(event) => setSeverity(event.target.value as typeof severity)}><option value="all">Toutes les gravités</option><option value="critical">Critique</option><option value="high">Élevée</option><option value="medium">Moyenne</option><option value="low">Faible</option><option value="info">Information</option></select></div>
      {events.isLoading ? <StatePanel mode="loading" /> : events.isError ? <StatePanel mode="error" onRetry={() => void events.refetch()} /> : eventItems.length === 0 ? <StatePanel mode="empty" /> : <div className="table-wrap"><table><thead><tr><th>Événement</th><th>Gravité</th><th>Compte</th><th>Adresse / lieu</th><th>Route</th><th>Date</th></tr></thead><tbody>{eventItems.map((item: AdminSecurityEvent) => <tr key={item.id}><td><strong>{securityEventLabel(item.eventType)}</strong><div className="cell-sub">{String(item.data?.reason ?? item.data?.errorCode ?? '')}</div></td><td><span className={`status-pill ${item.severity === 'critical' || item.severity === 'high' ? 'status-bad' : item.severity === 'medium' ? 'status-warn' : 'status-neutral'}`}>{titleCase(item.severity)}</span></td><td>{item.actorName ?? item.targetName ?? '—'}</td><td className="mono">{[item.ipAddress, item.city, item.country].filter(Boolean).join(' · ') || '—'}</td><td className="mono">{item.method} {item.path}</td><td>{date(item.occurredAt)}</td></tr>)}</tbody></table></div>}
      <div className="pagination"><span>{events.data?.total ?? 0} événement(s) trouvés</span><div className="action-row"><button className="btn btn-small" onClick={() => setPage(Math.max(1, page - 1))} disabled={page <= 1}>Précédent</button><button className="btn btn-small" onClick={() => setPage(page + 1)} disabled={eventItems.length < 25}>Suivant</button></div></div>
      <p className="cell-sub">Les journaux ne contiennent pas les mots de passe, jetons de session ou corps des requêtes.</p>
    </section>
  </div>;
}

function securityEventLabel(value: string) {
  const names: Record<string, string> = {
    'user.login.success': 'Connexion utilisateur réussie',
    'user.login.failed': 'Échec de connexion utilisateur',
    'admin.login.success': 'Connexion administrateur réussie',
    'admin.login.failed': 'Échec de connexion administrateur',
    'auth.rate_limited': 'Trop de tentatives de connexion',
    'ip.blocked_request': 'Requête depuis une adresse bloquée',
    'admin.ip_blocked': 'Adresse IP bloquée par un administrateur',
    'admin.ip_unblocked': 'Adresse IP débloquée par un administrateur',
    'admin.action.failed': 'Action administrateur refusée',
    'request.access_denied': 'Accès à une route refusé',
    'request.origin_denied': 'Origine web refusée',
    'request.not_found': 'Route API inconnue sollicitée',
    'system.api_error': 'Erreur importante de l’API',
    'admin.seller_balance_adjusted': 'Solde vendeur ajusté',
    'admin.withdrawal_account_added': 'Compte de retrait ajouté',
    'admin.withdrawal_account_updated': 'Compte de retrait modifié',
  };
  return names[value] ?? titleCase(value);
}

function FinanceInvestigation({ search, page, setPage, canManage }: { search?: string; page: number; setPage: (page: number) => void; canManage: boolean }) {
  const queryClient = useQueryClient();
  const [type, setType] = useState<'all' | 'orders' | 'payments' | 'refunds' | 'seller_balance' | 'withdrawals' | 'referrals' | 'certifications' | 'withdrawal_accounts'>('all');
  const [accountDraft, setAccountDraft] = useState<{
    accountId?: string; ownerId: string; shopId: string; operatorId: 'mixx' | 'moov'; ownerName: string; phone: string; reason: string;
  } | null>(null);
  const [adjustmentTarget, setAdjustmentTarget] = useState<{ sellerId: string; shopId: string; sellerName: string } | null>(null);
  const [adjustmentAmount, setAdjustmentAmount] = useState('');
  const [adjustmentReason, setAdjustmentReason] = useState('');
  const [resultMessage, setResultMessage] = useState('');
  const transactionParams = { search, type, page, pageSize: 25 };
  const accountParams = { search, page: 1, pageSize: 100 };
  const transactions = useListAdminFinanceTransactions(transactionParams, {
    query: { queryKey: getListAdminFinanceTransactionsQueryKey(transactionParams) },
  });
  const accounts = useListAdminWithdrawalAccounts(accountParams, {
    query: { queryKey: getListAdminWithdrawalAccountsQueryKey(accountParams) },
  });
  const saveAccount = useSaveAdminWithdrawalAccount();
  const adjustBalance = useAdjustAdminSellerBalance();
  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: getListAdminFinanceTransactionsQueryKey() });
    void queryClient.invalidateQueries({ queryKey: getListAdminWithdrawalAccountsQueryKey() });
    void queryClient.invalidateQueries({ queryKey: getGetAdminFinanceQueryKey() });
    void queryClient.invalidateQueries({ queryKey: getListAdminWithdrawalsQueryKey() });
  };
  const startAccountEdit = (account: AdminWithdrawalAccount) => {
    setAccountDraft({
      accountId: account.id, ownerId: account.ownerId, shopId: account.shopId,
      operatorId: account.operator, ownerName: account.accountOwnerName, phone: '',
      reason: '',
    });
    setResultMessage('');
  };
  const startAccountCreate = (item?: AdminFinanceTransaction) => {
    setAccountDraft({
      ownerId: item?.userId ?? '', shopId: item?.shopId ?? '',
      operatorId: 'mixx', ownerName: item?.userName ?? '', phone: '', reason: '',
    });
    setResultMessage('');
  };
  const submitAccount = (event: FormEvent) => {
    event.preventDefault();
    if (!accountDraft) return;
    saveAccount.mutate({ data: accountDraft }, {
      onSuccess: (result) => {
        setAccountDraft(null);
        setResultMessage(`Compte enregistré · ${result.account.maskedPhone}`);
        refresh();
      },
    });
  };
  const submitAdjustment = (event: FormEvent) => {
    event.preventDefault();
    if (!adjustmentTarget) return;
    adjustBalance.mutate({
      sellerId: adjustmentTarget.sellerId,
      data: { shopId: adjustmentTarget.shopId, amountXof: Number(adjustmentAmount), reason: adjustmentReason.trim() },
    }, {
      onSuccess: (result) => {
        setResultMessage(`Solde mis à jour : ${money(result.balanceBeforeXof)} → ${money(result.balanceAfterXof)}.`);
        setAdjustmentTarget(null);
        setAdjustmentAmount('');
        setAdjustmentReason('');
        refresh();
      },
    });
  };
  const rows = transactions.data?.items ?? [];
  const accountRows = accounts.data?.items ?? [];
  return <section className="finance-investigation surface section-card">
    <div className="section-title"><div><h2>Recherche et historique financier</h2><p>Recherchez par acheteur, vendeur, e-mail, boutique ou référence de transaction.</p></div><select className="select" aria-label="Type de mouvement" value={type} onChange={(event) => setType(event.target.value as typeof type)}><option value="all">Tous les mouvements</option><option value="orders">Commandes</option><option value="payments">Paiements</option><option value="refunds">Remboursements</option><option value="withdrawals">Retraits</option><option value="seller_balance">Soldes vendeurs</option><option value="referrals">Commissions de parrainage</option><option value="certifications">Certifications</option><option value="withdrawal_accounts">Comptes de retrait</option></select></div>
    <div className="notice-card"><Wallet size={16} /><div><strong>Traçabilité des soldes</strong><span>Les soldes vendeur avant/après proviennent du registre des commandes confirmées, retraits et ajustements. Les paiements externes acheteur n’utilisent pas de portefeuille TEKO; leur solde est donc non applicable.</span></div></div>
    {resultMessage && <div className="status-message" role="status">{resultMessage}</div>}
    {(transactions.isLoading || accounts.isLoading) ? <StatePanel mode="loading" /> : transactions.isError || accounts.isError ? <StatePanel mode="error" onRetry={() => { void transactions.refetch(); void accounts.refetch(); }} /> : rows.length === 0 ? <StatePanel mode="empty" /> : <div className="table-wrap"><table><thead><tr><th>Date / référence</th><th>Client / vendeur</th><th>Type</th><th>Montant</th><th>Solde avant → après</th><th>Statut</th><th>Action / trace</th></tr></thead><tbody>{rows.map((item: AdminFinanceTransaction) => <tr key={`${item.type}-${item.id}`}><td><strong>{date(item.occurredAt)}</strong><div className="cell-sub mono">{item.reference ?? item.id}</div></td><td><strong>{item.userName ?? '—'}</strong><div className="cell-sub">{item.userEmail ?? item.shopName ?? ''}</div>{item.counterpartyName && <div className="cell-sub">Interlocuteur : {item.counterpartyName}</div>}</td><td>{financeTypeLabel(item.type)}<div className="cell-sub">{item.note ?? ''}</div></td><td className="mono">{item.amountXof === null ? '—' : money(item.amountXof)}</td><td>{item.balanceScope ? <span className="mono">{money(item.balanceBeforeXof)} → {money(item.balanceAfterXof)}</span> : <span className="cell-sub">Non applicable</span>}</td><td><span className={`status-pill ${statusClass(item.status)}`}>{statusLabel(item.status)}</span></td><td><div className="cell-sub">{[item.actorName, item.ipAddress, item.city, item.country].filter(Boolean).join(' · ') || '—'}</div><div className="action-row">{canManage && item.userId && item.shopId && <button className="btn btn-small" onClick={() => startAccountCreate(item)}>Compte de retrait</button>}{canManage && item.balanceScope === 'seller_wallet' && item.userId && item.shopId && <button className="btn btn-small" onClick={() => { setAdjustmentTarget({ sellerId: item.userId!, shopId: item.shopId!, sellerName: item.userName ?? '' }); setResultMessage(''); }}>Ajuster solde</button>}</div></td></tr>)}</tbody></table></div>}
    <div className="pagination"><span>{transactions.data?.total ?? 0} mouvement(s) trouvés</span><div className="action-row"><button className="btn btn-small" onClick={() => setPage(Math.max(1, page - 1))} disabled={page <= 1}>Précédent</button><button className="btn btn-small" onClick={() => setPage(page + 1)} disabled={rows.length < 25}>Suivant</button></div></div>
    <section className="finance-accounts">
      <div className="section-title"><div><h3>Comptes de retrait</h3><p>Numéros masqués dans la liste; chaque ajout ou modification exige un motif et est journalisé.</p></div>{canManage && <button className="btn btn-primary" onClick={() => startAccountCreate()}>Ajouter un compte</button>}</div>
      {accountRows.length === 0 ? <p className="cell-sub">Aucun compte ne correspond à cette recherche.</p> : <div className="table-wrap"><table><thead><tr><th>Vendeur / boutique</th><th>Titulaire</th><th>Opérateur</th><th>Numéro masqué</th><th>Mis à jour</th><th></th></tr></thead><tbody>{accountRows.map((account: AdminWithdrawalAccount) => <tr key={account.id}><td>{account.ownerName}<div className="cell-sub">{account.ownerEmail} · {account.shopName}</div></td><td>{account.accountOwnerName}</td><td>{account.operator === 'mixx' ? 'Mixx' : 'Moov'}</td><td className="mono">{account.maskedPhone}</td><td>{date(account.updatedAt)}</td><td>{canManage && <button className="btn btn-small" onClick={() => startAccountEdit(account)}>Modifier</button>}</td></tr>)}</tbody></table></div>}
    </section>
    {accountDraft && <form className="finance-action-form" onSubmit={submitAccount}>
      <div className="section-title"><div><h3>{accountDraft.accountId ? 'Remplacer le compte de retrait' : 'Ajouter un compte de retrait'}</h3><p>Le numéro complet n’est pas affiché dans l’historique.</p></div><button type="button" className="btn btn-small" onClick={() => setAccountDraft(null)}>Fermer</button></div>
      <div className="form-grid"><label className="form-label">ID vendeur<input className="field" value={accountDraft.ownerId} onChange={(event) => setAccountDraft({ ...accountDraft, ownerId: event.target.value })} required maxLength={100} /></label><label className="form-label">ID boutique<input className="field" value={accountDraft.shopId} onChange={(event) => setAccountDraft({ ...accountDraft, shopId: event.target.value })} required maxLength={100} /></label><label className="form-label">Titulaire<input className="field" value={accountDraft.ownerName} onChange={(event) => setAccountDraft({ ...accountDraft, ownerName: event.target.value })} required minLength={2} maxLength={120} /></label><label className="form-label">Opérateur<select className="select" value={accountDraft.operatorId} onChange={(event) => setAccountDraft({ ...accountDraft, operatorId: event.target.value as 'mixx' | 'moov' })}><option value="mixx">Mixx</option><option value="moov">Moov</option></select></label><label className="form-label">Numéro mobile money<input className="field" value={accountDraft.phone} onChange={(event) => setAccountDraft({ ...accountDraft, phone: event.target.value })} required minLength={8} maxLength={40} placeholder="Numéro complet" /></label><label className="form-label">Motif<input className="field" value={accountDraft.reason} onChange={(event) => setAccountDraft({ ...accountDraft, reason: event.target.value })} required minLength={5} maxLength={500} placeholder="Justification de l’ajout ou du changement" /></label></div>
      <button className="btn btn-primary" type="submit" disabled={saveAccount.isPending}>{saveAccount.isPending ? 'Enregistrement…' : 'Enregistrer et journaliser'}</button>{saveAccount.isError && <p className="form-error">{friendlyError(saveAccount.error)}</p>}
    </form>}
    {adjustmentTarget && <form className="finance-action-form" onSubmit={submitAdjustment}>
      <div className="section-title"><div><h3>Ajuster le solde de {adjustmentTarget.sellerName || 'ce vendeur'}</h3><p>Montant positif pour créditer, négatif pour débiter. Le solde ne peut pas devenir négatif.</p></div><button type="button" className="btn btn-small" onClick={() => setAdjustmentTarget(null)}>Fermer</button></div>
      <div className="form-grid"><label className="form-label">Montant signé (F CFA)<input className="field" type="number" step="1" value={adjustmentAmount} onChange={(event) => setAdjustmentAmount(event.target.value)} required /></label><label className="form-label">Motif obligatoire<input className="field" value={adjustmentReason} onChange={(event) => setAdjustmentReason(event.target.value)} required minLength={5} maxLength={500} /></label></div>
      <div className="confidential-note"><ShieldCheck size={15} /><span>Cette action est immédiate. Le montant, le solde avant/après, votre identité, l’adresse IP et le motif seront inscrits au registre.</span></div>
      <button className="btn btn-danger" type="submit" disabled={adjustBalance.isPending || !Number.isSafeInteger(Number(adjustmentAmount)) || Number(adjustmentAmount) === 0 || adjustmentReason.trim().length < 5}>{adjustBalance.isPending ? 'Application…' : 'Confirmer l’ajustement'}</button>{adjustBalance.isError && <p className="form-error">{friendlyError(adjustBalance.error)}</p>}
    </form>}
  </section>;
}

function financeTypeLabel(value: string) {
  const names: Record<string, string> = {
    orders: 'Commande / paiement', payments: 'Vérification paiement', refunds: 'Remboursement',
    withdrawals: 'Retrait', seller_balance: 'Mouvement solde vendeur', referrals: 'Parrainage',
    certifications: 'Certification', withdrawal_accounts: 'Compte de retrait',
  };
  return names[value] ?? titleCase(value);
}

function ActionDialog({ draft, reason, setReason, reference, setReference, paymentMethod, setPaymentMethod, amount, setAmount, busy, error, onClose, onConfirm }: { draft: ActionDraft; reason: string; setReason: (value: string) => void; reference: string; setReference: (value: string) => void; paymentMethod: 'mixx' | 'moov' | 'wallet'; setPaymentMethod: (value: 'mixx' | 'moov' | 'wallet') => void; amount: string; setAmount: (value: string) => void; busy: boolean; error: string; onClose: () => void; onConfirm: (status: string, active?: boolean) => void }) {
  const [status, setStatus] = useState(draft.status);
  const [adminActive, setAdminActive] = useState(draft.current?.endsWith('|active') ?? true);
  useEffect(() => { setStatus(draft.status); }, [draft.id, draft.entity, draft.status]);
  useEffect(() => { setAdminActive(draft.current?.endsWith('|active') ?? true); }, [draft.id, draft.current]);
  const statuses: Record<string, string[]> = { user: ['active', 'disabled'], shop: ['published', 'paused', 'rejected'], product: ['published', 'paused', 'rejected'], order: ['paid', 'failed', 'refunded'], withdrawal: ['processing', 'completed', 'rejected'], report: ['investigating', 'resolved', 'dismissed'], kyc: ['approved', 'rejected'], admin: ['super_admin', 'operations', 'finance', 'kyc_reviewer', 'auditor'] };
  const isCert = draft.entity === 'certification';
  const needsReference = draft.entity === 'withdrawal' || draft.entity === 'order' || isCert;
  const reasonMin = ['user', 'shop', 'product', 'kyc', 'certification', 'admin'].includes(draft.entity) ? 5 : 3;
  const heading: Record<string, string> = { user: 'Modifier l’accès au compte', shop: 'Décision de modération', product: 'Décision de modération', order: 'Revue du paiement', withdrawal: 'Instruction de versement', report: 'Qualifier le signalement', kyc: 'Décision KYC', certification: 'Confirmation de paiement', admin: 'Modifier les habilitations' };
  return <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) onClose(); }}><section className="modal" role="dialog" aria-modal="true" aria-labelledby="action-title">
    <span className="eyebrow">{draft.entity === 'kyc' ? 'Décision sensible' : 'Action administrative'}</span><h2 id="action-title">{heading[draft.entity] ?? 'Confirmer la décision'}</h2><p>Objet : <strong>{draft.title}</strong> <span className="mono">{draft.id}</span>. Cette action sera transmise à l’API et enregistrée dans l’audit.</p>
    {!isCert && <><label className="form-label" htmlFor="action-status">Décision</label><select id="action-status" className="select" style={{ width: '100%' }} value={status} onChange={(event) => setStatus(event.target.value)}>{(statuses[draft.entity] ?? []).map((value) => <option key={value} value={value}>{statusLabel(value)}</option>)}</select></>}
    {draft.entity === 'admin' && <label className="form-label" style={{ display: 'flex', gap: 8, alignItems: 'center' }}><input type="checkbox" checked={adminActive} onChange={(event) => setAdminActive(event.target.checked)} /> Accès administrateur actif</label>}
    {isCert && <div className="form-grid"><div><label className="form-label" htmlFor="cert-method">Canal de paiement</label><select id="cert-method" className="select" style={{ width: '100%' }} value={paymentMethod} onChange={(event) => setPaymentMethod(event.target.value as 'mixx' | 'moov' | 'wallet')}><option value="mixx">Mixx</option><option value="moov">Moov</option><option value="wallet">Portefeuille</option></select></div><div><label className="form-label" htmlFor="cert-amount">Montant (F CFA)</label><input id="cert-amount" className="field" type="number" min={5000} max={5000} value={amount} onChange={(event) => setAmount(event.target.value)} /></div></div>}
    {needsReference && <><label className="form-label" htmlFor="action-reference">Référence opérateur / prestataire</label><input id="action-reference" className="field" value={reference} onChange={(event) => setReference(event.target.value)} maxLength={160} placeholder="Référence confirmée par l’opérateur" data-testid="input-action-reference" /></>}
    <label className="form-label" htmlFor="action-reason">{isCert ? 'Note de vérification' : 'Motif / note opérateur'}</label><textarea id="action-reason" className="textarea" rows={3} minLength={reasonMin} maxLength={500} value={reason} onChange={(event) => setReason(event.target.value)} placeholder="Contexte vérifiable de la décision…" data-testid="input-action-reason" />
    {error && <div className="form-error" role="alert">{error}</div>}
    <div className="confidential-note"><ShieldCheck size={15} /><span>{draft.entity === 'withdrawal' || draft.entity === 'order' || isCert ? 'Confirmation manuelle exigée. Ne validez qu’après vérification réelle de la transaction et de sa référence.' : 'La décision et son motif seront associés à votre session administrateur.'}</span></div>
     <div className="modal-actions"><button className="btn" onClick={onClose} disabled={busy}>Annuler</button><button className="btn btn-primary" onClick={() => onConfirm(status, adminActive)} disabled={busy || reason.trim().length < reasonMin || (needsReference && reference.trim().length < 3) || (isCert && Number(amount) !== 5000)} data-testid="button-confirm-action">{busy ? 'Transmission…' : 'Confirmer la décision'} <Check size={13} /></button></div>
  </section></div>;
}

function NotFoundPage() {
  return <main className="auth-panel" style={{ minHeight: '100dvh' }}><div className="auth-form"><span className="eyebrow">Erreur 404</span><h2>Cet écran n’existe pas.</h2><a className="btn btn-primary" href="/">Retour à l’écran d’accueil <ArrowRight size={13} /></a></div></main>;
}

function Router() {
  return <Switch>
    <Route path="/login" component={Console} /><Route path="/" component={Console} />
    {navItems.slice(1).map((item) => <Route key={item.href} path={item.href} component={Console} />)}
    <Route component={Console} />
  </Switch>;
}

function App() {
  const fallbackBase = import.meta.env.BASE_URL.replace(/\/$/, '') || '/';
  const pathname = typeof window === 'undefined' ? fallbackBase : window.location.pathname.replace(/\/+$/, '') || '/';
  const isPublicAdminRoot = pathname === '/admin';
  if (isPublicAdminRoot) return <NotFoundPage />;

  let routeBase = fallbackBase;
  if (typeof window !== 'undefined') {
    const savedBase = window.sessionStorage.getItem('teko-admin-route-base') || '';
    if (savedBase.startsWith(`${fallbackBase}/`) && (pathname === savedBase || pathname.startsWith(`${savedBase}/`))) {
      routeBase = savedBase;
    } else if (pathname.startsWith(`${fallbackBase}/`) && pathname.endsWith('/login')) {
      routeBase = pathname.slice(0, -'/login'.length);
      window.sessionStorage.setItem('teko-admin-route-base', routeBase);
    }
  }

  return <QueryClientProvider client={queryClient}><WouterRouter base={routeBase}><Router /></WouterRouter></QueryClientProvider>;
}

export default App;
