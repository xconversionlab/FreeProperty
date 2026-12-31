import { useEffect, useState } from 'react';
import { Map, LayoutGrid, SlidersHorizontal, X } from 'lucide-react';
import { PropertyCard } from './PropertyCard.tsx';
import { PropertyMap } from './PropertyMap.tsx';
import { COMMON_AMENITIES, INDIAN_CITIES } from '../lib/format.ts';
import type { PropertySummary } from '../types.ts';
import { authFetch } from '../lib/firebase.ts';

interface SearchViewProps {
  initialFilters?: { intent?: string; city?: string; q?: string };
  onSelectProperty: (id: number) => void;
  onToggleShortlist: (id: number) => void;
  shortlistVersion: number;
}

interface FiltersState {
  q: string;
  city: string;
  intent: string;
  propertyType: string;
  bhk: string;
  minPrice: string;
  maxPrice: string;
  minArea: string;
  maxArea: string;
  furnishing: string;
  facing: string;
  parking: string;
  floorMin: string;
  constructionStatus: string;
  waterSupply: string;
  reraStatus: string;
  amenity: string;
  vastu: boolean;
  loan: boolean;
  verified: boolean;
  sort: string;
}

const DEFAULT_FILTERS: FiltersState = {
  q: '',
  city: '',
  intent: 'all',
  propertyType: 'all',
  bhk: 'all',
  minPrice: '',
  maxPrice: '',
  minArea: '',
  maxArea: '',
  furnishing: 'all',
  facing: 'all',
  parking: 'all',
  floorMin: '',
  constructionStatus: 'all',
  waterSupply: 'all',
  reraStatus: 'all',
  amenity: '',
  vastu: false,
  loan: false,
  verified: false,
  sort: 'newest',
};

