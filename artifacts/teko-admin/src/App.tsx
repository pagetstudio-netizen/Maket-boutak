import { useEffect, useState, type FormEvent } from 'react';
import { QueryClient, QueryClientProvider, useQueryClient } from '@tanstack/react-query';
import { Link, Route, Switch, useLocation, Router as WouterRouter } from 'wouter';
import {
  Activity, AlertCircle, ArrowRight, BadgeCheck, BarChart3, Bell, Check,
  CreditCard, Download, FileSearch, Fingerprint, LayoutDashboard, LockKeyhole, LogOut,
  Menu, PanelTop, Power, RefreshCw, Search, Shield, ShieldAlert, ShieldCheck, Ban,
  Share2, Store, ShoppingBag, Users, Wallet, X, Smartphone, Upload, Megaphone, Palette, Headset, Gift,
  Plus, RotateCcw, Save, CalendarDays, CircleDollarSign,
} from 'lucide-react';
import PromotionsPage from './components/PromotionsPage';
import VisualIdentityPage from './components/VisualIdentityPage';
import PaymentSettingsPage from './components/PaymentSettingsPage';
import PaymentProvidersPage from './components/PaymentProvidersPage';
import TransactionsPage from './components/TransactionsPage';
import PlatformControlsPage from './components/PlatformControlsPage';
import SupportContactSettingsPage from './components/SupportContactSettingsPage';
import ReferralSettingsPage from './components/ReferralSettingsPage';
import AdminNegotiationsSection from './components/AdminNegotiationsSection';
import ReferralWalletsPage from './components/ReferralWalletsPage';
import CloudflareTurnstile from './components/CloudflareTurnstile';
import SellerAdsManagementPage from './components/SellerAdsManagementPage';
import RefundsPage from './components/RefundsPage';
import AdminUserDetailsPage from './components/AdminUserDetailsPage';
import AdminShopDetailsPage from './components/AdminShopDetailsPage';
import KycDetailPage from './components/KycDetailPage';
import NotificationComposer from './components/NotificationComposer';
import {
  useAdminLogin, useGetAdminSession, useAdminLogout, useGetAdminDashboard, useGetAdminTurnstileConfig,
  useUpdateAdminDashboardCommissionSettings, useResetAdminDashboardStatistics,
  useListAdminUsers, useSetAdminUserStatus, useSetAdminUserReferralCode, useListAdminShops, useSetAdminShopStatus,
  useGetAdminUserReferrals,
  useListAdminProducts, useSetAdminProductStatus, useListAdminOrders, useSetAdminOrderPayment,
  useGetAdminFinance, useListAdminWithdrawals, useSetAdminWithdrawalStatus,
  useListAdminReports, useSetAdminReportStatus, useListAdminKyc, useReviewAdminKyc,
  useGetAdminKycFile, useListAdminCertifications, useConfirmAdminCertificationPayment,
  useListAdminAuditEvents, useListAdminNotifications, useMarkAdminNotificationRead,
  useListAdminAccounts, useCreateAdminAccount, useUpdateAdminAccountRole, useListAdminRefunds,
  useListAdminSecurityEvents, useListAdminIpBlocks, useCreateAdminIpBlock, useUnblockAdminIp,
  useListAdminSecurityDevices, useListAdminSecurityDeviceEvents, useListAdminSecurityRisks,
  useListAdminFinanceTransactions, useListAdminWithdrawalAccounts, useSaveAdminWithdrawalAccount,
  useAdjustAdminSellerBalance,
  useGetAdminPanelAccess,
  useGetAdminShareConfig, useGetAdminShareStats, useUpdateAdminShareConfig,
  useGetAdminAppUpdatePolicy, useUpdateAdminAppUpdatePolicy, useGetAdminAppUpdateStats,
  useUploadAdminAppUpdateBanner,
  getGetAdminSessionQueryKey, getGetAdminDashboardQueryKey,
  getGetAdminPanelAccessQueryKey,
  getGetAdminShareConfigQueryKey, getGetAdminShareStatsQueryKey,
  getGetAdminAppUpdatePolicyQueryKey, getGetAdminAppUpdateStatsQueryKey,
  getListAdminUsersQueryKey, getListAdminShopsQueryKey, getListAdminProductsQueryKey,
  getGetAdminUserReferralsQueryKey,
  getListAdminOrdersQueryKey, getGetAdminFinanceQueryKey, getListAdminWithdrawalsQueryKey,
  getListAdminReportsQueryKey, getListAdminKycQueryKey, getListAdminCertificationsQueryKey,
  getListAdminAuditEventsQueryKey, getGetAdminKycFileQueryKey,
  getListAdminNotificationsQueryKey,
  getListAdminAccountsQueryKey, getListAdminRefundsQueryKey,
  getListAdminSecurityEventsQueryKey, getListAdminIpBlocksQueryKey,
  getListAdminSecurityDevicesQueryKey, getListAdminSecurityDeviceEventsQueryKey, getListAdminSecurityRisksQueryKey,
  getListAdminFinanceTransactionsQueryKey, getListAdminWithdrawalAccountsQueryKey,
  setAuthTokenGetter,
} from '@workspace/api-client-react';
import type {
  AdminAccount, AdminAuditEvent, AdminCertification, AdminFinanceTransaction, AdminIpBlock,
  AdminNotification, AdminReport, AdminSecurityEvent, AdminSecurityDevice, AdminSecurityDeviceEvent, AdminSecurityRisk, AdminSession, AdminWithdrawal,
  AdminWithdrawalAccount,
  AdminShareConfig,
  AdminAppUpdatePolicyInput,
} from '@workspace/api-client-react';
import logo from '@/assets/teko-logo.png';

const ADMIN_SESSION_TOKEN_PATTERN = /^[A-Za-z0-9_-]{32,128}$/;

let adminAuthToken: string | null = null;

function storeAdminToken(token: string) {
  adminAuthToken = ADMIN_SESSION_TOKEN_PATTERN.test(token) ? token : null;
}

function clearAdminToken() {
  adminAuthToken = null;
}

setAuthTokenGetter(() => adminAuthToken);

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
  { title: 'Bannières et promotions', href: '/promotions', icon: Megaphone, group: 'Marketplace' },
  { title: 'Publicité vendeurs', href: '/seller-ads', icon: Megaphone, group: 'Marketplace' },
  { title: 'Commandes', href: '/orders', icon: PanelTop, group: 'Marketplace' },
  { title: 'Finance', href: '/finance', icon: BarChart3, group: 'Trésorerie' },
  { title: 'Transactions', href: '/transactions', icon: Activity, group: 'Trésorerie' },
  { title: 'Remboursements', href: '/refunds', icon: CreditCard, group: 'Trésorerie' },
  { title: 'Retraits', href: '/withdrawals', icon: Wallet, group: 'Trésorerie' },
  { title: 'Wallets parrainage', href: '/referral-wallets', icon: Gift, group: 'Trésorerie' },
  { title: 'Pays et opérateurs', href: '/payments', icon: CreditCard, group: 'Trésorerie' },
  { title: 'Prestataires de paiement', href: '/payment-providers', icon: CreditCard, group: 'Trésorerie' },
  { title: 'Sécurité et appareils', href: '/security', icon: ShieldAlert, group: 'Sécurité' },
  { title: 'Partage et liens', href: '/sharing', icon: Share2, group: 'Configuration' },
  { title: 'Gestion des versions', href: '/versions', icon: Smartphone, group: 'Configuration' },
  { title: 'Identité visuelle', href: '/visual-identity', icon: Palette, group: 'Configuration' },
  { title: 'Contrôle de la plateforme', href: '/platform-controls', icon: Power, group: 'Configuration' },
  { title: 'Service client', href: '/support-settings', icon: Headset, group: 'Configuration' },
  { title: 'Parrainage et récompenses', href: '/referral-settings', icon: Gift, group: 'Configuration' },
  { title: 'Signalements', href: '/reports', icon: AlertCircle, group: 'Confiance & conformité' },
  { title: 'Vérifications KYC', href: '/kyc', icon: Fingerprint, group: 'Confiance & conformité' },
  { title: 'Certifications', href: '/certifications', icon: BadgeCheck, group: 'Confiance & conformité' },
  { title: 'Journal d’audit', href: '/activity', icon: Activity, group: 'Confiance & conformité' },
  { title: 'Administrateurs', href: '/admins', icon: ShieldCheck, group: 'Confiance & conformité' },
];
const customAdminPermissionSections = [
  { key: 'dashboard', label: 'Vue d’ensemble', canManage: true },
  { key: 'notifications', label: 'Notifications', canManage: true },
  { key: 'users', label: 'Comptes', canManage: true },
  { key: 'shops', label: 'Boutiques', canManage: true },
  { key: 'products', label: 'Produits', canManage: true },
  { key: 'promotions', label: 'Bannières et promotions', canManage: true },
  { key: 'seller_ads', label: 'Publicité vendeurs', canManage: true },
  { key: 'orders', label: 'Commandes', canManage: true },
  { key: 'finance', label: 'Finance', canManage: true },
  { key: 'refunds', label: 'Remboursements', canManage: true },
  { key: 'withdrawals', label: 'Retraits', canManage: true },
  { key: 'referral_wallets', label: 'Wallets parrainage', canManage: true },
  { key: 'payments', label: 'Pays et opérateurs', canManage: true },
  { key: 'payment_providers', label: 'Prestataires de paiement', canManage: true },
  { key: 'security', label: 'Sécurité et appareils', canManage: true },
  { key: 'sharing', label: 'Partage et liens', canManage: true },
  { key: 'versions', label: 'Gestion des versions', canManage: true },
  { key: 'visual_identity', label: 'Identité visuelle', canManage: true },
  { key: 'platform_controls', label: 'Contrôle de la plateforme', canManage: true },
  { key: 'support_settings', label: 'Service client', canManage: true },
  { key: 'referral_settings', label: 'Parrainage et récompenses', canManage: true },
  { key: 'reports', label: 'Signalements', canManage: true },
  { key: 'kyc', label: 'Vérifications KYC', canManage: true },
  { key: 'certifications', label: 'Certifications', canManage: true },
  { key: 'activity', label: 'Journal d’audit', canManage: false },
] as const;
const rolePermissions: Record<string, string[]> = {
  super_admin: ['*'],
  operations: ['dashboard.read', 'shops.read', 'shops.manage', 'products.read', 'products.manage', 'orders.read', 'reports.read', 'reports.manage', 'audit.read', 'security.read', 'referral_wallets.manage'],
  finance: ['dashboard.read', 'orders.read', 'finance.read', 'finance.manage', 'withdrawals.read', 'withdrawals.manage', 'certifications.read', 'certifications.manage', 'audit.read', 'referral_wallets.manage'],
  kyc_reviewer: ['dashboard.read', 'kyc.read', 'kyc.manage', 'audit.read', 'referral_wallets.manage'],
  auditor: ['dashboard.read', 'users.read', 'shops.read', 'products.read', 'orders.read', 'finance.read', 'withdrawals.read', 'reports.read', 'kyc.read', 'certifications.read', 'audit.read', 'security.read', 'referral_wallets.manage'],
};
const pageReadPermission: Record<string, string> = {
  '/notifications': 'dashboard.read', '/users': 'users.read', '/shops': 'shops.read',
  '/products': 'products.read', '/orders': 'orders.read', '/finance': 'finance.read',
  '/transactions': 'finance.read',
  '/promotions': 'admins.manage',
  '/seller-ads': 'finance.read',
  '/refunds': 'finance.read', '/withdrawals': 'withdrawals.read', '/reports': 'reports.read', '/kyc': 'kyc.read',
  '/certifications': 'certifications.read', '/activity': 'audit.read', '/admins': 'admins.manage',
  '/security': 'security.read',
  '/sharing': 'admins.manage',
  '/versions': 'admins.manage',
  '/visual-identity': 'admins.manage',
  '/platform-controls': 'admins.manage',
  '/support-settings': 'admins.manage',
  '/referral-settings': 'admins.manage',
  '/payments': 'finance.read',
  '/payment-providers': 'finance.read',
  '/referral-wallets': 'referral_wallets.manage',
};
const pageManagePermission: Record<string, string> = {
  '/users': 'users.manage', '/shops': 'shops.manage', '/products': 'products.manage',
  '/promotions': 'admins.manage',
  '/seller-ads': 'finance.manage',
  '/orders': 'finance.manage', '/finance': 'finance.manage', '/transactions': 'finance.manage', '/withdrawals': 'withdrawals.manage',
  '/refunds': 'finance.manage', '/reports': 'reports.manage', '/kyc': 'kyc.manage', '/certifications': 'certifications.manage', '/admins': 'admins.manage',
  '/security': 'security.manage',
  '/sharing': 'admins.manage',
  '/versions': 'admins.manage',
  '/visual-identity': 'admins.manage',
  '/platform-controls': 'admins.manage',
  '/support-settings': 'admins.manage',
  '/referral-settings': 'admins.manage',
  '/payments': 'finance.manage',
  '/payment-providers': 'finance.manage',
  '/referral-wallets': 'referral_wallets.manage',
};
const customPageReadPermission: Record<string, string> = {
  '/': 'dashboard.read',
  '/notifications': 'notifications.read',
  '/users': 'users.read',
  '/shops': 'shops.read',
  '/products': 'products.read',
  '/promotions': 'promotions.read',
  '/seller-ads': 'seller_ads.read',
  '/orders': 'orders.read',
  '/finance': 'finance.read',
  '/transactions': 'finance.read',
  '/refunds': 'refunds.read',
  '/withdrawals': 'withdrawals.read',
  '/referral-wallets': 'referral_wallets.read',
  '/payments': 'payments.read',
  '/payment-providers': 'payment_providers.read',
  '/security': 'security.read',
  '/sharing': 'sharing.read',
  '/versions': 'versions.read',
  '/visual-identity': 'visual_identity.read',
  '/platform-controls': 'platform_controls.read',
  '/support-settings': 'support_settings.read',
  '/referral-settings': 'referral_settings.read',
  '/reports': 'reports.read',
  '/kyc': 'kyc.read',
  '/certifications': 'certifications.read',
  '/activity': 'activity.read',
};
const customPageManagePermission: Record<string, string> = {
  '/': 'dashboard.manage',
  '/notifications': 'notifications.manage',
  '/users': 'users.manage',
  '/shops': 'shops.manage',
  '/products': 'products.manage',
  '/promotions': 'promotions.manage',
  '/seller-ads': 'seller_ads.manage',
  '/orders': 'orders.manage',
  '/finance': 'finance.manage',
  '/transactions': 'finance.manage',
  '/refunds': 'refunds.manage',
  '/withdrawals': 'withdrawals.manage',
  '/referral-wallets': 'referral_wallets.manage',
  '/payments': 'payments.manage',
  '/payment-providers': 'payment_providers.manage',
  '/security': 'security.manage',
  '/sharing': 'sharing.manage',
  '/versions': 'versions.manage',
  '/visual-identity': 'visual_identity.manage',
  '/platform-controls': 'platform_controls.manage',
  '/support-settings': 'support_settings.manage',
  '/referral-settings': 'referral_settings.manage',
  '/reports': 'reports.manage',
  '/kyc': 'kyc.manage',
  '/certifications': 'certifications.manage',
};
const hasPermission = (role: string, permission: string, assignedPermissions?: string[] | null) => (
  role === 'custom'
    ? Boolean(assignedPermissions?.includes(permission))
    : rolePermissions[role]?.includes('*') || rolePermissions[role]?.includes(permission) || false
);
const canReadPage = (role: string, href: string, assignedPermissions?: string[] | null) => (
  role === 'custom'
    ? hasPermission(role, customPageReadPermission[href] || '', assignedPermissions)
    : href === '/' || hasPermission(role, pageReadPermission[href] || 'dashboard.read', assignedPermissions)
);
const canManagePage = (role: string, href: string, assignedPermissions?: string[] | null) => (
  hasPermission(role, role === 'custom'
    ? customPageManagePermission[href] || ''
    : pageManagePermission[href] || '', assignedPermissions)
);
const canManageDashboardSettings = (role: string, assignedPermissions?: string[] | null) => (
  hasPermission(role, 'finance.manage', assignedPermissions)
);

