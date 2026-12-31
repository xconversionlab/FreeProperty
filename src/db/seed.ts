import 'dotenv/config';
import { eq, sql } from 'drizzle-orm';
import { db, pool } from './index.ts';
import {
  businessSettings,
  legalTemplates,
  plans,
  properties,
  propertyMedia,
  serviceProviders,
  users,
  whatsappTemplates,
} from './schema.ts';

const IMG_HERO = '/src/assets/images/hero_indian_penthouse_1798688984368.jpg';
const IMG_MUMBAI = '/src/assets/images/prop_mumbai_apartment_1798688984891.jpg';
const IMG_BENGALURU = '/src/assets/images/prop_bengaluru_villa_1798688984947.jpg';
const IMG_DELHI = '/src/assets/images/prop_delhi_builder_floor_1798688985356.jpg';
const IMG_HYDERABAD = '/src/assets/images/prop_hyderabad_commercial_1798688985950.jpg';
const IMG_PUNE = '/src/assets/images/prop_pune_kitchen_loft_1798688986809.jpg';

const SEED_PLANS = [
  // Buyer / Tenant plans
  {
    slug: 'buyer-basic',
    name: 'Basic',
    category: 'buyer_tenant',
    priceInr: '1499.00',
    validityDays: 30,
    contactLimit: 15,
    listingLimit: null,
    allowedBhks: [1],
    description: 'Ideal for solo professionals and couples searching for 1 BHK homes.',
    benefits: ['15 direct owner contacts', 'Valid for 30 days', '1 BHK property access', 'WhatsApp & call unlock'],
    isRecommended: false,
    sortOrder: 1,
  },
  {
    slug: 'buyer-silver',
    name: 'Silver',
    category: 'buyer_tenant',
    priceInr: '2499.00',
    validityDays: 45,
    contactLimit: 15,
    listingLimit: null,
    allowedBhks: [2],
    description: 'Focused access for families shortlisting 2 BHK residences.',
    benefits: ['15 direct owner contacts', 'Valid for 45 days', '2 BHK property access', 'Priority shortlist alerts'],
    isRecommended: false,
    sortOrder: 2,
  },
  {
    slug: 'buyer-gold',
    name: 'Gold',
    category: 'buyer_tenant',
    priceInr: '3499.00',
    validityDays: 45,
    contactLimit: 15,
    listingLimit: null,
    allowedBhks: [3],
    description: 'Direct owner connectivity tailored for spacious 3 BHK homes.',
    benefits: ['15 direct owner contacts', 'Valid for 45 days', '3 BHK property access', 'Direct WhatsApp deep-links'],
    isRecommended: true,
    sortOrder: 3,
  },
  {
    slug: 'buyer-platinum',
    name: 'Platinum',
    category: 'buyer_tenant',
    priceInr: '5999.00',
    validityDays: 60,
    contactLimit: 45,
    listingLimit: null,
    allowedBhks: [2, 3],
    description: 'Flexible multi-configuration plan covering both 2 BHK and 3 BHK listings.',
    benefits: ['45 direct owner contacts', 'Valid for 60 days', '2 & 3 BHK property access', 'Dedicated enquiry support'],
    isRecommended: false,
    sortOrder: 4,
  },
  {
    slug: 'buyer-elite',
    name: 'Elite',
    category: 'buyer_tenant',
    priceInr: '9999.00',
    validityDays: 180,
    contactLimit: 75,
    listingLimit: null,
    allowedBhks: null,
    description: 'Six-month nationwide access across residential and commercial inventory.',
    benefits: ['Up to 75 owner contacts', 'Valid for 180 days', 'All BHK & commercial types', 'Extended shortlist workspace'],
    isRecommended: false,
    sortOrder: 5,
  },
  {
    slug: 'buyer-premium',
    name: 'Premium',
    category: 'buyer_tenant',
    priceInr: '14999.00',
    validityDays: 365,
    contactLimit: 150,
    listingLimit: null,
    allowedBhks: null,
    description: 'Annual investor and relocation plan with high-volume contact access.',
    benefits: ['150 direct owner contacts', 'Valid for 365 days', 'All property categories', 'Priority CRM callback'],
    isRecommended: false,
    sortOrder: 6,
  },
  {
    slug: 'buyer-ultra',
    name: 'Ultra',
    category: 'buyer_tenant',
    priceInr: '24999.00',
    validityDays: 730,
    contactLimit: null,
    listingLimit: null,
    allowedBhks: null,
    description: 'Two-year unlimited direct owner access for active investors and corporate teams.',
    benefits: ['Unlimited owner contacts', 'Valid for 730 days', 'All India & commercial access', 'Dedicated account desk'],
    isRecommended: false,
    sortOrder: 7,
  },
  // Seller plans
  {
    slug: 'seller-free',
    name: 'Free Listing',
    category: 'seller',
    priceInr: '0.00',
    validityDays: 30,
    contactLimit: null,
    listingLimit: 1,
    allowedBhks: null,
    description: 'List a single property directly at zero cost with standard admin review.',
    benefits: ['1 active property listing', '30 days listing visibility', 'Standard review queue', 'Direct buyer enquiries'],
    isRecommended: false,
    sortOrder: 10,
  },
  {
    slug: 'seller-starter',
    name: 'Starter',
    category: 'seller',
    priceInr: '999.00',
    validityDays: 45,
    contactLimit: null,
    listingLimit: 2,
    allowedBhks: null,
    description: 'Enhanced visibility for individual owners marketing up to two properties.',
    benefits: ['Up to 2 active listings', '45 days visibility', 'Priority approval queue', 'Enquiry notifications'],
    isRecommended: false,
    sortOrder: 11,
  },
  {
    slug: 'seller-standard',
    name: 'Standard',
    category: 'seller',
    priceInr: '2499.00',
    validityDays: 60,
    contactLimit: null,
    listingLimit: 5,
    allowedBhks: null,
    description: 'Balanced seller tier with featured placement consideration and analytics.',
    benefits: ['Up to 5 active listings', '60 days visibility', 'Featured rotation eligibility', 'Lead management console'],
    isRecommended: true,
    sortOrder: 12,
  },
  {
    slug: 'seller-professional',
    name: 'Professional',
    category: 'seller',
    priceInr: '4999.00',
    validityDays: 90,
    contactLimit: null,
    listingLimit: 15,
    allowedBhks: null,
    description: 'Built for independent landlords and portfolio owners managing multiple units.',
    benefits: ['Up to 15 active listings', '90 days visibility', 'Priority review & placement', 'Detailed enquiry export'],
    isRecommended: false,
    sortOrder: 13,
  },
  {
    slug: 'seller-builder-pack',
    name: 'Builder Pack',
    category: 'seller',
    priceInr: '9999.00',
    validityDays: 180,
    contactLimit: null,
    listingLimit: 50,
    allowedBhks: null,
    description: 'Comprehensive inventory publishing suite for boutique builders and developers.',
    benefits: ['Up to 50 project listings', '180 days active period', 'Project gallery & video links', 'Dedicated onboarding check'],
    isRecommended: false,
    sortOrder: 14,
  },
  {
    slug: 'seller-enterprise',
    name: 'Enterprise',
    category: 'seller',
    priceInr: '24999.00',
    validityDays: 365,
    contactLimit: null,
    listingLimit: null,
    allowedBhks: null,
    description: 'Unlimited annual project listings for nationwide developers and asset managers.',
    benefits: ['Unlimited active listings', '365 days active period', 'Priority merchandising support', 'Custom CRM lead handoff'],
    isRecommended: false,
    sortOrder: 15,
  },
  // Marketing add-ons
  {
    slug: 'mkt-property-video',
    name: 'Property Video',
    category: 'marketing',
    priceInr: '1999.00',
    validityDays: 30,
    contactLimit: null,
    listingLimit: null,
    allowedBhks: null,
    description: 'Edited walkthrough showcase packaged for your property listing page and reels.',
    benefits: ['Walkthrough video edit', 'Listing page embed setup', 'Mobile vertical cut'],
    isRecommended: false,
    sortOrder: 20,
  },
  {
    slug: 'mkt-instagram-ads',
    name: 'Instagram Ads',
    category: 'marketing',
    priceInr: '2999.00',
    validityDays: 15,
    contactLimit: null,
    listingLimit: null,
    allowedBhks: null,
    description: 'Targeted locality Instagram campaign creative setup and management.',
    benefits: ['City & radius targeting', 'Carousel & Reel creative setup', 'Campaign summary report'],
    isRecommended: false,
    sortOrder: 21,
  },
  {
    slug: 'mkt-facebook-ads',
    name: 'Facebook Ads',
    category: 'marketing',
    priceInr: '2499.00',
    validityDays: 15,
    contactLimit: null,
    listingLimit: null,
    allowedBhks: null,
    description: 'Lead-focused Facebook feed and Marketplace promotion campaign.',
    benefits: ['Audience segmentation', 'Lead form routing setup', 'Mid-campaign review'],
    isRecommended: false,
    sortOrder: 22,
  },
  {
    slug: 'mkt-youtube-ads',
    name: 'YouTube Ads',
    category: 'marketing',
    priceInr: '3999.00',
    validityDays: 21,
    contactLimit: null,
    listingLimit: null,
    allowedBhks: null,
    description: 'In-stream video discovery promotion targeting high-intent homebuyers.',
    benefits: ['Geo-targeted video promotion', 'Thumbnail & copy guidance', 'Performance recap'],
    isRecommended: false,
    sortOrder: 23,
  },
  {
    slug: 'mkt-social-bundle',
    name: 'Social Bundle',
    category: 'marketing',
    priceInr: '7999.00',
    validityDays: 30,
    contactLimit: null,
    listingLimit: null,
    allowedBhks: null,
    description: 'Coordinated promotion spanning Instagram, Facebook, and YouTube channels.',
    benefits: ['Instagram + Facebook + YouTube', 'Unified creative pack', 'Weekly lead pacing summary'],
    isRecommended: true,
    sortOrder: 24,
  },
  {
    slug: 'mkt-full-marketing',
    name: 'Full Marketing',
    category: 'marketing',
    priceInr: '14999.00',
    validityDays: 45,
    contactLimit: null,
    listingLimit: null,
    allowedBhks: null,
    description: 'End-to-end launch kit with property video, multi-platform ads, and featured placement.',
    benefits: ['Property walkthrough video', 'All social ad channels', '45-day featured marketplace slot', 'Dedicated campaign coordinator'],
    isRecommended: false,
    sortOrder: 25,
  },
];