export function SearchView({
  initialFilters,
  onSelectProperty,
  onToggleShortlist,
  shortlistVersion,
}: SearchViewProps) {
  const [filters, setFilters] = useState<FiltersState>({
    ...DEFAULT_FILTERS,
    q: initialFilters?.q ?? '',
    city: initialFilters?.city ?? '',
    intent: initialFilters?.intent || 'all',
  });
  const [items, setItems] = useState<PropertySummary[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<'grid' | 'map'>('grid');
  const [drawerOpen, setDrawerOpen] = useState(false);

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      setError(null);
      try {
        const sp = new URLSearchParams();
        Object.entries(filters).forEach(([k, v]) => {
          if (typeof v === 'boolean') {
            if (v) sp.set(k, 'true');
          } else if (v && v !== 'all') {
            sp.set(k, v);
          }
        });
        sp.set('page', String(page));
        sp.set('limit', '12');

        const resp = await authFetch(`/api/properties?${sp.toString()}`);
        if (!resp.ok) throw new Error('Unable to load search results.');
        const data = (await resp.json()) as {
          items: PropertySummary[];
          total: number;
          totalPages: number;
        };
        if (active) {
          setItems(data.items);
          setTotal(data.total);
          setTotalPages(data.totalPages);
        }
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : 'Search failed.');
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    return () => {
      active = false;
    };
  }, [filters, page, shortlistVersion]);

  const updateFilter = <K extends keyof FiltersState>(key: K, value: FiltersState[K]) => {
    setPage(1);
    setFilters((prev) => ({ ...prev, [key]: value }));
  };

  const resetFilters = () => {
    setPage(1);
    setFilters(DEFAULT_FILTERS);
  };

  const filterForm = (
    <div className="space-y-4">
      <div>
        <label className="block text-xs font-medium text-[#5A5A60] mb-1">Keyword / Locality</label>
        <input
          type="text"
          value={filters.q}
          onChange={(e) => updateFilter('q', e.target.value)}
          placeholder="Worli, Whitefield, Metro..."
          className="w-full h-10 px-3 rounded-lg border border-[#E5E0D5] bg-[#FAF8F4] text-sm"
        />
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="block text-xs font-medium text-[#5A5A60] mb-1">City</label>
          <select
            value={filters.city}
            onChange={(e) => updateFilter('city', e.target.value)}
            className="w-full h-10 px-2.5 rounded-lg border border-[#E5E0D5] bg-[#FAF8F4] text-sm"
          >
            <option value="">All Cities</option>
            {INDIAN_CITIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-xs font-medium text-[#5A5A60] mb-1">Category</label>
          <select
            value={filters.intent}
            onChange={(e) => updateFilter('intent', e.target.value)}
            className="w-full h-10 px-2.5 rounded-lg border border-[#E5E0D5] bg-[#FAF8F4] text-sm"
          >
            <option value="all">All</option>
            <option value="buy">Buy</option>
            <option value="sell">Sell</option>
            <option value="rent">Rent</option>
            <option value="lease">Lease</option>
            <option value="pg">PG / Hostel</option>
            <option value="commercial">Commercial</option>
          </select>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="block text-xs font-medium text-[#5A5A60] mb-1">Property Type</label>
          <select
            value={filters.propertyType}
            onChange={(e) => updateFilter('propertyType', e.target.value)}
            className="w-full h-10 px-2.5 rounded-lg border border-[#E5E0D5] bg-[#FAF8F4] text-sm"
          >
            <option value="all">Any</option>
            <option value="apartment">Apartment</option>
            <option value="villa">Villa</option>
            <option value="builder_floor">Builder Floor</option>
            <option value="penthouse">Penthouse</option>
            <option value="office">Office</option>
            <option value="shop">Retail / Shop</option>
            <option value="pg">PG / Co-living</option>
            <option value="plot">Plot / Land</option>
          </select>
        </div>
        <div>
          <label className="block text-xs font-medium text-[#5A5A60] mb-1">BHK</label>
          <select
            value={filters.bhk}
            onChange={(e) => updateFilter('bhk', e.target.value)}
            className="w-full h-10 px-2.5 rounded-lg border border-[#E5E0D5] bg-[#FAF8F4] text-sm"
          >
            <option value="all">Any</option>
            <option value="1">1 BHK</option>
            <option value="2">2 BHK</option>
            <option value="3">3 BHK</option>
            <option value="4">4+ BHK</option>
          </select>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="block text-xs font-medium text-[#5A5A60] mb-1">Min Budget (₹)</label>
          <input
            type="number"
            min="0"
            value={filters.minPrice}
            onChange={(e) => updateFilter('minPrice', e.target.value)}
            placeholder="e.g. 20000"
            className="w-full h-10 px-3 rounded-lg border border-[#E5E0D5] bg-[#FAF8F4] text-sm tabular-nums"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-[#5A5A60] mb-1">Max Budget (₹)</label>
          <input
            type="number"
            min="0"
            value={filters.maxPrice}
            onChange={(e) => updateFilter('maxPrice', e.target.value)}
            placeholder="e.g. 50000000"
            className="w-full h-10 px-3 rounded-lg border border-[#E5E0D5] bg-[#FAF8F4] text-sm tabular-nums"
          />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="block text-xs font-medium text-[#5A5A60] mb-1">Min Area (sq.ft)</label>
          <input
            type="number"
            min="0"
            value={filters.minArea}
            onChange={(e) => updateFilter('minArea', e.target.value)}
            placeholder="500"
            className="w-full h-10 px-3 rounded-lg border border-[#E5E0D5] bg-[#FAF8F4] text-sm tabular-nums"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-[#5A5A60] mb-1">Max Area (sq.ft)</label>
          <input
            type="number"
            min="0"
            value={filters.maxArea}
            onChange={(e) => updateFilter('maxArea', e.target.value)}
            placeholder="4000"
            className="w-full h-10 px-3 rounded-lg border border-[#E5E0D5] bg-[#FAF8F4] text-sm tabular-nums"
          />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="block text-xs font-medium text-[#5A5A60] mb-1">Furnishing</label>
          <select
            value={filters.furnishing}
            onChange={(e) => updateFilter('furnishing', e.target.value)}
            className="w-full h-10 px-2.5 rounded-lg border border-[#E5E0D5] bg-[#FAF8F4] text-sm"
          >
            <option value="all">Any</option>
            <option value="unfurnished">Unfurnished</option>
            <option value="semi_furnished">Semi-Furnished</option>
            <option value="fully_furnished">Fully Furnished</option>
          </select>
        </div>
        <div>
          <label className="block text-xs font-medium text-[#5A5A60] mb-1">Facing</label>
          <select
            value={filters.facing}
            onChange={(e) => updateFilter('facing', e.target.value)}
            className="w-full h-10 px-2.5 rounded-lg border border-[#E5E0D5] bg-[#FAF8F4] text-sm"
          >
            <option value="all">Any</option>
            <option value="East">East</option>
            <option value="West">West</option>
            <option value="North">North</option>
            <option value="South">South</option>
            <option value="North-East">North-East</option>
          </select>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="block text-xs font-medium text-[#5A5A60] mb-1">Parking</label>
          <select
            value={filters.parking}
            onChange={(e) => updateFilter('parking', e.target.value)}
            className="w-full h-10 px-2.5 rounded-lg border border-[#E5E0D5] bg-[#FAF8F4] text-sm"
          >
            <option value="all">Any</option>
            <option value="available">Available</option>
            <option value="Covered">Covered</option>
            <option value="Basement">Basement</option>
          </select>
        </div>
        <div>
          <label className="block text-xs font-medium text-[#5A5A60] mb-1">Min Floor</label>
          <input
            type="number"
            min="0"
            value={filters.floorMin}
            onChange={(e) => updateFilter('floorMin', e.target.value)}
            placeholder="0"
            className="w-full h-10 px-3 rounded-lg border border-[#E5E0D5] bg-[#FAF8F4] text-sm tabular-nums"
          />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="block text-xs font-medium text-[#5A5A60] mb-1">Construction</label>
          <select
            value={filters.constructionStatus}
            onChange={(e) => updateFilter('constructionStatus', e.target.value)}
            className="w-full h-10 px-2.5 rounded-lg border border-[#E5E0D5] bg-[#FAF8F4] text-sm"
          >
            <option value="all">Any</option>
            <option value="ready_to_move">Ready to Move</option>
            <option value="under_construction">Under Construction</option>
            <option value="new_launch">New Launch</option>
          </select>
        </div>
        <div>
          <label className="block text-xs font-medium text-[#5A5A60] mb-1">Water Supply</label>
          <select
            value={filters.waterSupply}
            onChange={(e) => updateFilter('waterSupply', e.target.value)}
            className="w-full h-10 px-2.5 rounded-lg border border-[#E5E0D5] bg-[#FAF8F4] text-sm"
          >
            <option value="all">Any</option>
            <option value="Municipal">Municipal</option>
            <option value="Borewell">Borewell</option>
            <option value="Rainwater">Rainwater</option>
          </select>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="block text-xs font-medium text-[#5A5A60] mb-1">RERA Status</label>
          <select
            value={filters.reraStatus}
            onChange={(e) => updateFilter('reraStatus', e.target.value)}
            className="w-full h-10 px-2.5 rounded-lg border border-[#E5E0D5] bg-[#FAF8F4] text-sm"
          >
            <option value="all">Any</option>
            <option value="registered">Registered</option>
            <option value="applied">Applied</option>
            <option value="not_applicable">Not Applicable</option>
          </select>
        </div>
        <div>
          <label className="block text-xs font-medium text-[#5A5A60] mb-1">Amenity</label>
          <select
            value={filters.amenity}
            onChange={(e) => updateFilter('amenity', e.target.value)}
            className="w-full h-10 px-2.5 rounded-lg border border-[#E5E0D5] bg-[#FAF8F4] text-sm"
          >
            <option value="">Any</option>
            {COMMON_AMENITIES.map((a) => (
              <option key={a} value={a}>
                {a}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="pt-2 space-y-2">
        <label className="flex items-center gap-2.5 text-sm text-[#1A1A1D] cursor-pointer min-h-[36px]">
          <input
            type="checkbox"
            checked={filters.vastu}
            onChange={(e) => updateFilter('vastu', e.target.checked)}
            className="w-4 h-4 accent-[#1A1A1D]"
          />
          <span>Vastu Compliant</span>
        </label>
        <label className="flex items-center gap-2.5 text-sm text-[#1A1A1D] cursor-pointer min-h-[36px]">
          <input
            type="checkbox"
            checked={filters.loan}
            onChange={(e) => updateFilter('loan', e.target.checked)}
            className="w-4 h-4 accent-[#1A1A1D]"
          />
          <span>Home Loan Available</span>
        </label>
        <label className="flex items-center gap-2.5 text-sm text-[#1A1A1D] cursor-pointer min-h-[36px]">
          <input
            type="checkbox"
            checked={filters.verified}
            onChange={(e) => updateFilter('verified', e.target.checked)}
            className="w-4 h-4 accent-[#1A1A1D]"
          />
          <span>Admin-Verified Only</span>
        </label>
      </div>

      <button
        type="button"
        onClick={resetFilters}
        className="w-full h-10 rounded-lg border border-[#E5E0D5] text-sm font-medium text-[#1A1A1D] hover:bg-[#F2EFE9] transition-colors"
      >
        Reset Filters
      </button>
    </div>
  );

  return (
    <div className="max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <div className="flex flex-wrap items-end justify-between gap-4 pb-6 border-b border-[#E5E0D5]">
        <div>
          <p className="text-xs text-[#5A5A60] mb-1">Nationwide Marketplace</p>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[#1A1A1D]">
            Search Properties
          </h1>
          <p className="text-xs text-[#5A5A60] mt-1 tabular-nums">
            {loading ? 'Loading listings...' : `${total} published listing${total === 1 ? '' : 's'} matched`}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            className="lg:hidden h-10 px-3.5 rounded-lg border border-[#E5E0D5] bg-white text-sm font-medium flex items-center gap-2 whitespace-nowrap"
          >
            <SlidersHorizontal className="w-4 h-4" />
            <span>Filters</span>
          </button>

          <select
            aria-label="Sort results"
            value={filters.sort}
            onChange={(e) => updateFilter('sort', e.target.value)}
            className="h-10 px-3 rounded-lg border border-[#E5E0D5] bg-white text-sm"
          >
            <option value="newest">Newest First</option>
            <option value="price_asc">Price: Low to High</option>
            <option value="price_desc">Price: High to Low</option>
            <option value="area_desc">Largest Area</option>
          </select>

          <div className="flex items-center p-1 rounded-lg bg-[#F2EFE9] border border-[#E5E0D5]">
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              aria-label="Grid view"
              className={`px-2.5 py-1.5 rounded-md transition-colors ${
                viewMode === 'grid' ? 'bg-white text-[#1A1A1D] shadow-xs' : 'text-[#5A5A60]'
              }`}
            >
              <LayoutGrid className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode('map')}
              aria-label="Map view"
              className={`px-2.5 py-1.5 rounded-md transition-colors ${
                viewMode === 'map' ? 'bg-white text-[#1A1A1D] shadow-xs' : 'text-[#5A5A60]'
              }`}
            >
              <Map className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      <div className="mt-6 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <aside className="hidden lg:block lg:col-span-3 bg-white border border-[#E5E0D5] rounded-xl p-5 sticky top-20">
          <h2 className="text-sm font-semibold text-[#1A1A1D] mb-4">Refine Search</h2>
          {filterForm}
        </aside>

        <div className="lg:col-span-9 min-w-0">
          {error && (
            <div className="mb-4 p-4 rounded-xl border border-[#991B1B]/25 bg-red-50 text-sm text-[#991B1B]">
              {error}
            </div>
          )}

          {loading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-6">
              {[1, 2, 3, 4, 5, 6].map((i) => (
                <div key={i} className="h-80 rounded-xl bg-[#F2EFE9] animate-pulse border border-[#E5E0D5]" />
              ))}
            </div>
          ) : items.length === 0 ? (
            <div className="p-12 rounded-xl border border-[#E5E0D5] bg-white text-center">
              <p className="text-base font-semibold text-[#1A1A1D]">No properties match these filters</p>
              <p className="text-sm text-[#5A5A60] mt-1">
                Try broadening your budget range, city, or BHK filter.
              </p>
              <button
                type="button"
                onClick={resetFilters}
                className="mt-4 px-5 py-2.5 rounded-lg bg-[#F7B731] text-[#1A1A1D] text-sm font-semibold"
              >
                Reset All Filters
              </button>
            </div>
          ) : viewMode === 'map' ? (
            <div className="space-y-4">
              <PropertyMap
                properties={items}
                onSelectProperty={onSelectProperty}
                className="h-[520px] w-full"
              />
              <p className="text-xs text-[#5A5A60]">
                Map tiles powered by OpenStreetMap contributors. Click a gold marker to preview and open the property.
              </p>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-6">
                {items.map((prop) => (
                  <PropertyCard
                    key={prop.id}
                    property={prop}
                    onSelect={onSelectProperty}
                    onToggleShortlist={onToggleShortlist}
                  />
                ))}
              </div>

              {totalPages > 1 && (
                <div className="mt-8 flex items-center justify-center gap-2">
                  <button
                    type="button"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="h-10 px-4 rounded-lg border border-[#E5E0D5] bg-white text-sm disabled:opacity-40"
                  >
                    Previous
                  </button>
                  <span className="text-sm text-[#5A5A60] px-3 tabular-nums">
                    Page {page} of {totalPages}
                  </span>
                  <button
                    type="button"
                    disabled={page >= totalPages}
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    className="h-10 px-4 rounded-lg border border-[#E5E0D5] bg-white text-sm disabled:opacity-40"
                  >
                    Next
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* Mobile Filter Drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex flex-col justify-end bg-black/45">
          <div className="bg-white rounded-t-3xl max-h-[88vh] flex flex-col">
            <div className="flex items-center justify-between px-5 py-4 border-b border-[#E5E0D5]">
              <h2 className="text-base font-semibold text-[#1A1A1D]">Filter Properties</h2>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg hover:bg-[#F2EFE9]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="overflow-y-auto px-5 py-4 flex-1">{filterForm}</div>
            <div className="p-4 border-t border-[#E5E0D5]">
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                className="w-full h-12 rounded-xl bg-[#F7B731] text-[#1A1A1D] font-semibold text-sm"
              >
                Show {total} Results
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
