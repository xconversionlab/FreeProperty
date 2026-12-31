import { useState } from 'react';
import { ArrowRight, FileText, Search, ShieldCheck, Wrench } from 'lucide-react';
import { PropertyCard } from './PropertyCard.tsx';
import { INDIAN_CITIES } from '../lib/format.ts';
import type { PropertySummary } from '../types.ts';

const HERO_IMAGE = '/src/assets/images/hero_indian_penthouse_1798688984368.jpg';

interface HomeViewProps {
  featured: PropertySummary[];
  trending: PropertySummary[];
  recent: PropertySummary[];
  loading: boolean;
  error: string | null;
  onQuickSearch: (params: { intent: string; city: string; q: string }) => void;
  onSelectProperty: (id: number) => void;
  onToggleShortlist: (id: number) => void;
  onNavigate: (view: 'search' | 'services' | 'plans' | 'ai' | 'post') => void;
}

export function HomeView({
  featured,
  trending,
  recent,
  loading,
  error,
  onQuickSearch,
  onSelectProperty,
  onToggleShortlist,
  onNavigate,
}: HomeViewProps) {
  const [intent, setIntent] = useState('buy');
  const [city, setCity] = useState('');
  const [query, setQuery] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onQuickSearch({ intent, city, q: query });
  };

  return (
    <div className="flex flex-col">
      {/* Editorial Hero */}
      <section className="relative w-full min-h-[460px] md:min-h-[540px] flex items-end bg-[#1A1A1D] overflow-hidden">
        <img
          src={HERO_IMAGE}
          alt="Luxury Indian residential terrace overlooking skyline at golden hour"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover"
        />
        <div
          className="absolute inset-0 bg-gradient-to-t from-[#1A1A1D]/90 via-[#1A1A1D]/55 to-[#1A1A1D]/25"
          aria-hidden="true"
        />

        <div className="relative z-10 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-16 pb-10 md:pb-14">
          <div className="max-w-2xl">
            <p className="text-xs sm:text-sm font-medium text-[#F7B731] tracking-wide mb-3">
              Zero Brokerage · Direct Owner Connectivity · Pan-India
            </p>
            <h1 className="font-display text-3xl sm:text-5xl lg:text-[54px] font-semibold text-white leading-[1.08] tracking-tight">
              Find your next address without the brokerage.
            </h1>
            <p className="mt-4 text-sm sm:text-base text-[#FAF8F4]/85 max-w-xl leading-relaxed">
              Connect directly with property owners, builders, and developers across India for homes, rentals, commercial offices, and PG residences.
            </p>
          </div>

          {/* Integrated Search Console */}
          <form
            onSubmit={handleSubmit}
            className="mt-8 bg-white border border-[#E5E0D5] rounded-2xl p-3 sm:p-4 max-w-4xl"
          >
            <div className="flex flex-wrap items-center gap-1 pb-3 mb-3 border-b border-[#E5E0D5]">
              {[
                { key: 'buy', label: 'Buy' },
                { key: 'rent', label: 'Rent' },
                { key: 'lease', label: 'Lease' },
                { key: 'pg', label: 'PG / Hostel' },
                { key: 'commercial', label: 'Commercial' },
              ].map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setIntent(tab.key)}
                  className={`px-3.5 py-2 text-xs sm:text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 min-h-[40px] ${
                    intent === tab.key
                      ? 'bg-[#1A1A1D] text-white'
                      : 'text-[#5A5A60] hover:bg-[#F2EFE9] hover:text-[#1A1A1D]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
              <div className="sm:col-span-4">
                <label className="sr-only" htmlFor="hero-city">
                  City
                </label>
                <select
                  id="hero-city"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  className="w-full h-11 px-3 rounded-lg bg-[#FAF8F4] border border-[#E5E0D5] text-sm text-[#1A1A1D] focus:outline-none focus:ring-2 focus:ring-[#F7B731]"
                >
                  <option value="">All Indian Cities</option>
                  {INDIAN_CITIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div className="sm:col-span-5">
                <label className="sr-only" htmlFor="hero-query">
                  Locality or keyword
                </label>
                <input
                  id="hero-query"
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search locality, project, or landmark"
                  className="w-full h-11 px-3.5 rounded-lg bg-[#FAF8F4] border border-[#E5E0D5] text-sm text-[#1A1A1D] placeholder:text-[#5A5A60] focus:outline-none focus:ring-2 focus:ring-[#F7B731]"
                />
              </div>
              <div className="sm:col-span-3">
                <button
                  type="submit"
                  className="w-full h-11 px-4 rounded-lg bg-[#F7B731] hover:bg-[#E5A41F] text-[#1A1A1D] text-sm font-semibold flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
                >
                  <Search className="w-4 h-4" strokeWidth={2} />
                  <span>Search</span>
                </button>
              </div>
            </div>
          </form>
        </div>
      </section>

      {/* Main Content Sections */}
      <div className="max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-12 md:py-16 space-y-16">
        {error && (
          <div className="p-4 rounded-xl border border-[#991B1B]/25 bg-red-50 text-sm text-[#991B1B]">
            {error}
          </div>
        )}

        {/* Featured Properties */}
        <section>
          <div className="flex flex-wrap items-end justify-between gap-4 mb-6">
            <div>
              <p className="text-xs text-[#5A5A60] mb-1">Curated Showcase · Sample Test Inventory</p>
              <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[#1A1A1D]">
                Featured Properties
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('search')}
              className="text-sm font-medium text-[#1A1A1D] hover:text-[#5A5A60] flex items-center gap-1.5 whitespace-nowrap min-h-[40px]"
            >
              <span>Browse all</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>

          {loading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {[1, 2, 3].map((k) => (
                <div key={k} className="h-80 rounded-xl bg-[#F2EFE9] animate-pulse border border-[#E5E0D5]" />
              ))}
            </div>
          ) : featured.length === 0 ? (
            <div className="p-8 rounded-xl border border-[#E5E0D5] bg-white text-center text-sm text-[#5A5A60]">
              No featured properties are published yet.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {featured.slice(0, 6).map((prop) => (
                <PropertyCard
                  key={prop.id}
                  property={prop}
                  onSelect={onSelectProperty}
                  onToggleShortlist={onToggleShortlist}
                />
              ))}
            </div>
          )}
        </section>

        {/* Trending & Recently Listed */}
        {!loading && (trending.length > 0 || recent.length > 0) && (
          <section className="space-y-6">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className="text-xs text-[#5A5A60] mb-1">Active Listings · Updated Live</p>
                <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[#1A1A1D]">
                  Trending & Recently Listed
                </h2>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('ai')}
                className="text-sm font-medium text-[#1A1A1D] hover:text-[#5A5A60] flex items-center gap-1.5 whitespace-nowrap min-h-[40px]"
              >
                <span>Ask AI Property Guide</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {Array.from(
                new Map([...trending, ...recent].map((item) => [item.id, item])).values(),
              )
                .slice(0, 6)
                .map((prop) => (
                  <PropertyCard
                    key={prop.id}
                    property={prop}
                    onSelect={onSelectProperty}
                    onToggleShortlist={onToggleShortlist}
                  />
                ))}
            </div>
          </section>
        )}

        {/* Services & Direct Ownership Value Band */}
        <section className="border-t border-[#E5E0D5] pt-12">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            <div className="flex flex-col gap-3">
              <ShieldCheck className="w-6 h-6 text-[#1A1A1D]" strokeWidth={1.6} />
              <h3 className="text-base font-semibold text-[#1A1A1D]">Direct Owner Contact Unlock</h3>
              <p className="text-sm text-[#5A5A60] leading-relaxed">
                Every contact unlock, BHK eligibility rule, and subscription validity window is enforced securely on the server—zero surprise brokerage.
              </p>
              <button
                type="button"
                onClick={() => onNavigate('plans')}
                className="mt-1 self-start text-sm font-semibold text-[#1A1A1D] underline underline-offset-4 hover:text-[#5A5A60]"
              >
                View subscription plans
              </button>
            </div>

            <div className="flex flex-col gap-3">
              <FileText className="w-6 h-6 text-[#1A1A1D]" strokeWidth={1.6} />
              <h3 className="text-base font-semibold text-[#1A1A1D]">Digital Rental Agreements</h3>
              <p className="text-sm text-[#5A5A60] leading-relaxed">
                Draft residential rental agreements from administrator-approved templates (₹199, ₹499, and ₹999) with downloadable PDF output.
              </p>
              <button
                type="button"
                onClick={() => onNavigate('services')}
                className="mt-1 self-start text-sm font-semibold text-[#1A1A1D] underline underline-offset-4 hover:text-[#5A5A60]"
              >
                Draft an agreement
              </button>
            </div>

            <div className="flex flex-col gap-3">
              <Wrench className="w-6 h-6 text-[#1A1A1D]" strokeWidth={1.6} />
              <h3 className="text-base font-semibold text-[#1A1A1D]">12 Home Service Categories</h3>
              <p className="text-sm text-[#5A5A60] leading-relaxed">
                Connect with painting, electrical, plumbing, carpentry, packers & movers, interiors, cleaning, AC servicing, security, Vastu, and landscaping.
              </p>
              <button
                type="button"
                onClick={() => onNavigate('services')}
                className="mt-1 self-start text-sm font-semibold text-[#1A1A1D] underline underline-offset-4 hover:text-[#5A5A60]"
              >
                Explore home services
              </button>
            </div>
          </div>
        </section>

        {/* Owner CTA */}
        <section className="bg-[#1A1A1D] text-white rounded-2xl p-8 sm:p-10 flex flex-col md:flex-row md:items-center md:justify-between gap-6">
          <div className="max-w-xl">
            <h2 className="font-display text-2xl sm:text-3xl font-semibold text-white">
              List your property directly with zero hassle.
            </h2>
            <p className="mt-2 text-sm text-[#FAF8F4]/75">
              Start with a Free Listing or unlock higher visibility with Seller Plans and social media marketing add-ons managed right inside FreeProperty.in.
            </p>
          </div>
          <div className="flex flex-wrap gap-3 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('post')}
              className="px-6 py-3 rounded-lg bg-[#F7B731] hover:bg-[#E5A41F] text-[#1A1A1D] text-sm font-semibold transition-colors whitespace-nowrap min-h-[44px]"
            >
              Post Property Free
            </button>
            <button
              type="button"
              onClick={() => onNavigate('plans')}
              className="px-6 py-3 rounded-lg border border-white/25 hover:bg-white/10 text-white text-sm font-medium transition-colors whitespace-nowrap min-h-[44px]"
            >
              Compare Seller Plans
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}