const SEED_TEMPLATES = [
  {
    name: 'Residential Leave & License — Basic',
    packageTier: 'basic',
    priceInr: '199.00',
    version: 1,
    clausesSummary: ['11-month residential term', 'Rent & security deposit clauses', 'Standard 1-month notice period'],
    approvalStatus: 'approved',
    bodyTemplate:
      'This Residential Rental Agreement is executed on {{START_DATE}} between {{LANDLORD_NAME}}, residing at {{LANDLORD_ADDRESS}} (hereinafter referred to as the LANDLORD), and {{TENANT_NAME}}, residing at {{TENANT_ADDRESS}} (hereinafter referred to as the TENANT).\n\n' +
      '1. Premises: The Landlord agrees to let out the residential premises situated at {{PROPERTY_ADDRESS}}, {{CITY}}, for strictly residential use.\n' +
      '2. Term: The tenancy shall commence on {{START_DATE}} for a period of {{LEASE_MONTHS}} months.\n' +
      '3. Monthly Rent: The Tenant agrees to pay a monthly rent of {{MONTHLY_RENT}} on or before the 5th day of every English calendar month.\n' +
      '4. Security Deposit: The Tenant has deposited an interest-free refundable security deposit of {{SECURITY_DEPOSIT}}, payable back upon vacant possession after settling pending utilities and verified damages beyond normal wear and tear.\n' +
      '5. Utilities & Maintenance: Electricity, water, gas, and society charges consumed during the term shall be borne by the Tenant unless mutually agreed otherwise.\n' +
      '6. Termination: Either party may terminate this Agreement by providing one (1) calendar month written notice.\n' +
      '7. Subletting: The Tenant shall not sublet, assign, or part with possession of the premises without prior written consent of the Landlord.',
  },
  {
    name: 'Residential Rental Agreement — Standard',
    packageTier: 'standard',
    priceInr: '499.00',
    version: 1,
    clausesSummary: ['All Basic clauses', 'Fixture & fittings inventory schedule', 'Lock-in, escalation & painting terms', 'Digital PDF draft ready for e-stamp'],
    approvalStatus: 'approved',
    bodyTemplate:
      'This Standard Residential Rental Agreement is made on {{START_DATE}} between {{LANDLORD_NAME}} of {{LANDLORD_ADDRESS}} (LANDLORD) and {{TENANT_NAME}} of {{TENANT_ADDRESS}} (TENANT) in respect of the premises at {{PROPERTY_ADDRESS}}, {{CITY}}.\n\n' +
      '1. Tenure & Lock-In: The tenancy runs for {{LEASE_MONTHS}} months starting {{START_DATE}}. Both parties agree to a standard lock-in period of 3 months from commencement.\n' +
      '2. Rent & Escalation: Monthly rent is fixed at {{MONTHLY_RENT}}, payable in advance by bank transfer on or before the 5th of each month. Upon mutually agreed renewal, rent may escalate by up to 5%–10% or as mutually confirmed in writing.\n' +
      '3. Security Deposit: Refundable interest-free deposit of {{SECURITY_DEPOSIT}}, refunded within 15 days of peaceful handover subject to final inspection and utility settlement.\n' +
      '4. Maintenance & Repairs: Day-to-day minor repairs shall be handled by the Tenant; major structural and seepage repairs remain the Landlord responsibility.\n' +
      '5. Handover & Condition: Premises shall be maintained in habitable order and returned in comparable condition (fair wear and tear excepted).\n' +
      '6. Inspection Access: The Landlord may inspect the premises with at least 24 hours advance notice at a mutually convenient time.\n' +
      '7. Governing Law: This Agreement is governed by applicable laws of India and courts situated in {{CITY}}.',
  },
  {
    name: 'Comprehensive Lease Agreement — Premium',
    packageTier: 'premium',
    priceInr: '999.00',
    version: 1,
    clausesSummary: ['All Standard clauses', 'Detailed compliance & indemnity schedule', 'Arbitration & force majeure wording', 'Priority administrator review'],
    approvalStatus: 'approved',
    bodyTemplate:
      'This Comprehensive Residential Lease Agreement is entered into on {{START_DATE}} between {{LANDLORD_NAME}}, residing at {{LANDLORD_ADDRESS}} (LESSOR), and {{TENANT_NAME}}, residing at {{TENANT_ADDRESS}} (LESSEE), covering the property located at {{PROPERTY_ADDRESS}}, {{CITY}}.\n\n' +
      '1. Grant & Permitted Use: Lessor grants Lessee exclusive residential occupancy of {{PROPERTY_ADDRESS}}, {{CITY}} for {{LEASE_MONTHS}} months commencing {{START_DATE}}. Commercial operations or unlawful activities are strictly prohibited.\n' +
      '2. Financial Obligations: Monthly rent is {{MONTHLY_RENT}} payable on or before the 5th of every month. Lessee pays a refundable interest-free security deposit of {{SECURITY_DEPOSIT}}, held solely as performance security.\n' +
      '3. Compliance & Society Rules: Both parties shall observe residential welfare association bylaws, police verification requirements, and local municipal regulations.\n' +
      '4. Indemnity & Safety: Lessee agrees to keep Lessor harmless from claims arising out of negligent use or breach of statutory obligations inside the premises.\n' +
      '5. Early Termination & Default: Two consecutive months of unpaid rent or material breach entitles Lessor to serve 15 days cure notice prior to termination. Standard convenience notice is 30 days in writing.\n' +
      '6. Force Majeure & Dispute Resolution: Any dispute unresolved amicably within 30 days shall be referred to sole arbitration seated in {{CITY}} under the Arbitration and Conciliation Act, 1996.\n' +
      '7. Registration & Stamp Duty: Applicable e-stamp duty and sub-registrar fees shall be shared or borne as mutually agreed prior to execution.',
  },
];