const pageMeta: Record<string, { title: string; subtitle: string; kicker: string }> = {
  '/notifications': { title: 'Notifications', subtitle: 'Suivre les demandes et événements qui attendent une revue.', kicker: 'Boîte de réception administrateur' },
  '/users': { title: 'Comptes', subtitle: 'Rechercher les membres et suivre l’état de leurs accès.', kicker: 'Annuaire marketplace' },
  '/shops': { title: 'Boutiques', subtitle: 'Modérer la présence des vendeurs sur le marché.', kicker: 'Revue des vendeurs' },
  '/products': { title: 'Produits', subtitle: 'Examiner les fiches publiées et les mises en attente.', kicker: 'Catalogue' },
  '/orders': { title: 'Commandes', subtitle: 'Inspecter les commandes et leurs références de paiement.', kicker: 'Opérations de commande' },
  '/finance': { title: 'Finance', subtitle: 'Lire les flux de paiement, commissions, remboursements et soldes.', kicker: 'Contrôle financier' },
  '/transactions': { title: 'Transactions', subtitle: 'Suivre les payins et payouts, vérifier les statuts fournisseurs et consulter les réponses API.', kicker: 'Suivi des opérations' },
  '/security': { title: 'Sécurité et appareils', subtitle: 'Examiner les connexions, appareils associés et risques de comptes ou commandes.', kicker: 'Surveillance & protection' },
  '/sharing': { title: 'Partage et liens', subtitle: 'Configurer les liens de boutique et suivre leur ouverture dans TEKO.', kicker: 'Configuration des liens publics' },
  '/versions': { title: 'Gestion des versions', subtitle: 'Définir les versions minimales et suivre les installations Android et iOS.', kicker: 'Mises à jour de TEKO' },
  '/visual-identity': { title: 'Identité visuelle', subtitle: 'Contrôler les icônes natives et les éléments visuels distribués à distance.', kicker: 'Configuration de la marque TEKO' },
  '/platform-controls': { title: 'Contrôle de la plateforme', subtitle: 'Suspendre temporairement une fonction et communiquer le motif aux utilisateurs.', kicker: 'Disponibilité des services TEKO' },
  '/support-settings': { title: 'Service client', subtitle: 'Modifier les coordonnées publiques et les moyens de contact proposés aux clients.', kicker: 'Assistance TEKO' },
  '/referral-settings': { title: 'Parrainage et récompenses', subtitle: 'Modifier la prime en Teko coins, le minimum de conversion et son taux en FCFA.', kicker: 'Programme de parrainage TEKO' },
  '/referral-wallets': { title: 'Wallets de parrainage', subtitle: 'Consulter et ajuster les soldes en Teko coins et en FCFA des clients et vendeurs.', kicker: 'Soldes de parrainage' },
  '/payments': { title: 'Pays, opérateurs et frais', subtitle: 'Configurer les moyens déclarés, leurs limites et les frais de la marketplace.', kicker: 'Configuration des paiements' },
  '/payment-providers': { title: 'Prestataires de paiement', subtitle: 'Choisir le routage par opérateur et vérifier les références des transactions.', kicker: 'Routage des paiements' },
  '/promotions': { title: 'Gestion des bannières et promotions', subtitle: 'Gérer les visuels, les destinations et l’ordre du carrousel d’accueil mobile.', kicker: 'Carrousel de l’accueil' },
  '/seller-ads': { title: 'Publicité vendeurs', subtitle: 'Ajuster les tarifs et traiter les demandes après vérification manuelle du paiement.', kicker: 'Campagnes sponsorisées' },
  '/refunds': { title: 'Remboursements', subtitle: 'Consulter le paiement encaissé et envoyer le payout via la route de retrait configurée.', kicker: 'Remboursement client' },
  '/withdrawals': { title: 'Retraits', subtitle: 'Examiner les demandes, y compris les retraits prestataire en attente de validation.', kicker: 'File de paiement' },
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
  pending: 'En attente', pending_review: 'À vérifier', pending_payment: 'Paiement attendu', published: 'Publié', paused: 'Suspendu',
  rejected: 'Refusé', active: 'Actif', disabled: 'Désactivé', paid: 'Payé', failed: 'Échec',
  refunded: 'Remboursé', requested: 'Demandé', processing: 'En traitement', completed: 'Terminé',
  removed: 'Retiré',
  manual_pending: 'À rembourser',
  order_credit: 'Crédit commande', order_refund: 'Débit remboursement',
  withdrawal_reserve: 'Retrait réservé', withdrawal_release: 'Retrait libéré',
  admin_adjustment: 'Ajustement administrateur',
  custom: 'Droits personnalisés',
  investigating: 'En examen', resolved: 'Résolu', dismissed: 'Classé', approved: 'Validé',
  expired: 'Expiré', cancelled: 'Annulé', draft: 'Brouillon',
};
const statusLabel = (status: unknown) => labelMap[String(status)] ?? titleCase(status);
const statusClass = (status: unknown) => {
  const v = String(status).toLowerCase();
  if (['active', 'published', 'paid', 'completed', 'approved', 'resolved'].includes(v)) return 'status-good';
  if (['pending', 'pending_review', 'pending_payment', 'requested', 'processing', 'investigating', 'draft'].includes(v)) return 'status-warn';
  if (['disabled', 'rejected', 'failed', 'refunded', 'dismissed', 'cancelled', 'removed'].includes(v)) return 'status-bad';
  return 'status-neutral';
};
const friendlyError = (error: unknown) => {
  const value = error as { message?: string; status?: number; data?: { message?: string; error?: string }; response?: { status?: number; data?: { message?: string; error?: string } } };
  const status = value?.status ?? value?.response?.status;
  const payload = value.data ?? value.response?.data;
  if (payload?.error === 'IP_BLOCKED' && payload.message) return payload.message;
  if (payload?.error?.startsWith('TURNSTILE_') && payload.message) return payload.message;
  if (status === 401 || status === 403) return 'Accès refusé. Vérifiez votre session et vos habilitations.';
  return payload?.message ?? payload?.error ?? value?.message ?? 'Le service est momentanément indisponible.';
};

function StatePanel({ mode, onRetry }: { mode: 'loading' | 'error' | 'empty'; onRetry?: () => void }) {
  if (mode === 'loading') return <div className="surface">{Array.from({ length: 5 }, (_, index) => <div className="skeleton-row" key={index}>{Array.from({ length: 4 }, (_, cell) => <div className="skeleton" key={cell} />)}</div>)}</div>;
  if (mode === 'error') return <div className="surface error-state"><div className="empty-mark"><ShieldAlert size={19} /></div><h3>Impossible de charger ces données</h3><p>Le service est indisponible ou votre rôle ne permet pas cette lecture.</p>{onRetry && <button className="btn" onClick={onRetry} data-testid="button-retry"><RefreshCw size={13} /> Réessayer</button>}</div>;
  return <div className="surface empty-state"><div className="empty-mark"><FileSearch size={19} /></div><h3>Aucun résultat à afficher</h3><p>La réponse de l’API ne contient aucun enregistrement pour ces critères.</p></div>;
}

function Login({ onLoggedIn, sessionLoading }: { onLoggedIn: (session: AdminSession) => void; sessionLoading: boolean }) {
  const login = useAdminLogin();
  const turnstileConfig = useGetAdminTurnstileConfig({ query: { retry: false } });
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [turnstileToken, setTurnstileToken] = useState('');
  const [turnstileReset, setTurnstileReset] = useState(0);
  const configReady = turnstileConfig.isSuccess;
  const turnstileEnabled = turnstileConfig.data?.enabled === true;
  const submit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!configReady || (turnstileEnabled && !turnstileToken)) return;
    setError('');
    login.mutate({ data: {
      email: email.trim(),
      password,
      ...(turnstileEnabled ? { turnstileToken } : {}),
    } }, {
      onSuccess: (session) => {
        storeAdminToken(session.token);
        onLoggedIn(session);
      },
      onError: (reason) => {
        setError(friendlyError(reason));
        setTurnstileToken('');
        setTurnstileReset((value) => value + 1);
      },
    });
  };
  return <main className="auth-wrap">
    <section className="auth-story">
      <div className="auth-brand"><img src={logo} alt="TEKO" /><span>Console<br />Administration</span></div>
      <div className="auth-message"><span className="eyebrow">Espace sécurisé</span><h1>Bienvenue<br />sur TEKO.</h1><p>Connectez-vous pour continuer.</p></div>
      <div className="auth-footer">TEKO</div>
    </section>
    <section className="auth-panel"><form className="auth-form" onSubmit={submit}>
      <span className="eyebrow">Connexion sécurisée</span><h2>Bienvenue</h2><p>Saisissez vos identifiants pour continuer.</p>
      <label className="form-label" htmlFor="admin-email">Adresse e-mail</label><input id="admin-email" className="field" type="email" autoComplete="username" required maxLength={254} value={email} onChange={(event) => setEmail(event.target.value)} placeholder="nom@teko.tg" data-testid="input-email" />
      <label className="form-label" htmlFor="admin-password">Mot de passe</label><input id="admin-password" className="field" type="password" autoComplete="current-password" required minLength={8} maxLength={200} value={password} onChange={(event) => setPassword(event.target.value)} placeholder="Votre mot de passe" data-testid="input-password" />
      {turnstileEnabled && turnstileConfig.data?.siteKey && <CloudflareTurnstile
        key={turnstileReset}
        siteKey={turnstileConfig.data.siteKey}
        action="admin_login"
        onToken={setTurnstileToken}
      />}
      {turnstileConfig.isError && <div className="form-error" role="alert">La configuration de sécurité est indisponible. Réessayez avant de vous connecter.</div>}
      {error && <div role="alert" className="form-error">{error}</div>}
      <button className="btn btn-primary" style={{ width: '100%', marginTop: 22, padding: 12 }} disabled={login.isPending || sessionLoading || !configReady || (turnstileEnabled && !turnstileToken)} data-testid="button-login">{login.isPending || sessionLoading ? 'Vérification en cours…' : 'Ouvrir la session'} <ArrowRight size={14} /></button>
    </form></section>
  </main>;
}

type ActionDraft = { id: string; entity: string; title: string; status: string; current?: string; requiresReference?: boolean; customPermissions?: string[] };
type ReferralCodeEditTarget = { id: string; name: string; inviteCode: string | null };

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

function Dashboard({ onNavigate, canManageFinance }: { onNavigate: (href: string) => void; canManageFinance: boolean }) {
  const today = new Date();
  const toDateDefault = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [range, setRange] = useState({ fromDate: '', toDate: '' });
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [paymentFee, setPaymentFee] = useState('');
  const [withdrawalFee, setWithdrawalFee] = useState('');
  const [resetConfirm, setResetConfirm] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [formError, setFormError] = useState('');
  const queryClient = useQueryClient();
  const queryParams = { fromDate: range.fromDate || undefined, toDate: range.toDate || undefined };
  const dashboard = useGetAdminDashboard(queryParams, { query: { queryKey: getGetAdminDashboardQueryKey(queryParams) } });
  const updateSettings = useUpdateAdminDashboardCommissionSettings();
  const resetStatistics = useResetAdminDashboardStatistics();
  const data = dashboard.data;
  const values = data?.series ?? [];
  const maxOrders = Math.max(1, ...values.map((point) => point.orders));
  const maxGross = Math.max(1, ...values.map((point) => point.grossXof));
  const totals = data?.totals;
  const count = (value?: number) => dashboard.isLoading || dashboard.isFetching ? '—' : new Intl.NumberFormat('fr-FR').format(value ?? 0);
  const xof = (value?: number) => dashboard.isLoading || dashboard.isFetching ? '—' : money(value ?? 0);
  const saveSettings = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const paymentProviderFeePercent = Number(paymentFee);
    const withdrawalProviderFeePercent = Number(withdrawalFee);
    if (![paymentProviderFeePercent, withdrawalProviderFeePercent].every((value) => Number.isFinite(value) && value >= 0 && value <= 100)) {
      setFormError('Les deux taux doivent être compris entre 0 et 100 %.');
      return;
    }
    setFormError('');
    updateSettings.mutate({ data: { paymentProviderFeePercent, withdrawalProviderFeePercent } }, {
      onSuccess: async () => {
        await queryClient.invalidateQueries({ queryKey: getGetAdminDashboardQueryKey() });
        setSettingsOpen(false);
        setFeedback('Estimations prestataires mises à jour.');
      },
      onError: (error) => setFormError(friendlyError(error)),
    });
  };
  const resetDisplay = () => {
    resetStatistics.mutate(undefined, {
      onSuccess: async (result) => {
        await queryClient.invalidateQueries({ queryKey: getGetAdminDashboardQueryKey() });
        setFromDate('');
        setToDate('');
        setRange({ fromDate: '', toDate: '' });
        setResetConfirm(false);
        setFeedback(`Nouvelle base statistique depuis le ${date(result.resetAt)}. Aucun compte ni mouvement financier n’a été supprimé.`);
      },
      onError: (error) => {
        setResetConfirm(false);
        setFeedback(`Réinitialisation impossible : ${friendlyError(error)}`);
      },
    });
  };
  const submitRange = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (fromDate && toDate && fromDate > toDate) {
      setFeedback('La date de début doit être antérieure à la date de fin.');
      return;
    }
    setFeedback('');
    setRange({ fromDate, toDate });
  };
  const metrics = [
    { name: 'Utilisateurs', value: totals?.users, note: 'Clients et vendeurs inscrits · admins exclus', icon: Users },
    { name: 'Vendeurs', value: totals?.sellers, note: 'Comptes vendeur inscrits dans la période', icon: Store },
    { name: 'Utilisateurs actifs', value: totals?.activeUsers, note: 'Comptes client / vendeur ayant utilisé l’application dans la période', icon: Activity },
    { name: 'Acheteurs payants', value: totals?.payingBuyers, note: 'Commandes payées, non totalement remboursées', icon: CreditCard },
    { name: 'Vendeurs actifs', value: totals?.activeSellers, note: 'Commande payée + boutique publique', icon: Store },
    { name: 'Commandes', value: totals?.orders, note: `${count(totals?.completedOrders)} terminées · ${count(totals?.cancelledOrders)} annulées`, icon: ShoppingBag },
    { name: 'Boutiques publiées', value: totals?.publishedShops, note: `${count(totals?.products)} produits · ${count(totals?.shops)} boutiques au total`, icon: Store },
    { name: 'Paiements reçus', value: totals?.paymentsReceivedXof, currency: true, note: 'XOF · commandes payées, remboursements complets exclus', icon: CircleDollarSign },
    { name: 'Retraits terminés', value: totals?.completedWithdrawalsXof, currency: true, note: 'XOF uniquement · retraits complétés', icon: Wallet },
  ];
  return <div className="dashboard-page">
    <div className="page-head"><div><span className="eyebrow">Poste de contrôle · TEKO</span><h1>Bonjour, équipe.</h1><p>Activité marketplace et revenus constatés sur la période sélectionnée.</p></div><div className="dashboard-range-caption"><CalendarDays size={15} />{data?.range?.fromDate ? `${data.range.fromDate} — ${data.range.toDate ?? 'jusqu’à aujourd’hui'}` : data?.range?.resetAt ? `Depuis la remise à zéro · ${date(data.range.resetAt)}` : data?.range?.toDate ? `Depuis le début — ${data.range.toDate}` : 'Depuis le début'}</div></div>
    <form className="dashboard-filter surface" onSubmit={submitRange} data-testid="dashboard-date-filter">
      <label htmlFor="dashboard-from">Du <input id="dashboard-from" className="field" type="date" max={toDateDefault} value={fromDate} onChange={(event) => setFromDate(event.target.value)} data-testid="input-dashboard-from-date" /></label>
      <label htmlFor="dashboard-to">Au <input id="dashboard-to" className="field" type="date" max={toDateDefault} value={toDate} onChange={(event) => setToDate(event.target.value)} data-testid="input-dashboard-to-date" /></label>
      <button type="submit" className="btn btn-primary" data-testid="button-apply-dashboard-range">Appliquer la période</button>
      <div className="dashboard-presets" aria-label="Raccourcis de période">
        <button type="button" className="btn btn-small" data-testid="button-range-all-time" onClick={() => {
          setFromDate(''); setToDate(''); setRange({ fromDate: '', toDate: '' }); setFeedback('');
        }}>Depuis le début</button>
        {[7, 30, 90].map((days) => <button type="button" className="btn btn-small" key={days} data-testid={`button-range-${days}-days`} onClick={() => {
          const end = new Date();
          const start = new Date(end);
          start.setDate(end.getDate() - (days - 1));
          const fmt = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
          const next = { fromDate: fmt(start), toDate: fmt(end) };
          setFromDate(next.fromDate); setToDate(next.toDate); setRange(next); setFeedback('');
        }}>{days} jours</button>)}
      </div>
    </form>
    {feedback && <div className="dashboard-feedback" role="status" data-testid="dashboard-feedback">{feedback}</div>}
    {dashboard.isError && <div className="page-error" role="alert">{friendlyError(dashboard.error)} <button className="btn btn-small" onClick={() => dashboard.refetch()} data-testid="button-retry-dashboard">Réessayer</button></div>}
    <section className="dashboard-block" aria-labelledby="marketplace-totals-title">
      <div className="dashboard-block-head"><div><span className="eyebrow">Activité réelle</span><h2 id="marketplace-totals-title">Marketplace</h2><p>Créations dans la période ; comptes administrateurs exclus.</p></div></div>
      {dashboard.isLoading && !data ? <div className="metric-grid">{Array.from({ length: 8 }, (_, index) => <div className="surface metric dashboard-skeleton" key={index}><div className="skeleton" /><div className="skeleton" /><div className="skeleton" /></div>)}</div> : data ? <div className="metric-grid">{metrics.map((item) => <div className="surface metric dashboard-metric" key={item.name} data-testid={`dashboard-metric-${item.name.toLowerCase().replaceAll(' ', '-')}`}><span className="metric-label">{item.name}</span><span className="metric-value">{item.currency ? xof(item.value) : count(item.value)}</span><span className="metric-foot">{item.note}</span><item.icon size={16} aria-hidden="true" /></div>)}</div> : !dashboard.isError ? <div className="surface empty-state" data-testid="dashboard-empty"><h3>Aucune donnée pour cette période</h3><p>Choisissez une autre plage de dates.</p></div> : null}
    </section>
    <section className="surface section-card dashboard-finance" aria-labelledby="dashboard-finance-title">
        <div className="section-title"><div><span className="eyebrow">Revenus & frais</span><h2 id="dashboard-finance-title">Commissions et coûts estimés</h2><p>Le net est une estimation après coûts prestataires, pas un solde comptable.</p></div>{canManageFinance && <button type="button" className="btn btn-small" disabled={!data || updateSettings.isPending} onClick={() => {
        setPaymentFee(String(data?.commissionSettings.paymentProviderFeePercent ?? 0));
        setWithdrawalFee(String(data?.commissionSettings.withdrawalProviderFeePercent ?? 0));
        setFormError(''); setSettingsOpen((open) => !open);
      }} aria-expanded={settingsOpen} aria-controls="provider-fee-settings" data-testid="button-provider-settings"><Plus size={14} /> Frais prestataires</button>}</div>
      <div className="finance-total-grid">
        <div className="finance-total-item"><span>Commissions brutes constatées</span><strong data-testid="dashboard-gross-commissions">{xof(totals?.grossCommissionsXof)}</strong><small>Somme des frais enregistrés ci-dessous</small></div>
        <div className="finance-total-item finance-estimate"><span>Coûts prestataires estimés</span><strong data-testid="dashboard-provider-fees">{xof(totals?.estimatedProviderFeesXof)}</strong><small>Taux appliqués aux paiements électroniques et aux retraits terminés</small></div>
        <div className="finance-total-item finance-net"><span>Commissions nettes estimées</span><strong data-testid="dashboard-net-commissions">{xof(totals?.netCommissionsXof)}</strong><small>Commissions constatées moins coûts prestataires estimés</small></div>
      </div>
      <div className="finance-breakdown">
        <div><span>Protection acheteur enregistrée</span><strong data-testid="dashboard-buyer-protection-fees">{xof(totals?.buyerProtectionFeesXof)}</strong></div>
        <div><span>Frais de collecte vendeur réellement retenus</span><strong data-testid="dashboard-seller-collection-fees">{xof(totals?.sellerCollectionFeesXof)}</strong></div>
        <div><span>Frais de retrait complétés</span><strong data-testid="dashboard-seller-withdrawal-fees">{xof(totals?.sellerWithdrawalFeesXof)}</strong></div>
      </div>
      {settingsOpen && canManageFinance && <form id="provider-fee-settings" className="provider-settings" onSubmit={saveSettings} data-testid="provider-fee-settings-form">
        <div><strong>Hypothèses de coût prestataire</strong><p>Ces taux recalculent les coûts estimés sur toute la période affichée; ils ne modifient pas les transactions. Les paiements cash sont exclus.</p></div>
        <label htmlFor="payment-provider-fee">Paiements électroniques (%)<input id="payment-provider-fee" className="field" type="number" min="0" max="100" step="0.01" required value={paymentFee} onChange={(event) => setPaymentFee(event.target.value)} data-testid="input-payment-provider-fee" /></label>
        <label htmlFor="withdrawal-provider-fee">Retraits complétés (%)<input id="withdrawal-provider-fee" className="field" type="number" min="0" max="100" step="0.01" required value={withdrawalFee} onChange={(event) => setWithdrawalFee(event.target.value)} data-testid="input-withdrawal-provider-fee" /></label>
        {formError && <p className="form-error" role="alert">{formError}</p>}
        <div className="provider-settings-actions"><button className="btn btn-primary" type="submit" disabled={updateSettings.isPending} data-testid="button-save-provider-fees"><Save size={13} />{updateSettings.isPending ? 'Enregistrement…' : 'Enregistrer les taux'}</button><button className="btn" type="button" onClick={() => setSettingsOpen(false)} data-testid="button-cancel-provider-fees">Annuler</button></div>
      </form>}
    </section>
    <section className="dashboard-block" aria-labelledby="dashboard-global-balances-title">
      <div className="dashboard-block-head"><div><span className="eyebrow">État actuel</span><h2 id="dashboard-global-balances-title">Soldes globaux</h2><p>Soldes courants, indépendants de la période sélectionnée.</p></div></div>
      <div className="metric-grid">
        <div className="surface metric dashboard-metric" data-testid="dashboard-metric-seller-total-balance">
          <span className="metric-label">Solde total des vendeurs</span>
          <span className="metric-value">{xof(totals?.sellerTotalBalanceXof)}</span>
          <span className="metric-foot">Somme des soldes actuels des boutiques vendeurs; comptes clients exclus.</span>
          <Wallet size={16} aria-hidden="true" />
        </div>
        <div className="surface metric dashboard-metric" data-testid="dashboard-metric-total-coins">
          <span className="metric-label">Teko coins sur les comptes</span>
          <span className="metric-value">{count(totals?.totalCoinsAcrossAccounts)}</span>
          <span className="metric-foot">Total des coins détenus par les comptes client et vendeur.</span>
          <Gift size={16} aria-hidden="true" />
        </div>
      </div>
    </section>
    <div className="grid-two">
      <section className="surface section-card" aria-labelledby="orders-chart-title"><div className="section-title"><div><h2 id="orders-chart-title">Commandes & volume brut</h2><p>Volume brut distinct des commissions de TEKO</p></div></div>
        {dashboard.isLoading && !data ? <div className="dashboard-chart-skeleton">{[1, 2, 3, 4, 5].map((n) => <div className="skeleton" key={n} />)}</div> : values.length ? <><div className="dashboard-legend"><span><i className="legend-orders" />Commandes</span><span><i className="legend-gross" />Volume brut</span></div><div className="bar-chart" data-testid="dashboard-orders-chart">{values.map((point, index) => <div className="bar-pair" key={point.date} title={`${date(point.date)} · ${point.orders} commandes · ${money(point.grossXof)}`}><div className="bar" style={{ height: `${Math.max(5, point.orders / maxOrders * 83)}%`, animationDelay: `${index * 25}ms` }} /><div className="bar gross" style={{ height: `${Math.max(5, point.grossXof / maxGross * 83)}%`, animationDelay: `${index * 25 + 25}ms` }} /></div>)}</div><div className="chart-labels">{values.filter((_, index) => index === 0 || index === values.length - 1 || index % Math.max(1, Math.floor(values.length / 5)) === 0).map((point) => <span key={point.date}>{new Intl.DateTimeFormat('fr-FR', { day: '2-digit', month: 'short' }).format(new Date(`${point.date}T12:00:00`))}</span>)}</div></> : <div className="dashboard-inline-empty">Aucune série d’activité pour cette période.</div>}
      </section>
      <section className="surface section-card"><div className="section-title"><div><h2>Dernières décisions</h2><p>Extrait du journal d’activité</p></div><button className="btn btn-small" onClick={() => onNavigate('/activity')} data-testid="button-view-dashboard-activity">Tout voir <ArrowRight size={12} /></button></div>
        {dashboard.isLoading && !data ? [1, 2, 3].map((n) => <div className="skeleton" key={n} style={{ height: 32, marginBottom: 13 }} />) : data?.recentActivity?.length ? data.recentActivity.slice(0, 5).map((event) => <AuditRow event={event} key={event.id} />) : <div className="dashboard-inline-empty">Aucune activité récente retournée par le service.</div>}
      </section>
    </div>
    <section className="surface section-card dashboard-queues" aria-labelledby="dashboard-queues-title"><div className="section-title"><div><span className="eyebrow">État actuel</span><h2 id="dashboard-queues-title">Files en attente et abonnements</h2><p>Ces compteurs décrivent les opérations encore ouvertes et les certifications actives ; ils restent à jour indépendamment de la période.</p></div></div>
      <div className="queue-grid">{[
        ['Commandes à traiter', totals?.pendingOrders, '/orders', ShoppingBag],
        ['Paiements à vérifier', totals?.pendingPayments, '/finance', CreditCard],
        ['Remboursements', totals?.pendingRefunds, '/refunds', RotateCcw],
        ['Dossiers KYC', totals?.pendingKyc, '/kyc', Fingerprint],
        ['Signalements', totals?.pendingReports, '/reports', AlertCircle],
        ['Retraits', totals?.pendingWithdrawals, '/withdrawals', Wallet],
      ].map(([label, value, href, Icon]) => { const I = Icon as IconType; return <button type="button" className="queue-item" key={String(label)} onClick={() => onNavigate(String(href))} data-testid={`dashboard-queue-${String(href).replace('/', '')}`}><span><I size={15} />{String(label)}</span><strong>{count(value as number)}</strong><ArrowRight size={13} /></button>; })}
        <div className="queue-item queue-static" data-testid="dashboard-active-certifications"><span><BadgeCheck size={15} />Certifications actives · état actuel</span><strong>{count(totals?.activeCertifications)}</strong></div>
      </div>
    </section>
    <section className="surface dashboard-reset" aria-label="Réinitialisation des statistiques">
      <div><strong>Base de statistiques</strong><p>{data?.range?.resetAt ? `Compteurs affichés depuis le ${date(data.range.resetAt)}.` : 'Les totaux reflètent le début de la plateforme.'} Réinitialiser déplace uniquement la base d’affichage ; les comptes, commandes et données financières restent intacts. Les files en attente et les certifications actives gardent leur état réel.</p></div>
      {canManageFinance && <button type="button" className="btn btn-danger" onClick={() => setResetConfirm(true)} disabled={resetStatistics.isPending} data-testid="button-reset-dashboard-statistics"><RotateCcw size={13} />Réinitialiser les statistiques</button>}
    </section>
    {resetConfirm && <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !resetStatistics.isPending) setResetConfirm(false); }}><div className="modal" role="alertdialog" aria-modal="true" aria-labelledby="reset-dashboard-title" aria-describedby="reset-dashboard-description" data-testid="dialog-reset-dashboard"><h2 id="reset-dashboard-title">Déplacer la base statistique ?</h2><p id="reset-dashboard-description">Cette action remet à zéro uniquement les statistiques affichées à partir de maintenant. Elle ne supprime aucun compte, commande ou mouvement financier. Les files en attente et les certifications actives restent visibles.</p><div className="modal-actions"><button className="btn" type="button" onClick={() => setResetConfirm(false)} disabled={resetStatistics.isPending} data-testid="button-cancel-dashboard-reset">Annuler</button><button className="btn btn-danger" type="button" onClick={resetDisplay} disabled={resetStatistics.isPending} data-testid="button-confirm-dashboard-reset">{resetStatistics.isPending ? 'Réinitialisation…' : 'Confirmer la nouvelle base'}</button></div></div></div>}
  </div>;
}

