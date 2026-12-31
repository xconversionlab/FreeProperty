export function formatInr(value: number | string | null | undefined): string {
  const num = Number(value ?? 0);
  if (!Number.isFinite(num)) return '₹0';
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(num);
}

export function formatInrCompact(value: number | string | null | undefined, intent?: string): string {
  const num = Number(value ?? 0);
  if (!Number.isFinite(num)) return '₹0';
  const suffix = intent === 'rent' || intent === 'lease' || intent === 'pg' ? ' /mo' : '';
  if (num >= 10000000) {
    const cr = num / 10000000;
    return `₹${cr % 1 === 0 ? cr.toFixed(0) : cr.toFixed(2)} Cr${suffix}`;
  }
  if (num >= 100000) {
    const lakh = num / 100000;
    return `₹${lakh % 1 === 0 ? lakh.toFixed(0) : lakh.toFixed(2)} L${suffix}`;
  }
  return `${formatInr(num)}${suffix}`;
}

export function safeUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  const trimmed = url.trim();
  if (trimmed.startsWith('/')) return trimmed;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export function csvEscape(value: unknown): string {
  let str = value === null || value === undefined ? '' : String(value);
  // Neutralize spreadsheet formula injection
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (str.includes('"') || str.includes(',') || str.includes('\n') || str.includes('\r')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function rowsToCsv(headers: string[], rows: Array<Record<string, unknown>>): string {
  const lines = [headers.map(csvEscape).join(',')];
  for (const row of rows) {
    lines.push(headers.map((h) => csvEscape(row[h])).join(','));
  }
  return lines.join('\r\n');
}

export function toSlug(input: string): string {
  return input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 72);
}

export function humanizeLabel(value: string | null | undefined): string {
  if (!value) return '—';
  return value
    .replace(/[_-]+/g, ' ')
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}

export const SERVICE_CATEGORIES = [
  { key: 'painting', label: 'Painting' },
  { key: 'electrical', label: 'Electrical' },
  { key: 'plumbing', label: 'Plumbing' },
  { key: 'carpentry', label: 'Carpentry' },
  { key: 'packers_movers', label: 'Packers & Movers' },
  { key: 'interiors', label: 'Interiors' },
  { key: 'construction', label: 'Construction' },
  { key: 'cleaning', label: 'Cleaning' },
  { key: 'ac_servicing', label: 'AC Servicing' },
  { key: 'security', label: 'Security' },
  { key: 'vastu', label: 'Vastu' },
  { key: 'landscaping', label: 'Landscaping' },
] as const;

export const SERVICE_CATEGORY_LABELS: Record<string, string> = Object.fromEntries(
  SERVICE_CATEGORIES.map((c) => [c.key, c.label]),
);

export const INDIAN_CITIES = [
  'Mumbai',
  'Bengaluru',
  'New Delhi',
  'Hyderabad',
  'Pune',
  'Chennai',
  'Gurugram',
  'Noida',
  'Kolkata',
  'Ahmedabad',
  'Kochi',
  'Jaipur',
];

export const COMMON_AMENITIES = [
  'Lift',
  'Power Backup',
  '24x7 Security',
  'CCTV',
  'Clubhouse',
  'Swimming Pool',
  'Gymnasium',
  'EV Charging',
  'Children Play Area',
  'Rainwater Harvesting',
  'Intercom',
  'Gas Pipeline',
  'Garden',
  'Visitor Parking',
  'High-Speed Fibre',
];
