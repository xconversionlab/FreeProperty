export type AppView =
  | 'home'
  | 'search'
  | 'detail'
  | 'services'
  | 'plans'
  | 'ai'
  | 'post'
  | 'profile'
  | 'admin';

export interface UserProfile {
  id: number;
  email: string;
  fullName: string;
  phone: string | null;
  city: string | null;
  companyName: string | null;
  role: string;
  avatarUrl: string | null;
  createdAt?: string;
}

export interface SubscriptionSummary {
  id: number;
  planId: number;
  planName: string;
  planCategory: string;
  status: string;
  contactsUsed: number;
  contactsLimit: number | null;
  listingsUsed: number;
  listingsLimit: number | null;
  allowedBhks: number[] | null;
  startsAt: string;
  expiresAt: string;
}

export interface PropertySummary {
  id: number;
  title: string;
  slug?: string;
  intent: string;
  propertyType: string;
  priceInr: string;
  maintenanceInr?: string | null;
  depositInr?: string | null;
  city: string;
  locality: string;
  state?: string;
  latitude?: string | null;
  longitude?: string | null;
  bhk: number | null;
  bathrooms?: number | null;
  areaSqft: number;
  furnishing: string;
  facing?: string | null;
  parking?: string | null;
  floorNumber?: number | null;
  totalFloors?: number | null;
  constructionStatus?: string;
  waterSupply?: string | null;
  reraStatus?: string | null;
  vastuCompliant?: boolean;
  loanAvailable?: boolean;
  amenities?: string[];
  isFeatured?: boolean;
  isTrending?: boolean;
  isVerified?: boolean;
  isSample?: boolean;
  viewsCount?: number;
  images?: Array<{ url: string; caption?: string | null }>;
  imageUrl?: string | null;
  isShortlisted?: boolean;
  createdAt?: string;
}

export interface PropertyDetail extends PropertySummary {
  address: string;
  description: string;
  reraNumber: string | null;
  videoUrl: string | null;
  status: string;
  media: Array<{ id: number; url: string; mediaType: string; caption: string | null }>;
  reviews: Array<{
    id: number;
    rating: number;
    comment: string;
    authorName: string;
    createdAt: string;
  }>;
  isContactUnlocked: boolean;
  ownerContact: {
    name: string;
    phone: string;
    whatsapp: string;
    email: string | null;
  } | null;
}

export interface PlanItem {
  id: number;
  slug: string;
  name: string;
  category: 'buyer_tenant' | 'seller' | 'marketing';
  priceInr: string;
  validityDays: number;
  contactLimit: number | null;
  listingLimit: number | null;
  allowedBhks: number[] | null;
  description: string;
  benefits: string[];
  isActive: boolean;
  isRecommended: boolean;
  sortOrder: number;
}

export interface ServiceProviderItem {
  id: number;
  category: string;
  businessName: string;
  contactName: string;
  phone: string;
  email: string | null;
  city: string;
  serviceAreas: string[];
  pricingNote: string;
  description: string;
  isActive: boolean;
  isSample: boolean;
}

export interface LegalTemplateItem {
  id: number;
  name: string;
  packageTier: string;
  priceInr: string;
  version: number;
  bodyTemplate?: string;
  clausesSummary: string[];
  approvalStatus?: string;
}

export interface IntegrationStatusMap {
  gemini: { configured: boolean; label: string; note: string };
  razorpay: { configured: boolean; keyIdPublic: string | null; label: string; note: string };
  whatsapp: { configured: boolean; label: string; note: string };
  otp: { configured: boolean; provider: string | null; label: string; note: string };
  firebaseAuth: { configured: boolean; label: string; note: string };
  supabaseExport: { configured: boolean; label: string; note: string };
}
