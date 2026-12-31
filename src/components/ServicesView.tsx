import { useEffect, useState } from 'react';
import { Download, FileText, Wrench } from 'lucide-react';
import { authFetch } from '../lib/firebase.ts';
import {
  formatInr,
  INDIAN_CITIES,
  SERVICE_CATEGORIES,
  SERVICE_CATEGORY_LABELS,
} from '../lib/format.ts';
import type { LegalTemplateItem, ServiceProviderItem, UserProfile } from '../types.ts';

interface ServicesViewProps {
  user: UserProfile | null;
  onRequireSignIn: () => void;
  onToast: (message: string, tone?: 'success' | 'error' | 'info') => void;
}

export function ServicesView({ user, onRequireSignIn, onToast }: ServicesViewProps) {
  const [tab, setTab] = useState<'directory' | 'agreements'>('directory');
  const [category, setCategory] = useState('all');
  const [cityFilter, setCityFilter] = useState('');
  const [providers, setProviders] = useState<ServiceProviderItem[]>([]);
  const [templates, setTemplates] = useState<LegalTemplateItem[]>([]);
  const [loading, setLoading] = useState(true);

  // Service enquiry modal state
  const [selectedProvider, setSelectedProvider] = useState<ServiceProviderItem | null>(null);
  const [svcName, setSvcName] = useState(user?.fullName ?? '');
  const [svcPhone, setSvcPhone] = useState(user?.phone ?? '');
  const [svcCity, setSvcCity] = useState(user?.city ?? '');
  const [svcDetails, setSvcDetails] = useState('');
  const [svcBusy, setSvcBusy] = useState(false);

  // Rental agreement form state
  const [selectedTemplateId, setSelectedTemplateId] = useState<number | null>(null);
  const [landlordName, setLandlordName] = useState('');
  const [landlordAddress, setLandlordAddress] = useState('');
  const [tenantName, setTenantName] = useState('');
  const [tenantAddress, setTenantAddress] = useState('');
  const [propertyAddress, setPropertyAddress] = useState('');
  const [agreementCity, setAgreementCity] = useState('Bengaluru');
  const [monthlyRent, setMonthlyRent] = useState('35000');
  const [deposit, setDeposit] = useState('100000');
  const [leaseMonths, setLeaseMonths] = useState('11');
  const [startDate, setStartDate] = useState(new Date().toISOString().slice(0, 10));
  const [specialTerms, setSpecialTerms] = useState('');
  const [agreeBusy, setAgreeBusy] = useState(false);
  const [createdAgreement, setCreatedAgreement] = useState<{
    id: number;
    documentNumber: string;
    paymentNote: string | null;
  } | null>(null);

  useEffect(() => {
    setSvcName(user?.fullName ?? '');
    setSvcPhone(user?.phone ?? '');
    setSvcCity(user?.city ?? '');
  }, [user]);

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      try {
        const sp = new URLSearchParams();
        if (category !== 'all') sp.set('category', category);
        if (cityFilter) sp.set('city', cityFilter);
        const [pResp, tResp] = await Promise.all([
          fetch(`/api/services?${sp.toString()}`),
          fetch('/api/agreements/templates'),
        ]);
        const pData = (await pResp.json()) as { services?: ServiceProviderItem[] };
        const tData = (await tResp.json()) as { templates?: LegalTemplateItem[] };
        if (active) {
          setProviders(pData.services ?? []);
          const list = tData.templates ?? [];
          setTemplates(list);
          if (!selectedTemplateId && list.length > 0) setSelectedTemplateId(list[0].id);
        }
      } catch {
        if (active) onToast('Could not load services catalog.', 'error');
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    return () => {
      active = false;
    };
  }, [category, cityFilter, onToast, selectedTemplateId]);

  const handleServiceEnquiry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProvider) return;
    setSvcBusy(true);
    try {
      const resp = await authFetch('/api/services/enquiries', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          providerId: selectedProvider.id,
          category: selectedProvider.category,
          customerName: svcName,
          phone: svcPhone,
          city: svcCity || selectedProvider.city,
          details: svcDetails,
        }),
      });
      const data = (await resp.json()) as { error?: string };
      if (!resp.ok) throw new Error(data.error || 'Request failed.');
      onToast('Service enquiry submitted.', 'success');
      setSelectedProvider(null);
      setSvcDetails('');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Unable to submit enquiry.', 'error');
    } finally {
      setSvcBusy(false);
    }
  };

  const handleCreateAgreement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      onRequireSignIn();
      return;
    }
    if (!selectedTemplateId) {
      onToast('Please choose a rental agreement package.', 'error');
      return;
    }
    setAgreeBusy(true);
    try {
      const resp = await authFetch('/api/agreements', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          templateId: selectedTemplateId,
          landlordName,
          landlordAddress,
          tenantName,
          tenantAddress,
          propertyAddress,
          city: agreementCity,
          monthlyRentInr: Number(monthlyRent),
          securityDepositInr: Number(deposit),
          leaseMonths: Number(leaseMonths),
          startDate,
          specialTerms,
        }),
      });
      const data = (await resp.json()) as {
        agreement?: { id: number; documentNumber: string };
        paymentNote?: string | null;
        error?: string;
      };
      if (!resp.ok || !data.agreement) throw new Error(data.error || 'Could not create agreement.');
      setCreatedAgreement({
        id: data.agreement.id,
        documentNumber: data.agreement.documentNumber,
        paymentNote: data.paymentNote ?? null,
      });
      onToast(`Agreement ${data.agreement.documentNumber} created.`, 'success');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Agreement creation failed.', 'error');
    } finally {
      setAgreeBusy(false);
    }
  };

  const handleDownloadPdf = async (agreementId: number, docNum: string) => {
    try {
      const resp = await authFetch(`/api/agreements/${agreementId}/pdf`);
      if (!resp.ok) throw new Error('Unable to generate PDF.');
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

  return (
    <div className="max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8 pb-20">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#E5E0D5] pb-6">
        <div>
          <p className="text-xs text-[#5A5A60] mb-1">Value-Added PropTech Services</p>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[#1A1A1D]">
            Services & Rental Agreements
          </h1>
        </div>
        <div className="flex items-center p-1 rounded-lg bg-[#F2EFE9] border border-[#E5E0D5]">
          <button
            type="button"
            onClick={() => setTab('directory')}
            className={`px-4 py-2 text-sm font-medium rounded-md transition-colors flex items-center gap-2 whitespace-nowrap ${
              tab === 'directory' ? 'bg-white text-[#1A1A1D] shadow-xs' : 'text-[#5A5A60]'
            }`}
          >
            <Wrench className="w-4 h-4" />
            <span>Home Services</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('agreements')}
            className={`px-4 py-2 text-sm font-medium rounded-md transition-colors flex items-center gap-2 whitespace-nowrap ${
              tab === 'agreements' ? 'bg-white text-[#1A1A1D] shadow-xs' : 'text-[#5A5A60]'
            }`}
          >
            <FileText className="w-4 h-4" />
            <span>Rental Agreements</span>
          </button>
        </div>
      </div>

      {tab === 'directory' ? (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setCategory('all')}
              className={`px-3.5 py-2 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap ${
                category === 'all'
                  ? 'bg-[#1A1A1D] text-white border-[#1A1A1D]'
                  : 'bg-white text-[#1A1A1D] border-[#E5E0D5] hover:bg-[#F2EFE9]'
              }`}
            >
              All 12 Categories
            </button>
            {SERVICE_CATEGORIES.map((c) => (
              <button
                key={c.key}
                type="button"
                onClick={() => setCategory(c.key)}
                className={`px-3.5 py-2 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap ${
                  category === c.key
                    ? 'bg-[#1A1A1D] text-white border-[#1A1A1D]'
                    : 'bg-white text-[#1A1A1D] border-[#E5E0D5] hover:bg-[#F2EFE9]'
                }`}
              >
                {c.label}
              </button>
            ))}
            <select
              aria-label="Filter service city"
              value={cityFilter}
              onChange={(e) => setCityFilter(e.target.value)}
              className="ml-auto h-9 px-3 rounded-lg border border-[#E5E0D5] bg-white text-xs"
            >
              <option value="">All Cities</option>
              {INDIAN_CITIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          {loading ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {[1, 2, 3].map((i) => (
                <div key={i} className="h-52 rounded-xl bg-[#F2EFE9] animate-pulse border border-[#E5E0D5]" />
              ))}
            </div>
          ) : providers.length === 0 ? (
            <div className="p-10 rounded-xl bg-white border border-[#E5E0D5] text-center text-sm text-[#5A5A60]">
              No providers matched this filter. Try viewing all cities.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {providers.map((provider) => (
                <div
                  key={provider.id}
                  className="bg-white border border-[#E5E0D5] rounded-xl p-5 flex flex-col gap-3"
                >
                  <div className="text-xs text-[#5A5A60]">
                    <span className="font-semibold text-[#1A1A1D]">
                      {SERVICE_CATEGORY_LABELS[provider.category] ?? provider.category}
                    </span>
                    <span aria-hidden="true"> · </span>
                    <span>{provider.city}</span>
                    {provider.isSample && (
                      <>
                        <span aria-hidden="true"> · </span>
                        <span>Sample</span>
                      </>
                    )}
                  </div>
                  <h2 className="text-base font-semibold text-[#1A1A1D]">{provider.businessName}</h2>
                  <p className="text-sm text-[#5A5A60] leading-relaxed flex-1">
                    {provider.description}
                  </p>
                  <p className="text-xs font-mono text-[#1A1A1D]">{provider.pricingNote}</p>
                  <div className="pt-3 border-t border-[#E5E0D5] flex items-center justify-between gap-2">
                    <span className="text-xs text-[#5A5A60] truncate">
                      {provider.serviceAreas.slice(0, 2).join(', ')}
                    </span>
                    <button
                      type="button"
                      onClick={() => setSelectedProvider(provider)}
                      className="px-4 py-2 rounded-lg bg-[#F7B731] hover:bg-[#E5A41F] text-[#1A1A1D] text-xs font-semibold whitespace-nowrap"
                    >
                      Enquire
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-8">
          {/* Packages */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {templates.map((tpl) => {
              const selected = selectedTemplateId === tpl.id;
              return (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => setSelectedTemplateId(tpl.id)}
                  className={`text-left p-6 rounded-xl border transition-colors bg-white ${
                    selected ? 'border-[#1A1A1D] ring-2 ring-[#F7B731]' : 'border-[#E5E0D5] hover:border-[#1A1A1D]/50'
                  }`}
                >
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-xs font-semibold uppercase tracking-wide text-[#5A5A60]">
                      {tpl.packageTier}
                    </span>
                    <span className="font-mono tabular-nums text-2xl font-semibold text-[#1A1A1D]">
                      {formatInr(tpl.priceInr)}
                    </span>
                  </div>
                  <h2 className="text-base font-semibold text-[#1A1A1D] mt-2">{tpl.name}</h2>
                  <p className="text-xs text-[#5A5A60] mt-1">Admin-approved template · v{tpl.version}</p>
                  <ul className="mt-4 space-y-1.5 text-xs text-[#2D2D32]">
                    {tpl.clausesSummary.map((c) => (
                      <li key={c}>· {c}</li>
                    ))}
                  </ul>
                </button>
              );
            })}
          </div>

          {createdAgreement && (
            <div className="p-5 rounded-xl bg-white border border-[#166534]/30 flex flex-wrap items-center justify-between gap-4">
              <div>
                <p className="text-sm font-semibold text-[#166534]">
                  Rental Agreement Draft Created · {createdAgreement.documentNumber}
                </p>
                {createdAgreement.paymentNote && (
                  <p className="text-xs text-[#5A5A60] mt-1">{createdAgreement.paymentNote}</p>
                )}
              </div>
              <button
                type="button"
                onClick={() => handleDownloadPdf(createdAgreement.id, createdAgreement.documentNumber)}
                className="px-4 py-2.5 rounded-lg bg-[#1A1A1D] text-white text-sm font-medium inline-flex items-center gap-2 whitespace-nowrap"
              >
                <Download className="w-4 h-4" />
                <span>Download PDF</span>
              </button>
            </div>
          )}

          {/* Agreement Draft Form */}
          <form
            onSubmit={handleCreateAgreement}
            className="bg-white border border-[#E5E0D5] rounded-xl p-6 space-y-5"
          >
            <div>
              <h2 className="text-lg font-semibold text-[#1A1A1D]">Agreement Details</h2>
              <p className="text-xs text-[#5A5A60] mt-0.5">
                Populate landlord, tenant, and rent terms to generate your downloadable PDF from the selected admin-approved template.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-[#5A5A60] mb-1">Landlord Full Name</label>
                <input required value={landlordName} onChange={(e) => setLandlordName(e.target.value)} className="w-full h-10 px-3 rounded-lg border border-[#E5E0D5] bg-[#FAF8F4] text-sm" />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#5A5A60] mb-1">Tenant Full Name</label>
                <input required value={tenantName} onChange={(e) => setTenantName(e.target.value)} className="w-full h-10 px-3 rounded-lg border border-[#E5E0D5] bg-[#FAF8F4] text-sm" />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#5A5A60] mb-1">Landlord Address</label>
                <input required value={landlordAddress} onChange={(e) => setLandlordAddress(e.target.value)} className="w-full h-10 px-3 rounded-lg border border-[#E5E0D5] bg-[#FAF8F4] text-sm" />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#5A5A60] mb-1">Tenant Permanent Address</label>
                <input required value={tenantAddress} onChange={(e) => setTenantAddress(e.target.value)} className="w-full h-10 px-3 rounded-lg border border-[#E5E0D5] bg-[#FAF8F4] text-sm" />
              </div>
              <div className="md:col-span-2">
                <label className="block text-xs font-medium text-[#5A5A60] mb-1">Rented Property Address</label>
                <input required value={propertyAddress} onChange={(e) => setPropertyAddress(e.target.value)} className="w-full h-10 px-3 rounded-lg border border-[#E5E0D5] bg-[#FAF8F4] text-sm" />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#5A5A60] mb-1">City</label>
                <select value={agreementCity} onChange={(e) => setAgreementCity(e.target.value)} className="w-full h-10 px-3 rounded-lg border border-[#E5E0D5] bg-[#FAF8F4] text-sm">
                  {INDIAN_CITIES.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#5A5A60] mb-1">Commencement Date</label>
                <input type="date" required value={startDate} onChange={(e) => setStartDate(e.target.value)} className="w-full h-10 px-3 rounded-lg border border-[#E5E0D5] bg-[#FAF8F4] text-sm" />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#5A5A60] mb-1">Monthly Rent (₹)</label>
                <input type="number" required min="1" value={monthlyRent} onChange={(e) => setMonthlyRent(e.target.value)} className="w-full h-10 px-3 rounded-lg border border-[#E5E0D5] bg-[#FAF8F4] text-sm tabular-nums" />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#5A5A60] mb-1">Security Deposit (₹)</label>
                <input type="number" required min="0" value={deposit} onChange={(e) => setDeposit(e.target.value)} className="w-full h-10 px-3 rounded-lg border border-[#E5E0D5] bg-[#FAF8F4] text-sm tabular-nums" />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#5A5A60] mb-1">Lease Duration (Months)</label>
                <input type="number" required min="1" max="60" value={leaseMonths} onChange={(e) => setLeaseMonths(e.target.value)} className="w-full h-10 px-3 rounded-lg border border-[#E5E0D5] bg-[#FAF8F4] text-sm tabular-nums" />
              </div>
              <div className="md:col-span-2">
                <label className="block text-xs font-medium text-[#5A5A60] mb-1">Special Clauses (Optional)</label>
                <textarea rows={2} value={specialTerms} onChange={(e) => setSpecialTerms(e.target.value)} placeholder="Pet policy, parking slot number, maintenance split..." className="w-full px-3 py-2 rounded-lg border border-[#E5E0D5] bg-[#FAF8F4] text-sm" />
              </div>
            </div>

            <button
              type="submit"
              disabled={agreeBusy}
              className="px-6 py-3 rounded-lg bg-[#F7B731] hover:bg-[#E5A41F] text-[#1A1A1D] text-sm font-semibold transition-colors disabled:opacity-50"
            >
              {agreeBusy ? 'Generating Draft...' : user ? 'Create Agreement & PDF Draft' : 'Sign In to Create Agreement'}
            </button>
          </form>
        </div>
      )}

      {/* Service Enquiry Modal */}
      {selectedProvider && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleServiceEnquiry}
            className="w-full max-w-md bg-white rounded-2xl border border-[#E5E0D5] p-6 space-y-4"
          >
            <div>
              <p className="text-xs text-[#5A5A60]">
                {SERVICE_CATEGORY_LABELS[selectedProvider.category] ?? selectedProvider.category}
              </p>
              <h2 className="text-lg font-semibold text-[#1A1A1D]">{selectedProvider.businessName}</h2>
            </div>
            <input required value={svcName} onChange={(e) => setSvcName(e.target.value)} placeholder="Your name" className="w-full h-10 px-3 rounded-lg border border-[#E5E0D5] bg-[#FAF8F4] text-sm" />
            <input required value={svcPhone} onChange={(e) => setSvcPhone(e.target.value)} placeholder="Mobile number" className="w-full h-10 px-3 rounded-lg border border-[#E5E0D5] bg-[#FAF8F4] text-sm" />
            <input required value={svcCity} onChange={(e) => setSvcCity(e.target.value)} placeholder="City" className="w-full h-10 px-3 rounded-lg border border-[#E5E0D5] bg-[#FAF8F4] text-sm" />
            <textarea required rows={3} value={svcDetails} onChange={(e) => setSvcDetails(e.target.value)} placeholder="Describe your requirement and preferred schedule..." className="w-full px-3 py-2 rounded-lg border border-[#E5E0D5] bg-[#FAF8F4] text-sm" />
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setSelectedProvider(null)} className="px-4 py-2 rounded-lg border border-[#E5E0D5] text-sm">Cancel</button>
              <button type="submit" disabled={svcBusy} className="px-5 py-2 rounded-lg bg-[#F7B731] text-[#1A1A1D] text-sm font-semibold disabled:opacity-50">
                {svcBusy ? 'Sending...' : 'Send Request'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