function AuditRow({ event }: { event: AdminAuditEvent }) {
  const location = [event.city, event.country].filter(Boolean).join(', ');
  const trace = [event.ipAddress, location].filter(Boolean).join(' · ');
  const isReferralCodeChange = event.eventType === 'user_referral_code_updated';
  const isReferralWalletAdjustment = event.eventType === 'admin.referral_wallet_adjusted';
  const eventTitle = isReferralCodeChange
    ? 'Code de parrainage modifié'
    : isReferralWalletAdjustment
      ? 'Wallet de parrainage ajusté'
      : titleCase(event.eventType);
  const codeChange = isReferralCodeChange
    ? ` · ${String(event.data?.previousCode || 'aucun')} → ${String(event.data?.inviteCode || '—')} · Motif : ${String(event.data?.note || '—')}`
    : '';
  const walletAdjustment = isReferralWalletAdjustment
    ? ` · ${event.data?.walletType === 'coins' ? 'Teko coins' : 'Commission FCFA'} · ${String(event.data?.previousBalance ?? '—')} → ${String(event.data?.newBalance ?? '—')} · Motif : ${String(event.data?.note || '—')}`
    : '';
  return <div className="event-row"><span className="event-dot" /><div className="event-copy"><strong>{eventTitle} · {titleCase(event.entityType)}</strong><span>{event.actorName ?? event.actorEmail ?? 'Opérateur'} · référence {event.entityId}{trace ? ` · ${trace}` : ''}{codeChange}{walletAdjustment}</span></div><time className="event-date">{date(event.createdAt)}</time></div>;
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
  const [referralCodeDraft, setReferralCodeDraft] = useState<ReferralCodeEditTarget | null>(null);
  const [referralTeamTarget, setReferralTeamTarget] = useState<ReferralCodeEditTarget | null>(null);
  const [referralCodeError, setReferralCodeError] = useState('');
  const [referralCodeResult, setReferralCodeResult] = useState('');
  const [reason, setReason] = useState('');
  const [reference, setReference] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<'mixx' | 'moov' | 'wallet'>('mixx');
  const [amount, setAmount] = useState('5000');
  const [notice, setNotice] = useState('');
  const [privateFile, setPrivateFile] = useState<{ id: string; kind: 'documentFront' | 'documentBack' | 'selfieWithDocument' } | null>(null);
  const [showMobileNav, setShowMobileNav] = useState(false);
  const [accountDeletionResult, setAccountDeletionResult] = useState('');
  const loginRoute = location === '/login';
  const authenticated = Boolean(session.data?.user);
  const adminRole = session.data?.user.adminRole ?? '';
  const adminPermissions = session.data?.user.adminPermissions ?? null;
  const visibleNavItems = navItems.filter((item) => canReadPage(adminRole, item.href, adminPermissions));
  const firstAllowedRoute = visibleNavItems[0]?.href ?? '/login';
  const userDetailMatch = location.match(/^\/users\/([A-Za-z0-9_-]{1,100})$/);
  const userDetailId = userDetailMatch?.[1] ?? '';
  const shopDetailMatch = location.match(/^\/shops\/([A-Za-z0-9_-]{1,100})$/);
  const shopDetailId = shopDetailMatch?.[1] ?? '';
  const kycDetailMatch = location.match(/^\/kyc\/([A-Za-z0-9_-]{1,100})$/);
  const kycDetailId = kycDetailMatch?.[1] ?? '';
  const accessPage = userDetailId ? '/users' : shopDetailId ? '/shops' : kycDetailId ? '/kyc' : location;
  const activePage = location === '/' || location === '/login' ? location : accessPage;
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
  const setUserReferralCode = useSetAdminUserReferralCode();
  const setShopStatus = useSetAdminShopStatus();
  const setProductStatus = useSetAdminProductStatus();
  const setOrderPayment = useSetAdminOrderPayment();
  const setWithdrawalStatus = useSetAdminWithdrawalStatus();
  const setReportStatus = useSetAdminReportStatus();
  const reviewKyc = useReviewAdminKyc();
  const confirmCertification = useConfirmAdminCertificationPayment();
  const markNotificationRead = useMarkAdminNotificationRead();
  const updateAdminRole = useUpdateAdminAccountRole();
  const busy = [setUserStatus, setUserReferralCode, setShopStatus, setProductStatus, setOrderPayment, setWithdrawalStatus, setReportStatus, reviewKyc, confirmCertification, updateAdminRole].some((mutation) => mutation.isPending);

  useEffect(() => { setSearch(''); setNotice(''); setDraft(null); setReferralCodeDraft(null); setReferralTeamTarget(null); setReferralCodeError(''); setReferralCodeResult(''); setPage(1); setStatusFilter(location === '/refunds' ? 'pending' : 'all'); setRoleFilter('all'); setPaymentFilter('all'); }, [location]);
  useEffect(() => { setPage(1); }, [search, statusFilter, roleFilter, paymentFilter, readFilter]);
  useEffect(() => {
    if (authenticated && location === '/' && !canReadPage(adminRole, '/', adminPermissions)) {
      setLocation(firstAllowedRoute);
    } else if (authenticated && location !== '/' && location !== '/login'
      && !(kycDetailId
        ? canManagePage(adminRole, '/kyc', adminPermissions)
        : canReadPage(adminRole, accessPage, adminPermissions))) {
      setLocation(firstAllowedRoute);
    }
  }, [authenticated, adminRole, adminPermissions, location, accessPage, kycDetailId, firstAllowedRoute, setLocation]);
  useEffect(() => {
    if (session.isError) {
      clearAdminToken();
      if (!loginRoute && location !== '/login') setLocation('/login');
    }
  }, [session.isError, loginRoute, location, setLocation]);
  useEffect(() => {
    if (authenticated && loginRoute) setLocation('/');
  }, [authenticated, loginRoute, setLocation]);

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
  const openReview = (entity: string, id: string, title: string, current = '', customPermissions?: string[]) => {
    let status = '';
    if (entity === 'user') status = current === 'disabled' ? 'active' : 'disabled';
    if (entity === 'shop' || entity === 'product') status = current === 'published' ? 'paused' : 'published';
    if (entity === 'order') status = current === 'paid' ? 'failed' : 'paid';
    if (entity === 'withdrawal') status = 'completed';
    if (entity === 'report') status = 'investigating';
    if (entity === 'kyc') status = 'approved';
    if (entity === 'certification') status = 'payment_verified';
    if (entity === 'admin') status = current.split('|')[0] || 'operations';
    startAction({ entity, id, title, status, current, customPermissions, requiresReference: entity === 'order' || entity === 'withdrawal' || entity === 'certification' });
  };
  const openReferralCodeEditor = (target: ReferralCodeEditTarget) => {
    setNotice('');
    setReferralCodeError('');
    setReferralCodeResult('');
    setReferralCodeDraft(target);
  };
  const openReferralTeam = (target: ReferralCodeEditTarget) => {
    setReferralTeamTarget(target);
  };
  const saveReferralCode = (code: string, note: string) => {
    if (!referralCodeDraft) return;
    const target = referralCodeDraft;
    setReferralCodeError('');
    setUserReferralCode.mutate({ id: target.id, data: { code, note } }, {
      onSuccess: () => {
        invalidateFor('user');
        setReferralCodeDraft(null);
        setReferralCodeResult(`Le code de parrainage de ${target.name} a été mis à jour.`);
      },
      onError: (error) => setReferralCodeError(friendlyError(error)),
    });
  };
  const confirmAction = (selectedStatus: string, selectedActive = true, selectedPermissions: string[] = []) => {
    if (!draft) return;
    const id = draft.id;
    const onSuccess = () => { invalidateFor(draft.entity); setDraft(null); setNotice('Décision transmise et enregistrée.'); };
    const onError = (error: unknown) => { setNotice(friendlyError(error)); };
    if (draft.entity === 'user') setUserStatus.mutate({ id, data: { status: selectedStatus as 'active' | 'disabled', note: reason } }, { onSuccess, onError });
    if (draft.entity === 'shop') setShopStatus.mutate({ id, data: { status: selectedStatus as 'published' | 'paused' | 'rejected', note: reason } }, { onSuccess, onError });
    if (draft.entity === 'product') setProductStatus.mutate({ id, data: { status: selectedStatus as 'published' | 'paused' | 'rejected', note: reason } }, { onSuccess, onError });
    if (draft.entity === 'order') setOrderPayment.mutate({ id, data: { paymentStatus: selectedStatus as 'paid' | 'failed', note: reason, paymentConfirmed: selectedStatus === 'paid', providerReference: reference.trim() || undefined } }, { onSuccess, onError });
    if (draft.entity === 'withdrawal') setWithdrawalStatus.mutate({ id, data: { status: selectedStatus as 'processing' | 'completed' | 'rejected', note: reason, transferConfirmed: selectedStatus === 'completed', transferReference: reference.trim() || undefined } }, { onSuccess, onError });
    if (draft.entity === 'report') setReportStatus.mutate({ id, data: { status: selectedStatus as 'investigating' | 'resolved' | 'dismissed', note: reason } }, { onSuccess, onError });
    if (draft.entity === 'kyc') reviewKyc.mutate({ id, data: { status: selectedStatus as 'approved' | 'rejected', reviewNote: reason } }, { onSuccess, onError });
    if (draft.entity === 'certification') confirmCertification.mutate({ id, data: { paymentMethod, paymentVerified: true, amountXof: Number(amount), providerReference: reference.trim(), note: reason } }, { onSuccess, onError });
    if (draft.entity === 'admin') updateAdminRole.mutate({ id, data: { adminRole: selectedStatus as 'super_admin' | 'operations' | 'finance' | 'kyc_reviewer' | 'auditor' | 'custom', adminPermissions: selectedStatus === 'custom' ? selectedPermissions : undefined, active: selectedActive, note: reason } }, { onSuccess, onError });
  };

  if (panelAccess.isLoading) return <div style={{ minHeight: '100dvh', display: 'grid', placeItems: 'center', color: 'hsl(var(--muted-foreground))' }}><div style={{ width: 260 }}><div className="skeleton" style={{ height: 48, marginBottom: 15 }} /><div className="skeleton" style={{ height: 13, width: '65%' }} /><p style={{ fontSize: 11 }}>Vérification de l’accès administrateur…</p></div></div>;
  if (!panelAllowed) return <NotFoundPage />;
  if ((loginRoute && !authenticated) || (!authenticated && session.isError)) return <Login sessionLoading={session.isLoading} onLoggedIn={(authSession) => {
    queryClient.setQueryData(getGetAdminSessionQueryKey(), { user: authSession.user, expiresAt: authSession.expiresAt });
    const landing = canReadPage(authSession.user.adminRole, '/', authSession.user.adminPermissions)
      ? '/'
      : navItems.find((item) => canReadPage(authSession.user.adminRole, item.href, authSession.user.adminPermissions))?.href ?? '/login';
    setLocation(landing);
  }} />;
  if (session.isLoading || (!authenticated && !session.isError)) return <div style={{ minHeight: '100dvh', display: 'grid', placeItems: 'center', color: 'hsl(var(--muted-foreground))' }}><div style={{ width: 260 }}><div className="skeleton" style={{ height: 48, marginBottom: 15 }} /><div className="skeleton" style={{ height: 13, width: '65%' }} /><p style={{ fontSize: 11 }}>Vérification de la session administrateur…</p></div></div>;

  const pageMetaEntry = userDetailId
    ? { title: 'Dossier du compte', subtitle: 'Coordonnées, accès et activité autorisée pour ce compte.', kicker: 'Comptes TEKO' }
    : shopDetailId
      ? { title: 'Fiche boutique', subtitle: 'Consulter le vendeur, les produits et les décisions de confiance.', kicker: 'Revue des vendeurs' }
    : pageMeta[activePage];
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
    '/refunds': [{ value: 'pending', label: 'À traiter ou vérifier' }, { value: 'completed', label: 'Remboursés' }, { value: 'not_required', label: 'Non dus' }],
    '/withdrawals': [{ value: 'requested', label: 'Demandés' }, { value: 'processing', label: 'En traitement' }, { value: 'pending_review', label: 'À vérifier' }, { value: 'completed', label: 'Terminés' }, { value: 'rejected', label: 'Refusés' }],
    '/reports': [{ value: 'pending', label: 'En attente' }, { value: 'investigating', label: 'En examen' }, { value: 'resolved', label: 'Résolus' }, { value: 'dismissed', label: 'Classés' }],
    '/kyc': [{ value: 'pending', label: 'En attente' }, { value: 'approved', label: 'Validés' }, { value: 'rejected', label: 'Refusés' }],
    '/certifications': [{ value: 'pending_payment', label: 'Paiement attendu' }, { value: 'active', label: 'Actifs' }, { value: 'expired', label: 'Expirés' }, { value: 'cancelled', label: 'Annulés' }],
  };

  return <div className="admin-shell">
    <aside className="sidebar">
      <Link href="/" className="brand"><img src={logo} alt="TEKO" /><span className="brand-copy">Console<br />administration</span></Link>
      {['Pilotage', 'Marketplace', 'Trésorerie', 'Sécurité', 'Configuration', 'Confiance & conformité'].map((group) => {
        const items = visibleNavItems.filter((item) => item.group === group);
        return items.length ? <div key={group}><div className="nav-group">{group}</div>{items.map((item) => <NavLink key={item.href} item={item} current={activePage} />)}</div> : null;
      })}
       <div className="sidebar-bottom"><div style={{ display: 'flex', gap: 9, alignItems: 'center', marginBottom: 14 }}><div style={{ width: 30, height: 30, borderRadius: 9, background: '#ffffff18', display: 'grid', placeItems: 'center', color: '#b8e5c7' }}><ShieldCheck size={15} /></div><div style={{ minWidth: 0 }}><div style={{ fontSize: 11, fontWeight: 700 }}>{session.data?.user.name ?? 'Administrateur'}</div><div style={{ color: '#92a99c', fontSize: 9 }}>{statusLabel(session.data?.user.adminRole ?? 'Console')}</div></div></div><button className="nav-link" style={{ border: 0, background: 'transparent', width: '100%', textAlign: 'left' }} onClick={() => logout.mutate(undefined, { onSuccess: () => { clearAdminToken(); queryClient.clear(); setLocation('/login'); }, onError: (error) => setNotice(friendlyError(error)) })} disabled={logout.isPending} data-testid="button-logout"><LogOut size={15} />{logout.isPending ? 'Fermeture…' : 'Fermer la session'}</button></div>
    </aside>
    <div className="main-area">
      <header className="topbar"><div><span className="crumb">TEKO / {pageMetaEntry?.kicker ?? 'Pilotage'}</span></div><div className="top-actions"><span className="status-pill status-good"><Shield size={11} /> Session active</span><span className="mono" style={{ fontSize: 10, color: 'hsl(var(--muted-foreground))' }}>{statusLabel(session.data?.user.adminRole ?? 'Console')}</span><button className="btn btn-small" onClick={() => setShowMobileNav(!showMobileNav)} aria-label="Afficher le menu" data-testid="button-mobile-menu"><Menu size={14} /></button></div></header>
        {showMobileNav && <nav className="mobile-nav">{visibleNavItems.map((item) => <NavLink key={item.href} item={item} current={activePage} onClick={() => setShowMobileNav(false)} />)}</nav>}
      <main className="content">
          {location === '/' ? <Dashboard canManageFinance={canManageDashboardSettings(adminRole, adminPermissions)} onNavigate={(href) => { if (canReadPage(adminRole, href, adminPermissions)) setLocation(href); }} /> : <>{!kycDetailId && !shopDetailId && <div className="page-head"><div><span className="eyebrow">{pageMetaEntry.kicker}</span><h1>{pageMetaEntry.title}</h1><p>{pageMetaEntry.subtitle}</p></div>{location === '/activity' && <span className="status-pill status-neutral"><LockKeyhole size={10} /> Traçabilité activée</span>}</div>}
          {shopDetailId ? <AdminShopDetailsPage
            shopId={shopDetailId}
            canManageShops={canManagePage(adminRole, '/shops', adminPermissions)}
            canReadProducts={canReadPage(adminRole, '/products', adminPermissions)}
            canManageProducts={canManagePage(adminRole, '/products', adminPermissions)}
            onBack={() => setLocation('/shops')}
          /> : userDetailId ? <AdminUserDetailsPage
            userId={userDetailId}
            canManage={canManagePage(adminRole, '/users', adminPermissions)}
            canViewReferrals={canReadPage(adminRole, '/finance', adminPermissions)}
            canViewLocation={canReadPage(adminRole, '/security', adminPermissions)}
            onBack={() => setLocation('/users')}
            onChangeAccess={(account) => openReview('user', account.id, account.name, account.status)}
            onViewReferrals={openReferralTeam}
            onDeleted={(cleanupPending) => {
              setAccountDeletionResult(cleanupPending
                ? 'Le compte a été supprimé. Certains fichiers sont en attente d’effacement et seront réessayés automatiquement.'
                : 'Le compte et ses fichiers associés ont été supprimés.');
              setLocation('/users');
            }}
          /> : kycDetailId ? <KycDetailPage
            submissionId={kycDetailId}
            onBack={() => setLocation('/kyc')}
            onViewFile={(kind) => setPrivateFile({ id: kycDetailId, kind })}
            onReviewed={() => invalidateFor('kyc')}
          /> : <>
          {pageError && <div className="page-error" role="alert">{pageError}{dataError && <button className="btn btn-small" style={{ marginLeft: 9 }} onClick={onRetry}>Réessayer</button>}</div>}
          {location === '/users' && accountDeletionResult && <div className={accountDeletionResult.includes('attente') ? 'page-error' : 'status-message'} role="status">{accountDeletionResult}</div>}
          {location === '/users' && referralCodeResult && <div className="form-success" role="status" style={{ marginBottom: 14 }}>{referralCodeResult}</div>}
          {location === '/finance' && finance.data && <FinanceTotals totals={finance.data.totals} />}
           {location === '/admins' && <CreateAdminAccountForm />}
                {location === '/transactions' ? <TransactionsPage canManage={canManagePage(adminRole, '/transactions', adminPermissions)} canManageWithdrawals={canManagePage(adminRole, '/withdrawals', adminPermissions)} /> : location === '/seller-ads' ? <SellerAdsManagementPage canManage={canManagePage(adminRole, '/seller-ads', adminPermissions)} /> : location === '/referral-wallets' ? <ReferralWalletsPage canManage={canManagePage(adminRole, '/referral-wallets', adminPermissions)} /> : location === '/payments' ? <PaymentSettingsPage canManage={canManagePage(adminRole, '/payments', adminPermissions)} /> : location === '/payment-providers' ? <PaymentProvidersPage canManage={canManagePage(adminRole, '/payment-providers', adminPermissions)} /> : location === '/promotions' ? <PromotionsPage canManage={canManagePage(adminRole, '/promotions', adminPermissions)} /> : location === '/visual-identity' ? <VisualIdentityPage canManage={canManagePage(adminRole, '/visual-identity', adminPermissions)} /> : location === '/platform-controls' ? <PlatformControlsPage canManage={canManagePage(adminRole, '/platform-controls', adminPermissions)} /> : location === '/support-settings' ? <SupportContactSettingsPage canManage={canManagePage(adminRole, '/support-settings', adminPermissions)} /> : location === '/referral-settings' ? <ReferralSettingsPage canManage={canManagePage(adminRole, '/referral-settings', adminPermissions)} /> : location === '/versions' ? <AppUpdatesSettingsPage canManage={canManagePage(adminRole, '/versions', adminPermissions)} /> : location === '/sharing' ? <ShareSettingsPage canManage={canManagePage(adminRole, '/sharing', adminPermissions)} /> : location === '/security' ? <SecurityCenter search={pageSearch} page={page} setPage={setPage} canManage={canManagePage(adminRole, '/security', adminPermissions)} /> : <>
           {location === '/notifications' && canManagePage(adminRole, '/notifications', adminPermissions) && <NotificationComposer />}
           <div className="toolbar">
             <div className="search-field"><Search size={14} /><input className="field" type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder={location === '/users' ? 'Nom, e-mail, téléphone ou identifiant' : location === '/kyc' ? 'Nom, e-mail ou téléphone' : 'Rechercher dans les résultats…'} aria-label="Rechercher" data-testid={`input-search-${location.slice(1)}`} /></div>
             {statusFilters[location] && <select className="select" aria-label="Filtrer par statut" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}><option value="all">Tous les statuts</option>{statusFilters[location].map((option) => <option value={option.value} key={option.value}>{option.label}</option>)}</select>}
             {location === '/users' && <select className="select" aria-label="Filtrer par rôle" value={roleFilter} onChange={(event) => setRoleFilter(event.target.value)}><option value="all">Tous les rôles</option><option value="Client">Clients</option><option value="Vendeur">Vendeurs</option></select>}
             {location === '/orders' && <select className="select" aria-label="Filtrer par paiement" value={paymentFilter} onChange={(event) => setPaymentFilter(event.target.value)}><option value="all">Tous les paiements</option><option value="pending">En attente</option><option value="paid">Payés</option><option value="failed">Échoués</option><option value="refunded">Remboursés</option></select>}
             {location === '/notifications' && <select className="select" aria-label="Filtrer les notifications" value={readFilter} onChange={(event) => setReadFilter(event.target.value as 'all' | 'unread' | 'read')}><option value="unread">Non lues</option><option value="read">Lues</option><option value="all">Toutes</option></select>}
             {location === '/finance' && <select className="select" aria-label="Période financière" value={financePeriod} onChange={(event) => setFinancePeriod(event.target.value as '7d' | '30d' | '90d')}><option value="7d">7 derniers jours</option><option value="30d">30 derniers jours</option><option value="90d">90 derniers jours</option></select>}
             {location === '/finance' && <button className="btn" onClick={() => downloadFinanceCsv(finance.data?.payments ?? [])} disabled={!finance.data?.payments?.length}><Download size={12} /> Exporter CSV</button>}
             {location === '/kyc' && <span className="status-pill status-warn"><LockKeyhole size={10} /> Informations confidentielles</span>}
             <button className="btn" onClick={onRetry}><RefreshCw size={12} /> Actualiser</button>
           </div>
                {currentQuery?.isLoading ? <StatePanel mode="loading" /> : currentQuery?.isError ? <StatePanel mode="error" onRetry={onRetry} /> : currentItems.length === 0 && location !== '/refunds' ? <StatePanel mode="empty" /> : location === '/activity' ? <AuditList events={audit.data?.items ?? []} /> : location === '/notifications' ? <AdminNotificationsList items={notifications.data?.items ?? []} busy={markNotificationRead.isPending} canManage={canManagePage(adminRole, '/notifications', adminPermissions)} onMarkRead={(id) => markNotificationRead.mutate({ id }, { onSuccess: () => { invalidateFor('notifications'); setNotice('Notification marquée comme lue.'); }, onError: (error) => setNotice(friendlyError(error)) })} /> : location === '/refunds' ? <RefundsPage items={currentItems} canManage={canManagePage(adminRole, '/refunds', adminPermissions)} onRefresh={onRetry} /> : <RecordsTable route={location} items={currentItems} adminRole={adminRole} adminPermissions={adminPermissions} canViewReferralDetails={canReadPage(adminRole, '/finance', adminPermissions)} onAction={openReview} onEditReferralCode={openReferralCodeEditor} onViewReferrals={openReferralTeam} onOpenUser={(target) => setLocation(`/users/${encodeURIComponent(target.id)}`)} onOpenKyc={(id) => setLocation(`/kyc/${encodeURIComponent(id)}`)} onOpenShop={(id) => setLocation(`/shops/${encodeURIComponent(id)}`)} />}
           {!currentQuery?.isLoading && currentItems.length > 0 && <div className="pagination"><span>{currentItems.length} élément{currentItems.length > 1 ? 's' : ''} affiché{currentItems.length > 1 ? 's' : ''} · total API {pageTotal(location, { users, shops, products, orders, refunds, withdrawals, reports, kyc, certifications, audit, finance, notifications, admins })}</span><span>Page {page} / {Math.max(1, Math.ceil(Number(pageTotal(location, { users, shops, products, orders, refunds, withdrawals, reports, kyc, certifications, audit, finance, notifications, admins }) || 0) / 25))}</span><div className="action-row"><button className="btn btn-small" onClick={() => setPage(Math.max(1, page - 1))} disabled={page <= 1}>Précédent</button><button className="btn btn-small" onClick={() => setPage(page + 1)} disabled={page >= Math.max(1, Math.ceil(Number(pageTotal(location, { users, shops, products, orders, refunds, withdrawals, reports, kyc, certifications, audit, finance, notifications, admins }) || 0) / 25))}>Suivant</button></div></div>}
          {location === '/finance' && finance.data?.events?.length ? <section className="surface section-card" style={{ marginTop: 16 }}><div className="section-title"><div><h2>Événements financiers</h2><p>Historique renvoyé par le service financier.</p></div></div><AuditList events={finance.data.events.map((item) => ({ id: item.id, actorName: item.actorName, actorEmail: undefined, eventType: item.type, entityType: 'paiement', entityId: item.orderReference, data: { note: item.note, previousStatus: item.previousStatus, nextStatus: item.nextStatus }, createdAt: item.createdAt }))} /></section> : null}
          {location === '/finance' && <FinanceInvestigation search={pageSearch} page={page} setPage={setPage} canManage={canManagePage(adminRole, '/finance', adminPermissions)} />}
          {location === '/reports' && <AdminNegotiationsSection canManage={canManagePage(adminRole, '/reports', adminPermissions)} />}
          </>}
          </>}
        </>}
      </main>
    </div>
    {draft && <ActionDialog draft={draft} reason={reason} setReason={setReason} reference={reference} setReference={setReference} paymentMethod={paymentMethod} setPaymentMethod={setPaymentMethod} amount={amount} setAmount={setAmount} busy={busy} error={notice} onClose={() => setDraft(null)} onConfirm={confirmAction} />}
    {referralCodeDraft && <EditUserReferralCodeDialog user={referralCodeDraft} busy={setUserReferralCode.isPending} error={referralCodeError} onClose={() => setReferralCodeDraft(null)} onSave={saveReferralCode} />}
    {referralTeamTarget && <AdminUserReferralsDialog user={referralTeamTarget} onClose={() => setReferralTeamTarget(null)} />}
    {privateFile && <PrivateFileDialog submissionId={privateFile.id} kind={privateFile.kind} onClose={() => setPrivateFile(null)} />}
  </div>;
}