const SEED_SERVICES = [
  {
    category: 'painting',
    businessName: 'Atelier Coats Interiors & Paint (Sample)',
    contactName: 'Rohan Kulkarni',
    phone: '+91 9000000101',
    email: 'sample-painting@freeproperty.in',
    city: 'Bengaluru',
    serviceAreas: ['Indiranagar', 'Koramangala', 'Whitefield'],
    pricingNote: 'From ₹18 / sq.ft (interior emulsion)',
    description: 'Sample directory entry for interior, exterior, texture finish, and move-out repainting.',
  },
  {
    category: 'electrical',
    businessName: 'VoltCraft Home Electricals (Sample)',
    contactName: 'Sandeep Nair',
    phone: '+91 9000000102',
    email: 'sample-electrical@freeproperty.in',
    city: 'Mumbai',
    serviceAreas: ['Andheri', 'Bandra', 'Worli'],
    pricingNote: 'Inspection visit from ₹299',
    description: 'Sample directory entry for full rewiring, DB panels, inverter backup, and lighting fixtures.',
  },
  {
    category: 'plumbing',
    businessName: 'FlowFix Sanitary Solutions (Sample)',
    contactName: 'Mahesh Verma',
    phone: '+91 9000000103',
    email: 'sample-plumbing@freeproperty.in',
    city: 'New Delhi',
    serviceAreas: ['South Delhi', 'Vasant Kunj', 'Saket'],
    pricingNote: 'Standard repair from ₹349',
    description: 'Sample directory entry for leak detection, bathroom fittings, water tanks, and pressure pumps.',
  },
  {
    category: 'carpentry',
    businessName: 'Teakline Joinery & Repairs (Sample)',
    contactName: 'Arif Sheikh',
    phone: '+91 9000000104',
    email: 'sample-carpentry@freeproperty.in',
    city: 'Pune',
    serviceAreas: ['Baner', 'Koregaon Park', 'Kothrud'],
    pricingNote: 'Custom estimates on visit',
    description: 'Sample directory entry for modular wardrobes, doors, veneer polishing, and custom shelving.',
  },
  {
    category: 'packers_movers',
    businessName: 'ShiftEase Relocations India (Sample)',
    contactName: 'Kiran Reddy',
    phone: '+91 9000000105',
    email: 'sample-movers@freeproperty.in',
    city: 'Hyderabad',
    serviceAreas: ['HITEC City', 'Gachibowli', 'Jubilee Hills'],
    pricingNote: 'Local 2 BHK moves from ₹7,500',
    description: 'Sample directory entry for intercity and local household shifting with protective packing.',
  },
  {
    category: 'interiors',
    businessName: 'Studio Travertine Design (Sample)',
    contactName: 'Meera Iyer',
    phone: '+91 9000000106',
    email: 'sample-interiors@freeproperty.in',
    city: 'Mumbai',
    serviceAreas: ['Lower Parel', 'Powai', 'Thane'],
    pricingNote: 'Turnkey packages on consultation',
    description: 'Sample directory entry for turnkey residential interiors, false ceilings, and modular kitchens.',
  },
  {
    category: 'construction',
    businessName: 'Deccan BuildCore Contractors (Sample)',
    contactName: 'Prakash Rao',
    phone: '+91 9000000107',
    email: 'sample-construction@freeproperty.in',
    city: 'Bengaluru',
    serviceAreas: ['Sarjapur', 'HSR Layout', 'Yelahanka'],
    pricingNote: 'From ₹1,850 / sq.ft turnkey',
    description: 'Sample directory entry for independent house construction, structural audits, and extensions.',
  },
  {
    category: 'cleaning',
    businessName: 'PureSpace Deep Cleaning (Sample)',
    contactName: 'Anjali Menon',
    phone: '+91 9000000108',
    email: 'sample-cleaning@freeproperty.in',
    city: 'Chennai',
    serviceAreas: ['Adyar', 'Anna Nagar', 'OMR'],
    pricingNote: '2 BHK deep clean from ₹2,999',
    description: 'Sample directory entry for move-in sanitization, sofa shampooing, and kitchen degreasing.',
  },
  {
    category: 'ac_servicing',
    businessName: 'AeroCool HVAC Care (Sample)',
    contactName: 'Vikram Singh',
    phone: '+91 9000000109',
    email: 'sample-ac@freeproperty.in',
    city: 'Gurugram',
    serviceAreas: ['DLF Phase 4', 'Golf Course Road', 'Sohna Road'],
    pricingNote: 'Split AC service from ₹499',
    description: 'Sample directory entry for jet servicing, gas refill, installation, and VRF maintenance.',
  },
  {
    category: 'security',
    businessName: 'Sentinel Home CCTV & Locks (Sample)',
    contactName: 'Deepak Joshi',
    phone: '+91 9000000110',
    email: 'sample-security@freeproperty.in',
    city: 'Noida',
    serviceAreas: ['Sector 62', 'Sector 137', 'Greater Noida'],
    pricingNote: '4-camera kit from ₹11,500',
    description: 'Sample directory entry for IP CCTV systems, smart biometric locks, and video doorbells.',
  },
  {
    category: 'vastu',
    businessName: 'Disha Vastu Advisory (Sample)',
    contactName: 'Dr. Kavita Sharma',
    phone: '+91 9000000111',
    email: 'sample-vastu@freeproperty.in',
    city: 'New Delhi',
    serviceAreas: ['NCR & Online Pan-India'],
    pricingNote: 'Floor plan review from ₹3,500',
    description: 'Sample directory entry for residential and commercial directional Vastu consultations.',
  },
  {
    category: 'landscaping',
    businessName: 'Veranda Greens Landscape (Sample)',
    contactName: 'Nikhil Deshmukh',
    phone: '+91 9000000112',
    email: 'sample-landscaping@freeproperty.in',
    city: 'Pune',
    serviceAreas: ['Kalyani Nagar', 'Aundh', 'Pashan'],
    pricingNote: 'Balcony gardens from ₹15,000',
    description: 'Sample directory entry for terrace gardens, vertical green walls, and drip irrigation.',
  },
];

