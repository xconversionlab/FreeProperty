import { relations } from 'drizzle-orm';
import {
  boolean,
  integer,
  jsonb,
  numeric,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  phone: text('phone'),
  fullName: text('full_name').notNull().default('FreeProperty User'),
  role: text('role').notNull().default('customer'),
  accountStatus: text('account_status').notNull().default('active'),
  city: text('city'),
  companyName: text('company_name'),
  avatarUrl: text('avatar_url'),
  isSample: boolean('is_sample').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const properties = pgTable('properties', {
  id: serial('id').primaryKey(),
  ownerId: integer('owner_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  title: text('title').notNull(),
  slug: text('slug').notNull().unique(),
  intent: text('intent').notNull(),
  propertyType: text('property_type').notNull(),
  priceInr: numeric('price_inr', { precision: 14, scale: 2 }).notNull(),
  maintenanceInr: numeric('maintenance_inr', { precision: 10, scale: 2 }),
  depositInr: numeric('deposit_inr', { precision: 14, scale: 2 }),
  city: text('city').notNull(),
  locality: text('locality').notNull(),
  state: text('state').notNull(),
  address: text('address').notNull(),
  latitude: numeric('latitude', { precision: 10, scale: 6 }),
  longitude: numeric('longitude', { precision: 10, scale: 6 }),
  bhk: integer('bhk'),
  bathrooms: integer('bathrooms'),
  areaSqft: integer('area_sqft').notNull(),
  furnishing: text('furnishing').notNull().default('semi_furnished'),
  facing: text('facing'),
  parking: text('parking').default('none'),
  floorNumber: integer('floor_number'),
  totalFloors: integer('total_floors'),
  constructionStatus: text('construction_status').notNull().default('ready_to_move'),
  waterSupply: text('water_supply').default('municipal'),
  reraStatus: text('rera_status').default('not_applicable'),
  reraNumber: text('rera_number'),
  vastuCompliant: boolean('vastu_compliant').notNull().default(false),
  loanAvailable: boolean('loan_available').notNull().default(false),
  amenities: jsonb('amenities').$type<string[]>().notNull().default([]),
  description: text('description').notNull(),
  videoUrl: text('video_url'),
  ownerContactName: text('owner_contact_name').notNull(),
  ownerPhone: text('owner_phone').notNull(),
  ownerWhatsapp: text('owner_whatsapp').notNull(),
  ownerEmail: text('owner_email'),
  status: text('status').notNull().default('pending_review'),
  isFeatured: boolean('is_featured').notNull().default(false),
  isTrending: boolean('is_trending').notNull().default(false),
  isVerified: boolean('is_verified').notNull().default(false),
  isSample: boolean('is_sample').notNull().default(false),
  rejectionReason: text('rejection_reason'),
  viewsCount: integer('views_count').notNull().default(0),
  publishedAt: timestamp('published_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const propertyMedia = pgTable('property_media', {
  id: serial('id').primaryKey(),
  propertyId: integer('property_id')
    .references(() => properties.id, { onDelete: 'cascade' })
    .notNull(),
  url: text('url').notNull(),
  mediaType: text('media_type').notNull().default('image'),
  caption: text('caption'),
  sortOrder: integer('sort_order').notNull().default(0),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const propertyReviews = pgTable('property_reviews', {
  id: serial('id').primaryKey(),
  propertyId: integer('property_id')
    .references(() => properties.id, { onDelete: 'cascade' })
    .notNull(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  rating: integer('rating').notNull(),
  comment: text('comment').notNull(),
  status: text('status').notNull().default('approved'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const shortlists = pgTable(
  'shortlists',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    propertyId: integer('property_id')
      .references(() => properties.id, { onDelete: 'cascade' })
      .notNull(),
    note: text('note'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('shortlists_user_property_idx').on(table.userId, table.propertyId)],
);

export const plans = pgTable('plans', {
  id: serial('id').primaryKey(),
  slug: text('slug').notNull().unique(),
  name: text('name').notNull(),
  category: text('category').notNull(),
  priceInr: numeric('price_inr', { precision: 10, scale: 2 }).notNull(),
  validityDays: integer('validity_days').notNull().default(30),
  contactLimit: integer('contact_limit'),
  listingLimit: integer('listing_limit'),
  allowedBhks: jsonb('allowed_bhks').$type<number[] | null>(),
  description: text('description').notNull(),
  benefits: jsonb('benefits').$type<string[]>().notNull().default([]),
  isActive: boolean('is_active').notNull().default(true),
  isRecommended: boolean('is_recommended').notNull().default(false),
  sortOrder: integer('sort_order').notNull().default(0),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const subscriptions = pgTable('subscriptions', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  planId: integer('plan_id')
    .references(() => plans.id, { onDelete: 'restrict' })
    .notNull(),
  planCategory: text('plan_category').notNull(),
  status: text('status').notNull().default('active'),
  contactsUsed: integer('contacts_used').notNull().default(0),
  contactsLimit: integer('contacts_limit'),
  listingsUsed: integer('listings_used').notNull().default(0),
  listingsLimit: integer('listings_limit'),
  allowedBhks: jsonb('allowed_bhks').$type<number[] | null>(),
  startsAt: timestamp('starts_at').defaultNow().notNull(),
  expiresAt: timestamp('expires_at').notNull(),
  transactionId: integer('transaction_id'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const transactions = pgTable('transactions', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  planId: integer('plan_id').references(() => plans.id, { onDelete: 'set null' }),
  purpose: text('purpose').notNull(),
  referenceId: integer('reference_id'),
  amountInr: numeric('amount_inr', { precision: 12, scale: 2 }).notNull(),
  currency: text('currency').notNull().default('INR'),
  gateway: text('gateway').notNull().default('razorpay'),
  gatewayOrderId: text('gateway_order_id'),
  gatewayPaymentId: text('gateway_payment_id'),
  signatureVerified: boolean('signature_verified').notNull().default(false),
  status: text('status').notNull().default('created'),
  notes: jsonb('notes').$type<Record<string, unknown>>(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const contactUnlocks = pgTable(
  'contact_unlocks',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    propertyId: integer('property_id')
      .references(() => properties.id, { onDelete: 'cascade' })
      .notNull(),
    subscriptionId: integer('subscription_id').references(() => subscriptions.id, {
      onDelete: 'set null',
    }),
    unlockedAt: timestamp('unlocked_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('contact_unlocks_user_property_idx').on(table.userId, table.propertyId)],
);

export const enquiries = pgTable('enquiries', {
  id: serial('id').primaryKey(),
  propertyId: integer('property_id').references(() => properties.id, { onDelete: 'set null' }),
  userId: integer('user_id').references(() => users.id, { onDelete: 'set null' }),
  name: text('name').notNull(),
  email: text('email').notNull(),
  phone: text('phone').notNull(),
  channel: text('channel').notNull().default('web'),
  message: text('message').notNull(),
  status: text('status').notNull().default('new'),
  assignedAdminId: integer('assigned_admin_id').references(() => users.id, { onDelete: 'set null' }),
  adminNotes: text('admin_notes'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const legalTemplates = pgTable('legal_templates', {
  id: serial('id').primaryKey(),
  name: text('name').notNull(),
  packageTier: text('package_tier').notNull(),
  priceInr: numeric('price_inr', { precision: 10, scale: 2 }).notNull(),
  version: integer('version').notNull().default(1),
  bodyTemplate: text('body_template').notNull(),
  clausesSummary: jsonb('clauses_summary').$type<string[]>().notNull().default([]),
  approvalStatus: text('approval_status').notNull().default('draft'),
  approvedById: integer('approved_by_id').references(() => users.id, { onDelete: 'set null' }),
  approvedAt: timestamp('approved_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const rentalAgreements = pgTable('rental_agreements', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  templateId: integer('template_id')
    .references(() => legalTemplates.id, { onDelete: 'restrict' })
    .notNull(),
  packageTier: text('package_tier').notNull(),
  priceInr: numeric('price_inr', { precision: 10, scale: 2 }).notNull(),
  landlordName: text('landlord_name').notNull(),
  landlordAddress: text('landlord_address').notNull(),
  tenantName: text('tenant_name').notNull(),
  tenantAddress: text('tenant_address').notNull(),
  propertyAddress: text('property_address').notNull(),
  city: text('city').notNull(),
  monthlyRentInr: numeric('monthly_rent_inr', { precision: 12, scale: 2 }).notNull(),
  securityDepositInr: numeric('security_deposit_inr', { precision: 12, scale: 2 }).notNull(),
  leaseMonths: integer('lease_months').notNull().default(11),
  startDate: text('start_date').notNull(),
  specialTerms: text('special_terms'),
  status: text('status').notNull().default('pending_payment'),
  transactionId: integer('transaction_id').references(() => transactions.id, {
    onDelete: 'set null',
  }),
  documentNumber: text('document_number').notNull().unique(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const serviceProviders = pgTable('service_providers', {
  id: serial('id').primaryKey(),
  category: text('category').notNull(),
  businessName: text('business_name').notNull(),
  contactName: text('contact_name').notNull(),
  phone: text('phone').notNull(),
  email: text('email'),
  city: text('city').notNull(),
  serviceAreas: jsonb('service_areas').$type<string[]>().notNull().default([]),
  pricingNote: text('pricing_note').notNull(),
  description: text('description').notNull(),
  isActive: boolean('is_active').notNull().default(true),
  isSample: boolean('is_sample').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const serviceEnquiries = pgTable('service_enquiries', {
  id: serial('id').primaryKey(),
  providerId: integer('provider_id').references(() => serviceProviders.id, { onDelete: 'set null' }),
  userId: integer('user_id').references(() => users.id, { onDelete: 'set null' }),
  category: text('category').notNull(),
  customerName: text('customer_name').notNull(),
  phone: text('phone').notNull(),
  city: text('city').notNull(),
  details: text('details').notNull(),
  status: text('status').notNull().default('new'),
  adminNotes: text('admin_notes'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const marketingOrders = pgTable('marketing_orders', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  propertyId: integer('property_id').references(() => properties.id, { onDelete: 'set null' }),
  planId: integer('plan_id')
    .references(() => plans.id, { onDelete: 'restrict' })
    .notNull(),
  packageName: text('package_name').notNull(),
  amountInr: numeric('amount_inr', { precision: 10, scale: 2 }).notNull(),
  status: text('status').notNull().default('pending_payment'),
  transactionId: integer('transaction_id').references(() => transactions.id, {
    onDelete: 'set null',
  }),
  campaignNotes: text('campaign_notes'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const whatsappTemplates = pgTable('whatsapp_templates', {
  id: serial('id').primaryKey(),
  slug: text('slug').notNull().unique(),
  name: text('name').notNull(),
  purpose: text('purpose').notNull(),
  body: text('body').notNull(),
  variables: jsonb('variables').$type<string[]>().notNull().default([]),
  isActive: boolean('is_active').notNull().default(true),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const notifications = pgTable('notifications', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  title: text('title').notNull(),
  message: text('message').notNull(),
  type: text('type').notNull().default('info'),
  isRead: boolean('is_read').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const businessSettings = pgTable('business_settings', {
  key: text('key').primaryKey(),
  value: jsonb('value').$type<Record<string, unknown>>().notNull(),
  updatedById: integer('updated_by_id').references(() => users.id, { onDelete: 'set null' }),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const auditLogs = pgTable('audit_logs', {
  id: serial('id').primaryKey(),
  actorUserId: integer('actor_user_id').references(() => users.id, { onDelete: 'set null' }),
  actorEmail: text('actor_email'),
  action: text('action').notNull(),
  entityType: text('entity_type').notNull(),
  entityId: text('entity_id'),
  summary: text('summary').notNull(),
  metadata: jsonb('metadata').$type<Record<string, unknown>>(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const uploadedFiles = pgTable('uploaded_files', {
  id: serial('id').primaryKey(),
  ownerId: integer('owner_id').references(() => users.id, { onDelete: 'set null' }),
  filename: text('filename').notNull(),
  storedName: text('stored_name').notNull().unique(),
  mimeType: text('mime_type').notNull(),
  sizeBytes: integer('size_bytes').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const propertiesRelations = relations(properties, ({ one, many }) => ({
  owner: one(users, { fields: [properties.ownerId], references: [users.id] }),
  media: many(propertyMedia),
  reviews: many(propertyReviews),
}));

export const propertyMediaRelations = relations(propertyMedia, ({ one }) => ({
  property: one(properties, { fields: [propertyMedia.propertyId], references: [properties.id] }),
}));

export const propertyReviewsRelations = relations(propertyReviews, ({ one }) => ({
  property: one(properties, { fields: [propertyReviews.propertyId], references: [properties.id] }),
  author: one(users, { fields: [propertyReviews.userId], references: [users.id] }),
}));