function NavLink({ item, current, onClick }: { item: NavItem; current: string; onClick?: () => void }) {
  const Icon = item.icon;
  return <Link href={item.href} onClick={onClick} className={`nav-link ${current === item.href ? 'active' : ''}`} data-testid={`link-${item.href === '/' ? 'dashboard' : item.href.slice(1)}`}><Icon size={15} strokeWidth={1.8} /><span>{item.title}</span></Link>;
}

const emptyShareConfig: AdminShareConfig = {
  enabled: false,
  shareDomain: 'share.myteko.africa',
  googlePlayUrl: '',
  appleAppStoreUrl: '',
  iosAppStoreDeployed: false,
  androidPackageName: 'tg.teko.app',
  androidSha256CertFingerprint: '',
  iosTeamId: '',
  iosBundleId: 'tg.teko.app',
  defaultDestination: '',
};

function ShareSettingsPage({ canManage }: { canManage: boolean }) {
  const queryClient = useQueryClient();
  const [form, setForm] = useState<AdminShareConfig>(emptyShareConfig);
  const [period, setPeriod] = useState<'7d' | '30d' | '90d' | 'all'>('30d');
  const [notice, setNotice] = useState('');
  const config = useGetAdminShareConfig({
    query: { queryKey: getGetAdminShareConfigQueryKey(), refetchOnMount: 'always' },
  });
  const statsParams = { period };
  const stats = useGetAdminShareStats(statsParams, {
    query: { queryKey: getGetAdminShareStatsQueryKey(statsParams) },
  });
  const save = useUpdateAdminShareConfig();

  useEffect(() => {
    if (config.data?.config) setForm(config.data.config);
  }, [config.data?.config]);

  const updateField = (field: keyof AdminShareConfig, value: string | boolean) => {
    setForm((current) => ({
      ...current,
      [field]: value,
      ...(field === 'appleAppStoreUrl' && !String(value).trim() ? { iosAppStoreDeployed: false } : {}),
    }));
    setNotice('');
  };
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!canManage) return;
    setNotice('');
    save.mutate({ data: { config: form } }, {
      onSuccess: (result) => {
        setForm(result.config);
        queryClient.setQueryData(getGetAdminShareConfigQueryKey(), result);
        void queryClient.invalidateQueries({ queryKey: getGetAdminShareStatsQueryKey() });
        setNotice('La configuration du partage a été enregistrée et journalisée.');
      },
      onError: (error) => setNotice(friendlyError(error)),
    });
  };

  const status = config.data?.associations;
  const totals = stats.data?.totals;
  const metricCards: Array<[string, number | undefined]> = [
    ['Liens générés', totals?.linksGenerated],
    ['Clics sur les boutiques', totals?.clicks],
    ['Ouvertures dans TEKO', totals?.appOpens],
    ['Redirections Google Play', totals?.googlePlayRedirects],
    ['Redirections App Store', totals?.appStoreRedirects],
  ];
  const count = (value?: number) => typeof value === 'number' ? new Intl.NumberFormat('fr-FR').format(value) : '—';
  const setupItems = [
    ['Domaine de partage conforme', status?.domainMatchesApp],
    ['Identifiant Android conforme', status?.androidAppIdMatches],
    ['Identifiant iOS conforme', status?.iosAppIdMatches],
    ['Lien Google Play prêt (facultatif)', status?.googlePlay],
    ['Signature Android prête (facultatif)', status?.android],
    ['Lien App Store prêt (facultatif)', status?.appStore],
    ['Version iOS déclarée publiée', status?.appStoreDeployed],
    ['Équipe Apple prête (facultatif)', status?.ios],
  ] as const;

  return <div className="share-settings">
    <section className="surface section-card">
      <div className="section-title">
        <div><h2><Share2 size={16} style={{ verticalAlign: 'middle', marginRight: 8 }} />Configuration des liens</h2><p>Les réglages sont conservés dans l’API TEKO et chaque modification est inscrite au journal administrateur.</p></div>
        <span className={`status-pill ${config.data?.ready ? 'status-good' : 'status-warn'}`}>{form.enabled ? 'Actif' : config.data?.ready ? 'Prêt à activer' : 'À configurer'}</span>
      </div>
      {config.isError && <div className="page-error" role="alert">{friendlyError(config.error)} <button className="btn btn-small" onClick={() => config.refetch()}>Réessayer</button></div>}
      {config.isLoading ? <div className="skeleton" style={{ height: 180 }} /> : <>
        <div className="setup-checks">
          {setupItems.map(([label, ready]) => <span key={label} className={`setup-check ${ready ? 'setup-check-ready' : ''}`}><span>{ready ? '✓' : '•'}</span>{label}</span>)}
        </div>
        <div className="share-technical-note" role="note">
          <Share2 size={16} />
          <div><strong>Tu peux activer le partage dès maintenant pour le tester.</strong><p>Les pages web des boutiques fonctionnent sans publication sur Google Play ou l’App Store. Les liens des stores et les signatures servent seulement aux redirections d’installation et à l’ouverture native.</p></div>
        </div>
        <form className="form-grid sharing-form" onSubmit={submit}>
          <fieldset disabled={!canManage || save.isPending} style={{ border: 0, padding: 0, margin: 0, minWidth: 0, display: 'contents' }}>
          <label className="form-label">Sous-domaine de partage
            <input className="field" value={form.shareDomain} onChange={(event) => updateField('shareDomain', event.target.value)} required maxLength={253} data-testid="input-share-domain" />
          </label>
          <label className="form-label">Lien Google Play
            <input className="field" type="url" value={form.googlePlayUrl} onChange={(event) => updateField('googlePlayUrl', event.target.value)} maxLength={2048} placeholder="https://play.google.com/store/apps/details?id=…" data-testid="input-share-google-play" />
          </label>
          <label className="form-label">Lien Apple App Store
            <input className="field" type="url" value={form.appleAppStoreUrl} onChange={(event) => updateField('appleAppStoreUrl', event.target.value)} maxLength={2048} placeholder="https://apps.apple.com/…" data-testid="input-share-app-store" />
          </label>
          <label className="form-label span-2 share-deployment-field">
            Déploiement iOS
            <span className="share-deployment-toggle">
              <input
                type="checkbox"
                checked={form.iosAppStoreDeployed}
                disabled={!form.appleAppStoreUrl.trim()}
                onChange={(event) => updateField('iosAppStoreDeployed', event.target.checked)}
                data-testid="checkbox-ios-app-store-deployed"
              />
              La version est publiée et disponible sur l’App Store
            </span>
            <small>Active cette option seulement après la publication. Tant qu’elle est désactivée, l’application iOS restera bloquée et indiquera que le déploiement est en cours.</small>
          </label>
          <label className="form-label">Identifiant Android
            <input className="field" value={form.androidPackageName} onChange={(event) => updateField('androidPackageName', event.target.value)} required maxLength={255} data-testid="input-share-android-package" />
          </label>
          <label className="form-label">Empreinte SHA-256 de signature Android
            <input className="field" value={form.androidSha256CertFingerprint} onChange={(event) => updateField('androidSha256CertFingerprint', event.target.value)} maxLength={95} placeholder="Empreinte SHA-256 de la version signée" data-testid="input-share-android-fingerprint" />
          </label>
          <label className="form-label">Apple Developer Team ID
            <input className="field" value={form.iosTeamId} onChange={(event) => updateField('iosTeamId', event.target.value.toUpperCase())} maxLength={10} placeholder="10 caractères" data-testid="input-share-ios-team" />
          </label>
          <label className="form-label">Identifiant de l’application iOS
            <input className="field" value={form.iosBundleId} onChange={(event) => updateField('iosBundleId', event.target.value)} required maxLength={255} data-testid="input-share-ios-bundle" />
          </label>
          <label className="form-label">Destination par défaut
            <input className="field" type="url" value={form.defaultDestination} onChange={(event) => updateField('defaultDestination', event.target.value)} maxLength={2048} placeholder="URL du site TEKO si elle est définie" data-testid="input-share-default-destination" />
          </label>
          <label className="sharing-toggle span-2"><input type="checkbox" checked={form.enabled} onChange={(event) => updateField('enabled', event.target.checked)} data-testid="input-share-enabled" /><span><strong>Activer le partage des boutiques</strong><small>Active les pages de partage web pour les tester. Les réglages des stores restent facultatifs.</small></span></label>
          <div className="span-2 sharing-actions">
            <button className="btn btn-primary" type="submit" disabled={!canManage || save.isPending} data-testid="button-save-sharing">{save.isPending ? 'Enregistrement…' : 'Enregistrer la configuration'}</button>
            {notice && <span className={save.isError ? 'form-error' : 'form-success'} role={save.isError ? 'alert' : 'status'}>{notice}</span>}
          </div>
          </fieldset>
        </form>
        <div className="share-technical-note">
          <ShieldCheck size={16} />
          <div><strong>Fichiers de vérification</strong><p>Le serveur publie <code>/.well-known/assetlinks.json</code> et <code>/.well-known/apple-app-site-association</code> sur ce domaine. DNS, HTTPS et routage vers l’API Plesk doivent être configurés chez l’hébergeur.</p><p>Le domaine est inscrit dans le binaire mobile. Si vous le changez, il faudra aussi générer et publier une nouvelle version de TEKO.</p></div>
        </div>
      </>}
    </section>

    <section className="share-stats">
      <div className="section-title"><div><h2>Statistiques de partage</h2><p>Les chiffres viennent des événements réellement reçus par l’API.</p></div><select className="select" value={period} onChange={(event) => setPeriod(event.target.value as typeof period)} aria-label="Période des statistiques de partage" data-testid="select-share-period"><option value="7d">7 derniers jours</option><option value="30d">30 derniers jours</option><option value="90d">90 derniers jours</option><option value="all">Depuis le début</option></select></div>
      {stats.isError && <div className="page-error" role="alert">{friendlyError(stats.error)} <button className="btn btn-small" onClick={() => stats.refetch()}>Réessayer</button></div>}
      <div className="metric-grid sharing-metrics">{metricCards.map(([label, value]) => <article className="surface metric" key={label}><span className="metric-label">{label}</span><strong className="metric-value">{count(value as number | undefined)}</strong></article>)}</div>
      <section className="surface section-card sharing-top-shops">
        <div className="section-title"><div><h2>Boutiques les plus partagées</h2><p>Classement par nombre de liens générés.</p></div></div>
        {stats.isLoading ? <div className="skeleton" style={{ height: 90 }} /> : stats.data?.topShops.length ? <div className="table-wrap"><table><thead><tr><th>Boutique</th><th>Vendeur</th><th>Liens</th><th>Clics</th><th>Ouvertures</th><th>Google Play</th><th>App Store</th></tr></thead><tbody>{stats.data.topShops.map((shop) => <tr key={shop.shopId}><td><div className="cell-title">{shop.shopName}</div><div className="cell-sub">{shop.shopId}</div></td><td>{shop.ownerName || '—'}</td><td>{count(shop.linksGenerated)}</td><td>{count(shop.clicks)}</td><td>{count(shop.appOpens)}</td><td>{count(shop.googlePlayRedirects)}</td><td>{count(shop.appStoreRedirects)}</td></tr>)}</tbody></table></div> : <div className="state-panel">Aucun partage enregistré pour cette période.</div>}
      </section>
    </section>
  </div>;
}