const SEED_WHATSAPP_TEMPLATES = [
  {
    slug: 'enquiry_ack',
    name: 'Enquiry Acknowledgement',
    purpose: 'Confirm receipt of a buyer or tenant property enquiry',
    body: 'Hello {{name}}, thank you for enquiring about {{property_title}} on FreeProperty.in. Our zero-brokerage desk will share next steps shortly. Reply HELP for assistance.',
    variables: ['name', 'property_title'],
  },
  {
    slug: 'contact_unlocked',
    name: 'Owner Contact Unlocked',
    purpose: 'Deliver unlocked owner contact summary to subscribed user',
    body: 'Hi {{name}}, owner contact for {{property_title}} ({{city}}) is now unlocked in your FreeProperty.in profile: {{owner_name}} · {{owner_phone}}.',
    variables: ['name', 'property_title', 'city', 'owner_name', 'owner_phone'],
  },
  {
    slug: 'listing_approved',
    name: 'Property Listing Published',
    purpose: 'Notify owner when admin approves and publishes listing',
    body: 'Congratulations {{owner_name}}, your listing "{{property_title}}" has been approved and is now live on FreeProperty.in.',
    variables: ['owner_name', 'property_title'],
  },
  {
    slug: 'agreement_ready',
    name: 'Rental Agreement PDF Ready',
    purpose: 'Alert user when their rental agreement draft is ready to download',
    body: 'Hello {{name}}, your FreeProperty.in rental agreement ({{document_number}}) is ready to download in your Profile under Documents.',
    variables: ['name', 'document_number'],
  },
];

