import { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { CreditCard, Home, Search, User, Wrench } from 'lucide-react';
import {
  auth,
  authFetch,
  clearSessionToken,
  getSessionToken,
  logOut,
  setSessionToken,
  signInWithGoogle,
} from './lib/firebase.ts';
import { HomeView } from './components/HomeView.tsx';
import { SearchView } from './components/SearchView.tsx';
import { PropertyDetailView } from './components/PropertyDetailView.tsx';
import { ServicesView } from './components/ServicesView.tsx';
import { PlansView } from './components/PlansView.tsx';
import { AiGuideView } from './components/AiGuideView.tsx';
import { PostPropertyView } from './components/PostPropertyView.tsx';
import { ProfileView } from './components/ProfileView.tsx';
import { AdminDashboard } from './components/AdminDashboard.tsx';
import type {
  AppView,
  IntegrationStatusMap,
  PropertySummary,
  SubscriptionSummary,
  UserProfile,
} from './types.ts';

interface ToastState {
  id: number;
  message: string;
  tone: 'success' | 'error' | 'info';
}

export default function App() {
  const [view, setView] = useState<AppView>('home');
  const [selectedPropertyId, setSelectedPropertyId] = useState<number | null>(null);
  const [searchInit, setSearchInit] = useState<{ intent?: string; city?: string; q?: string }>({});

  const [user, setUser] = useState<UserProfile | null>(null);
  const [subscriptions, setSubscriptions] = useState<SubscriptionSummary[]>([]);
  const [canClaimSuperAdmin, setCanClaimSuperAdmin] = useState(false);
  const [integrations, setIntegrations] = useState<IntegrationStatusMap | null>(null);

  const [featured, setFeatured] = useState<PropertySummary[]>([]);
  const [trending, setTrending] = useState<PropertySummary[]>([]);
  const [recent, setRecent] = useState<PropertySummary[]>([]);
  const [homeLoading, setHomeLoading] = useState(true);
  const [homeError, setHomeError] = useState<string | null>(null);
  const [shortlistVersion, setShortlistVersion] = useState(0);

  const [toast, setToast] = useState<ToastState | null>(null);

  const showToast = useCallback((message: string, tone: 'success' | 'error' | 'info' = 'info') => {
    const id = Date.now();
    setToast({ id, message, tone });
    window.setTimeout(() => {
      setToast((prev) => (prev?.id === id ? null : prev));
    }, 4200);
  }, []);

  const refreshAccount = useCallback(async () => {
    if (!auth.currentUser && !getSessionToken()) {
      setUser(null);
      setSubscriptions([]);
      setCanClaimSuperAdmin(false);
      return;
    }
    try {
      const resp = await authFetch('/api/me');
      if (resp.status === 401) {
        clearSessionToken();
        setUser(null);
        setSubscriptions([]);
        setCanClaimSuperAdmin(false);
        return;
      }
      if (!resp.ok) return;
      const data = (await resp.json()) as {
        user: UserProfile;
        subscriptions: SubscriptionSummary[];
        canClaimSuperAdmin: boolean;
      };
      setUser(data.user);
      setSubscriptions(data.subscriptions ?? []);
      setCanClaimSuperAdmin(Boolean(data.canClaimSuperAdmin));
    } catch {
      // Keep UI responsive if transient network failure occurs
    }
  }, []);

  const loadHome = useCallback(async () => {
    setHomeLoading(true);
    setHomeError(null);
    try {
      const [fRes, tRes, rRes, intRes] = await Promise.all([
        authFetch('/api/properties?featured=true&limit=6'),
        authFetch('/api/properties?trending=true&limit=6'),
        authFetch('/api/properties?sort=newest&limit=6'),
        fetch('/api/integrations/status'),
      ]);
      if (!fRes.ok || !rRes.ok) throw new Error('Unable to load property listings.');
      const [fData, tData, rData, intData] = await Promise.all([
        fRes.json(),
        tRes.json(),
        rRes.json(),
        intRes.json(),
      ]);
      setFeatured(fData.items ?? []);
      setTrending(tData.items ?? []);
      setRecent(rData.items ?? []);
      setIntegrations(intData);
    } catch (err) {
      setHomeError(err instanceof Error ? err.message : 'Unable to load marketplace data.');
    } finally {
      setHomeLoading(false);
    }
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      if (fbUser || getSessionToken()) {
        await refreshAccount();
      } else {
        setUser(null);
        setSubscriptions([]);
        setCanClaimSuperAdmin(false);
      }
      loadHome();
    });
    return () => unsub();
  }, [refreshAccount, loadHome]);

  const handleAuthSession = async (token: string, nextUser: UserProfile) => {
    if (auth.currentUser) {
      try {
        await logOut();
      } catch {
        // Ignore Firebase sign-out errors when switching to email/password session
      }
    }
    setSessionToken(token);
    setUser(nextUser);
    await refreshAccount();
    loadHome();
  };

  const handleSignIn = async () => {
    try {
      const existingToken = getSessionToken();
      if (existingToken) {
        try {
          await fetch('/api/auth/logout', {
            method: 'POST',
            headers: { Authorization: `Bearer ${existingToken}` },
          });
        } catch {
          // Non-fatal cleanup
        }
        clearSessionToken();
      }
      await signInWithGoogle();
      await refreshAccount();
      showToast('Signed in successfully.', 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Sign-in cancelled or failed.';
      showToast(msg, 'error');
    }
  };

  const handleSignOut = async () => {
    const token = getSessionToken();
    if (token) {
      try {
        await fetch('/api/auth/logout', {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}` },
        });
      } catch {
        // Non-fatal cleanup
      }
      clearSessionToken();
    }
    if (auth.currentUser) {
      try {
        await logOut();
      } catch {
        // Non-fatal cleanup
      }
    }
    setUser(null);
    setSubscriptions([]);
    setCanClaimSuperAdmin(false);
    if (view === 'admin') setView('home');
    showToast('Signed out.', 'info');
  };

  const handleToggleShortlist = async (propertyId: number) => {
    if (!user) {
      showToast('Please sign in to save properties to your shortlist.', 'info');
      setView('profile');
      return;
    }
    try {
      const resp = await authFetch(`/api/properties/${propertyId}/shortlist`, { method: 'POST' });
      if (!resp.ok) throw new Error('Unable to update shortlist.');
      const data = (await resp.json()) as { shortlisted: boolean };
      const apply = (arr: PropertySummary[]) =>
        arr.map((p) => (p.id === propertyId ? { ...p, isShortlisted: data.shortlisted } : p));
      setFeatured(apply);
      setTrending(apply);
      setRecent(apply);
      setShortlistVersion((v) => v + 1);
      showToast(data.shortlisted ? 'Saved to shortlist.' : 'Removed from shortlist.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Shortlist error.', 'error');
    }
  };

  const openProperty = (id: number) => {
    setSelectedPropertyId(id);
    setView('detail');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const navigate = (next: AppView) => {
    setView(next);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Dedicated Super Admin layout (separated cleanly from customer header/bottom bar)
  if (view === 'admin' && user && ['super_admin', 'admin', 'moderator'].includes(user.role)) {
    return (
      <>
        <AdminDashboard user={user} onExit={() => navigate('home')} onToast={showToast} />
        {toast && (
          <div
            role="status"
            className={`fixed bottom-6 right-6 z-50 px-4 py-3 rounded-xl text-sm font-medium border shadow-lg ${
              toast.tone === 'error'
                ? 'bg-[#991B1B] text-white border-[#991B1B]'
                : toast.tone === 'success'
                  ? 'bg-[#1A1A1D] text-white border-[#F7B731]'
                  : 'bg-white text-[#1A1A1D] border-[#E5E0D5]'
            }`}
          >
            {toast.message}
          </div>
        )}
      </>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#FAF8F4] text-[#1A1A1D]">
      {/* 3-Zone Desktop & Compact Mobile Top Bar Contract */}
      <header className="sticky top-0 z-40 h-14 md:h-16 bg-white/95 backdrop-blur-md border-b border-[#E5E0D5]">
        <div className="max-w-7xl h-full mx-auto px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-8">
          <button
            type="button"
            onClick={() => navigate('home')}
            className="font-display text-lg md:text-xl font-bold tracking-tight text-[#1A1A1D] whitespace-nowrap shrink-0"
          >
            FreeProperty.in
          </button>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-[#5A5A60]">
            {[
              { key: 'search', label: 'Properties' },
              { key: 'services', label: 'Services' },
              { key: 'plans', label: 'Plans' },
              { key: 'ai', label: 'AI Guide' },
              { key: 'post', label: 'List Property' },
            ].map((link) => (
              <button
                key={link.key}
                type="button"
                onClick={() => navigate(link.key as AppView)}
                className={`whitespace-nowrap shrink-0 transition-colors hover:text-[#1A1A1D] ${
                  view === link.key ? 'text-[#1A1A1D] underline underline-offset-8 decoration-[#F7B731] decoration-2' : ''
                }`}
              >
                {link.label}
              </button>
            ))}
          </nav>

          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={() => navigate('profile')}
              className="px-4 py-2 rounded-lg bg-[#1A1A1D] hover:bg-[#2A2A2F] text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 min-h-[40px]"
            >
              {user ? user.fullName.split(' ')[0] : 'Sign In'}
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 pb-16 md:pb-0">
        {view === 'home' && (
          <HomeView
            featured={featured}
            trending={trending}
            recent={recent}
            loading={homeLoading}
            error={homeError}
            onQuickSearch={(params) => {
              setSearchInit(params);
              navigate('search');
            }}
            onSelectProperty={openProperty}
            onToggleShortlist={handleToggleShortlist}
            onNavigate={(next) => navigate(next)}
          />
        )}

        {view === 'search' && (
          <SearchView
            key={`${searchInit.intent ?? ''}-${searchInit.city ?? ''}-${searchInit.q ?? ''}`}
            initialFilters={searchInit}
            onSelectProperty={openProperty}
            onToggleShortlist={handleToggleShortlist}
            shortlistVersion={shortlistVersion}
          />
        )}

        {view === 'detail' && selectedPropertyId !== null && (
          <PropertyDetailView
            propertyId={selectedPropertyId}
            user={user}
            onBack={() => navigate('search')}
            onRequireSignIn={() => navigate('profile')}
            onNavigatePlans={() => navigate('plans')}
            onToast={showToast}
          />
        )}

        {view === 'services' && (
          <ServicesView
            user={user}
            onRequireSignIn={() => navigate('profile')}
            onToast={showToast}
          />
        )}

        {view === 'plans' && (
          <PlansView
            user={user}
            integrations={integrations}
            onRequireSignIn={() => navigate('profile')}
            onToast={showToast}
            onSubscriptionChanged={refreshAccount}
          />
        )}

        {view === 'ai' && (
          <AiGuideView integrations={integrations} onSelectProperty={openProperty} />
        )}

        {view === 'post' && (
          <PostPropertyView
            user={user}
            onRequireSignIn={() => navigate('profile')}
            onSubmitted={() => navigate('profile')}
            onNavigatePlans={() => navigate('plans')}
            onToast={showToast}
          />
        )}

        {view === 'profile' && (
          <ProfileView
            user={user}
            subscriptions={subscriptions}
            canClaimSuperAdmin={canClaimSuperAdmin}
            integrations={integrations}
            onSignInGoogle={handleSignIn}
            onAuthSession={handleAuthSession}
            onSignOut={handleSignOut}
            onSelectProperty={openProperty}
            onOpenAdmin={() => navigate('admin')}
            onRefreshAccount={refreshAccount}
            onToast={showToast}
          />
        )}
      </main>

      {/* Minimal Footer */}
      <footer className="border-t border-[#E5E0D5] bg-white mb-16 md:mb-0">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 text-xs text-[#5A5A60]">
          <div className="space-y-1">
            <p className="font-semibold text-[#1A1A1D]">FreeProperty.in — Zero Brokerage. Zero Hassle.</p>
            <p>
              www.freeproperty.in · WhatsApp +91 9110626731 · support@freeproperty.in
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <button type="button" onClick={() => navigate('ai')} className="hover:text-[#1A1A1D]">AI Guide</button>
            <button type="button" onClick={() => navigate('post')} className="hover:text-[#1A1A1D]">Post Property</button>
            <a
              href="https://xconversionlab.com"
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-[#1A1A1D] underline underline-offset-4"
            >
              Powered by XConversionLab
            </a>
          </div>
        </div>
      </footer>

      {/* Mobile 5-Tab Bottom Navigation Bar */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-[#E5E0D5] pb-safe"
      >
        <div className="grid grid-cols-5 h-16 items-center">
          {[
            { key: 'home', label: 'Home', icon: Home },
            { key: 'search', label: 'Search', icon: Search },
            { key: 'services', label: 'Services', icon: Wrench },
            { key: 'plans', label: 'Plans', icon: CreditCard },
            { key: 'profile', label: 'Profile', icon: User },
          ].map((item) => {
            const Icon = item.icon;
            const active =
              view === item.key || (item.key === 'search' && view === 'detail');
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => navigate(item.key as AppView)}
                className={`min-h-[44px] flex flex-col items-center justify-center gap-1 transition-colors ${
                  active ? 'text-[#1A1A1D]' : 'text-[#5A5A60]'
                }`}
              >
                <Icon className="w-5 h-5" strokeWidth={active ? 2.2 : 1.7} />
                <span className={`text-[10px] tracking-tight ${active ? 'font-semibold' : 'font-medium'}`}>
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Toast Notification */}
      {toast && (
        <div
          role="status"
          className={`fixed bottom-20 md:bottom-6 right-4 md:right-6 z-50 px-4 py-3 rounded-xl text-sm font-medium border shadow-lg max-w-sm ${
            toast.tone === 'error'
              ? 'bg-[#991B1B] text-white border-[#991B1B]'
              : toast.tone === 'success'
                ? 'bg-[#1A1A1D] text-white border-[#F7B731]'
                : 'bg-white text-[#1A1A1D] border-[#E5E0D5]'
          }`}
        >
          {toast.message}
        </div>
      )}
    </div>
  );
}