function AppUpdatesSettingsPage({ canManage }: { canManage: boolean }) {
  const queryClient = useQueryClient();
  const [period, setPeriod] = useState<'7d' | '30d' | '90d' | 'all'>('30d');
  const [form, setForm] = useState<AdminAppUpdatePolicyInput['config'] | null>(null);
  const [bannerPlatform, setBannerPlatform] = useState<'android' | 'ios'>('android');
  const [bannerPreviews, setBannerPreviews] = useState<Partial<Record<'android' | 'ios', string>>>({});
  const [notice, setNotice] = useState('');
  const policy = useGetAdminAppUpdatePolicy({
    query: {
      queryKey: getGetAdminAppUpdatePolicyQueryKey(),
      refetchOnMount: 'always',
    },
  });
  const statsParams = { period };
  const stats = useGetAdminAppUpdateStats(statsParams, {
    query: {
      queryKey: getGetAdminAppUpdateStatsQueryKey(statsParams),
      refetchOnMount: 'always',
    },
  });
  const save = useUpdateAdminAppUpdatePolicy();
  const upload = useUploadAdminAppUpdateBanner();

  useEffect(() => {
    if (policy.data?.platforms) {
      setForm({
        android: {
          mode: policy.data.platforms.android.mode,
          currentVersion: policy.data.platforms.android.currentVersion,
          currentBuild: policy.data.platforms.android.currentBuild,
          minimumVersion: policy.data.platforms.android.minimumVersion,
          minimumBuild: policy.data.platforms.android.minimumBuild,
          title: policy.data.platforms.android.title,
          message: policy.data.platforms.android.message,
          bannerAssetId: policy.data.platforms.android.bannerAssetId,
        },
        ios: {
          mode: policy.data.platforms.ios.mode,
          currentVersion: policy.data.platforms.ios.currentVersion,
          currentBuild: policy.data.platforms.ios.currentBuild,
          minimumVersion: policy.data.platforms.ios.minimumVersion,
          minimumBuild: policy.data.platforms.ios.minimumBuild,
          title: policy.data.platforms.ios.title,
          message: policy.data.platforms.ios.message,
          bannerAssetId: policy.data.platforms.ios.bannerAssetId,
        },
      });
    }
  }, [policy.data]);

  const setField = <K extends keyof AdminAppUpdatePolicyInput['config']['android'],>(
    platform: 'android' | 'ios',
    field: K,
    value: AdminAppUpdatePolicyInput['config']['android'][K],
  ) => {
    setForm((current) => current
      ? { ...current, [platform]: { ...current[platform], [field]: value } }
      : current);
    setNotice('');
  };

  const validateConfig = (config: AdminAppUpdatePolicyInput['config']) => {
    const versionPattern = /^\d{1,4}(?:\.\d{1,4}){1,3}$/;
    const buildPattern = /^\d{1,12}$/;
    const compareVersion = (left: string, right: string) => {
      const a = left.split('.').map(Number);
      const b = right.split('.').map(Number);
      for (let index = 0; index < Math.max(a.length, b.length); index += 1) {
        const difference = (a[index] || 0) - (b[index] || 0);
        if (difference !== 0) return difference;
      }
      return 0;
    };
    for (const platform of ['android', 'ios'] as const) {
      const label = platform === 'android' ? 'Android' : 'iOS';
      const rule = config[platform];
      if (rule.mode !== 'disabled' && !versionPattern.test(rule.currentVersion)) {
        return `${label} : saisis une version à proposer au format 1.2.3, par exemple 1.0.1.`;
      }
      if (rule.mode !== 'disabled' && !buildPattern.test(rule.currentBuild)) {
        return `${label} : le build à proposer doit contenir uniquement des chiffres, par exemple 101.`;
      }
      if (rule.currentVersion && !versionPattern.test(rule.currentVersion)) {
        return `${label} : la version doit contenir des nombres séparés par des points, par exemple 1.0.1.`;
      }
      if (rule.currentBuild && !buildPattern.test(rule.currentBuild)) {
        return `${label} : le build doit contenir uniquement des chiffres, par exemple 101.`;
      }
      if (rule.minimumVersion && !versionPattern.test(rule.minimumVersion)) {
        return `${label} : la version minimale doit être au format 1.2.3, par exemple 1.0.1.`;
      }
      if (rule.minimumBuild && !buildPattern.test(rule.minimumBuild)) {
        return `${label} : le build minimum doit contenir uniquement des chiffres, par exemple 101.`;
      }
      if (rule.mode === 'required' && !rule.minimumVersion) {
        return `${label} : renseigne la version minimale pour rendre la mise à jour obligatoire.`;
      }
      if (rule.mode === 'required' && !rule.minimumBuild) {
        return `${label} : renseigne le build minimum pour rendre la mise à jour obligatoire.`;
      }
      if (rule.mode === 'required' && compareVersion(rule.minimumVersion, rule.currentVersion) > 0) {
        return `${label} : la version minimale ne peut pas dépasser la version à proposer.`;
      }
      if (rule.mode === 'required' && Number(rule.minimumBuild) > Number(rule.currentBuild)) {
        return `${label} : le build minimum ne peut pas dépasser le build à proposer.`;
      }
    }
    return '';
  };

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!canManage) return;
    if (!form) return;
    const validationError = validateConfig(form);
    if (validationError) {
      setNotice(validationError);
      return;
    }
    setNotice('');
    save.mutate({ data: { config: form } }, {
      onSuccess: (result) => {
        queryClient.setQueryData(getGetAdminAppUpdatePolicyQueryKey(), result);
        void queryClient.invalidateQueries({ queryKey: getGetAdminAppUpdateStatsQueryKey() });
        setNotice('Les règles de version ont été enregistrées et ajoutées au journal d’audit.');
      },
      onError: (error) => setNotice(friendlyError(error)),
    });
  };

  const uploadBanner = (platform: 'android' | 'ios', file?: File) => {
    if (!canManage || !file || !form) return;
    if (file.size > 2 * 1024 * 1024) {
      setNotice('La bannière ne peut pas dépasser 2 Mo.');
      return;
    }
    setBannerPlatform(platform);
    setNotice('');
    upload.mutate({ data: file }, {
      onSuccess: (result) => {
        setForm((current) => current ? {
          ...current,
          [platform]: { ...current[platform], bannerAssetId: result.asset.id },
        } : current);
        setBannerPreviews((current) => ({ ...current, [platform]: result.asset.url }));
        setNotice(`Bannière ${platform === 'android' ? 'Android' : 'iOS'} envoyée. Enregistrez ensuite la politique pour l’activer.`);
      },
      onError: (error) => setNotice(friendlyError(error)),
    });
  };

  const formatCount = (value: number | undefined) => typeof value === 'number' ? new Intl.NumberFormat('fr-FR').format(value) : '—';
  const policyResult = policy.data;
  const versionRows = stats.data?.versions ?? [];
  const statsErrorText = stats.error
    ? friendlyError(stats.error)
    : '';

  if (policy.isLoading && !form) return <StatePanel mode="loading" />;
  if (policy.isError && !policyResult) return <StatePanel mode="error" onRetry={() => void policy.refetch()} />;
  if (!form || !policyResult) return <StatePanel mode="error" onRetry={() => void policy.refetch()} />;

  const renderPlatform = (platform: 'android' | 'ios', label: string) => {
    const current = form[platform];
    const details = policyResult.platforms[platform];
    const uploading = upload.isPending && bannerPlatform === platform;
    const observedBuilds = versionRows
      .filter((row) => row.platform === platform && /^\d+$/.test(String(row.appBuild ?? '')))
      .map((row) => Number(row.appBuild));
    const observedMaxBuild = Math.max(0, ...observedBuilds);
    const savedBuild = /^\d+$/.test(details.currentBuild) ? Number(details.currentBuild) : 0;
    const highestKnownBuild = Math.max(observedMaxBuild, savedBuild);
    const nextBuildExample = highestKnownBuild > 0 ? String(highestKnownBuild + 1) : '';
    const versionExampleLabel = current.currentVersion.trim()
      ? `Pour la version ${current.currentVersion.trim()}, `
      : '';
    return <section className="surface section-card update-platform" key={platform}>
      <div className="section-title">
        <div><h2><Smartphone size={15} style={{ verticalAlign: 'middle', marginRight: 7 }} />{label}</h2>
          <p>Versions et règles indépendantes pour cette plateforme.</p></div>
        <span className={`status-pill ${current.mode === 'required' ? 'status-bad' : current.mode === 'recommended' ? 'status-warn' : 'status-neutral'}`}>{current.mode === 'required' ? 'Obligatoire' : current.mode === 'recommended' ? 'Recommandée' : 'Désactivée'}</span>
      </div>
      <div className="form-grid">
        <label className="form-label">Mode
          <select className="select" value={current.mode} onChange={(event) => setField(platform, 'mode', event.target.value as typeof current.mode)} data-testid={`select-update-mode-${platform}`}>
            <option value="disabled">Désactivée</option>
            <option value="recommended">Recommandée</option>
            <option value="required">Obligatoire</option>
          </select>
        </label>
        <label className="form-label">Lien du store configuré
          {details.storeUrl
            ? <a className="update-store-link" href={details.storeUrl} target="_blank" rel="noreferrer">{details.storeUrl}</a>
            : <span className="update-store-missing">Facultatif pour tester la règle. Sans lien, le bouton de téléchargement ne pourra pas ouvrir le store.</span>}
        </label>
        <label className="form-label">Version de la mise à jour à proposer
          <input className="field" value={current.currentVersion} onChange={(event) => setField(platform, 'currentVersion', event.target.value)} placeholder="Ex. 1.2.0" maxLength={32} data-testid={`input-update-current-version-${platform}`} />
          <small>La version visible dans TEKO, au format chiffres et points. Exemple : 1.0.1.</small>
        </label>
        <label className="form-label">Build de la mise à jour à proposer
          <input className="field" inputMode="numeric" value={current.currentBuild} onChange={(event) => setField(platform, 'currentBuild', event.target.value)} placeholder="Ex. 120" maxLength={12} data-testid={`input-update-current-build-${platform}`} />
          <small>Le numéro de compilation du fichier Android ou iOS. La version seule ne permet pas de le calculer.</small>
        </label>
        <div className="update-build-example">
          {nextBuildExample
            ? <span>{versionExampleLabel}exemple de prochain build : <strong>{nextBuildExample}</strong> (plus grand numéro configuré ou observé : {highestKnownBuild}). Vérifie le numéro réellement attribué au fichier EAS.</span>
            : <span>{versionExampleLabel}le build n’est pas déduit de la version. Exemple de format : <strong>101</strong>; utilise le numéro indiqué par le build de l’application.</span>}
          {nextBuildExample && <button className="btn btn-small" type="button" onClick={() => setField(platform, 'currentBuild', nextBuildExample)}>Utiliser {nextBuildExample}</button>}
        </div>
        <label className="form-label">Version minimale autorisée
          <input className="field" value={current.minimumVersion} onChange={(event) => setField(platform, 'minimumVersion', event.target.value)} placeholder="Ex. 1.1.0" maxLength={32} data-testid={`input-update-minimum-version-${platform}`} />
          <small>En mode Recommandée, laisse ce champ vide. En mode Obligatoire, saisis la plus ancienne version encore autorisée.</small>
        </label>
        <label className="form-label">Build minimum autorisé
          <input className="field" inputMode="numeric" value={current.minimumBuild} onChange={(event) => setField(platform, 'minimumBuild', event.target.value)} placeholder="Ex. 110" maxLength={12} data-testid={`input-update-minimum-build-${platform}`} />
          <small>En mode Obligatoire, ce numéro doit être inférieur ou égal au build à proposer.</small>
        </label>
        <label className="form-label span-2">Titre affiché
          <input className="field" value={current.title} onChange={(event) => setField(platform, 'title', event.target.value)} maxLength={120} data-testid={`input-update-title-${platform}`} />
        </label>
        <label className="form-label span-2">Message affiché
          <textarea className="textarea" value={current.message} onChange={(event) => setField(platform, 'message', event.target.value)} rows={3} maxLength={1000} data-testid={`input-update-message-${platform}`} />
        </label>
        <div className="form-label span-2">
          <span>Bannière d’actualisation (facultative)</span>
          {(bannerPreviews[platform] || (current.bannerAssetId === details.bannerAssetId ? details.bannerUrl : '')) && <img className="update-banner-preview" src={bannerPreviews[platform] || details.bannerUrl} alt={`Bannière ${label}`} />}
          <label className="btn update-upload-button">
            <Upload size={13} />{uploading ? 'Envoi…' : 'Choisir une image (JPEG, PNG ou WebP, max. 2 Mo)'}
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              hidden
              disabled={upload.isPending}
              onChange={(event) => {
                uploadBanner(platform, event.target.files?.[0]);
                event.currentTarget.value = '';
              }}
              data-testid={`input-update-banner-${platform}`}
            />
          </label>
          {current.bannerAssetId && <span className="cell-sub">Bannière sélectionnée · ID {current.bannerAssetId}</span>}
        </div>
      </div>
      <p className="update-store-note">Le bouton « Mettre à jour » ouvre le store configuré. Sans lien, tu peux tester la règle, mais pas télécharger l’application depuis ce bouton.</p>
    </section>;
  };

  return <div className="app-update-settings">
    <div className="notice-card update-security-notice"><ShieldAlert size={17} /><div><strong>Limite de vérification à connaître</strong><span>Le serveur compare les numéros de version et de build transmis par l’application, mais Play Integrity et App Attest ne sont pas configurés dans les binaires actuels. Un client modifié pourrait falsifier ces valeurs. Les règles fonctionnent pour les applications TEKO officielles; l’attestation native est nécessaire pour une protection anti-falsification.</span></div></div>
    <div className="notice-card update-help-notice"><Smartphone size={17} /><div><strong>Pour tester le mode obligatoire</strong><span>Tu peux l’activer avant la publication et sans URL de store. Il bloque uniquement les anciennes versions de l’application mobile — jamais le panneau administrateur. Sans URL, le bouton de téléchargement affichera une erreur. Avant le lancement public, publie la nouvelle application et configure le lien du store. Exemple pour tester sur un téléphone en 1.0.0 / 100 : cible 1.0.1 / 101, minimum 1.0.1 / 101.</span></div></div>
    {policyResult.enforcement !== 'client-reported-version' ? <div className="page-error">Le type de contrôle renvoyé par l’API n’est pas reconnu. Les changements restent désactivés.</div> : null}
    {policy.isError && <div className="page-error" role="alert">{friendlyError(policy.error)} <button className="btn btn-small" onClick={() => void policy.refetch()}>Réessayer</button></div>}
    {notice && <div className={save.isError || upload.isError ? 'page-error' : 'form-success'} role={save.isError || upload.isError ? 'alert' : 'status'}>{notice}</div>}
    <form onSubmit={submit}>
      <fieldset disabled={!canManage || save.isPending || upload.isPending} style={{ border: 0, padding: 0, margin: 0, minWidth: 0, display: 'contents' }}>
      <div className="update-platform-grid">
        {renderPlatform('android', 'Android')}
        {renderPlatform('ios', 'iOS')}
      </div>
      <div className="update-actions">
        <button className="btn btn-primary" type="submit" disabled={!canManage || save.isPending || upload.isPending} data-testid="button-save-app-updates">
          {save.isPending ? 'Enregistrement…' : 'Enregistrer les règles'}
        </button>
        <span className="cell-sub">Les URL de store proviennent de « Partage et liens ». Le seuil minimum utilise simultanément la version et le build.</span>
      </div>
      </fieldset>
    </form>
    <section className="surface section-card update-stats">
      <div className="section-title"><div><h2>Versions observées</h2><p>Comptes connectés et installations ayant contacté l’API. « À mettre à jour » compare à la version et au build courants, pas seulement au seuil minimum. La rétention est de 90 jours.</p></div>
        <div className="action-row">
          <select className="select" value={period} onChange={(event) => setPeriod(event.target.value as typeof period)} aria-label="Période des versions observées" data-testid="select-update-stats-period">
            <option value="7d">7 derniers jours</option><option value="30d">30 derniers jours</option><option value="90d">90 derniers jours</option><option value="all">Tout l’historique conservé</option>
          </select>
          <button className="btn btn-small" onClick={() => void stats.refetch()}><RefreshCw size={12} /> Actualiser</button>
        </div>
      </div>
      {statsErrorText && <div className="page-error" role="alert">{statsErrorText}{statsErrorText.includes('migration') ? ' La migration Plesk additive v12 doit être exécutée après déploiement.' : ''} <button className="btn btn-small" onClick={() => void stats.refetch()}>Réessayer</button></div>}
      {stats.data && <>
        <div className="metric-grid update-stats-grid">
          {(['android', 'ios'] as const).map((platform) => {
            const item = stats.data?.platforms[platform];
            return <article className="surface metric" key={platform}>
              <span className="metric-label">{platform === 'android' ? 'Android' : 'iOS'}</span>
              <strong className="metric-value">{formatCount(item?.installations)}</strong>
              <span className="metric-foot">
                {item?.outdatedUsers == null
                  ? 'Configurez une version et un build courants pour compter les comptes en retard.'
                  : `${formatCount(item.outdatedUsers)} comptes sous la version courante`}
                {' · '}{formatCount(item?.blockedUsers)} comptes bloqués · {formatCount(item?.currentUsers)} comptes conformes à la règle active · dernière vérification {date(item?.lastCheckedAt)}
              </span>
            </article>;
          })}
        </div>
        {stats.isLoading ? <div className="skeleton" style={{ height: 100, marginTop: 14 }} /> : versionRows.length ? <div className="table-wrap"><table><thead><tr><th>Plateforme</th><th>Version</th><th>Build</th><th>État récent</th><th>Installations</th><th>Comptes associés</th></tr></thead><tbody>
          {versionRows.map((item, index) => <tr key={`${item.platform}-${item.appVersion}-${item.appBuild}-${item.state}-${index}`}>
            <td>{item.platform === 'android' ? 'Android' : 'iOS'}</td><td>{item.appVersion || '—'}</td><td className="mono">{item.appBuild || '—'}</td>
            <td><span className={`status-pill ${item.state === 'required' ? 'status-bad' : item.state === 'recommended' ? 'status-warn' : item.state === 'current' ? 'status-good' : 'status-neutral'}`}>{item.state === 'required' ? 'Bloquée' : item.state === 'recommended' ? 'Mise à jour proposée' : item.state === 'current' ? 'Conforme' : 'Désactivée'}</span></td>
            <td>{formatCount(item.installations)}</td><td>{formatCount(item.users)}</td>
          </tr>)}
        </tbody></table></div> : <div className="state-panel">Aucune version n’a encore été rapportée pendant cette période.</div>}
      </>}
    </section>
  </div>;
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

