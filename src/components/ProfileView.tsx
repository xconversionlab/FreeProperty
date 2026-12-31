import { useEffect, useState } from 'react';
import {
  AlertCircle,
  Bell,
  Download,
  Heart,
  KeyRound,
  Lock,
  LogOut,
  Mail,
  Shield,
} from 'lucide-react';
import { authFetch } from '../lib/firebase.ts';
import { formatInr, formatInrCompact, humanizeLabel } from '../lib/format.ts';
import type {
  IntegrationStatusMap,
  SubscriptionSummary,
  UserProfile,
} from '../types.ts';

interface ProfileViewProps {
  user: UserProfile | null;
  subscriptions: SubscriptionSummary[];
  canClaimSuperAdmin: boolean;
  integrations: IntegrationStatusMap | null;
  onSignInGoogle: () => void;
  onAuthSession: (token: string, user: UserProfile) => void;
  onSignOut: () => void;
  onSelectProperty: (id: number) => void;
  onOpenAdmin: () => void;
  onRefreshAccount: () => void;
  onToast: (message: string, tone?: 'success' | 'error' | 'info') => void;
}

export function ProfileView({
  user,
  subscriptions,
  canClaimSuperAdmin,
  integrations,
  onSignInGoogle,
  onAuthSession,
  onSignOut,
  onSelectProperty,
  onOpenAdmin,
  onRefreshAccount,
  onToast,
}: ProfileViewProps) {
  const [tab, setTab] = useState<'overview' | 'shortlists' | 'unlocks' | 'listings' | 'documents' | 'notifications'>('overview');
  const [shortlists, setShortlists] = useState<Array<Record<string, unknown>>>([]);
  const [unlocks, setUnlocks] = useState<Array<Record<string, unknown>>>([]);
  const [myListings, setMyListings] = useState<Array<Record<string, unknown>>>([]);
  const [transactions, setTransactions] = useState<Array<Record<string, unknown>>>([]);
  const [agreements, setAgreements] = useState<Array<Record<string, unknown>>>([]);
  const [notifications, setNotifications] = useState<Array<Record<string, unknown>>>([]);
  const [claiming, setClaiming] = useState(false);

  const [fullName, setFullName] = useState(user?.fullName ?? '');
  const [phone, setPhone] = useState(user?.phone ?? '');
  const [city, setCity] = useState(user?.city ?? '');
  const [saving, setSaving] = useState(false);

  // Unauthenticated email/password & first-run Super Admin setup state
  const [authMode, setAuthMode] = useState<'login' | 'register' | 'bootstrap'>('login');
  const [authStatus, setAuthStatus] = useState<{ canClaimSuperAdmin: boolean; bootstrapEmailRestricted: boolean } | null>(null);
  const [authFullName, setAuthFullName] = useState('');
  const [authEmail, setAuthEmail] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [authPhone, setAuthPhone] = useState('');
  const [authCity, setAuthCity] = useState('');
  const [authSubmitting, setAuthSubmitting] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  useEffect(() => {
    setFullName(user?.fullName ?? '');
    setPhone(user?.phone ?? '');
    setCity(user?.city ?? '');
  }, [user]);

  useEffect(() => {
    if (user) return;
    let active = true;
    fetch('/api/auth/status')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!active || !data) return;
        setAuthStatus({
          canClaimSuperAdmin: Boolean(data.canClaimSuperAdmin),
          bootstrapEmailRestricted: Boolean(data.bootstrapEmailRestricted),
        });
      })
      .catch(() => {
        // Non-fatal if status check cannot be completed right now
      });
    return () => {
      active = false;
    };
  }, [user]);

  useEffect(() => {
    if (!user) return;
    let active = true;
    const load = async () => {
      try {
        const [s, u, l, t, a, n] = await Promise.all([
          authFetch('/api/me/shortlists').then((r) => r.json()),
          authFetch('/api/me/unlocks').then((r) => r.json()),
          authFetch('/api/me/properties').then((r) => r.json()),
          authFetch('/api/me/transactions').then((r) => r.json()),
          authFetch('/api/me/agreements').then((r) => r.json()),
          authFetch('/api/me/notifications').then((r) => r.json()),
        ]);
        if (!active) return;
        setShortlists(s.items ?? []);
        setUnlocks(u.items ?? []);
        setMyListings(l.items ?? []);
        setTransactions(t.items ?? []);
        setAgreements(a.items ?? []);
        setNotifications(n.items ?? []);
      } catch {
        if (active) onToast('Unable to load account records.', 'error');
      }
    };
    load();
    return () => {
      active = false;
    };
  }, [user, onToast]);

  if (!user) {
    const handleAuthSubmit = async (e: React.FormEvent) => {
      e.preventDefault();
      setAuthError(null);
      setAuthSubmitting(true);
      try {
        const endpoint =
          authMode === 'login'
            ? '/api/auth/login'
            : authMode === 'register'
              ? '/api/auth/register'
              : '/api/auth/bootstrap-admin';
        const payload =
          authMode === 'login'
            ? { email: authEmail.trim(), password: authPassword }
            : {
                fullName: authFullName.trim(),
                email: authEmail.trim(),
                password: authPassword,
                phone: authPhone.trim() || undefined,
                city: authCity.trim() || undefined,
              };

        const resp = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        const data = (await resp.json()) as {
          token?: string;
          user?: UserProfile;
          error?: string;
        };
        if (!resp.ok || !data.token || !data.user) {
          throw new Error(data.error || 'Authentication failed. Please check your details.');
        }

        setAuthPassword('');
        onAuthSession(data.token, data.user);
        onToast(
          authMode === 'login'
            ? 'Signed in successfully.'
            : authMode === 'bootstrap'
              ? 'Super Admin account created and signed in.'
              : 'Account created and signed in.',
          'success',
        );
      } catch (err) {
        setAuthError(err instanceof Error ? err.message : 'Unable to complete sign-in.');
      } finally {
        setAuthSubmitting(false);
      }
    };

    const showBootstrapTab = Boolean(authStatus?.canClaimSuperAdmin);

    return (
      <div className="max-w-lg mx-auto px-4 py-10 md:py-14 space-y-6">
        <div className="bg-white border border-[#E5E0D5] rounded-2xl p-6 sm:p-8 space-y-6">
          <div className="text-center space-y-1.5">
            <h1 className="font-display text-3xl font-semibold text-[#1A1A1D]">
              {authMode === 'login'
                ? 'Sign in to FreeProperty.in'
                : authMode === 'register'
                  ? 'Create your account'
                  : 'First-Run Super Admin Setup'}
            </h1>
            <p className="text-sm text-[#5A5A60]">
              {authMode === 'bootstrap'
                ? 'Register the initial Super Admin account once. This option locks permanently after setup.'
                : 'Manage shortlists, unlock owner contacts, post listings, and access rental agreements.'}
            </p>
          </div>

          <div
            role="tablist"
            aria-label="Authentication options"
            className={`grid gap-1 p-1 rounded-xl bg-[#FAF8F4] border border-[#E5E0D5] ${
              showBootstrapTab ? 'grid-cols-3' : 'grid-cols-2'
            }`}
          >
            <button
              type="button"
              role="tab"
              aria-selected={authMode === 'login'}
              onClick={() => {
                setAuthMode('login');
                setAuthError(null);
              }}
              className={`h-9 rounded-lg text-xs font-semibold transition-colors ${
                authMode === 'login'
                  ? 'bg-[#1A1A1D] text-white'
                  : 'text-[#5A5A60] hover:text-[#1A1A1D]'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={authMode === 'register'}
              onClick={() => {
                setAuthMode('register');
                setAuthError(null);
              }}
              className={`h-9 rounded-lg text-xs font-semibold transition-colors ${
                authMode === 'register'
                  ? 'bg-[#1A1A1D] text-white'
                  : 'text-[#5A5A60] hover:text-[#1A1A1D]'
              }`}
            >
              Create Account
            </button>
            {showBootstrapTab && (
              <button
                type="button"
                role="tab"
                aria-selected={authMode === 'bootstrap'}
                onClick={() => {
                  setAuthMode('bootstrap');
                  setAuthError(null);
                }}
                className={`h-9 rounded-lg text-xs font-semibold transition-colors ${
                  authMode === 'bootstrap'
                    ? 'bg-[#1A1A1D] text-[#F7B731]'
                    : 'text-[#92400E] hover:text-[#1A1A1D]'
                }`}
              >
                Admin Setup
              </button>
            )}
          </div>

          {authMode === 'bootstrap' && (
            <div className="p-3.5 rounded-xl bg-amber-50/80 border border-[#92400E]/20 text-xs text-[#1A1A1D] leading-relaxed">
              <p className="font-semibold flex items-center gap-1.5">
                <Shield className="w-3.5 h-3.5 text-[#92400E]" />
                <span>One-time workspace administrator registration</span>
              </p>
              <p className="text-[#5A5A60] mt-1">
                {authStatus?.bootstrapEmailRestricted
                  ? 'Restricted to the configured ADMIN_BOOTSTRAP_EMAIL address. Once created, this setup tab is permanently disabled.'
                  : 'No Super Admin account exists yet. Create yours now to manage listings, plans, legal templates, and settings. This tab locks immediately afterwards.'}
              </p>
            </div>
          )}

          <form onSubmit={handleAuthSubmit} className="space-y-4">
            {authMode !== 'login' && (
              <div>
                <label className="block text-xs font-medium text-[#5A5A60] mb-1">Full Name</label>
                <input
                  type="text"
                  required
                  minLength={2}
                  value={authFullName}
                  onChange={(e) => setAuthFullName(e.target.value)}
                  placeholder="Aarav Mehta"
                  className="w-full h-11 px-3.5 rounded-lg border border-[#E5E0D5] bg-[#FAF8F4] text-sm text-[#1A1A1D] focus:outline-none focus:border-[#1A1A1D]"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-[#5A5A60] mb-1">Email Address</label>
              <div className="relative">
                <Mail className="w-4 h-4 text-[#5A5A60] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="email"
                  required
                  autoComplete="email"
                  value={authEmail}
                  onChange={(e) => setAuthEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full h-11 pl-10 pr-3.5 rounded-lg border border-[#E5E0D5] bg-[#FAF8F4] text-sm text-[#1A1A1D] focus:outline-none focus:border-[#1A1A1D]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#5A5A60] mb-1">
                Password{authMode !== 'login' ? ' (min. 8 characters)' : ''}
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-[#5A5A60] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="password"
                  required
                  minLength={authMode === 'login' ? 1 : 8}
                  autoComplete={authMode === 'login' ? 'current-password' : 'new-password'}
                  value={authPassword}
                  onChange={(e) => setAuthPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full h-11 pl-10 pr-3.5 rounded-lg border border-[#E5E0D5] bg-[#FAF8F4] text-sm text-[#1A1A1D] focus:outline-none focus:border-[#1A1A1D]"
                />
              </div>
            </div>

            {authMode !== 'login' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#5A5A60] mb-1">Phone (optional)</label>
                  <input
                    type="tel"
                    value={authPhone}
                    onChange={(e) => setAuthPhone(e.target.value)}
                    placeholder="+91 ..."
                    className="w-full h-11 px-3.5 rounded-lg border border-[#E5E0D5] bg-[#FAF8F4] text-sm text-[#1A1A1D] focus:outline-none focus:border-[#1A1A1D]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#5A5A60] mb-1">City (optional)</label>
                  <input
                    type="text"
                    value={authCity}
                    onChange={(e) => setAuthCity(e.target.value)}
                    placeholder="Bengaluru"
                    className="w-full h-11 px-3.5 rounded-lg border border-[#E5E0D5] bg-[#FAF8F4] text-sm text-[#1A1A1D] focus:outline-none focus:border-[#1A1A1D]"
                  />
                </div>
              </div>
            )}

            {authError && (
              <div
                role="alert"
                className="px-3.5 py-2.5 rounded-lg bg-red-50 border border-red-200 text-xs text-[#991B1B]"
              >
                {authError}
              </div>
            )}

            <button
              type="submit"
              disabled={authSubmitting}
              className="w-full h-11 rounded-xl bg-[#1A1A1D] hover:bg-[#2A2A2F] text-white text-sm font-semibold transition-colors disabled:opacity-60"
            >
              {authSubmitting
                ? 'Please wait...'
                : authMode === 'login'
                  ? 'Sign In with Email'
                  : authMode === 'bootstrap'
                    ? 'Create Super Admin Account'
                    : 'Create Account'}
            </button>
          </form>

          <div className="flex items-center gap-3">
            <div className="h-px flex-1 bg-[#E5E0D5]" />
            <span className="text-[11px] uppercase tracking-wider text-[#5A5A60]">or</span>
            <div className="h-px flex-1 bg-[#E5E0D5]" />
          </div>

          <button
            type="button"
            onClick={onSignInGoogle}
            className="w-full h-11 rounded-xl bg-[#F7B731] hover:bg-[#E5A41F] text-[#1A1A1D] text-sm font-semibold transition-colors"
          >
            Continue with Google
          </button>
        </div>

        <div className="bg-white border border-[#E5E0D5] rounded-2xl p-5">
          <div className="flex items-start gap-3">
            <AlertCircle className="w-4 h-4 text-[#92400E] shrink-0 mt-0.5" />
            <div className="text-xs text-[#5A5A60] leading-relaxed space-y-1">
              <p className="font-semibold text-[#1A1A1D]">Optional External Integrations</p>
              <p>
                <strong>Mobile OTP:</strong> {integrations?.otp.label ?? 'Setup required'}. SMS login stays disabled until <code className="font-mono">OTP_PROVIDER_API_KEY</code> and <code className="font-mono">OTP_PROVIDER_SENDER_ID</code> are configured on the server.
              </p>
              <p>
                <strong>Razorpay & WhatsApp API:</strong> Disabled gracefully until live credentials are added in server environment secrets.
              </p>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const isAdmin = ['super_admin', 'admin', 'moderator'].includes(user.role);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const resp = await authFetch('/api/me', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fullName, phone: phone || null, city: city || null }),
      });
      if (!resp.ok) throw new Error('Unable to update profile.');
      onToast('Profile saved.', 'success');
      onRefreshAccount();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Save failed.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleClaimSuperAdmin = async () => {
    setClaiming(true);
    try {
      const resp = await authFetch('/api/me/claim-super-admin', { method: 'POST' });
      const data = (await resp.json()) as { error?: string };
      if (!resp.ok) throw new Error(data.error || 'Could not claim role.');
      onToast('Super Admin privileges assigned to your account.', 'success');
      onRefreshAccount();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Claim failed.', 'error');
    } finally {
      setClaiming(false);
    }
  };

  const handleDownloadPdf = async (id: number, docNum: string) => {
    try {
      const resp = await authFetch(`/api/agreements/${id}/pdf`);
      if (!resp.ok) throw new Error('PDF download failed.');
      const blob = await resp.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${docNum}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'PDF download failed.', 'error');
    }
  };

  const markNotificationRead = async (id: number) => {
    await authFetch(`/api/me/notifications/${id}/read`, { method: 'PATCH' });
    setNotifications((prev) => prev.map((n) => (n['id'] === id ? { ...n, isRead: true } : n)));
  };

  return (
    <div className="max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 pb-24 space-y-6">
      <div className="bg-white border border-[#E5E0D5] rounded-2xl p-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs text-[#5A5A60]">{humanizeLabel(user.role)} · {user.email}</p>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[#1A1A1D]">
            {user.fullName}
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {isAdmin && (
            <button
              type="button"
              onClick={onOpenAdmin}
              className="px-4 py-2.5 rounded-lg bg-[#1A1A1D] text-white text-sm font-medium inline-flex items-center gap-2 whitespace-nowrap"
            >
              <Shield className="w-4 h-4 text-[#F7B731]" />
              <span>Super Admin Console</span>
            </button>
          )}
          <button
            type="button"
            onClick={onSignOut}
            className="px-4 py-2.5 rounded-lg border border-[#E5E0D5] text-sm font-medium text-[#1A1A1D] inline-flex items-center gap-2 hover:bg-[#F2EFE9]"
          >
            <LogOut className="w-4 h-4" />
            <span>Sign Out</span>
          </button>
        </div>
      </div>

      {canClaimSuperAdmin && !isAdmin && (
        <div className="p-4 rounded-xl bg-amber-50/80 border border-[#92400E]/25 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs sm:text-sm text-[#1A1A1D]">
            <p className="font-semibold">Initial Super Admin Setup</p>
            <p className="text-[#5A5A60]">
              No Super Admin exists yet. Claim initial Super Admin ownership once for this workspace (locks automatically afterwards).
            </p>
          </div>
          <button
            type="button"
            disabled={claiming}
            onClick={handleClaimSuperAdmin}
            className="px-4 py-2 rounded-lg bg-[#1A1A1D] text-white text-xs font-semibold whitespace-nowrap disabled:opacity-50"
          >
            {claiming ? 'Assigning...' : 'Claim Super Admin'}
          </button>
        </div>
      )}

      {/* Tabs */}
      <div className="flex items-center gap-1 overflow-x-auto pb-1 border-b border-[#E5E0D5]">
        {[
          { key: 'overview', label: 'Profile & Plans' },
          { key: 'shortlists', label: `Shortlists (${shortlists.length})` },
          { key: 'unlocks', label: `Unlocked (${unlocks.length})` },
          { key: 'listings', label: `My Listings (${myListings.length})` },
          { key: 'documents', label: `Documents (${agreements.length})` },
          { key: 'notifications', label: `Notifications (${notifications.length})` },
        ].map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setTab(t.key as typeof tab)}
            className={`px-4 py-2.5 text-sm font-medium whitespace-nowrap border-b-2 transition-colors ${
              tab === t.key ? 'border-[#F7B731] text-[#1A1A1D]' : 'border-transparent text-[#5A5A60] hover:text-[#1A1A1D]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'overview' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form onSubmit={handleSaveProfile} className="lg:col-span-5 bg-white border border-[#E5E0D5] rounded-xl p-6 space-y-4">
            <h2 className="text-base font-semibold text-[#1A1A1D]">Account Details</h2>
            <div>
              <label className="block text-xs text-[#5A5A60] mb-1">Full Name</label>
              <input value={fullName} onChange={(e) => setFullName(e.target.value)} className="w-full h-10 px-3 rounded-lg border border-[#E5E0D5] bg-[#FAF8F4] text-sm" />
            </div>
            <div>
              <label className="block text-xs text-[#5A5A60] mb-1">Phone</label>
              <input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+91 ..." className="w-full h-10 px-3 rounded-lg border border-[#E5E0D5] bg-[#FAF8F4] text-sm" />
            </div>
            <div>
              <label className="block text-xs text-[#5A5A60] mb-1">City</label>
              <input value={city} onChange={(e) => setCity(e.target.value)} className="w-full h-10 px-3 rounded-lg border border-[#E5E0D5] bg-[#FAF8F4] text-sm" />
            </div>
            <button type="submit" disabled={saving} className="px-5 py-2.5 rounded-lg bg-[#1A1A1D] text-white text-sm font-medium disabled:opacity-50">
              {saving ? 'Saving...' : 'Save Changes'}
            </button>
          </form>

          <div className="lg:col-span-7 space-y-6">
            <div className="bg-white border border-[#E5E0D5] rounded-xl p-6 space-y-4">
              <h2 className="text-base font-semibold text-[#1A1A1D]">Active Subscriptions</h2>
              {subscriptions.length === 0 ? (
                <p className="text-sm text-[#5A5A60]">No active subscription plans on this account yet.</p>
              ) : (
                <div className="divide-y divide-[#E5E0D5]">
                  {subscriptions.map((sub) => (
                    <div key={sub.id} className="py-3 flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-sm font-semibold text-[#1A1A1D]">
                          {sub.planName} · {humanizeLabel(sub.planCategory)}
                        </p>
                        <p className="text-xs text-[#5A5A60] tabular-nums">
                          Expires {new Date(sub.expiresAt).toLocaleDateString('en-IN')}
                          {sub.planCategory === 'buyer_tenant' &&
                            ` · Contacts used: ${sub.contactsUsed} / ${sub.contactsLimit ?? 'Unlimited'}`}
                          {sub.planCategory === 'seller' &&
                            ` · Listing limit: ${sub.listingsLimit ?? 'Unlimited'}`}
                        </p>
                      </div>
                      <span className="text-xs font-medium text-[#166534]">{humanizeLabel(sub.status)}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="bg-white border border-[#E5E0D5] rounded-xl p-6 space-y-3">
              <h2 className="text-base font-semibold text-[#1A1A1D]">Transaction History</h2>
              {transactions.length === 0 ? (
                <p className="text-sm text-[#5A5A60]">No transactions recorded yet.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-left">
                    <thead className="text-[#5A5A60] border-b border-[#E5E0D5]">
                      <tr>
                        <th className="py-2 pr-3">Purpose</th>
                        <th className="py-2 pr-3">Amount</th>
                        <th className="py-2 pr-3">Status</th>
                        <th className="py-2">Date</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E5E0D5]/70">
                      {transactions.map((tx) => (
                        <tr key={String(tx['id'])}>
                          <td className="py-2 pr-3">{humanizeLabel(String(tx['purpose']))}</td>
                          <td className="py-2 pr-3 font-mono tabular-nums">{formatInr(String(tx['amountInr']))}</td>
                          <td className="py-2 pr-3">{humanizeLabel(String(tx['status']))}</td>
                          <td className="py-2 tabular-nums">{new Date(String(tx['createdAt'])).toLocaleDateString('en-IN')}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {tab === 'shortlists' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {shortlists.length === 0 ? (
            <p className="text-sm text-[#5A5A60] col-span-full">No shortlisted properties yet.</p>
          ) : (
            shortlists.map((item) => (
              <button
                key={String(item['id'])}
                type="button"
                onClick={() => onSelectProperty(Number(item['id']))}
                className="text-left bg-white border border-[#E5E0D5] rounded-xl p-4 flex gap-3 items-center hover:border-[#1A1A1D]"
              >
                <Heart className="w-4 h-4 shrink-0 text-[#1A1A1D]" fill="#F7B731" />
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-[#1A1A1D] truncate">{String(item['title'])}</p>
                  <p className="text-xs text-[#5A5A60]">{String(item['locality'])}, {String(item['city'])}</p>
                  <p className="text-xs font-mono tabular-nums text-[#1A1A1D] mt-0.5">
                    {formatInrCompact(String(item['priceInr']), String(item['intent']))}
                  </p>
                </div>
              </button>
            ))
          )}
        </div>
      )}

      {tab === 'unlocks' && (
        <div className="space-y-3">
          {unlocks.length === 0 ? (
            <p className="text-sm text-[#5A5A60]">No unlocked owner contacts yet.</p>
          ) : (
            unlocks.map((u) => (
              <div key={String(u['propertyId'])} className="bg-white border border-[#E5E0D5] rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold text-[#1A1A1D] flex items-center gap-2">
                    <KeyRound className="w-4 h-4" />
                    <span>{String(u['title'])}</span>
                  </p>
                  <p className="text-xs text-[#5A5A60] mt-0.5">
                    {String(u['ownerContactName'])} · {String(u['ownerPhone'])}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onSelectProperty(Number(u['propertyId']))}
                  className="text-xs font-medium underline underline-offset-4"
                >
                  Open Listing
                </button>
              </div>
            ))
          )}
        </div>
      )}

      {tab === 'listings' && (
        <div className="space-y-3">
          {myListings.length === 0 ? (
            <p className="text-sm text-[#5A5A60]">You have not submitted any properties yet.</p>
          ) : (
            myListings.map((p) => (
              <div key={String(p['id'])} className="bg-white border border-[#E5E0D5] rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold text-[#1A1A1D]">{String(p['title'])}</p>
                  <p className="text-xs text-[#5A5A60]">
                    {String(p['city'])} · {formatInrCompact(String(p['priceInr']), String(p['intent']))}
                  </p>
                  {p['rejectionReason'] ? (
                    <p className="text-xs text-[#991B1B] mt-1">Reason: {String(p['rejectionReason'])}</p>
                  ) : null}
                </div>
                <span className="text-xs font-semibold text-[#1A1A1D]">{humanizeLabel(String(p['status']))}</span>
              </div>
            ))
          )}
        </div>
      )}

      {tab === 'documents' && (
        <div className="space-y-3">
          {agreements.length === 0 ? (
            <p className="text-sm text-[#5A5A60]">No rental agreement drafts created yet.</p>
          ) : (
            agreements.map((a) => (
              <div key={String(a['id'])} className="bg-white border border-[#E5E0D5] rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold text-[#1A1A1D]">
                    {String(a['documentNumber'])} · {String(a['packageTier']).toUpperCase()}
                  </p>
                  <p className="text-xs text-[#5A5A60]">
                    {String(a['landlordName'])} & {String(a['tenantName'])} · {String(a['city'])} · {humanizeLabel(String(a['status']))}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleDownloadPdf(Number(a['id']), String(a['documentNumber']))}
                  className="px-3.5 py-2 rounded-lg bg-[#1A1A1D] text-white text-xs font-medium inline-flex items-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>PDF</span>
                </button>
              </div>
            ))
          )}
        </div>
      )}

      {tab === 'notifications' && (
        <div className="space-y-3">
          {notifications.length === 0 ? (
            <p className="text-sm text-[#5A5A60]">You have no notifications yet.</p>
          ) : (
            notifications.map((n) => (
              <div
                key={String(n['id'])}
                className={`bg-white border rounded-xl p-4 flex items-start justify-between gap-3 ${
                  n['isRead'] ? 'border-[#E5E0D5] opacity-75' : 'border-[#1A1A1D]/40'
                }`}
              >
                <div className="flex gap-3">
                  <Bell className="w-4 h-4 mt-0.5 shrink-0 text-[#5A5A60]" />
                  <div>
                    <p className="text-sm font-semibold text-[#1A1A1D]">{String(n['title'])}</p>
                    <p className="text-xs text-[#5A5A60] mt-0.5">{String(n['message'])}</p>
                  </div>
                </div>
                {!n['isRead'] && (
                  <button
                    type="button"
                    onClick={() => markNotificationRead(Number(n['id']))}
                    className="text-xs font-medium underline shrink-0"
                  >
                    Mark read
                  </button>
                )}
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}