export async function runSeed() {
  console.log('Seeding FreeProperty.in PostgreSQL database...');

  // 1. Sample Owner User (idempotent)
  const [sampleOwner] = await db
    .insert(users)
    .values({
      uid: 'sample-owner-freeproperty-seed',
      email: 'sample-owner@freeproperty.in',
      phone: '+91 9110626731',
      fullName: 'FreeProperty Sample Owner',
      role: 'owner',
      city: 'Mumbai',
      isSample: true,
    })
    .onConflictDoUpdate({
      target: users.uid,
      set: { updatedAt: new Date() },
    })
    .returning();

  // 2. Plans (exact prompt catalog, idempotent upsert)
  for (const plan of SEED_PLANS) {
    await db
      .insert(plans)
      .values(plan)
      .onConflictDoNothing({ target: plans.slug });
  }

  // 3. Rental Agreement Legal Templates
  const existingTemplates = await db.select({ count: sql<number>`count(*)::int` }).from(legalTemplates);
  if ((existingTemplates[0]?.count ?? 0) === 0) {
    await db.insert(legalTemplates).values(SEED_TEMPLATES);
  }

  // 4. Home Service Providers (12 mandatory categories)
  const existingServices = await db.select({ count: sql<number>`count(*)::int` }).from(serviceProviders);
  if ((existingServices[0]?.count ?? 0) === 0) {
    await db.insert(serviceProviders).values(
      SEED_SERVICES.map((s) => ({
        ...s,
        isActive: true,
        isSample: true,
      })),
    );
  }

  // 5. WhatsApp Templates
  for (const tpl of SEED_WHATSAPP_TEMPLATES) {
    await db
      .insert(whatsappTemplates)
      .values(tpl)
      .onConflictDoNothing({ target: whatsappTemplates.slug });
  }

  // 6. Business Settings
  const defaultSettings: Array<{ key: string; value: Record<string, unknown> }> = [
    {
      key: 'business_profile',
      value: {
        brandName: 'FreeProperty.in',
        tagline: 'Zero Brokerage. Zero Hassle.',
        website: 'www.freeproperty.in',
        whatsapp: '+91 9110626731',
        email: 'support@freeproperty.in',
        supportHours: 'Mon–Sat, 9:00 AM – 7:00 PM IST',
      },
    },
    {
      key: 'listing_policy',
      value: {
        requireAdminApproval: true,
        maxImagesPerListing: 8,
        maxImageSizeMb: 8,
      },
    },
    {
      key: 'notification_settings',
      value: {
        emailOnNewEnquiry: true,
        emailOnListingApproval: true,
        whatsappAutoAck: false,
      },
    },
  ];

  for (const s of defaultSettings) {
    await db
      .insert(businessSettings)
      .values(s)
      .onConflictDoNothing({ target: businessSettings.key });
  }

  // 7. Clearly labeled sample property listings (no fabricated verified badges!)
  const sampleListings = [
    {
      slug: 'sample-sea-view-3bhk-worli-mumbai',
      title: 'Sea-View 3 BHK Residence in Worli',
      intent: 'buy',
      propertyType: 'apartment',
      priceInr: '68500000.00',
      maintenanceInr: '14500.00',
      depositInr: null,
      city: 'Mumbai',
      locality: 'Worli Sea Face',
      state: 'Maharashtra',
      address: 'Tower B, Sample Coastal Residency, Worli Sea Face, Mumbai 400018',
      latitude: '19.017600',
      longitude: '72.815200',
      bhk: 3,
      bathrooms: 3,
      areaSqft: 1940,
      furnishing: 'semi_furnished',
      facing: 'West',
      parking: '2 Covered',
      floorNumber: 24,
      totalFloors: 38,
      constructionStatus: 'ready_to_move',
      waterSupply: '24x7 Municipal',
      reraStatus: 'registered',
      reraNumber: 'SAMPLE-MAHARERA-001',
      vastuCompliant: true,
      loanAvailable: true,
      amenities: ['Lift', 'Power Backup', '24x7 Security', 'Clubhouse', 'Swimming Pool', 'Gymnasium', 'EV Charging'],
      description:
        'Sample listing for marketplace testing. Corner 3 BHK residence overlooking the Bandra-Worli corridor with Italian marble flooring, deep balcony deck, cross-ventilation, and dual covered parking slots.',
      videoUrl: null,
      ownerContactName: 'Sample Owner — Worli',
      ownerPhone: '+91 9110626731',
      ownerWhatsapp: '919110626731',
      ownerEmail: 'sample-worli@freeproperty.in',
      status: 'published',
      isFeatured: true,
      isTrending: true,
      isVerified: false,
      isSample: true,
      images: [IMG_MUMBAI, IMG_HERO],
    },
    {
      slug: 'sample-courtyard-4bhk-villa-whitefield-bengaluru',
      title: 'Modern Courtyard 4 BHK Villa in Whitefield',
      intent: 'buy',
      propertyType: 'villa',
      priceInr: '42000000.00',
      maintenanceInr: '8500.00',
      depositInr: null,
      city: 'Bengaluru',
      locality: 'Whitefield',
      state: 'Karnataka',
      address: 'Plot 14, Sample Timber Greens, Whitefield, Bengaluru 560066',
      latitude: '12.969800',
      longitude: '77.750000',
      bhk: 4,
      bathrooms: 4,
      areaSqft: 3280,
      furnishing: 'fully_furnished',
      facing: 'East',
      parking: '2 Covered',
      floorNumber: 0,
      totalFloors: 2,
      constructionStatus: 'ready_to_move',
      waterSupply: 'Borewell + Municipal',
      reraStatus: 'registered',
      reraNumber: 'SAMPLE-KRERA-002',
      vastuCompliant: true,
      loanAvailable: true,
      amenities: ['Garden', '24x7 Security', 'CCTV', 'Power Backup', 'Clubhouse', 'Rainwater Harvesting', 'EV Charging'],
      description:
        'Sample listing for marketplace testing. Independent sandstone and teak-louver courtyard villa with landscaped garden, double-height living room, and solar water heating inside a gated enclave.',
      videoUrl: null,
      ownerContactName: 'Sample Owner — Whitefield',
      ownerPhone: '+91 9110626731',
      ownerWhatsapp: '919110626731',
      ownerEmail: 'sample-whitefield@freeproperty.in',
      status: 'published',
      isFeatured: true,
      isTrending: false,
      isVerified: false,
      isSample: true,
      images: [IMG_BENGALURU, IMG_PUNE],
    },
    {
      slug: 'sample-builder-floor-3bhk-rent-south-delhi',
      title: 'Sunlit 3 BHK Builder Floor in Panchsheel Park',
      intent: 'rent',
      propertyType: 'builder_floor',
      priceInr: '135000.00',
      maintenanceInr: '4500.00',
      depositInr: '270000.00',
      city: 'New Delhi',
      locality: 'Panchsheel Park',
      state: 'Delhi',
      address: 'First Floor, Sample Enclave Lane, Panchsheel Park, New Delhi 110017',
      latitude: '28.541600',
      longitude: '77.213300',
      bhk: 3,
      bathrooms: 3,
      areaSqft: 2250,
      furnishing: 'semi_furnished',
      facing: 'North-East',
      parking: '2 Stilt',
      floorNumber: 1,
      totalFloors: 4,
      constructionStatus: 'ready_to_move',
      waterSupply: '24x7 Municipal',
      reraStatus: 'not_applicable',
      reraNumber: null,
      vastuCompliant: true,
      loanAvailable: false,
      amenities: ['Lift', 'Power Backup', 'Gas Pipeline', 'Intercom', 'Visitor Parking'],
      description:
        'Sample listing for marketplace testing. Quiet tree-lined first-floor residence featuring herringbone oak floors, arched balcony doors, servant room, and private lift lobby.',
      videoUrl: null,
      ownerContactName: 'Sample Owner — South Delhi',
      ownerPhone: '+91 9110626731',
      ownerWhatsapp: '919110626731',
      ownerEmail: 'sample-delhi@freeproperty.in',
      status: 'published',
      isFeatured: true,
      isTrending: true,
      isVerified: false,
      isSample: true,
      images: [IMG_DELHI, IMG_PUNE],
    },
    {
      slug: 'sample-grade-a-office-hitec-city-hyderabad',
      title: 'Glass-Facade Commercial Office in HITEC City',
      intent: 'commercial',
      propertyType: 'office',
      priceInr: '240000.00',
      maintenanceInr: '18000.00',
      depositInr: '1440000.00',
      city: 'Hyderabad',
      locality: 'HITEC City',
      state: 'Telangana',
      address: 'Level 9, Sample Meridian Plaza, Madhapur, Hyderabad 500081',
      latitude: '17.448300',
      longitude: '78.391500',
      bhk: null,
      bathrooms: 2,
      areaSqft: 3600,
      furnishing: 'fully_furnished',
      facing: 'East',
      parking: '4 Basement',
      floorNumber: 9,
      totalFloors: 16,
      constructionStatus: 'ready_to_move',
      waterSupply: '24x7 Municipal',
      reraStatus: 'registered',
      reraNumber: 'SAMPLE-TSRERA-004',
      vastuCompliant: false,
      loanAvailable: false,
      amenities: ['Lift', 'Power Backup', '24x7 Security', 'CCTV', 'High-Speed Fibre', 'Visitor Parking'],
      description:
        'Sample listing for marketplace testing. Ready-to-occupy corporate suite with executive cabin, glass conference room, acoustic oak panelling, and 100% DG backup near metro access.',
      videoUrl: null,
      ownerContactName: 'Sample Owner — Hyderabad',
      ownerPhone: '+91 9110626731',
      ownerWhatsapp: '919110626731',
      ownerEmail: 'sample-hyderabad@freeproperty.in',
      status: 'published',
      isFeatured: false,
      isTrending: true,
      isVerified: false,
      isSample: true,
      images: [IMG_HYDERABAD],
    },
    {
      slug: 'sample-2bhk-apartment-rent-koregaon-park-pune',
      title: 'Minimalist 2 BHK Apartment in Koregaon Park',
      intent: 'rent',
      propertyType: 'apartment',
      priceInr: '52000.00',
      maintenanceInr: '3200.00',
      depositInr: '150000.00',
      city: 'Pune',
      locality: 'Koregaon Park',
      state: 'Maharashtra',
      address: 'Apt 602, Sample Banyan Court, Lane 7, Koregaon Park, Pune 411001',
      latitude: '18.536200',
      longitude: '73.893900',
      bhk: 2,
      bathrooms: 2,
      areaSqft: 1180,
      furnishing: 'fully_furnished',
      facing: 'North',
      parking: '1 Covered',
      floorNumber: 6,
      totalFloors: 11,
      constructionStatus: 'ready_to_move',
      waterSupply: 'Municipal + Tank',
      reraStatus: 'not_applicable',
      reraNumber: null,
      vastuCompliant: true,
      loanAvailable: false,
      amenities: ['Lift', 'Power Backup', 'Gymnasium', 'Garden', 'Gas Pipeline', 'High-Speed Fibre'],
      description:
        'Sample listing for marketplace testing. Bright open-plan 2 BHK featuring quartz island kitchen, teak dining setup, inverter readiness, and leafy neighborhood views.',
      videoUrl: null,
      ownerContactName: 'Sample Owner — Pune',
      ownerPhone: '+91 9110626731',
      ownerWhatsapp: '919110626731',
      ownerEmail: 'sample-pune@freeproperty.in',
      status: 'published',
      isFeatured: false,
      isTrending: false,
      isVerified: false,
      isSample: true,
      images: [IMG_PUNE, IMG_DELHI],
    },
    {
      slug: 'sample-1bhk-studio-lease-indiranagar-bengaluru',
      title: 'Compact 1 BHK Studio Residence in Indiranagar',
      intent: 'lease',
      propertyType: 'apartment',
      priceInr: '32000.00',
      maintenanceInr: '2000.00',
      depositInr: '120000.00',
      city: 'Bengaluru',
      locality: 'Indiranagar 100ft Rd',
      state: 'Karnataka',
      address: 'Flat 304, Sample Oakwood Suites, Indiranagar, Bengaluru 560038',
      latitude: '12.978400',
      longitude: '77.640800',
      bhk: 1,
      bathrooms: 1,
      areaSqft: 680,
      furnishing: 'fully_furnished',
      facing: 'East',
      parking: '1 Two-Wheeler',
      floorNumber: 3,
      totalFloors: 5,
      constructionStatus: 'ready_to_move',
      waterSupply: 'Municipal',
      reraStatus: 'not_applicable',
      reraNumber: null,
      vastuCompliant: false,
      loanAvailable: false,
      amenities: ['Lift', 'Power Backup', 'CCTV', 'High-Speed Fibre'],
      description:
        'Sample listing for marketplace testing. Walkable to metro and cafes, designed for solo professionals looking for zero-brokerage 1 BHK lease terms.',
      videoUrl: null,
      ownerContactName: 'Sample Owner — Indiranagar',
      ownerPhone: '+91 9110626731',
      ownerWhatsapp: '919110626731',
      ownerEmail: 'sample-indiranagar@freeproperty.in',
      status: 'published',
      isFeatured: false,
      isTrending: true,
      isVerified: false,
      isSample: true,
      images: [IMG_PUNE],
    },
    {
      slug: 'sample-executive-pg-dlf-phase-4-gurugram',
      title: 'Executive Co-Living PG Suite near Galleria',
      intent: 'pg',
      propertyType: 'pg',
      priceInr: '18500.00',
      maintenanceInr: '0.00',
      depositInr: '18500.00',
      city: 'Gurugram',
      locality: 'DLF Phase 4',
      state: 'Haryana',
      address: 'Block C, Sample Urban Stay, DLF Phase 4, Gurugram 122009',
      latitude: '28.467800',
      longitude: '77.081900',
      bhk: 1,
      bathrooms: 1,
      areaSqft: 290,
      furnishing: 'fully_furnished',
      facing: 'North-West',
      parking: 'Open',
      floorNumber: 2,
      totalFloors: 4,
      constructionStatus: 'ready_to_move',
      waterSupply: '24x7 Municipal',
      reraStatus: 'not_applicable',
      reraNumber: null,
      vastuCompliant: false,
      loanAvailable: false,
      amenities: ['Lift', 'Power Backup', '24x7 Security', 'CCTV', 'High-Speed Fibre'],
      description:
        'Sample listing for marketplace testing. Single-occupancy air-conditioned suite with housekeeping, high-speed internet, and direct proximity to Cyber City transit.',
      videoUrl: null,
      ownerContactName: 'Sample Host — Gurugram',
      ownerPhone: '+91 9110626731',
      ownerWhatsapp: '919110626731',
      ownerEmail: 'sample-gurugram@freeproperty.in',
      status: 'published',
      isFeatured: false,
      isTrending: false,
      isVerified: false,
      isSample: true,
      images: [IMG_MUMBAI],
    },
    {
      slug: 'sample-terrace-penthouse-pending-adyar-chennai',
      title: 'Skyline Terrace 3 BHK Penthouse in Adyar',
      intent: 'buy',
      propertyType: 'penthouse',
      priceInr: '54000000.00',
      maintenanceInr: '11000.00',
      depositInr: null,
      city: 'Chennai',
      locality: 'Adyar Boat Club',
      state: 'Tamil Nadu',
      address: 'Penthouse 1, Sample Bay View Heights, Adyar, Chennai 600028',
      latitude: '13.006700',
      longitude: '80.257200',
      bhk: 3,
      bathrooms: 4,
      areaSqft: 2890,
      furnishing: 'unfurnished',
      facing: 'East',
      parking: '2 Covered',
      floorNumber: 14,
      totalFloors: 14,
      constructionStatus: 'under_construction',
      waterSupply: 'Municipal + Rainwater',
      reraStatus: 'registered',
      reraNumber: 'SAMPLE-TNRERA-008',
      vastuCompliant: true,
      loanAvailable: true,
      amenities: ['Lift', 'Power Backup', 'Clubhouse', 'Swimming Pool', 'Rainwater Harvesting', 'EV Charging'],
      description:
        'Sample pending listing queued in the Super Admin moderation dashboard to test approve/reject/verify/feature workflows.',
      videoUrl: null,
      ownerContactName: 'Sample Developer — Chennai',
      ownerPhone: '+91 9110626731',
      ownerWhatsapp: '919110626731',
      ownerEmail: 'sample-chennai@freeproperty.in',
      status: 'pending_review',
      isFeatured: false,
      isTrending: false,
      isVerified: false,
      isSample: true,
      images: [IMG_HERO],
    },
  ];

  for (const item of sampleListings) {
    const existingProp = await db
      .select({ id: properties.id })
      .from(properties)
      .where(eq(properties.slug, item.slug))
      .limit(1);

    if (existingProp.length === 0) {
      const { images, ...propValues } = item;
      const [inserted] = await db
        .insert(properties)
        .values({
          ...propValues,
          ownerId: sampleOwner.id,
          publishedAt: item.status === 'published' ? new Date() : null,
        })
        .returning({ id: properties.id });

      if (inserted && images.length > 0) {
        await db.insert(propertyMedia).values(
          images.map((url, idx) => ({
            propertyId: inserted.id,
            url,
            mediaType: 'image',
            caption: idx === 0 ? `${item.title} primary view` : `${item.title} alternate view`,
            sortOrder: idx,
          })),
        );
      }
    }
  }

  console.log('Seed complete.');
}

// Allow direct execution via `tsx src/db/seed.ts`
const isCli = import.meta.url === `file://${process.argv[1]}`;
if (isCli) {
  runSeed()
    .then(async () => {
      await pool.end();
      process.exit(0);
    })
    .catch(async (err) => {
      console.error('Seed failed:', err);
      await pool.end();
      process.exit(1);
    });
}