function AdminNotificationsList({ items, busy, canManage, onMarkRead }: { items: AdminNotification[]; busy: boolean; canManage: boolean; onMarkRead: (id: string) => void }) {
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
      {!item.readAt && canManage && <button className="btn btn-small" onClick={() => onMarkRead(item.id)} disabled={busy} data-testid={`button-notification-read-${item.id}`}><Check size={12} /> Marquer comme lue</button>}
    </article>;
  })}</div>;
}

function AdminPermissionsEditor({ permissions, onChange }: { permissions: string[]; onChange: (permissions: string[]) => void }) {
  const updatePermission = (key: string, mode: 'read' | 'manage', enabled: boolean) => {
    const next = new Set(permissions);
    const readPermission = `${key}.read`;
    const managePermission = `${key}.manage`;
    if (mode === 'read') {
      if (enabled) next.add(readPermission);
      else {
        next.delete(readPermission);
        next.delete(managePermission);
      }
    } else if (enabled) {
      next.add(readPermission);
      next.add(managePermission);
    } else {
      next.delete(managePermission);
    }
    onChange([...next].filter((permission) => permission !== 'admin.read').sort());
  };

  return <div className="span-2">
    <p className="cell-sub" style={{ margin: '0 0 10px' }}>« Gérer » inclut la consultation. Les accès Administrateurs restent réservés au Super administrateur.</p>
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 8 }}>
      {customAdminPermissionSections.map((section) => {
        const readPermission = `${section.key}.read`;
        const managePermission = `${section.key}.manage`;
        return <section className="surface" key={section.key} style={{ padding: 11 }}>
          <strong style={{ display: 'block', fontSize: 12, marginBottom: 8 }}>{section.label}</strong>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12 }}>
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 11 }}>
              <input type="checkbox" checked={permissions.includes(readPermission) || permissions.includes(managePermission)} onChange={(event) => updatePermission(section.key, 'read', event.target.checked)} />
              Consulter
            </label>
            {section.canManage && <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 11 }}>
              <input type="checkbox" checked={permissions.includes(managePermission)} onChange={(event) => updatePermission(section.key, 'manage', event.target.checked)} />
              Gérer
            </label>}
          </div>
        </section>;
      })}
    </div>
  </div>;
}

