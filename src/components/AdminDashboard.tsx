import { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft,
  BarChart3,
  Building2,
  CreditCard,
  Download,
  FileText,
  History,
  Layers,
  Megaphone,
  MessageSquare,
  Settings,
  Users,
  Wrench,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { authFetch } from '../lib/firebase.ts';
import {
  formatInr,
  humanizeLabel,
  SERVICE_CATEGORIES,
  SERVICE_CATEGORY_LABELS,
} from '../lib/format.ts';
import type { IntegrationStatusMap, PlanItem, UserProfile } from '../types.ts';

type AdminSection =
  | 'overview'
  | 'properties'
  | 'users'
  | 'crm'
  | 'billing'
  | 'plans'
  | 'services'
  | 'agreements'
  | 'marketing'
  | 'whatsapp'
  | 'settings'
  | 'audit';

interface AdminDashboardProps {
  user: UserProfile;
  onExit: () => void;
  onToast: (message: string, tone?: 'success' | 'error' | 'info') => void;
}

const NAV_ITEMS: Array<{ key: AdminSection; label: string; icon: typeof BarChart3 }> = [
  { key: 'overview', label: 'Overview', icon: BarChart3 },
  { key: 'properties', label: 'Properties', icon: Building2 },
  { key: 'users', label: 'Users & Roles', icon: Users },
  { key: 'crm', label: 'CRM & Enquiries', icon: MessageSquare },
  { key: 'billing', label: 'Billing & Ledger', icon: CreditCard },
  { key: 'plans', label: 'Plans & Pricing', icon: Layers },
  { key: 'services', label: 'Home Services', icon: Wrench },
  { key: 'agreements', label: 'Agreements & Legal', icon: FileText },
  { key: 'marketing', label: 'Marketing Orders', icon: Megaphone },
  { key: 'whatsapp', label: 'WhatsApp Templates', icon: MessageSquare },
  { key: 'settings', label: 'Settings', icon: Settings },
  { key: 'audit', label: 'Audit Logs', icon: History },
];

export function AdminDashboard({ user, onExit, onToast }: AdminDashboardProps) {
  const [section, setSection] = useState<AdminSection>('overview');
  const [loading, setLoading] = useState(true);

  const [overview, setOverview] = useState<{
    kpis: Record<string, number>;
    cityBreakdown: Array<{ city: string; listings: number }>;
    propertyByStatus: Array<{ status: string; count: number }>;
    recentAudit: Array<Record<string, unknown>>;
    integrations: IntegrationStatusMap;
  } | null>(null);

  const [propertiesList, setPropertiesList] = useState<Array<Record<string, unknown>>>([]);
  const [usersList, setUsersList] = useState<Array<Record<string, unknown>>>([]);
  const [enquiriesList, setEnquiriesList] = useState<Array<Record<string, unknown>>>([]);
  const [subscriptionsList, setSubscriptionsList] = useState<Array<Record<string, unknown>>>([]);
  const [transactionsList, setTransactionsList] = useState<Array<Record<string, unknown>>>([]);
  const [plansList, setPlansList] = useState<PlanItem[]>([]);
  const [servicesList, setServicesList] = useState<Array<Record<string, unknown>>>([]);
  const [serviceEnqList, setServiceEnqList] = useState<Array<Record<string, unknown>>>([]);
  const [agreementsList, setAgreementsList] = useState<Array<Record<string, unknown>>>([]);
  const [templatesList, setTemplatesList] = useState<Array<Record<string, unknown>>>([]);
  const [marketingList, setMarketingList] = useState<Array<Record<string, unknown>>>([]);
  const [waTemplates, setWaTemplates] = useState<Array<Record<string, unknown>>>([]);
  const [auditList, setAuditList] = useState<Array<Record<string, unknown>>>([]);
  const [settingsMap, setSettingsMap] = useState<Record<string, Record<string, unknown>>>({});
  const [integrations, setIntegrations] = useState<IntegrationStatusMap | null>(null);

  // Add service provider form
  const [newSvcName, setNewSvcName] = useState('');
  const [newSvcCategory, setNewSvcCategory] = useState('painting');
  const [newSvcContact, setNewSvcContact] = useState('');
  const [newSvcPhone, setNewSvcPhone] = useState('');
  const [newSvcCity, setNewSvcCity] = useState('Bengaluru');
  const [newSvcPricing, setNewSvcPricing] = useState('On inspection');
  const [newSvcDesc, setNewSvcDesc] = useState('');

  // WhatsApp test dispatch
  const [waPhone, setWaPhone] = useState('');
  const [waBody, setWaBody] = useState('');

  // Editable Plan drafts
  const [editingPlan, setEditingPlan] = useState<PlanItem | null>(null);

  const loadSection = useCallback(async (target: AdminSection) => {
    setLoading(true);
    try {
      if (target === 'overview') {
        const res = await authFetch('/api/admin/overview');
        if (!res.ok) throw new Error('Unable to load overview.');
        const data = await res.json();
        setOverview(data);
        setIntegrations(data.integrations ?? null);
      } else if (target === 'properties') {
        const res = await authFetch('/api/admin/properties');
        const data = await res.json();
        setPropertiesList(data.properties ?? []);
      } else if (target === 'users') {
        const res = await authFetch('/api/admin/users');
        const data = await res.json();
        setUsersList(data.users ?? []);
      } else if (target === 'crm') {
        const res = await authFetch('/api/admin/enquiries');
        const data = await res.json();
        setEnquiriesList(data.enquiries ?? []);
      } else if (target === 'billing') {
        const [sRes, tRes] = await Promise.all([
          authFetch('/api/admin/subscriptions').then((r) => r.json()),
          authFetch('/api/admin/transactions').then((r) => r.json()),
        ]);
        setSubscriptionsList(sRes.subscriptions ?? []);
        setTransactionsList(tRes.transactions ?? []);
      } else if (target === 'plans') {
        const res = await authFetch('/api/admin/plans');
        const data = await res.json();
        setPlansList(data.plans ?? []);
      } else if (target === 'services') {
        const [pRes, eRes] = await Promise.all([
          authFetch('/api/admin/services').then((r) => r.json()),
          authFetch('/api/admin/service-enquiries').then((r) => r.json()),
        ]);
        setServicesList(pRes.services ?? []);
        setServiceEnqList(eRes.enquiries ?? []);
      } else if (target === 'agreements') {
        const [aRes, tRes] = await Promise.all([
          authFetch('/api/admin/agreements').then((r) => r.json()),
          authFetch('/api/admin/templates').then((r) => r.json()),
        ]);
        setAgreementsList(aRes.agreements ?? []);
        setTemplatesList(tRes.templates ?? []);
      } else if (target === 'marketing') {
        const res = await authFetch('/api/admin/marketing-orders');
        const data = await res.json();
        setMarketingList(data.orders ?? []);
      } else if (target === 'whatsapp') {
        const res = await authFetch('/api/admin/whatsapp-templates');
        const data = await res.json();
        setWaTemplates(data.templates ?? []);
      } else if (target === 'settings') {
        const res = await authFetch('/api/admin/settings');
        const data = await res.json();
        setSettingsMap(data.settings ?? {});
        setIntegrations(data.integrations ?? null);
      } else if (target === 'audit') {
        const res = await authFetch('/api/admin/audit-logs');
        const data = await res.json();
        setAuditList(data.logs ?? []);
      }
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Admin API error.', 'error');
    } finally {
      setLoading(false);
    }
  }, [onToast]);

  useEffect(() => {
    loadSection(section);
  }, [section, loadSection]);

  const handleExportCsv = async (entity: string) => {
    try {
      const resp = await authFetch(`/api/admin/export/${entity}`);
      if (!resp.ok) throw new Error('Export failed.');
      const blob = await resp.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `freeproperty-${entity}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      onToast(`Exported ${entity}.csv`, 'success');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'CSV export failed.', 'error');
    }
  };

  const updatePropertyFlag = async (id: number, payload: Record<string, unknown>) => {
    const resp = await authFetch(`/api/admin/properties/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!resp.ok) {
      const d = await resp.json();
      onToast(d.error || 'Update failed.', 'error');
      return;
    }
    onToast('Property updated.', 'success');
    loadSection('properties');
  };

  const updateUserRole = async (id: number, role: string, accountStatus?: string) => {
    const resp = await authFetch(`/api/admin/users/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(accountStatus ? { accountStatus } : { role }),
    });
    if (!resp.ok) {
      const d = await resp.json();
      onToast(d.error || 'Role update failed.', 'error');
      return;
    }
    onToast('User record updated.', 'success');
    loadSection('users');
  };

  const handleSavePlanEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingPlan) return;
    const resp = await authFetch(`/api/admin/plans/${editingPlan.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: editingPlan.name,
        priceInr: Number(editingPlan.priceInr),
        validityDays: Number(editingPlan.validityDays),
        contactLimit: editingPlan.contactLimit,
        listingLimit: editingPlan.listingLimit,
        isActive: editingPlan.isActive,
        isRecommended: editingPlan.isRecommended,
        description: editingPlan.description,
      }),
    });
    if (!resp.ok) {
      const d = await resp.json();
      onToast(d.error || 'Could not update plan.', 'error');
      return;
    }
    onToast(`Saved changes to ${editingPlan.name}.`, 'success');
    setEditingPlan(null);
    loadSection('plans');
  };

  const handleAddServiceProvider = async (e: React.FormEvent) => {
    e.preventDefault();
    const resp = await authFetch('/api/admin/services', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        category: newSvcCategory,
        businessName: newSvcName,
        contactName: newSvcContact,
        phone: newSvcPhone,
        city: newSvcCity,
        serviceAreas: [newSvcCity],
        pricingNote: newSvcPricing,
        description: newSvcDesc,
        isActive: true,
      }),
    });
    if (!resp.ok) {
      onToast('Could not add provider.', 'error');
      return;
    }
    setNewSvcName('');
    setNewSvcContact('');
    setNewSvcPhone('');
    setNewSvcDesc('');
    onToast('Service provider added.', 'success');
    loadSection('services');
  };

  const handleSaveSetting = async (key: string, value: Record<string, unknown>) => {
    const resp = await authFetch(`/api/admin/settings/${key}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(value),
    });
    if (!resp.ok) {
      const d = await resp.json();
      onToast(d.error || 'Settings save failed.', 'error');
      return;
    }
    onToast(`Saved ${humanizeLabel(key)}.`, 'success');
    loadSection('settings');
  };

  const handleSendWhatsApp = async (e: React.FormEvent) => {
    e.preventDefault();
    const resp = await authFetch('/api/admin/whatsapp/send', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ toPhone: waPhone, messageBody: waBody }),
    });
    const d = await resp.json();
    if (!resp.ok) {
      onToast(d.error || 'WhatsApp dispatch unavailable.', 'info');
      return;
    }
    onToast('WhatsApp message sent via Business Cloud API.', 'success');
    setWaBody('');
  };

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-[#FAF8F4]">
      {/* Charcoal Sidebar */}
      <aside className="lg:w-64 shrink-0 bg-[#1A1A1D] text-white flex flex-col">
        <div className="px-5 py-5 border-b border-white/10 flex items-center justify-between gap-2">
          <div>
            <p className="font-display text-lg font-semibold text-[#F7B731]">FreeProperty.in</p>
            <p className="text-xs text-white/60">Super Admin Console</p>
          </div>
        </div>
        <nav className="flex lg:flex-col overflow-x-auto lg:overflow-y-auto px-2 py-3 gap-1 flex-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = section === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => setSection(item.key)}
                className={`px-3.5 py-2.5 rounded-lg text-xs font-medium flex items-center gap-2.5 whitespace-nowrap transition-colors ${
                  active
                    ? 'bg-[#F7B731] text-[#1A1A1D]'
                    : 'text-white/75 hover:bg-white/10 hover:text-white'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>
        <div className="p-3 border-t border-white/10">
          <button
            type="button"
            onClick={onExit}
            className="w-full px-3.5 py-2.5 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-medium text-white flex items-center justify-center gap-2"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Marketplace</span>
          </button>
        </div>
      </aside>

      {/* Main Workspace */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="bg-white border-b border-[#E5E0D5] px-6 py-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs text-[#5A5A60]">Admin / {NAV_ITEMS.find((n) => n.key === section)?.label}</p>
            <h1 className="font-display text-2xl font-semibold text-[#1A1A1D]">
              {NAV_ITEMS.find((n) => n.key === section)?.label}
            </h1>
          </div>
          <div className="text-xs text-[#5A5A60] flex items-center gap-3">
            <span>{user.email} · {humanizeLabel(user.role)}</span>
          </div>
        </header>

        <main className="p-6 flex-1 space-y-6 overflow-x-hidden">
          {loading ? (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {[1, 2, 3].map((i) => (
                <div key={i} className="h-28 rounded-xl bg-[#F2EFE9] animate-pulse border border-[#E5E0D5]" />
              ))}
            </div>
          ) : section === 'overview' && overview ? (
            <div className="space-y-6">
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                {[
                  ['Published Listings', `${overview.kpis['publishedProperties']} / ${overview.kpis['totalProperties']}`],
                  ['Pending Review', String(overview.kpis['pendingProperties'])],
                  ['Registered Users', String(overview.kpis['totalUsers'])],
                  ['Verified Revenue', formatInr(overview.kpis['paidRevenueInr'])],
                  ['Property Enquiries', String(overview.kpis['totalEnquiries'])],
                  ['Active Subscriptions', String(overview.kpis['activeSubscriptions'])],
                  ['Rental Agreements', String(overview.kpis['agreementRequests'])],
                  ['Marketing Orders', String(overview.kpis['marketingOrders'])],
                ].map(([label, val]) => (
                  <div key={label} className="bg-white border border-[#E5E0D5] rounded-xl p-5">
                    <p className="text-xs text-[#5A5A60]">{label}</p>
                    <p className="font-mono tabular-nums text-2xl font-semibold text-[#1A1A1D] mt-1">{val}</p>
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <div className="lg:col-span-7 bg-white border border-[#E5E0D5] rounded-xl p-5">
                  <h2 className="text-sm font-semibold text-[#1A1A1D] mb-4">Listings by City (Database Live)</h2>
                  <div className="h-64 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={overview.cityBreakdown}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#E5E0D5" />
                        <XAxis dataKey="city" tick={{ fontSize: 11, fill: '#5A5A60' }} />
                        <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#5A5A60' }} />
                        <Tooltip />
                        <Bar dataKey="listings" fill="#1A1A1D" radius={[4, 4, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                <div className="lg:col-span-5 bg-white border border-[#E5E0D5] rounded-xl p-5 space-y-3">
                  <h2 className="text-sm font-semibold text-[#1A1A1D]">Integration Readiness</h2>
                  {integrations &&
                    Object.entries(integrations).map(([key, info]) => (
                      <div key={key} className="py-2 border-b border-[#E5E0D5]/70 last:border-b-0 flex items-center justify-between gap-2 text-xs">
                        <span className="font-medium text-[#1A1A1D]">{humanizeLabel(key)}</span>
                        <span className={info.configured ? 'text-[#166534] font-semibold' : 'text-[#92400E] font-semibold'}>
                          {info.label}
                        </span>
                      </div>
                    ))}
                </div>
              </div>
            </div>
          ) : section === 'properties' ? (
            <div className="space-y-4">
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => handleExportCsv('properties')}
                  className="px-4 py-2 rounded-lg border border-[#E5E0D5] bg-white text-xs font-medium inline-flex items-center gap-2"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Export CSV</span>
                </button>
              </div>
              <div className="bg-white border border-[#E5E0D5] rounded-xl overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="border-b border-[#E5E0D5] bg-[#FAF8F4] text-[#5A5A60]">
                    <tr>
                      <th className="px-4 py-3">Property</th>
                      <th className="px-4 py-3">City / Type</th>
                      <th className="px-4 py-3">Price</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3">Flags</th>
                      <th className="px-4 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E5E0D5]">
                    {propertiesList.map((p) => {
                      const id = Number(p['id']);
                      return (
                        <tr key={id} className="hover:bg-[#FAF8F4]">
                          <td className="px-4 py-3 font-medium text-[#1A1A1D] max-w-[240px] truncate">
                            {String(p['title'])}
                            {p['isSample'] ? <span className="text-[#5A5A60] font-normal"> (Sample)</span> : null}
                          </td>
                          <td className="px-4 py-3 text-[#5A5A60]">
                            {String(p['city'])} · {humanizeLabel(String(p['intent']))}
                          </td>
                          <td className="px-4 py-3 font-mono tabular-nums">{formatInr(String(p['priceInr']))}</td>
                          <td className="px-4 py-3 font-medium">{humanizeLabel(String(p['status']))}</td>
                          <td className="px-4 py-3 space-x-2 whitespace-nowrap">
                            <button type="button" onClick={() => updatePropertyFlag(id, { isVerified: !p['isVerified'] })} className={`underline ${p['isVerified'] ? 'text-[#166534] font-semibold' : 'text-[#5A5A60]'}`}>
                              {p['isVerified'] ? 'Verified' : 'Verify'}
                            </button>
                            <button type="button" onClick={() => updatePropertyFlag(id, { isFeatured: !p['isFeatured'] })} className={`underline ${p['isFeatured'] ? 'text-[#92400E] font-semibold' : 'text-[#5A5A60]'}`}>
                              {p['isFeatured'] ? 'Featured' : 'Feature'}
                            </button>
                          </td>
                          <td className="px-4 py-3 text-right whitespace-nowrap space-x-2">
                            {p['status'] !== 'published' && (
                              <button type="button" onClick={() => updatePropertyFlag(id, { status: 'published', rejectionReason: null })} className="px-2.5 py-1 rounded bg-[#1A1A1D] text-white">
                                Publish
                              </button>
                            )}
                            {p['status'] !== 'rejected' && (
                              <button type="button" onClick={() => updatePropertyFlag(id, { status: 'rejected', rejectionReason: 'Incomplete details' })} className="px-2.5 py-1 rounded border border-[#E5E0D5] text-[#991B1B]">
                                Reject
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          ) : section === 'users' ? (
            <div className="space-y-4">
              <div className="flex justify-end">
                <button type="button" onClick={() => handleExportCsv('users')} className="px-4 py-2 rounded-lg border border-[#E5E0D5] bg-white text-xs font-medium inline-flex items-center gap-2">
                  <Download className="w-3.5 h-3.5" />
                  <span>Export CSV</span>
                </button>
              </div>
              <div className="bg-white border border-[#E5E0D5] rounded-xl overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="border-b border-[#E5E0D5] bg-[#FAF8F4] text-[#5A5A60]">
                    <tr>
                      <th className="px-4 py-3">Name</th>
                      <th className="px-4 py-3">Email</th>
                      <th className="px-4 py-3">Role</th>
                      <th className="px-4 py-3">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E5E0D5]">
                    {usersList.map((u) => {
                      const id = Number(u['id']);
                      return (
                        <tr key={id}>
                          <td className="px-4 py-3 font-medium">{String(u['fullName'])}</td>
                          <td className="px-4 py-3 text-[#5A5A60]">{String(u['email'])}</td>
                          <td className="px-4 py-3">
                            <select
                              value={String(u['role'])}
                              onChange={(e) => updateUserRole(id, e.target.value)}
                              className="h-8 px-2 rounded border border-[#E5E0D5] bg-white text-xs"
                            >
                              {['customer', 'owner', 'builder', 'developer', 'moderator', 'admin', 'super_admin'].map((r) => (
                                <option key={r} value={r}>{humanizeLabel(r)}</option>
                              ))}
                            </select>
                          </td>
                          <td className="px-4 py-3">
                            <button
                              type="button"
                              onClick={() =>
                                updateUserRole(
                                  id,
                                  String(u['role']),
                                  u['accountStatus'] === 'active' ? 'suspended' : 'active',
                                )
                              }
                              className="underline text-xs"
                            >
                              {humanizeLabel(String(u['accountStatus']))}
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          ) : section === 'crm' ? (
            <div className="space-y-4">
              <div className="flex justify-end">
                <button type="button" onClick={() => handleExportCsv('enquiries')} className="px-4 py-2 rounded-lg border border-[#E5E0D5] bg-white text-xs font-medium inline-flex items-center gap-2">
                  <Download className="w-3.5 h-3.5" />
                  <span>Export CSV</span>
                </button>
              </div>
              <div className="bg-white border border-[#E5E0D5] rounded-xl overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="border-b border-[#E5E0D5] bg-[#FAF8F4] text-[#5A5A60]">
                    <tr>
                      <th className="px-4 py-3">Lead</th>
                      <th className="px-4 py-3">Property</th>
                      <th className="px-4 py-3">Message</th>
                      <th className="px-4 py-3">Pipeline Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E5E0D5]">
                    {enquiriesList.length === 0 ? (
                      <tr><td colSpan={4} className="px-4 py-8 text-center text-[#5A5A60]">No property enquiries logged yet.</td></tr>
                    ) : (
                      enquiriesList.map((e) => (
                        <tr key={String(e['id'])}>
                          <td className="px-4 py-3">
                            <p className="font-medium text-[#1A1A1D]">{String(e['name'])}</p>
                            <p className="text-[#5A5A60]">{String(e['phone'])} · {String(e['email'])}</p>
                          </td>
                          <td className="px-4 py-3">{String(e['propertyTitle'] ?? '—')}</td>
                          <td className="px-4 py-3 max-w-xs truncate">{String(e['message'])}</td>
                          <td className="px-4 py-3">
                            <select
                              value={String(e['status'])}
                              onChange={async (ev) => {
                                await authFetch(`/api/admin/enquiries/${e['id']}`, {
                                  method: 'PATCH',
                                  headers: { 'Content-Type': 'application/json' },
                                  body: JSON.stringify({ status: ev.target.value }),
                                });
                                onToast('Lead status updated.', 'success');
                                loadSection('crm');
                              }}
                              className="h-8 px-2 rounded border border-[#E5E0D5] bg-white text-xs"
                            >
                              {['new', 'contacted', 'site_visit', 'negotiation', 'closed', 'lost'].map((st) => (
                                <option key={st} value={st}>{humanizeLabel(st)}</option>
                              ))}
                            </select>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          ) : section === 'billing' ? (
            <div className="space-y-6">
              <div className="flex justify-end">
                <button type="button" onClick={() => handleExportCsv('transactions')} className="px-4 py-2 rounded-lg border border-[#E5E0D5] bg-white text-xs font-medium inline-flex items-center gap-2">
                  <Download className="w-3.5 h-3.5" />
                  <span>Export Transactions CSV</span>
                </button>
              </div>
              <div className="bg-white border border-[#E5E0D5] rounded-xl overflow-x-auto">
                <h2 className="px-4 py-3 text-sm font-semibold border-b border-[#E5E0D5]">Transactions</h2>
                <table className="w-full text-xs text-left">
                  <thead className="bg-[#FAF8F4] text-[#5A5A60] border-b border-[#E5E0D5]">
                    <tr>
                      <th className="px-4 py-2.5">User</th>
                      <th className="px-4 py-2.5">Purpose</th>
                      <th className="px-4 py-2.5">Amount</th>
                      <th className="px-4 py-2.5">Signature Verified</th>
                      <th className="px-4 py-2.5">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E5E0D5]">
                    {transactionsList.length === 0 ? (
                      <tr><td colSpan={5} className="px-4 py-6 text-center text-[#5A5A60]">No transactions yet.</td></tr>
                    ) : (
                      transactionsList.map((tx) => (
                        <tr key={String(tx['id'])}>
                          <td className="px-4 py-2.5">{String(tx['userEmail'])}</td>
                          <td className="px-4 py-2.5">{humanizeLabel(String(tx['purpose']))}</td>
                          <td className="px-4 py-2.5 font-mono tabular-nums">{formatInr(String(tx['amountInr']))}</td>
                          <td className="px-4 py-2.5">{tx['signatureVerified'] ? 'Yes' : 'No'}</td>
                          <td className="px-4 py-2.5">{humanizeLabel(String(tx['status']))}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              <div className="bg-white border border-[#E5E0D5] rounded-xl overflow-x-auto">
                <h2 className="px-4 py-3 text-sm font-semibold border-b border-[#E5E0D5]">Subscriptions</h2>
                <table className="w-full text-xs text-left">
                  <thead className="bg-[#FAF8F4] text-[#5A5A60] border-b border-[#E5E0D5]">
                    <tr>
                      <th className="px-4 py-2.5">User</th>
                      <th className="px-4 py-2.5">Plan</th>
                      <th className="px-4 py-2.5">Contacts Used</th>
                      <th className="px-4 py-2.5">Expires</th>
                      <th className="px-4 py-2.5">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E5E0D5]">
                    {subscriptionsList.length === 0 ? (
                      <tr><td colSpan={5} className="px-4 py-6 text-center text-[#5A5A60]">No active subscriptions yet.</td></tr>
                    ) : (
                      subscriptionsList.map((s) => (
                        <tr key={String(s['id'])}>
                          <td className="px-4 py-2.5">{String(s['userEmail'])}</td>
                          <td className="px-4 py-2.5">{String(s['planName'])} ({humanizeLabel(String(s['planCategory']))})</td>
                          <td className="px-4 py-2.5 tabular-nums">{String(s['contactsUsed'])} / {s['contactsLimit'] !== null && s['contactsLimit'] !== undefined ? String(s['contactsLimit']) : 'Unlimited'}</td>
                          <td className="px-4 py-2.5 tabular-nums">{new Date(String(s['expiresAt'])).toLocaleDateString('en-IN')}</td>
                          <td className="px-4 py-2.5">{humanizeLabel(String(s['status']))}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          ) : section === 'plans' ? (
            <div className="space-y-6">
              {editingPlan && (
                <form onSubmit={handleSavePlanEdit} className="bg-white border border-[#1A1A1D] rounded-xl p-5 grid grid-cols-1 sm:grid-cols-4 gap-4">
                  <div>
                    <label className="block text-xs text-[#5A5A60] mb-1">Plan Name</label>
                    <input value={editingPlan.name} onChange={(e) => setEditingPlan({ ...editingPlan, name: e.target.value })} className="w-full h-9 px-3 rounded border border-[#E5E0D5] text-sm" />
                  </div>
                  <div>
                    <label className="block text-xs text-[#5A5A60] mb-1">Price (₹)</label>
                    <input type="number" min="0" value={editingPlan.priceInr} onChange={(e) => setEditingPlan({ ...editingPlan, priceInr: e.target.value })} className="w-full h-9 px-3 rounded border border-[#E5E0D5] text-sm tabular-nums" />
                  </div>
                  <div>
                    <label className="block text-xs text-[#5A5A60] mb-1">Validity (Days)</label>
                    <input type="number" min="1" value={editingPlan.validityDays} onChange={(e) => setEditingPlan({ ...editingPlan, validityDays: Number(e.target.value) })} className="w-full h-9 px-3 rounded border border-[#E5E0D5] text-sm tabular-nums" />
                  </div>
                  <div>
                    <label className="block text-xs text-[#5A5A60] mb-1">Contact Limit (empty=unlimited)</label>
                    <input type="number" value={editingPlan.contactLimit ?? ''} onChange={(e) => setEditingPlan({ ...editingPlan, contactLimit: e.target.value ? Number(e.target.value) : null })} className="w-full h-9 px-3 rounded border border-[#E5E0D5] text-sm tabular-nums" />
                  </div>
                  <div className="sm:col-span-3">
                    <label className="block text-xs text-[#5A5A60] mb-1">Description</label>
                    <input value={editingPlan.description} onChange={(e) => setEditingPlan({ ...editingPlan, description: e.target.value })} className="w-full h-9 px-3 rounded border border-[#E5E0D5] text-sm" />
                  </div>
                  <div className="flex items-end gap-2">
                    <button type="submit" className="h-9 px-4 rounded bg-[#F7B731] text-[#1A1A1D] text-xs font-semibold">Save</button>
                    <button type="button" onClick={() => setEditingPlan(null)} className="h-9 px-4 rounded border border-[#E5E0D5] text-xs">Cancel</button>
                  </div>
                </form>
              )}

              <div className="bg-white border border-[#E5E0D5] rounded-xl overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-[#FAF8F4] text-[#5A5A60] border-b border-[#E5E0D5]">
                    <tr>
                      <th className="px-4 py-3">Plan</th>
                      <th className="px-4 py-3">Category</th>
                      <th className="px-4 py-3">Price</th>
                      <th className="px-4 py-3">Validity</th>
                      <th className="px-4 py-3">Quota</th>
                      <th className="px-4 py-3 text-right">Edit</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E5E0D5]">
                    {plansList.map((pl) => (
                      <tr key={pl.id}>
                        <td className="px-4 py-3 font-medium">{pl.name}</td>
                        <td className="px-4 py-3">{humanizeLabel(pl.category)}</td>
                        <td className="px-4 py-3 font-mono tabular-nums">{formatInr(pl.priceInr)}</td>
                        <td className="px-4 py-3 tabular-nums">{pl.validityDays}d</td>
                        <td className="px-4 py-3 tabular-nums">
                          {pl.category === 'buyer_tenant'
                            ? `${pl.contactLimit ?? 'Unlimited'} contacts`
                            : pl.category === 'seller'
                              ? `${pl.listingLimit ?? 'Unlimited'} listings`
                              : 'Add-on'}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <button type="button" onClick={() => setEditingPlan(pl)} className="underline text-[#1A1A1D] font-medium">
                            Configure
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ) : section === 'services' ? (
            <div className="space-y-6">
              <form onSubmit={handleAddServiceProvider} className="bg-white border border-[#E5E0D5] rounded-xl p-5 grid grid-cols-1 sm:grid-cols-3 gap-3">
                <h2 className="sm:col-span-3 text-sm font-semibold">Add Service Provider</h2>
                <select value={newSvcCategory} onChange={(e) => setNewSvcCategory(e.target.value)} className="h-9 px-3 rounded border border-[#E5E0D5] text-xs">
                  {SERVICE_CATEGORIES.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}
                </select>
                <input required value={newSvcName} onChange={(e) => setNewSvcName(e.target.value)} placeholder="Business name" className="h-9 px-3 rounded border border-[#E5E0D5] text-xs" />
                <input required value={newSvcContact} onChange={(e) => setNewSvcContact(e.target.value)} placeholder="Contact person" className="h-9 px-3 rounded border border-[#E5E0D5] text-xs" />
                <input required value={newSvcPhone} onChange={(e) => setNewSvcPhone(e.target.value)} placeholder="Phone" className="h-9 px-3 rounded border border-[#E5E0D5] text-xs" />
                <input required value={newSvcCity} onChange={(e) => setNewSvcCity(e.target.value)} placeholder="City" className="h-9 px-3 rounded border border-[#E5E0D5] text-xs" />
                <input required value={newSvcPricing} onChange={(e) => setNewSvcPricing(e.target.value)} placeholder="Pricing note" className="h-9 px-3 rounded border border-[#E5E0D5] text-xs" />
                <input required value={newSvcDesc} onChange={(e) => setNewSvcDesc(e.target.value)} placeholder="Service summary" className="sm:col-span-2 h-9 px-3 rounded border border-[#E5E0D5] text-xs" />
                <button type="submit" className="h-9 rounded bg-[#F7B731] text-[#1A1A1D] text-xs font-semibold">Add Provider</button>
              </form>

              <div className="bg-white border border-[#E5E0D5] rounded-xl overflow-x-auto">
                <h2 className="px-4 py-3 text-sm font-semibold border-b border-[#E5E0D5]">
                  Service Directory ({servicesList.length}) · Enquiries ({serviceEnqList.length})
                </h2>
                <table className="w-full text-xs text-left">
                  <thead className="bg-[#FAF8F4] text-[#5A5A60] border-b border-[#E5E0D5]">
                    <tr>
                      <th className="px-4 py-2.5">Provider</th>
                      <th className="px-4 py-2.5">Category</th>
                      <th className="px-4 py-2.5">City</th>
                      <th className="px-4 py-2.5">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E5E0D5]">
                    {servicesList.map((s) => (
                      <tr key={String(s['id'])}>
                        <td className="px-4 py-2.5 font-medium">{String(s['businessName'])}</td>
                        <td className="px-4 py-2.5">{SERVICE_CATEGORY_LABELS[String(s['category'])] ?? String(s['category'])}</td>
                        <td className="px-4 py-2.5">{String(s['city'])}</td>
                        <td className="px-4 py-2.5">
                          <button
                            type="button"
                            onClick={async () => {
                              await authFetch(`/api/admin/services/${s['id']}`, {
                                method: 'PATCH',
                                headers: { 'Content-Type': 'application/json' },
                                body: JSON.stringify({ isActive: !s['isActive'] }),
                              });
                              loadSection('services');
                            }}
                            className="underline"
                          >
                            {s['isActive'] ? 'Active' : 'Disabled'}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ) : section === 'agreements' ? (
            <div className="space-y-6">
              <div className="flex justify-end">
                <button type="button" onClick={() => handleExportCsv('agreements')} className="px-4 py-2 rounded-lg border border-[#E5E0D5] bg-white text-xs font-medium inline-flex items-center gap-2">
                  <Download className="w-3.5 h-3.5" />
                  <span>Export Agreements CSV</span>
                </button>
              </div>
              <div className="bg-white border border-[#E5E0D5] rounded-xl overflow-x-auto">
                <h2 className="px-4 py-3 text-sm font-semibold border-b border-[#E5E0D5]">Legal Templates</h2>
                <table className="w-full text-xs text-left">
                  <thead className="bg-[#FAF8F4] text-[#5A5A60] border-b border-[#E5E0D5]">
                    <tr>
                      <th className="px-4 py-2.5">Template</th>
                      <th className="px-4 py-2.5">Tier</th>
                      <th className="px-4 py-2.5">Price</th>
                      <th className="px-4 py-2.5">Approval Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E5E0D5]">
                    {templatesList.map((tpl) => (
                      <tr key={String(tpl['id'])}>
                        <td className="px-4 py-2.5 font-medium">{String(tpl['name'])}</td>
                        <td className="px-4 py-2.5">{humanizeLabel(String(tpl['packageTier']))}</td>
                        <td className="px-4 py-2.5 font-mono tabular-nums">{formatInr(String(tpl['priceInr']))}</td>
                        <td className="px-4 py-2.5">
                          <select
                            value={String(tpl['approvalStatus'])}
                            onChange={async (e) => {
                              await authFetch(`/api/admin/templates/${tpl['id']}`, {
                                method: 'PATCH',
                                headers: { 'Content-Type': 'application/json' },
                                body: JSON.stringify({ approvalStatus: e.target.value }),
                              });
                              onToast('Template status updated.', 'success');
                              loadSection('agreements');
                            }}
                            className="h-8 px-2 rounded border border-[#E5E0D5] text-xs"
                          >
                            <option value="draft">Draft</option>
                            <option value="approved">Approved</option>
                            <option value="archived">Archived</option>
                          </select>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="bg-white border border-[#E5E0D5] rounded-xl overflow-x-auto">
                <h2 className="px-4 py-3 text-sm font-semibold border-b border-[#E5E0D5]">Customer Requests</h2>
                <table className="w-full text-xs text-left">
                  <thead className="bg-[#FAF8F4] text-[#5A5A60] border-b border-[#E5E0D5]">
                    <tr>
                      <th className="px-4 py-2.5">Ref</th>
                      <th className="px-4 py-2.5">Parties</th>
                      <th className="px-4 py-2.5">City / Rent</th>
                      <th className="px-4 py-2.5">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E5E0D5]">
                    {agreementsList.length === 0 ? (
                      <tr><td colSpan={4} className="px-4 py-6 text-center text-[#5A5A60]">No agreement requests yet.</td></tr>
                    ) : (
                      agreementsList.map((a) => (
                        <tr key={String(a['id'])}>
                          <td className="px-4 py-2.5 font-mono">{String(a['documentNumber'])}</td>
                          <td className="px-4 py-2.5">{String(a['landlordName'])} / {String(a['tenantName'])}</td>
                          <td className="px-4 py-2.5">{String(a['city'])} · {formatInr(String(a['monthlyRentInr']))}</td>
                          <td className="px-4 py-2.5">
                            <select
                              value={String(a['status'])}
                              onChange={async (e) => {
                                await authFetch(`/api/admin/agreements/${a['id']}`, {
                                  method: 'PATCH',
                                  headers: { 'Content-Type': 'application/json' },
                                  body: JSON.stringify({ status: e.target.value }),
                                });
                                loadSection('agreements');
                              }}
                              className="h-8 px-2 rounded border border-[#E5E0D5] text-xs"
                            >
                              {['pending_payment', 'in_review', 'approved', 'delivered', 'cancelled'].map((st) => (
                                <option key={st} value={st}>{humanizeLabel(st)}</option>
                              ))}
                            </select>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          ) : section === 'marketing' ? (
            <div className="bg-white border border-[#E5E0D5] rounded-xl overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-[#FAF8F4] text-[#5A5A60] border-b border-[#E5E0D5]">
                  <tr>
                    <th className="px-4 py-3">Order</th>
                    <th className="px-4 py-3">Customer</th>
                    <th className="px-4 py-3">Amount</th>
                    <th className="px-4 py-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E0D5]">
                  {marketingList.length === 0 ? (
                    <tr><td colSpan={4} className="px-4 py-8 text-center text-[#5A5A60]">No marketing package orders recorded yet.</td></tr>
                  ) : (
                    marketingList.map((m) => (
                      <tr key={String(m['id'])}>
                        <td className="px-4 py-3 font-medium">{String(m['packageName'])}</td>
                        <td className="px-4 py-3">{String(m['userEmail'])}</td>
                        <td className="px-4 py-3 font-mono tabular-nums">{formatInr(String(m['amountInr']))}</td>
                        <td className="px-4 py-3">{humanizeLabel(String(m['status']))}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          ) : section === 'whatsapp' ? (
            <div className="space-y-6">
              <form onSubmit={handleSendWhatsApp} className="bg-white border border-[#E5E0D5] rounded-xl p-5 space-y-3">
                <h2 className="text-sm font-semibold">WhatsApp Business Cloud API Dispatch</h2>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <input required value={waPhone} onChange={(e) => setWaPhone(e.target.value)} placeholder="+91 9110626731" className="h-9 px-3 rounded border border-[#E5E0D5] text-xs" />
                  <input required value={waBody} onChange={(e) => setWaBody(e.target.value)} placeholder="Message text" className="sm:col-span-2 h-9 px-3 rounded border border-[#E5E0D5] text-xs" />
                </div>
                <button type="submit" className="px-4 py-2 rounded bg-[#1A1A1D] text-white text-xs font-medium">
                  Send via WhatsApp API
                </button>
              </form>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {waTemplates.map((tpl) => (
                  <div key={String(tpl['id'])} className="bg-white border border-[#E5E0D5] rounded-xl p-5 space-y-2">
                    <p className="text-sm font-semibold text-[#1A1A1D]">{String(tpl['name'])}</p>
                    <p className="text-xs text-[#5A5A60]">{String(tpl['purpose'])}</p>
                    <p className="text-xs bg-[#FAF8F4] border border-[#E5E0D5] rounded p-3 text-[#2D2D32]">
                      {String(tpl['body'])}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          ) : section === 'settings' ? (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="bg-white border border-[#E5E0D5] rounded-xl p-6 space-y-4">
                <h2 className="text-base font-semibold">Business Profile</h2>
                {settingsMap['business_profile'] &&
                  Object.entries(settingsMap['business_profile']).map(([k, v]) => (
                    <div key={k}>
                      <label className="block text-xs text-[#5A5A60] mb-1">{humanizeLabel(k)}</label>
                      <input
                        value={String(v ?? '')}
                        onChange={(e) =>
                          setSettingsMap((prev) => ({
                            ...prev,
                            business_profile: { ...prev['business_profile'], [k]: e.target.value },
                          }))
                        }
                        className="w-full h-9 px-3 rounded border border-[#E5E0D5] text-sm"
                      />
                    </div>
                  ))}
                <button
                  type="button"
                  onClick={() => handleSaveSetting('business_profile', settingsMap['business_profile'] ?? {})}
                  className="px-4 py-2 rounded bg-[#F7B731] text-[#1A1A1D] text-xs font-semibold"
                >
                  Save Business Settings
                </button>
              </div>

              <div className="bg-white border border-[#E5E0D5] rounded-xl p-6 space-y-3">
                <h2 className="text-base font-semibold">External Integration Status</h2>
                {integrations &&
                  Object.entries(integrations).map(([key, info]) => (
                    <div key={key} className="p-3 rounded-lg bg-[#FAF8F4] border border-[#E5E0D5] text-xs">
                      <div className="flex justify-between font-semibold text-[#1A1A1D]">
                        <span>{humanizeLabel(key)}</span>
                        <span className={info.configured ? 'text-[#166534]' : 'text-[#92400E]'}>{info.label}</span>
                      </div>
                      <p className="text-[#5A5A60] mt-1">{info.note}</p>
                    </div>
                  ))}
              </div>
            </div>
          ) : (
            <div className="bg-white border border-[#E5E0D5] rounded-xl overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-[#FAF8F4] text-[#5A5A60] border-b border-[#E5E0D5]">
                  <tr>
                    <th className="px-4 py-3">Timestamp</th>
                    <th className="px-4 py-3">Actor</th>
                    <th className="px-4 py-3">Action</th>
                    <th className="px-4 py-3">Summary</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E0D5]">
                  {auditList.length === 0 ? (
                    <tr><td colSpan={4} className="px-4 py-8 text-center text-[#5A5A60]">No audit log entries yet.</td></tr>
                  ) : (
                    auditList.map((l) => (
                      <tr key={String(l['id'])}>
                        <td className="px-4 py-2.5 tabular-nums whitespace-nowrap">{new Date(String(l['createdAt'])).toLocaleString('en-IN')}</td>
                        <td className="px-4 py-2.5">{String(l['actorEmail'] ?? 'System')}</td>
                        <td className="px-4 py-2.5">{humanizeLabel(String(l['action']))}</td>
                        <td className="px-4 py-2.5">{String(l['summary'])}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