function CreateAdminAccountForm() {
  const queryClient = useQueryClient();
  const createAdmin = useCreateAdminAccount();
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<'operations' | 'finance' | 'kyc_reviewer' | 'auditor' | 'super_admin' | 'custom'>('operations');
  const [permissions, setPermissions] = useState<string[]>([]);
  const [note, setNote] = useState('');
  const [message, setMessage] = useState('');
  const submit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setMessage('');
    createAdmin.mutate({ data: { email: email.trim(), adminRole: role, adminPermissions: role === 'custom' ? permissions : undefined, note: note.trim() } }, {
      onSuccess: () => {
        setEmail('');
        setPermissions([]);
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
      <div><label className="form-label" htmlFor="admin-account-role">Rôle</label><select id="admin-account-role" className="select" style={{ width: '100%' }} value={role} onChange={(event) => setRole(event.target.value as typeof role)}><option value="operations">Opérations</option><option value="finance">Finance</option><option value="kyc_reviewer">Revue KYC</option><option value="auditor">Audit en lecture seule</option><option value="custom">Droits personnalisés</option><option value="super_admin">Super administrateur</option></select></div>
      {role === 'custom' && <AdminPermissionsEditor permissions={permissions} onChange={setPermissions} />}
      <div className="span-2"><label className="form-label" htmlFor="admin-account-note">Motif d’attribution</label><input id="admin-account-note" className="field" minLength={5} maxLength={500} required value={note} onChange={(event) => setNote(event.target.value)} placeholder="Expliquez pourquoi ce rôle est nécessaire." /></div>
      {message && <div className="span-2" role="status">{message}</div>}
      <div className="span-2"><button className="btn btn-primary" disabled={createAdmin.isPending || note.trim().length < 5 || (role === 'custom' && permissions.length === 0)}><Check size={12} /> {createAdmin.isPending ? 'Attribution…' : 'Accorder l’accès'}</button></div>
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
  '/users': [{ key: 'name', label: 'Compte' }, { key: 'email', label: 'E-mail' }, { key: 'phone', label: 'Téléphone' }, { key: 'id', label: 'Identifiant' }, { key: 'role', label: 'Rôle' }, { key: 'inviteCode', label: 'Code promo / parrainage' }, { key: 'status', label: 'Accès' }, { key: 'kycStatus', label: 'KYC' }, { key: 'shopCount', label: 'Boutiques' }, { key: 'orderCount', label: 'Commandes' }, { key: 'createdAt', label: 'Créé le' }],
  '/shops': [{ key: 'name', label: 'Boutique' }, { key: 'ownerName', label: 'Responsable' }, { key: 'contactSummary', label: 'Coordonnées privées' }, { key: 'city', label: 'Ville' }, { key: 'status', label: 'Statut' }, { key: 'kycStatus', label: 'KYC' }, { key: 'productCount', label: 'Produits' }],
  '/products': [{ key: 'name', label: 'Produit' }, { key: 'shopName', label: 'Boutique' }, { key: 'sellerName', label: 'Vendeur' }, { key: 'category', label: 'Catégorie' }, { key: 'priceXof', label: 'Prix' }, { key: 'status', label: 'Statut' }],
  '/orders': [{ key: 'orderReference', label: 'Commande / transaction' }, { key: 'buyerName', label: 'Acheteur' }, { key: 'itemSummary', label: 'Articles' }, { key: 'totalXof', label: 'Montant' }, { key: 'paymentStatus', label: 'Paiement' }, { key: 'createdAt', label: 'Date' }],
  '/refunds': [{ key: 'orderReference', label: 'Commande / remboursement' }, { key: 'buyerName', label: 'Acheteur' }, { key: 'itemSummary', label: 'Articles' }, { key: 'totalXof', label: 'Montant' }, { key: 'refundStatus', label: 'Remboursement' }, { key: 'createdAt', label: 'Date' }],
  '/finance': [{ key: 'orderReference', label: 'Commande / transaction' }, { key: 'buyerName', label: 'Acheteur' }, { key: 'paymentMethod', label: 'Canal' }, { key: 'totalXof', label: 'Montant' }, { key: 'platformFeesXof', label: 'Commission' }, { key: 'paymentStatus', label: 'Paiement' }],
  '/withdrawals': [{ key: 'sellerName', label: 'Vendeur' }, { key: 'shopName', label: 'Boutique' }, { key: 'maskedPhone', label: 'Téléphone' }, { key: 'amountXof', label: 'Demandé' }, { key: 'payoutXof', label: 'Versement net' }, { key: 'status', label: 'Statut' }],
  '/reports': [{ key: 'orderReference', label: 'Commande' }, { key: 'reporterName', label: 'Signalant' }, { key: 'issues', label: 'Motifs' }, { key: 'status', label: 'Statut' }, { key: 'createdAt', label: 'Reçu le' }],
  '/kyc': [{ key: 'accountName', label: 'Compte' }, { key: 'fullName', label: 'Identité déclarée' }, { key: 'dateOfBirth', label: 'Date de naissance' }, { key: 'documentType', label: 'Document' }, { key: 'phone', label: 'Téléphone' }, { key: 'address', label: 'Adresse déclarée' }, { key: 'duplicateDocument', label: 'Doublon de pièce' }, { key: 'status', label: 'Statut' }, { key: 'createdAt', label: 'Déposé le' }],
  '/certifications': [{ key: 'sellerName', label: 'Vendeur' }, { key: 'shopName', label: 'Boutique' }, { key: 'amountXof', label: 'Montant' }, { key: 'paymentMethod', label: 'Canal' }, { key: 'paymentStatus', label: 'Paiement' }, { key: 'status', label: 'Abonnement' }],
  '/admins': [{ key: 'name', label: 'Administrateur' }, { key: 'email', label: 'E-mail' }, { key: 'adminRole', label: 'Rôle' }, { key: 'active', label: 'Accès' }, { key: 'createdAt', label: 'Ajouté le' }],
};

function RecordsTable({ route, items, adminRole, adminPermissions, canViewReferralDetails, onAction, onEditReferralCode, onViewReferrals, onOpenUser, onOpenKyc, onOpenShop }: { route: string; items: Record<string, unknown>[]; adminRole: string; adminPermissions: string[] | null; canViewReferralDetails: boolean; onAction: (entity: string, id: string, title: string, current?: string, customPermissions?: string[]) => void; onEditReferralCode: (target: ReferralCodeEditTarget) => void; onViewReferrals: (target: ReferralCodeEditTarget) => void; onOpenUser: (target: { id: string }) => void; onOpenKyc: (id: string) => void; onOpenShop: (id: string) => void }) {
  const fields = routeFields[route] ?? [];
  const canManage = canManagePage(adminRole, route, adminPermissions);
  const canViewKycLocation = route === '/kyc'
    && hasPermission(adminRole, 'users.read', adminPermissions)
    && hasPermission(adminRole, 'security.read', adminPermissions);
  const actionEntity: Record<string, string> = { '/users': 'user', '/shops': 'shop', '/products': 'product', '/orders': 'order', '/refunds': 'order', '/finance': 'order', '/withdrawals': 'withdrawal', '/reports': 'report', '/kyc': 'kyc', '/certifications': 'certification', '/admins': 'admin' };
  const format = (key: string, value: unknown) => {
    if (key.toLowerCase().includes('xof')) return money(value);
    if (key === 'dateOfBirth' && typeof value === 'string') {
      const match = value.slice(0, 10).match(/^(\d{4})-(\d{2})-(\d{2})$/);
      return match ? `${match[3]}/${match[2]}/${match[1]}` : '—';
    }
    if (key.endsWith('At')) return date(value);
    if (key === 'issues' && Array.isArray(value)) return value.join(', ');
    if (['status', 'paymentStatus', 'refundStatus', 'kycStatus', 'role', 'adminRole', 'paymentMethod', 'documentType'].includes(key)) return statusLabel(value);
    if (key === 'active') return value === true ? 'Actif' : 'Désactivé';
    if (key === 'orderReference') return String(value ?? '—');
    return value === null || value === undefined || value === '' ? '—' : String(value);
  };
  const actionLabel: Record<string, string> = { '/users': 'Changer accès', '/shops': 'Modérer', '/products': 'Modérer', '/orders': 'Revoir paiement', '/refunds': 'Traiter remboursement', '/finance': 'Revoir paiement', '/withdrawals': 'Traiter', '/reports': 'Examiner', '/kyc': 'Examiner', '/certifications': 'Confirmer paiement', '/admins': 'Modifier accès' };
    const hasRowAction = canManage || route === '/users' || route === '/shops' || canViewKycLocation;
    return <div className="surface" style={{ padding: 14 }}><div className={`table-wrap ${route === '/users' ? 'user-table-wrap' : ''}`}><table><thead><tr>{fields.map((field) => <th key={field.key}>{field.label}</th>)}{canViewKycLocation && <th>Position GPS</th>}{hasRowAction && <th>Action</th>}</tr></thead><tbody>{items.map((item, index) => {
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
           return <td key={field.key} data-testid={`cell-${field.key}-${id}`}>{field.key === 'duplicateDocument' ? value === true ? <span className="status-pill status-warn" data-testid={`status-kyc-duplicate-${id}`}>{Number(item.duplicateDocumentMatchCount) > 0 ? `À vérifier · ${Number(item.duplicateDocumentMatchCount)} correspondance(s)` : `À vérifier · ${Number(item.duplicateDocumentAttemptCount) || 0} tentative(s)`}</span> : <span className="status-pill status-neutral" data-testid={`status-kyc-duplicate-${id}`}>Aucun signal</span> : isStatus ? <span className={`status-pill ${statusClass(displayStatus)}`}>{statusLabel(displayStatus)}</span> : field.key === 'orderReference' ? <div><div className="cell-title mono">{String(value ?? '—')}</div><div className="cell-sub">Transaction · {String(item.transactionReference ?? '—')}</div><div className="cell-sub">Paiement · {String(item.paymentReference ?? '—')}</div>{item.refundReference ? <div className="cell-sub">Remboursement · {String(item.refundReference)}</div> : null}</div> : field.key === 'contactSummary' ? <div className="private-contact-summary">{String(value ?? '').split(' · ').filter(Boolean).map((contact) => <div key={contact}>{contact}</div>)}</div> : field.key === 'name' || field.key === 'accountName' || field.key === 'sellerName' ? <div><div className="cell-title">{format(field.key, value)}</div>{route !== '/users' && <div className="cell-sub">{String(item.email ?? item.ownerEmail ?? item.sellerEmail ?? '')}</div>}</div> : field.key === 'inviteCode' || field.key === 'id' ? <span className="mono">{format(field.key, value)}</span> : <span>{format(field.key, value)}</span>}</td>;
      })}
        {canViewKycLocation && <td><button className="btn btn-small" onClick={() => onOpenUser({ id: String(item.ownerId) })} data-testid={`button-kyc-location-${id}`}>Voir la position</button></td>}
           {hasRowAction && <td><div className="action-row">{route === '/shops' && <button className="btn btn-small" onClick={() => onOpenShop(id)} data-testid={`button-open-shop-${id}`}>Détails <ArrowRight size={11} /></button>}{route === '/kyc' && canManage && <button className="btn btn-small" onClick={() => onOpenKyc(id)} data-testid={`button-open-kyc-${id}`}>Ouvrir le dossier <ArrowRight size={11} /></button>}{route === '/users' && String(item.role) !== 'Admin' && <button className="btn btn-small" onClick={() => onOpenUser({ id })} data-testid={`button-open-user-${id}`}>{canManage ? 'Gérer le compte' : 'Consulter'} <ArrowRight size={11} /></button>}{route === '/users' && ['Client', 'Vendeur'].includes(String(item.role)) && canViewReferralDetails && <button className="btn btn-small" onClick={() => onViewReferrals({ id, name: title, inviteCode: typeof item.inviteCode === 'string' ? item.inviteCode : null })} data-testid={`button-view-referral-team-${id}`}>Équipe & gains <ArrowRight size={11} /></button>}{route === '/users' && String(item.role) !== 'Admin' && canManage && <button className="btn btn-small" onClick={() => onEditReferralCode({ id, name: title, inviteCode: typeof item.inviteCode === 'string' ? item.inviteCode : null })} data-testid={`button-edit-referral-code-${id}`}>Modifier le code <ArrowRight size={11} /></button>}{canManage && route !== '/kyc' && !(route === '/users' && String(item.role) === 'Admin') && <button className="btn btn-small" onClick={() => onAction(actionEntity[route], id, title, current, Array.isArray(item.adminPermissions) ? item.adminPermissions.filter((value): value is string => typeof value === 'string') : undefined)} data-testid={`button-review-${id}`}>{actionLabel[route] ?? 'Examiner'} <ArrowRight size={11} /></button>}</div></td>}
    </tr>;
  })}</tbody></table></div></div>;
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
  const [view, setView] = useState<'events' | 'devices' | 'device-history' | 'risks'>('events');
  const [riskType, setRiskType] = useState<'all' | 'user' | 'order'>('all');
  const eventsParams = { search, severity, type: 'all', page, pageSize: 25 };
  const blocksParams = { search, state: blockState, page: 1, pageSize: 100 };
  const devicesParams = { search, page, pageSize: 25 };
  const deviceEventsParams = { search, page, pageSize: 25 };
  const risksParams = { search, type: riskType, page, pageSize: 25 };
  const events = useListAdminSecurityEvents(eventsParams, {
    query: { queryKey: getListAdminSecurityEventsQueryKey(eventsParams) },
  });
  const devices = useListAdminSecurityDevices(devicesParams, {
    query: { enabled: view === 'devices', queryKey: getListAdminSecurityDevicesQueryKey(devicesParams) },
  });
  const deviceEvents = useListAdminSecurityDeviceEvents(deviceEventsParams, {
    query: { enabled: view === 'device-history', queryKey: getListAdminSecurityDeviceEventsQueryKey(deviceEventsParams) },
  });
  const risks = useListAdminSecurityRisks(risksParams, {
    query: { enabled: view === 'risks', queryKey: getListAdminSecurityRisksQueryKey(risksParams) },
  });
  const blocks = useListAdminIpBlocks(blocksParams, {
    query: { enabled: view === 'events', queryKey: getListAdminIpBlocksQueryKey(blocksParams) },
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
  const deviceItems = devices.data?.items ?? [];
  const deviceEventItems = deviceEvents.data?.items ?? [];
  const riskItems = risks.data?.items ?? [];
  const blockItems = blocks.data?.items ?? [];
  return <div className="security-center">
    <div className="security-tabs" role="tablist" aria-label="Vues de sécurité">
      <button className={view === 'events' ? 'security-tab active' : 'security-tab'} role="tab" aria-selected={view === 'events'} onClick={() => { setView('events'); setPage(1); }}>Journal et blocages</button>
      <button className={view === 'devices' ? 'security-tab active' : 'security-tab'} role="tab" aria-selected={view === 'devices'} onClick={() => { setView('devices'); setPage(1); }}>Appareils</button>
      <button className={view === 'device-history' ? 'security-tab active' : 'security-tab'} role="tab" aria-selected={view === 'device-history'} onClick={() => { setView('device-history'); setPage(1); }}>Historique appareils</button>
      <button className={view === 'risks' ? 'security-tab active' : 'security-tab'} role="tab" aria-selected={view === 'risks'} onClick={() => { setView('risks'); setPage(1); }}>Scores de risque</button>
    </div>
    {view === 'events' && <>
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
    </>}
    {view === 'devices' && <section className="surface section-card">
      <div className="notice-card"><Shield size={17} /><div><strong>Appareils liés aux comptes TEKO</strong><span>Les identifiants d’installation ne sont pas des identifiants matériels. Les journaux d’accès détaillés et adresses IP sont purgés après 90 jours. Le statut d’attestation reste « non configurée » tant qu’une vérification native réelle n’a pas été activée.</span></div></div>
      <div className="section-title"><div><h2>Appareils enregistrés</h2><p>Recherche par compte, modèle ou adresse IP récente.</p></div><span className="status-pill status-neutral">{devices.data?.total ?? 0} installation(s)</span></div>
      {devices.isLoading ? <StatePanel mode="loading" /> : devices.isError ? <StatePanel mode="error" onRetry={() => void devices.refetch()} /> : deviceItems.length === 0 ? <StatePanel mode="empty" /> : <div className="table-wrap"><table><thead><tr><th>Téléphone</th><th>Application</th><th>Comptes associés</th><th>IP et région récente</th><th>Risque</th><th>Attestation</th><th>Première / dernière activité</th></tr></thead><tbody>{deviceItems.map((item: AdminSecurityDevice) => <tr key={item.id}>
        <td><strong>{[item.manufacturer || item.brand, item.modelName].filter(Boolean).join(' ') || 'Modèle non fourni'}</strong><div className="cell-sub">{item.platform === 'ios' ? 'iOS' : 'Android'} {item.osVersion || '—'} · installation …{item.installationIdMasked}</div><div className="cell-sub">{item.isPhysicalDevice === false ? 'Simulateur déclaré' : item.isPhysicalDevice === true ? 'Appareil physique déclaré' : 'Type d’appareil inconnu'}</div></td>
        <td>{item.appVersion || '—'} <span className="cell-sub">build {item.appBuild || '—'}</span></td>
        <td>{item.associatedAccounts.length ? item.associatedAccounts.map((account) => <div key={account.userId}><strong>{account.name}</strong><div className="cell-sub">{account.email} · {account.role}</div></div>) : <span className="cell-sub">Aucun compte associé</span>}<div className="cell-sub">{item.sharedAccountCount > 1 ? `Partagé par ${item.sharedAccountCount} comptes` : 'Non partagé'}</div></td>
        <td className="mono">{[item.lastIpAddress, item.city, item.country].filter(Boolean).join(' · ') || '—'}</td>
        <td><span className={`status-pill ${item.riskLevel === 'critical' || item.riskLevel === 'high' ? 'status-bad' : item.riskLevel === 'medium' ? 'status-warn' : 'status-neutral'}`}>{item.riskScore}/100 · {titleCase(item.riskLevel)}</span></td>
        <td><span className="status-pill status-neutral">{item.integrityStatus === 'verified' ? 'Vérifiée' : item.integrityStatus === 'failed' ? 'Échec' : 'Non configurée'}</span><div className="cell-sub">{titleCase(item.integrityProvider)}</div></td>
        <td>{date(item.firstSeenAt)}<div className="cell-sub">{date(item.lastSeenAt)}</div></td>
      </tr>)}</tbody></table></div>}
      <div className="pagination"><span>{devices.data?.total ?? 0} appareil(s) trouvés</span><div className="action-row"><button className="btn btn-small" onClick={() => setPage(Math.max(1, page - 1))} disabled={page <= 1}>Précédent</button><button className="btn btn-small" onClick={() => setPage(page + 1)} disabled={deviceItems.length < 25}>Suivant</button></div></div>
    </section>}
    {view === 'device-history' && <section className="surface section-card">
      <div className="section-title"><div><h2>Historique des connexions et appareils</h2><p>Inscriptions, connexions réussies ou refusées, changements d’appareil et actualisations de session.</p></div><span className="status-pill status-neutral">{deviceEvents.data?.total ?? 0} événement(s)</span></div>
      {deviceEvents.isLoading ? <StatePanel mode="loading" /> : deviceEvents.isError ? <StatePanel mode="error" onRetry={() => void deviceEvents.refetch()} /> : deviceEventItems.length === 0 ? <StatePanel mode="empty" /> : <div className="table-wrap"><table><thead><tr><th>Activité</th><th>Compte</th><th>Appareil / application</th><th>Adresse IP / région</th><th>Signaux</th><th>Date</th></tr></thead><tbody>{deviceEventItems.map((item: AdminSecurityDeviceEvent) => <tr key={item.id}>
        <td><strong>{securityEventLabel(item.eventType === 'login_success' ? 'user.login.success' : item.eventType === 'login_failed' ? 'user.login.failed' : item.eventType === 'registration' ? 'user.registration' : item.eventType === 'device_refresh' ? 'device.login' : item.eventType)}</strong><div className="cell-sub">{item.eventType}</div></td>
        <td>{item.userName || 'Compte non identifié'}<div className="cell-sub">{item.userEmail || item.userId || ''}</div></td>
        <td>{[item.manufacturer || item.brand, item.modelName].filter(Boolean).join(' ') || 'Appareil non fourni'}<div className="cell-sub">{item.platform === 'ios' ? 'iOS' : item.platform === 'android' ? 'Android' : '—'} {item.osVersion || ''} · app {item.appVersion || '—'}</div><div className="cell-sub">Installation …{item.installationIdMasked || '—'}</div><div className="cell-sub" title={item.userAgent || undefined}>{item.userAgent || 'Client mobile'}</div></td>
        <td className="mono">{item.ipAddress || '—'}<div className="cell-sub">{[item.city, item.country].filter(Boolean).join(', ') || 'Région indisponible'}</div></td>
        <td><span className={`status-pill ${item.riskScore >= 70 ? 'status-bad' : item.riskScore >= 30 ? 'status-warn' : 'status-neutral'}`}>{item.riskScore}/100</span>{item.riskSignals.length ? item.riskSignals.map((signal, index) => <div className="cell-sub" key={`${signal.code}-${index}`}>{signal.detail}</div>) : <div className="cell-sub">Aucun signal relevé</div>}</td>
        <td>{date(item.occurredAt)}</td>
      </tr>)}</tbody></table></div>}
      <div className="pagination"><span>{deviceEvents.data?.total ?? 0} événement(s) trouvés</span><div className="action-row"><button className="btn btn-small" onClick={() => setPage(Math.max(1, page - 1))} disabled={page <= 1}>Précédent</button><button className="btn btn-small" onClick={() => setPage(page + 1)} disabled={deviceEventItems.length < 25}>Suivant</button></div></div>
    </section>}
    {view === 'risks' && <section className="surface section-card">
      <div className="section-title"><div><h2>Scores de risque</h2><p>Les scores orientent la revue; ils ne bloquent pas automatiquement l’utilisateur ni la commande.</p></div><select className="select" aria-label="Filtrer les scores de risque" value={riskType} onChange={(event) => { setRiskType(event.target.value as typeof riskType); setPage(1); }}><option value="all">Comptes et commandes</option><option value="user">Comptes</option><option value="order">Commandes</option></select></div>
      {risks.isLoading ? <StatePanel mode="loading" /> : risks.isError ? <StatePanel mode="error" onRetry={() => void risks.refetch()} /> : riskItems.length === 0 ? <StatePanel mode="empty" /> : <div className="table-wrap"><table><thead><tr><th>Type / référence</th><th>Compte</th><th>Montant / paiement</th><th>Risque</th><th>Signaux retenus</th><th>Évalué</th></tr></thead><tbody>{riskItems.map((item: AdminSecurityRisk) => <tr key={`${item.entityType}-${item.entityId}`}>
        <td><strong>{item.entityType === 'order' ? 'Commande' : 'Compte'}</strong><div className="cell-sub mono">{item.entityReference}</div>{item.transactionReference && <div className="cell-sub mono">{item.transactionReference}</div>}</td>
        <td>{item.userName || '—'}<div className="cell-sub">{item.userEmail || item.userId || ''}</div></td>
        <td>{item.amountXof == null ? '—' : money(item.amountXof)}<div className="cell-sub">{item.paymentStatus ? titleCase(item.paymentStatus) : ''}</div></td>
        <td><span className={`status-pill ${item.riskLevel === 'critical' || item.riskLevel === 'high' ? 'status-bad' : item.riskLevel === 'medium' ? 'status-warn' : 'status-neutral'}`}>{item.riskScore}/100 · {titleCase(item.riskLevel)}</span></td>
        <td>{item.signals.length ? item.signals.map((signal, index) => <div className="cell-sub" key={`${signal.code}-${index}`}><strong>{titleCase(signal.code)}</strong> · {signal.detail}</div>) : 'Aucun signal actif'}</td>
        <td>{date(item.updatedAt)}</td>
      </tr>)}</tbody></table></div>}
      <div className="pagination"><span>{risks.data?.total ?? 0} évaluation(s) trouvée(s)</span><div className="action-row"><button className="btn btn-small" onClick={() => setPage(Math.max(1, page - 1))} disabled={page <= 1}>Précédent</button><button className="btn btn-small" onClick={() => setPage(page + 1)} disabled={riskItems.length < 25}>Suivant</button></div></div>
    </section>}
  </div>;
}

function securityEventLabel(value: string) {
  const names: Record<string, string> = {
    'user.login.success': 'Connexion utilisateur réussie',
    'user.login.failed': 'Échec de connexion utilisateur',
    'user.registration': 'Nouvelle inscription mobile',
    'fraud.shared_device': 'Appareil partagé entre plusieurs comptes',
    'fraud.mass_registration': 'Plusieurs inscriptions depuis une même adresse',
    'fraud.high_risk_login': 'Connexion avec risque élevé',
    'fraud.repeated_auth_attempts': 'Tentatives de connexion répétées',
    'fraud.high_risk_transaction': 'Commande présentant un risque élevé',
    'device.login': 'Activité sur un appareil connu',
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
  const [adjustmentTurnstileToken, setAdjustmentTurnstileToken] = useState('');
  const [adjustmentTurnstileReset, setAdjustmentTurnstileReset] = useState(0);
  const [resultMessage, setResultMessage] = useState('');
  const turnstileConfig = useGetAdminTurnstileConfig({ query: { retry: false } });
  const turnstileEnabled = turnstileConfig.data?.enabled === true;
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
    if (!adjustmentTarget || !turnstileConfig.isSuccess || (turnstileEnabled && !adjustmentTurnstileToken)) return;
    adjustBalance.mutate({
      sellerId: adjustmentTarget.sellerId,
      data: {
        shopId: adjustmentTarget.shopId,
        amountXof: Number(adjustmentAmount),
        reason: adjustmentReason.trim(),
        ...(turnstileEnabled ? { turnstileToken: adjustmentTurnstileToken } : {}),
      },
    }, {
      onSuccess: (result) => {
        setResultMessage(`Solde mis à jour : ${money(result.balanceBeforeXof)} → ${money(result.balanceAfterXof)}.`);
        setAdjustmentTarget(null);
        setAdjustmentAmount('');
        setAdjustmentReason('');
        setAdjustmentTurnstileToken('');
        refresh();
      },
      onError: () => {
        setAdjustmentTurnstileToken('');
        setAdjustmentTurnstileReset((value) => value + 1);
      },
    });
  };
  const rows = transactions.data?.items ?? [];
  const accountRows = accounts.data?.items ?? [];
  return <section className="finance-investigation surface section-card">
    <div className="section-title"><div><h2>Recherche et historique financier</h2><p>Recherchez par acheteur, vendeur, e-mail, boutique ou référence de transaction.</p></div><select className="select" aria-label="Type de mouvement" value={type} onChange={(event) => setType(event.target.value as typeof type)}><option value="all">Tous les mouvements</option><option value="orders">Commandes</option><option value="payments">Paiements</option><option value="refunds">Remboursements</option><option value="withdrawals">Retraits</option><option value="seller_balance">Soldes vendeurs</option><option value="referrals">Commissions de parrainage</option><option value="certifications">Certifications</option><option value="withdrawal_accounts">Comptes de retrait</option></select></div>
    <div className="notice-card"><Wallet size={16} /><div><strong>Traçabilité des soldes</strong><span>Les soldes vendeur avant/après proviennent du registre des commandes confirmées, retraits et ajustements. Les paiements externes acheteur n’utilisent pas de portefeuille TEKO; leur solde est donc non applicable.</span></div></div>
    {resultMessage && <div className="status-message" role="status">{resultMessage}</div>}
    {(transactions.isLoading || accounts.isLoading) ? <StatePanel mode="loading" /> : transactions.isError || accounts.isError ? <StatePanel mode="error" onRetry={() => { void transactions.refetch(); void accounts.refetch(); }} /> : rows.length === 0 ? <StatePanel mode="empty" /> : <div className="table-wrap"><table><thead><tr><th>Date / référence</th><th>Client / vendeur</th><th>Type</th><th>Montant</th><th>Solde avant → après</th><th>Statut</th><th>Action / trace</th></tr></thead><tbody>{rows.map((item: AdminFinanceTransaction) => <tr key={`${item.type}-${item.id}`}><td><strong>{date(item.occurredAt)}</strong><div className="cell-sub mono">{item.reference ?? item.id}</div></td><td><strong>{item.userName ?? '—'}</strong><div className="cell-sub">{item.userEmail ?? item.shopName ?? ''}</div>{item.counterpartyName && <div className="cell-sub">Interlocuteur : {item.counterpartyName}</div>}</td><td>{financeTypeLabel(item.type)}<div className="cell-sub">{item.note ?? ''}</div></td><td className="mono">{item.amountXof === null ? '—' : money(item.amountXof)}</td><td>{item.balanceScope ? <span className="mono">{money(item.balanceBeforeXof)} → {money(item.balanceAfterXof)}</span> : <span className="cell-sub">Non applicable</span>}</td><td><span className={`status-pill ${statusClass(item.status)}`}>{statusLabel(item.status)}</span></td><td><div className="cell-sub">{[item.actorName, item.ipAddress, item.city, item.country].filter(Boolean).join(' · ') || '—'}</div><div className="action-row">{canManage && item.userId && item.shopId && <button className="btn btn-small" onClick={() => startAccountCreate(item)}>Compte de retrait</button>}{canManage && item.balanceScope === 'seller_wallet' && item.userId && item.shopId && <button className="btn btn-small" onClick={() => { setAdjustmentTarget({ sellerId: item.userId!, shopId: item.shopId!, sellerName: item.userName ?? '' }); setAdjustmentTurnstileToken(''); setAdjustmentTurnstileReset((value) => value + 1); setResultMessage(''); }}>Ajuster solde</button>}</div></td></tr>)}</tbody></table></div>}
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
      <div className="section-title"><div><h3>Ajuster le solde de {adjustmentTarget.sellerName || 'ce vendeur'}</h3><p>Montant positif pour créditer, négatif pour débiter. Le solde ne peut pas devenir négatif.</p></div><button type="button" className="btn btn-small" onClick={() => { setAdjustmentTarget(null); setAdjustmentTurnstileToken(''); }}>Fermer</button></div>
      <div className="form-grid"><label className="form-label">Montant signé (F CFA)<input className="field" type="number" step="1" value={adjustmentAmount} onChange={(event) => setAdjustmentAmount(event.target.value)} required /></label><label className="form-label">Motif obligatoire<input className="field" value={adjustmentReason} onChange={(event) => setAdjustmentReason(event.target.value)} required minLength={5} maxLength={500} /></label></div>
      <div className="confidential-note"><ShieldCheck size={15} /><span>Cette action est immédiate. Le montant, le solde avant/après, votre identité, l’adresse IP et le motif seront inscrits au registre.</span></div>
      {turnstileEnabled && turnstileConfig.data?.siteKey && <CloudflareTurnstile key={adjustmentTurnstileReset} siteKey={turnstileConfig.data.siteKey} action="admin_wallet_adjustment" onToken={setAdjustmentTurnstileToken} />}
      {!turnstileConfig.isSuccess && !turnstileConfig.isError && <p role="status">Chargement de la vérification de sécurité…</p>}
      {turnstileConfig.isError && <p className="form-error">La configuration de sécurité est indisponible. Réessayez plus tard.</p>}
      <button className="btn btn-danger" type="submit" disabled={adjustBalance.isPending || !turnstileConfig.isSuccess || (turnstileEnabled && !adjustmentTurnstileToken) || !Number.isSafeInteger(Number(adjustmentAmount)) || Number(adjustmentAmount) === 0 || adjustmentReason.trim().length < 5}>{adjustBalance.isPending ? 'Application…' : 'Confirmer l’ajustement'}</button>{adjustBalance.isError && <p className="form-error">{friendlyError(adjustBalance.error)}</p>}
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

function EditUserReferralCodeDialog({ user, busy, error, onClose, onSave }: { user: ReferralCodeEditTarget; busy: boolean; error: string; onClose: () => void; onSave: (code: string, note: string) => void }) {
  const [code, setCode] = useState((user.inviteCode ?? '').toUpperCase());
  const [note, setNote] = useState('');
  const normalizedCode = code.trim().toUpperCase().replace(/\s+/g, '');
  const validCode = /^[A-Z0-9]{4,12}$/.test(normalizedCode);
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (validCode && note.trim().length >= 5) onSave(normalizedCode, note.trim());
  };

  return <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) onClose(); }}>
    <section className="modal" role="dialog" aria-modal="true" aria-labelledby="referral-code-title" data-testid="dialog-edit-referral-code">
      <span className="eyebrow">Compte utilisateur</span>
      <h2 id="referral-code-title">Personnaliser le code</h2>
      <p><strong>{user.name}</strong> <span className="mono">{user.id}</span></p>
      <form onSubmit={submit}>
        <div className="cell-sub">Ce code sert aux invitations et au parrainage TEKO ; il ne crée pas de remise sur un achat.</div>
        <label className="form-label" htmlFor="user-referral-code">Nouveau code promo / parrainage</label>
        <input id="user-referral-code" className="field" required minLength={4} maxLength={12} autoComplete="off" autoCapitalize="characters" value={code} onChange={(event) => setCode(event.target.value.toUpperCase().replace(/\s+/g, '').replace(/[^A-Z0-9]/g, '').slice(0, 12))} placeholder="Ex. TEKO2026" data-testid="input-user-referral-code" />
        <div className="cell-sub">4 à 12 lettres ou chiffres, sans espace. Code actuel : <span className="mono">{user.inviteCode || 'aucun'}</span></div>
        <label className="form-label" htmlFor="user-referral-code-note">Motif de la modification</label>
        <textarea id="user-referral-code-note" className="textarea" rows={3} required minLength={5} maxLength={500} value={note} onChange={(event) => setNote(event.target.value)} placeholder="Indiquez pourquoi ce code est modifié." data-testid="input-user-referral-code-note" />
        <div className="confidential-note"><ShieldCheck size={15} /><span>L’ancien code ne pourra plus être utilisé pour de nouveaux parrainages. Les parrainages déjà enregistrés restent associés au compte.</span></div>
        {error && <div className="form-error" role="alert" data-testid="status-referral-code-error">{error}</div>}
        <div className="modal-actions">
          <button type="button" className="btn" onClick={onClose} disabled={busy}>Annuler</button>
          <button type="submit" className="btn btn-primary" disabled={busy || !validCode || note.trim().length < 5} data-testid="button-save-referral-code">{busy ? 'Enregistrement…' : 'Enregistrer le code'} <Check size={13} /></button>
        </div>
      </form>
    </section>
  </div>;
}

function AdminUserReferralsDialog({ user, onClose }: { user: ReferralCodeEditTarget; onClose: () => void }) {
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const params = { userId: user.id, search: search.trim() || undefined, page, pageSize: 25 };
  const referrals = useGetAdminUserReferrals(params, {
    query: {
      queryKey: getGetAdminUserReferralsQueryKey(params),
      refetchOnMount: 'always',
      refetchOnWindowFocus: true,
    },
  });
  const summary = referrals.data?.summary;
  const team = referrals.data?.team;
  const items = team?.items ?? [];
  const totalPages = Math.max(1, team?.totalPages ?? 1);
  const metrics = summary ? [
    ['Membres directs', String(summary.invitedUsers), 'Clients et vendeurs'],
    ['Membres récompensés', String(summary.rewardedUsers), 'Première commande confirmée'],
    ['Récompenses gagnées', `${summary.earnedRewardCoins} coins`, 'Total attribué'],
    ['Coins disponibles', `${summary.availableCoins} coins`, 'Après conversions'],
    ['Converti en commission', money(summary.convertedXof), 'Conversions enregistrées'],
    ['Commission disponible', money(summary.availableXof), 'Solde actuel'],
    ['Retraits en attente', money(summary.pendingWithdrawalXof), 'Demandes non finalisées'],
    ['Retraits terminés', money(summary.completedWithdrawalXof), 'Montants marqués payés'],
  ] : [];
  const retry = () => { void referrals.refetch(); };

  useEffect(() => { setPage(1); }, [search]);

  return <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <section className="modal" style={{ width: 'min(100%, 820px)', maxHeight: '90dvh', overflow: 'auto' }} role="dialog" aria-modal="true" aria-labelledby="referral-team-title" data-testid="dialog-referral-team">
      <span className="eyebrow">Parrainage · accès financier</span>
      <h2 id="referral-team-title">Équipe et récompenses</h2>
      <p>Compte sélectionné : <strong>{referrals.data?.account.name ?? user.name}</strong> · {referrals.data?.account.role ?? '—'} · code <span className="mono">{referrals.data?.account.inviteCode || user.inviteCode || 'aucun'}</span></p>

      {referrals.isError && <div className="page-error" role="alert" data-testid="status-referral-team-error">{friendlyError(referrals.error)} <button className="btn btn-small" onClick={retry}>Réessayer</button></div>}
      {referrals.isLoading && !referrals.data ? <div className="skeleton" style={{ height: 180, marginTop: 16 }} /> : null}
      {summary && <div className="metric-grid" style={{ marginTop: 14 }} data-testid="referral-team-summary">
        {metrics.map(([label, value, foot]) => <article className="surface metric" key={label}>
          <span className="metric-label">{label}</span>
          <strong className="metric-value" style={{ fontSize: 19 }}>{value}</strong>
          <span className="metric-foot">{foot}</span>
        </article>)}
      </div>}

      <section className="surface section-card" style={{ marginTop: 14 }}>
        <div className="section-title">
          <div><h2>Membres de l’équipe</h2><p>Chaque ligne indique le type de compte et la récompense déjà attribuée à ce membre.</p></div>
          <button className="btn btn-small" onClick={retry} disabled={referrals.isFetching}><RefreshCw size={12} /> Actualiser</button>
        </div>
        <div className="search-field" style={{ maxWidth: 360, marginBottom: 12 }}><Search size={14} /><input className="field" type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Nom, e-mail ou type de compte…" aria-label="Rechercher dans l’équipe de parrainage" data-testid="input-referral-team-search" /></div>
        {referrals.isLoading && !referrals.data ? null : items.length === 0 ? <div className="empty-state"><p>{search ? 'Aucun membre ne correspond à la recherche.' : 'Aucun client ou vendeur n’est associé à ce code.'}</p></div> : <div className="table-wrap"><table><thead><tr><th>Membre</th><th>Type</th><th>Inscrit le</th><th>Récompense reçue</th></tr></thead><tbody>
          {items.map((member) => <tr key={member.id} data-testid={`row-referral-member-${member.id}`}>
            <td><div className="cell-title">{member.name}</div><div className="cell-sub">{member.email || member.id}</div>{member.orderId && <div className="cell-sub mono">Commande · {member.orderId}</div>}</td>
            <td><span className="status-pill status-neutral">{member.role === 'Vendeur' ? 'Vendeur' : 'Client'}</span><div className="cell-sub">{member.status === 'disabled' ? 'Compte désactivé' : 'Compte actif'}</div></td>
            <td>{date(member.createdAt)}</td>
            <td>{member.rewardCoins > 0 ? <><span className="status-pill status-good">{member.rewardCoins} coins · {member.rewardStatus === 'available' ? 'Disponible' : titleCase(member.rewardStatus)}</span><div className="cell-sub">{date(member.rewardedAt)}</div></> : <span className="status-pill status-neutral">Aucune récompense attribuée</span>}</td>
          </tr>)}
        </tbody></table></div>}
        {team && team.total > 0 && <div className="pagination"><span>{team.total} membre{team.total === 1 ? '' : 's'} · page {team.page} sur {totalPages}</span><div className="action-row"><button className="btn btn-small" onClick={() => setPage(Math.max(1, page - 1))} disabled={page <= 1 || referrals.isFetching}>Précédent</button><button className="btn btn-small" onClick={() => setPage(Math.min(totalPages, page + 1))} disabled={page >= totalPages || referrals.isFetching}>Suivant</button></div></div>}
      </section>
      <div className="modal-actions"><button className="btn" onClick={onClose}>Fermer</button></div>
    </section>
  </div>;
}

function ActionDialog({ draft, reason, setReason, reference, setReference, paymentMethod, setPaymentMethod, amount, setAmount, busy, error, onClose, onConfirm }: { draft: ActionDraft; reason: string; setReason: (value: string) => void; reference: string; setReference: (value: string) => void; paymentMethod: 'mixx' | 'moov' | 'wallet'; setPaymentMethod: (value: 'mixx' | 'moov' | 'wallet') => void; amount: string; setAmount: (value: string) => void; busy: boolean; error: string; onClose: () => void; onConfirm: (status: string, active?: boolean, permissions?: string[]) => void }) {
  const [status, setStatus] = useState(draft.status);
  const [adminActive, setAdminActive] = useState(draft.current?.endsWith('|active') ?? true);
  const [customPermissions, setCustomPermissions] = useState(draft.customPermissions ?? []);
  useEffect(() => { setStatus(draft.status); }, [draft.id, draft.entity, draft.status]);
  useEffect(() => { setAdminActive(draft.current?.endsWith('|active') ?? true); }, [draft.id, draft.current]);
  useEffect(() => { setCustomPermissions(draft.customPermissions ?? []); }, [draft.id, draft.customPermissions]);
  const statuses: Record<string, string[]> = { user: ['active', 'disabled'], shop: ['published', 'paused', 'rejected'], product: ['published', 'paused', 'rejected'], order: ['paid', 'failed'], withdrawal: ['processing', 'completed', 'rejected'], report: ['investigating', 'resolved', 'dismissed'], kyc: ['approved', 'rejected'], admin: ['super_admin', 'operations', 'finance', 'kyc_reviewer', 'auditor', 'custom'] };
  const isCert = draft.entity === 'certification';
  const needsReference = draft.entity === 'withdrawal' || draft.entity === 'order' || isCert;
  const reasonMin = ['user', 'shop', 'product', 'kyc', 'certification', 'admin'].includes(draft.entity) ? 5 : 3;
  const heading: Record<string, string> = { user: 'Modifier l’accès au compte', shop: 'Décision de modération', product: 'Décision de modération', order: 'Revue du paiement', withdrawal: 'Instruction de versement', report: 'Qualifier le signalement', kyc: 'Décision KYC', certification: 'Confirmation de paiement', admin: 'Modifier les habilitations' };
  return <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) onClose(); }}><section className="modal" role="dialog" aria-modal="true" aria-labelledby="action-title">
    <span className="eyebrow">{draft.entity === 'kyc' ? 'Décision sensible' : 'Action administrative'}</span><h2 id="action-title">{heading[draft.entity] ?? 'Confirmer la décision'}</h2><p>Objet : <strong>{draft.title}</strong> <span className="mono">{draft.id}</span>. Cette action sera transmise à l’API et enregistrée dans l’audit.</p>
    {!isCert && <><label className="form-label" htmlFor="action-status">Décision</label><select id="action-status" className="select" style={{ width: '100%' }} value={status} onChange={(event) => setStatus(event.target.value)}>{(statuses[draft.entity] ?? []).map((value) => <option key={value} value={value}>{statusLabel(value)}</option>)}</select></>}
    {draft.entity === 'admin' && <label className="form-label" style={{ display: 'flex', gap: 8, alignItems: 'center' }}><input type="checkbox" checked={adminActive} onChange={(event) => setAdminActive(event.target.checked)} /> Accès administrateur actif</label>}
     {draft.entity === 'admin' && status === 'custom' && <AdminPermissionsEditor permissions={customPermissions} onChange={setCustomPermissions} />}
    {isCert && <div className="form-grid"><div><label className="form-label" htmlFor="cert-method">Canal de paiement</label><select id="cert-method" className="select" style={{ width: '100%' }} value={paymentMethod} onChange={(event) => setPaymentMethod(event.target.value as 'mixx' | 'moov' | 'wallet')}><option value="mixx">Mixx</option><option value="moov">Moov</option><option value="wallet">Portefeuille</option></select></div><div><label className="form-label" htmlFor="cert-amount">Montant (F CFA)</label><input id="cert-amount" className="field" type="number" min={5000} max={5000} value={amount} onChange={(event) => setAmount(event.target.value)} /></div></div>}
    {needsReference && <><label className="form-label" htmlFor="action-reference">Référence opérateur / prestataire</label><input id="action-reference" className="field" value={reference} onChange={(event) => setReference(event.target.value)} maxLength={160} placeholder="Référence confirmée par l’opérateur" data-testid="input-action-reference" /></>}
    <label className="form-label" htmlFor="action-reason">{isCert ? 'Note de vérification' : 'Motif / note opérateur'}</label><textarea id="action-reason" className="textarea" rows={3} minLength={reasonMin} maxLength={500} value={reason} onChange={(event) => setReason(event.target.value)} placeholder="Contexte vérifiable de la décision…" data-testid="input-action-reason" />
    {error && <div className="form-error" role="alert">{error}</div>}
    <div className="confidential-note"><ShieldCheck size={15} /><span>{draft.entity === 'withdrawal' || draft.entity === 'order' || isCert ? 'Confirmation manuelle exigée. Ne validez qu’après vérification réelle de la transaction et de sa référence.' : 'La décision et son motif seront associés à votre session administrateur.'}</span></div>
      <div className="modal-actions"><button className="btn" onClick={onClose} disabled={busy}>Annuler</button><button className="btn btn-primary" onClick={() => onConfirm(status, adminActive, customPermissions)} disabled={busy || reason.trim().length < reasonMin || (needsReference && reference.trim().length < 3) || (isCert && Number(amount) !== 5000) || (draft.entity === 'admin' && status === 'custom' && customPermissions.length === 0)} data-testid="button-confirm-action">{busy ? 'Transmission…' : 'Confirmer la décision'} <Check size={13} /></button></div>
  </section></div>;
}

function NotFoundPage() {
  return <main className="auth-panel" style={{ minHeight: '100dvh' }}><div className="auth-form"><span className="eyebrow">Erreur 404</span><h2>Cet écran n’existe pas.</h2><a className="btn btn-primary" href="/">Retour à l’écran d’accueil <ArrowRight size={13} /></a></div></main>;
}

function Router() {
  return <Switch>
    <Route path="/login" component={Console} /><Route path="/" component={Console} />
    <Route path="/kyc/:id" component={Console} />
    {navItems.slice(1).map((item) => <Route key={item.href} path={item.href} component={Console} />)}
    <Route component={Console} />
  </Switch>;
}

function App() {
  const fallbackBase = String(import.meta.env.VITE_ADMIN_ROUTE_BASE || '').replace(/\/$/, '');
  const pathname = typeof window === 'undefined' ? fallbackBase : window.location.pathname.replace(/\/+$/, '') || '/';

  let routeBase = fallbackBase;
  if (typeof window !== 'undefined') {
    const savedBase = window.sessionStorage.getItem('teko-admin-route-base') || '';
    const routeSuffixes = ['/login', ...navItems.map((item) => item.href).filter((href) => href !== '/')];
    const dynamicUserDetailSuffix = pathname.match(/\/users\/[A-Za-z0-9_-]{1,100}$/)?.[0];
    const dynamicKycDetailSuffix = pathname.match(/\/kyc\/[A-Za-z0-9_-]{1,100}$/)?.[0];
    const matchedSuffix = routeSuffixes.find((suffix) => pathname.endsWith(suffix)) ?? dynamicUserDetailSuffix ?? dynamicKycDetailSuffix;
    const isUnderFallback = fallbackBase === ''
      || pathname === fallbackBase
      || pathname.startsWith(`${fallbackBase}/`);
    if (matchedSuffix && isUnderFallback) {
      routeBase = pathname.slice(0, -matchedSuffix.length) || '/';
      window.sessionStorage.setItem('teko-admin-route-base', routeBase);
    } else if (savedBase && (pathname === savedBase || pathname.startsWith(`${savedBase}/`))) {
      routeBase = savedBase;
    } else if (fallbackBase === '' && pathname !== '/') {
      routeBase = pathname;
      window.sessionStorage.setItem('teko-admin-route-base', routeBase);
    }
  }

  return <QueryClientProvider client={queryClient}><WouterRouter base={routeBase}><Router /></WouterRouter></QueryClientProvider>;
}

export default App;
