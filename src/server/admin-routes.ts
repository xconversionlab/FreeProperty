import type { Express } from 'express';
import { desc, eq, sql } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../db/index.ts';
import {
  auditLogs,
  businessSettings,
  enquiries,
  legalTemplates,
  marketingOrders,
  notifications,
  plans,
  properties,
  propertyMedia,
  rentalAgreements,
  serviceEnquiries,
  serviceProviders,
  subscriptions,
  transactions,
  users,
  whatsappTemplates,
} from '../db/schema.ts';
import { requireAdmin, requireSuperAdmin, type AuthRequest } from '../middleware/auth.ts';
import { rowsToCsv, toSlug } from '../lib/format.ts';
import { dispatchWhatsAppTemplate, getIntegrationStatus } from './integrations.ts';

async function logAudit(
  req: AuthRequest,
  action: string,
  entityType: string,
  entityId: string | number | null,
  summary: string,
  metadata?: Record<string, unknown>,
) {
  try {
    await db.insert(auditLogs).values({
      actorUserId: req.dbUser?.id ?? null,
      actorEmail: req.dbUser?.email ?? null,
      action,
      entityType,
      entityId: entityId !== null ? String(entityId) : null,
      summary,
      metadata: metadata ?? null,
    });
  } catch (err) {
    console.error('Audit log insert failed:', err);
  }
}

export function registerAdminRoutes(app: Express) {
  // Overview analytics (strictly real database aggregates)
  app.get('/api/admin/overview', requireAdmin, async (_req, res) => {
    try {
      const [
        propStats,
        userStats,
        enquiryStats,
        subStats,
        revenueStats,
        agreementStats,
        serviceStats,
        marketingStats,
        recentAudit,
      ] = await Promise.all([
        db
          .select({
            status: properties.status,
            count: sql<number>`count(*)::int`,
          })
          .from(properties)
          .groupBy(properties.status),
        db
          .select({
            role: users.role,
            count: sql<number>`count(*)::int`,
          })
          .from(users)
          .groupBy(users.role),
        db
          .select({
            status: enquiries.status,
            count: sql<number>`count(*)::int`,
          })
          .from(enquiries)
          .groupBy(enquiries.status),
        db
          .select({
            activeCount: sql<number>`count(*)::int`,
          })
          .from(subscriptions)
          .where(eq(subscriptions.status, 'active')),
        db
          .select({
            status: transactions.status,
            totalInr: sql<string>`coalesce(sum(${transactions.amountInr}), 0)::text`,
            count: sql<number>`count(*)::int`,
          })
          .from(transactions)
          .groupBy(transactions.status),
        db.select({ count: sql<number>`count(*)::int` }).from(rentalAgreements),
        db.select({ count: sql<number>`count(*)::int` }).from(serviceEnquiries),
        db.select({ count: sql<number>`count(*)::int` }).from(marketingOrders),
        db.select().from(auditLogs).orderBy(desc(auditLogs.createdAt)).limit(12),
      ]);

      const cityBreakdown = await db
        .select({
          city: properties.city,
          listings: sql<number>`count(*)::int`,
        })
        .from(properties)
        .groupBy(properties.city)
        .orderBy(desc(sql`count(*)`))
        .limit(8);

      const paidRevenueRow = revenueStats.find((r) => r.status === 'paid');
      const totalProperties = propStats.reduce((sum, r) => sum + r.count, 0);
      const publishedProperties = propStats.find((r) => r.status === 'published')?.count ?? 0;
      const pendingProperties = propStats.find((r) => r.status === 'pending_review')?.count ?? 0;
      const totalUsers = userStats.reduce((sum, r) => sum + r.count, 0);
      const totalEnquiries = enquiryStats.reduce((sum, r) => sum + r.count, 0);

      res.json({
        kpis: {
          totalProperties,
          publishedProperties,
          pendingProperties,
          totalUsers,
          totalEnquiries,
          activeSubscriptions: subStats[0]?.activeCount ?? 0,
          paidRevenueInr: Number(paidRevenueRow?.totalInr ?? 0),
          paidTransactions: paidRevenueRow?.count ?? 0,
          agreementRequests: agreementStats[0]?.count ?? 0,
          serviceEnquiries: serviceStats[0]?.count ?? 0,
          marketingOrders: marketingStats[0]?.count ?? 0,
        },
        propertyByStatus: propStats,
        cityBreakdown,
        usersByRole: userStats,
        transactionsByStatus: revenueStats,
        recentAudit,
        integrations: getIntegrationStatus(),
      });
    } catch (error) {
      console.error('Admin overview failed:', error);
      res.status(500).json({ error: 'Could not load dashboard metrics.' });
    }
  });

  // Properties CRUD + workflow (approve, reject, verify, feature, publish)
  app.get('/api/admin/properties', requireAdmin, async (_req, res) => {
    try {
      const rows = await db.select().from(properties).orderBy(desc(properties.createdAt)).limit(200);
      const enriched = await Promise.all(
        rows.map(async (p) => {
          const media = await db
            .select({ url: propertyMedia.url })
            .from(propertyMedia)
            .where(eq(propertyMedia.propertyId, p.id))
            .orderBy(propertyMedia.sortOrder)
            .limit(1);
          return { ...p, primaryImage: media[0]?.url ?? null };
        }),
      );
      res.json({ properties: enriched });
    } catch (error) {
      console.error('Admin properties list failed:', error);
      res.status(500).json({ error: 'Could not load properties.' });
    }
  });

  app.post('/api/admin/properties', requireAdmin, async (req: AuthRequest, res) => {
    const schema = z.object({
      title: z.string().min(4).max(160),
      intent: z.enum(['buy', 'sell', 'rent', 'lease', 'pg', 'commercial']),
      propertyType: z.string().min(2).max(60),
      priceInr: z.number().positive(),
      city: z.string().min(2).max(80),
      locality: z.string().min(2).max(120),
      state: z.string().min(2).max(80),
      address: z.string().min(5).max(300),
      areaSqft: z.number().int().positive(),
      bhk: z.number().int().min(0).max(20).nullable().optional(),
      bathrooms: z.number().int().min(0).max(20).nullable().optional(),
      furnishing: z.string().default('semi_furnished'),
      facing: z.string().optional(),
      parking: z.string().optional(),
      constructionStatus: z.string().default('ready_to_move'),
      waterSupply: z.string().optional(),
      reraStatus: z.string().optional(),
      reraNumber: z.string().optional(),
      vastuCompliant: z.boolean().optional(),
      loanAvailable: z.boolean().optional(),
      amenities: z.array(z.string()).default([]),
      description: z.string().min(10).max(4000),
      ownerContactName: z.string().min(2).max(120),
      ownerPhone: z.string().min(7).max(24),
      ownerWhatsapp: z.string().min(7).max(24),
      ownerEmail: z.string().email().optional().or(z.literal('')),
      status: z.enum(['draft', 'pending_review', 'approved', 'published', 'rejected', 'archived']).default('published'),
      isFeatured: z.boolean().optional(),
      isTrending: z.boolean().optional(),
      isVerified: z.boolean().optional(),
      imageUrl: z.string().optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid property fields.', details: parsed.error.flatten() });
      return;
    }

    try {
      const slug = `${toSlug(parsed.data.title)}-${Date.now().toString(36)}`;
      const { imageUrl, ...rest } = parsed.data;
      const [created] = await db
        .insert(properties)
        .values({
          ...rest,
          ownerId: req.dbUser!.id,
          slug,
          priceInr: String(rest.priceInr),
          ownerEmail: rest.ownerEmail || null,
          publishedAt: rest.status === 'published' ? new Date() : null,
          isSample: false,
        })
        .returning();

      if (imageUrl) {
        await db.insert(propertyMedia).values({
          propertyId: created.id,
          url: imageUrl,
          mediaType: 'image',
          caption: created.title,
          sortOrder: 0,
        });
      }

      await logAudit(req, 'create', 'property', created.id, `Created property "${created.title}"`);
      res.status(201).json({ property: created });
    } catch (error) {
      console.error('Admin create property failed:', error);
      res.status(500).json({ error: 'Could not create property.' });
    }
  });

  app.patch('/api/admin/properties/:id', requireAdmin, async (req: AuthRequest, res) => {
    const id = Number(req.params['id']);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid property id.' });
      return;
    }
    const schema = z.object({
      status: z.enum(['draft', 'pending_review', 'approved', 'rejected', 'published', 'archived']).optional(),
      isFeatured: z.boolean().optional(),
      isTrending: z.boolean().optional(),
      isVerified: z.boolean().optional(),
      rejectionReason: z.string().max(500).nullable().optional(),
      title: z.string().min(3).max(160).optional(),
      priceInr: z.number().positive().optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid update payload.' });
      return;
    }

    try {
      const updates: Record<string, unknown> = { updatedAt: new Date() };
      if (parsed.data.status !== undefined) {
        updates['status'] = parsed.data.status;
        if (parsed.data.status === 'published') updates['publishedAt'] = new Date();
      }
      if (parsed.data.isFeatured !== undefined) updates['isFeatured'] = parsed.data.isFeatured;
      if (parsed.data.isTrending !== undefined) updates['isTrending'] = parsed.data.isTrending;
      if (parsed.data.isVerified !== undefined) updates['isVerified'] = parsed.data.isVerified;
      if (parsed.data.rejectionReason !== undefined) {
        updates['rejectionReason'] = parsed.data.rejectionReason;
      }
      if (parsed.data.title !== undefined) updates['title'] = parsed.data.title;
      if (parsed.data.priceInr !== undefined) updates['priceInr'] = String(parsed.data.priceInr);

      const [updated] = await db
        .update(properties)
        .set(updates)
        .where(eq(properties.id, id))
        .returning();

      if (!updated) {
        res.status(404).json({ error: 'Property not found.' });
        return;
      }

      if (parsed.data.status === 'published' || parsed.data.status === 'rejected') {
        await db.insert(notifications).values({
          userId: updated.ownerId,
          title:
            parsed.data.status === 'published'
              ? 'Listing Approved & Published'
              : 'Listing Requires Updates',
          message:
            parsed.data.status === 'published'
              ? `Your property "${updated.title}" is now live on FreeProperty.in.`
              : `Your property "${updated.title}" was rejected: ${parsed.data.rejectionReason || 'Please review listing details.'}`,
          type: parsed.data.status === 'published' ? 'success' : 'warning',
        });
      }

      await logAudit(
        req,
        'update',
        'property',
        updated.id,
        `Updated property "${updated.title}"`,
        parsed.data,
      );
      res.json({ property: updated });
    } catch (error) {
      console.error('Admin update property failed:', error);
      res.status(500).json({ error: 'Could not update property.' });
    }
  });

  app.delete('/api/admin/properties/:id', requireSuperAdmin, async (req: AuthRequest, res) => {
    const id = Number(req.params['id']);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid property id.' });
      return;
    }
    try {
      const [deleted] = await db.delete(properties).where(eq(properties.id, id)).returning();
      if (!deleted) {
        res.status(404).json({ error: 'Property not found.' });
        return;
      }
      await logAudit(req, 'delete', 'property', id, `Deleted property "${deleted.title}"`);
      res.json({ ok: true });
    } catch (error) {
      console.error('Delete property failed:', error);
      res.status(500).json({ error: 'Could not delete property.' });
    }
  });

  // Users & Roles
  app.get('/api/admin/users', requireAdmin, async (_req, res) => {
    try {
      const rows = await db
        .select({
          id: users.id,
          uid: users.uid,
          email: users.email,
          phone: users.phone,
          fullName: users.fullName,
          role: users.role,
          accountStatus: users.accountStatus,
          city: users.city,
          companyName: users.companyName,
          isSample: users.isSample,
          createdAt: users.createdAt,
        })
        .from(users)
        .orderBy(desc(users.createdAt))
        .limit(200);
      res.json({ users: rows });
    } catch (error) {
      console.error('Admin users failed:', error);
      res.status(500).json({ error: 'Could not load users.' });
    }
  });

  app.patch('/api/admin/users/:id', requireSuperAdmin, async (req: AuthRequest, res) => {
    const id = Number(req.params['id']);
    const schema = z.object({
      role: z
        .enum(['customer', 'owner', 'builder', 'developer', 'moderator', 'admin', 'super_admin'])
        .optional(),
      accountStatus: z.enum(['active', 'suspended']).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!Number.isInteger(id) || !parsed.success) {
      res.status(400).json({ error: 'Invalid user update request.' });
      return;
    }
    try {
      const [updated] = await db
        .update(users)
        .set({ ...parsed.data, updatedAt: new Date() })
        .where(eq(users.id, id))
        .returning({
          id: users.id,
          uid: users.uid,
          email: users.email,
          phone: users.phone,
          fullName: users.fullName,
          role: users.role,
          accountStatus: users.accountStatus,
          city: users.city,
          companyName: users.companyName,
          isSample: users.isSample,
          createdAt: users.createdAt,
        });
      if (!updated) {
        res.status(404).json({ error: 'User not found.' });
        return;
      }
      await logAudit(req, 'update', 'user', id, `Updated user ${updated.email}`, parsed.data);
      res.json({ user: updated });
    } catch (error) {
      console.error('Update user failed:', error);
      res.status(500).json({ error: 'Could not update user.' });
    }
  });

  // CRM & Enquiries
  app.get('/api/admin/enquiries', requireAdmin, async (_req, res) => {
    try {
      const rows = await db
        .select({
          id: enquiries.id,
          propertyId: enquiries.propertyId,
          propertyTitle: properties.title,
          name: enquiries.name,
          email: enquiries.email,
          phone: enquiries.phone,
          channel: enquiries.channel,
          message: enquiries.message,
          status: enquiries.status,
          adminNotes: enquiries.adminNotes,
          createdAt: enquiries.createdAt,
        })
        .from(enquiries)
        .leftJoin(properties, eq(enquiries.propertyId, properties.id))
        .orderBy(desc(enquiries.createdAt))
        .limit(200);
      res.json({ enquiries: rows });
    } catch (error) {
      console.error('Admin enquiries failed:', error);
      res.status(500).json({ error: 'Could not load enquiries.' });
    }
  });

  app.patch('/api/admin/enquiries/:id', requireAdmin, async (req: AuthRequest, res) => {
    const id = Number(req.params['id']);
    const schema = z.object({
      status: z.enum(['new', 'contacted', 'site_visit', 'negotiation', 'closed', 'lost']).optional(),
      adminNotes: z.string().max(1000).nullable().optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!Number.isInteger(id) || !parsed.success) {
      res.status(400).json({ error: 'Invalid enquiry update.' });
      return;
    }
    try {
      const [updated] = await db
        .update(enquiries)
        .set({ ...parsed.data, assignedAdminId: req.dbUser!.id, updatedAt: new Date() })
        .where(eq(enquiries.id, id))
        .returning();
      if (!updated) {
        res.status(404).json({ error: 'Enquiry not found.' });
        return;
      }
      await logAudit(req, 'update', 'enquiry', id, `Updated enquiry status to ${updated.status}`);
      res.json({ enquiry: updated });
    } catch (error) {
      console.error('Update enquiry failed:', error);
      res.status(500).json({ error: 'Could not update enquiry.' });
    }
  });

  // Subscriptions & Transactions
  app.get('/api/admin/subscriptions', requireAdmin, async (_req, res) => {
    try {
      const rows = await db
        .select({
          id: subscriptions.id,
          userEmail: users.email,
          userName: users.fullName,
          planName: plans.name,
          planCategory: subscriptions.planCategory,
          status: subscriptions.status,
          contactsUsed: subscriptions.contactsUsed,
          contactsLimit: subscriptions.contactsLimit,
          listingsUsed: subscriptions.listingsUsed,
          listingsLimit: subscriptions.listingsLimit,
          startsAt: subscriptions.startsAt,
          expiresAt: subscriptions.expiresAt,
        })
        .from(subscriptions)
        .innerJoin(users, eq(subscriptions.userId, users.id))
        .innerJoin(plans, eq(subscriptions.planId, plans.id))
        .orderBy(desc(subscriptions.createdAt))
        .limit(200);
      res.json({ subscriptions: rows });
    } catch (error) {
      console.error('Admin subscriptions failed:', error);
      res.status(500).json({ error: 'Could not load subscriptions.' });
    }
  });

  app.get('/api/admin/transactions', requireAdmin, async (_req, res) => {
    try {
      const rows = await db
        .select({
          id: transactions.id,
          userEmail: users.email,
          purpose: transactions.purpose,
          amountInr: transactions.amountInr,
          currency: transactions.currency,
          gateway: transactions.gateway,
          gatewayOrderId: transactions.gatewayOrderId,
          gatewayPaymentId: transactions.gatewayPaymentId,
          signatureVerified: transactions.signatureVerified,
          status: transactions.status,
          createdAt: transactions.createdAt,
        })
        .from(transactions)
        .innerJoin(users, eq(transactions.userId, users.id))
        .orderBy(desc(transactions.createdAt))
        .limit(200);
      res.json({ transactions: rows });
    } catch (error) {
      console.error('Admin transactions failed:', error);
      res.status(500).json({ error: 'Could not load transactions.' });
    }
  });

  // Configurable Plans
  app.get('/api/admin/plans', requireAdmin, async (_req, res) => {
    try {
      const rows = await db.select().from(plans).orderBy(plans.category, plans.sortOrder);
      res.json({ plans: rows });
    } catch (error) {
      console.error('Admin plans failed:', error);
      res.status(500).json({ error: 'Could not load plans.' });
    }
  });

  app.post('/api/admin/plans', requireSuperAdmin, async (req: AuthRequest, res) => {
    const schema = z.object({
      name: z.string().min(2).max(80),
      category: z.enum(['buyer_tenant', 'seller', 'marketing']),
      priceInr: z.number().min(0),
      validityDays: z.number().int().min(1).max(1825),
      contactLimit: z.number().int().positive().nullable().optional(),
      listingLimit: z.number().int().positive().nullable().optional(),
      allowedBhks: z.array(z.number().int().min(1).max(10)).nullable().optional(),
      description: z.string().min(4).max(400),
      benefits: z.array(z.string()).default([]),
      isActive: z.boolean().default(true),
      isRecommended: z.boolean().default(false),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid plan fields.' });
      return;
    }
    try {
      const slug = `${parsed.data.category}-${toSlug(parsed.data.name)}-${Date.now().toString(36).slice(-4)}`;
      const [created] = await db
        .insert(plans)
        .values({
          ...parsed.data,
          slug,
          priceInr: String(parsed.data.priceInr),
          contactLimit: parsed.data.contactLimit ?? null,
          listingLimit: parsed.data.listingLimit ?? null,
          allowedBhks: parsed.data.allowedBhks ?? null,
        })
        .returning();
      await logAudit(req, 'create', 'plan', created.id, `Created plan "${created.name}"`);
      res.status(201).json({ plan: created });
    } catch (error) {
      console.error('Create plan failed:', error);
      res.status(500).json({ error: 'Could not create plan.' });
    }
  });

  app.patch('/api/admin/plans/:id', requireSuperAdmin, async (req: AuthRequest, res) => {
    const id = Number(req.params['id']);
    const schema = z.object({
      name: z.string().min(2).max(80).optional(),
      priceInr: z.number().min(0).optional(),
      validityDays: z.number().int().min(1).max(1825).optional(),
      contactLimit: z.number().int().positive().nullable().optional(),
      listingLimit: z.number().int().positive().nullable().optional(),
      allowedBhks: z.array(z.number().int().min(1).max(10)).nullable().optional(),
      description: z.string().min(4).max(400).optional(),
      benefits: z.array(z.string()).optional(),
      isActive: z.boolean().optional(),
      isRecommended: z.boolean().optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!Number.isInteger(id) || !parsed.success) {
      res.status(400).json({ error: 'Invalid plan update.' });
      return;
    }
    try {
      const updates: Record<string, unknown> = { ...parsed.data, updatedAt: new Date() };
      if (parsed.data.priceInr !== undefined) updates['priceInr'] = String(parsed.data.priceInr);
      const [updated] = await db.update(plans).set(updates).where(eq(plans.id, id)).returning();
      if (!updated) {
        res.status(404).json({ error: 'Plan not found.' });
        return;
      }
      await logAudit(req, 'update', 'plan', id, `Updated plan "${updated.name}"`, parsed.data);
      res.json({ plan: updated });
    } catch (error) {
      console.error('Update plan failed:', error);
      res.status(500).json({ error: 'Could not update plan.' });
    }
  });

  // Service Providers & Enquiries
  app.get('/api/admin/services', requireAdmin, async (_req, res) => {
    try {
      const rows = await db.select().from(serviceProviders).orderBy(serviceProviders.category);
      res.json({ services: rows });
    } catch (error) {
      console.error('Admin services failed:', error);
      res.status(500).json({ error: 'Could not load service providers.' });
    }
  });

  app.post('/api/admin/services', requireAdmin, async (req: AuthRequest, res) => {
    const schema = z.object({
      category: z.string().min(2).max(50),
      businessName: z.string().min(2).max(140),
      contactName: z.string().min(2).max(120),
      phone: z.string().min(7).max(24),
      email: z.string().email().optional().or(z.literal('')),
      city: z.string().min(2).max(80),
      serviceAreas: z.array(z.string()).default([]),
      pricingNote: z.string().min(2).max(160),
      description: z.string().min(5).max(800),
      isActive: z.boolean().default(true),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid service provider fields.' });
      return;
    }
    try {
      const [created] = await db
        .insert(serviceProviders)
        .values({ ...parsed.data, email: parsed.data.email || null, isSample: false })
        .returning();
      await logAudit(req, 'create', 'service_provider', created.id, `Added provider "${created.businessName}"`);
      res.status(201).json({ service: created });
    } catch (error) {
      console.error('Create service provider failed:', error);
      res.status(500).json({ error: 'Could not create service provider.' });
    }
  });

  app.patch('/api/admin/services/:id', requireAdmin, async (req: AuthRequest, res) => {
    const id = Number(req.params['id']);
    const schema = z.object({
      businessName: z.string().min(2).max(140).optional(),
      phone: z.string().min(7).max(24).optional(),
      city: z.string().min(2).max(80).optional(),
      pricingNote: z.string().min(2).max(160).optional(),
      isActive: z.boolean().optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!Number.isInteger(id) || !parsed.success) {
      res.status(400).json({ error: 'Invalid update.' });
      return;
    }
    try {
      const [updated] = await db
        .update(serviceProviders)
        .set({ ...parsed.data, updatedAt: new Date() })
        .where(eq(serviceProviders.id, id))
        .returning();
      if (!updated) {
        res.status(404).json({ error: 'Provider not found.' });
        return;
      }
      await logAudit(req, 'update', 'service_provider', id, `Updated provider "${updated.businessName}"`);
      res.json({ service: updated });
    } catch (error) {
      console.error('Update provider failed:', error);
      res.status(500).json({ error: 'Could not update provider.' });
    }
  });

  app.get('/api/admin/service-enquiries', requireAdmin, async (_req, res) => {
    try {
      const rows = await db
        .select()
        .from(serviceEnquiries)
        .orderBy(desc(serviceEnquiries.createdAt))
        .limit(200);
      res.json({ enquiries: rows });
    } catch (error) {
      console.error('Service enquiries failed:', error);
      res.status(500).json({ error: 'Could not load service enquiries.' });
    }
  });

  app.patch('/api/admin/service-enquiries/:id', requireAdmin, async (req: AuthRequest, res) => {
    const id = Number(req.params['id']);
    const schema = z.object({
      status: z.enum(['new', 'assigned', 'completed', 'cancelled']),
      adminNotes: z.string().max(1000).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!Number.isInteger(id) || !parsed.success) {
      res.status(400).json({ error: 'Invalid update.' });
      return;
    }
    try {
      const [updated] = await db
        .update(serviceEnquiries)
        .set(parsed.data)
        .where(eq(serviceEnquiries.id, id))
        .returning();
      if (!updated) {
        res.status(404).json({ error: 'Service enquiry not found.' });
        return;
      }
      res.json({ enquiry: updated });
    } catch (error) {
      console.error('Update service enquiry failed:', error);
      res.status(500).json({ error: 'Could not update service enquiry.' });
    }
  });

  // Legal Templates & Rental Agreements
  app.get('/api/admin/templates', requireAdmin, async (_req, res) => {
    try {
      const rows = await db.select().from(legalTemplates).orderBy(legalTemplates.priceInr);
      res.json({ templates: rows });
    } catch (error) {
      console.error('Admin templates failed:', error);
      res.status(500).json({ error: 'Could not load templates.' });
    }
  });

  app.patch('/api/admin/templates/:id', requireSuperAdmin, async (req: AuthRequest, res) => {
    const id = Number(req.params['id']);
    const schema = z.object({
      name: z.string().min(3).max(160).optional(),
      priceInr: z.number().positive().optional(),
      bodyTemplate: z.string().min(30).max(15000).optional(),
      approvalStatus: z.enum(['draft', 'approved', 'archived']).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!Number.isInteger(id) || !parsed.success) {
      res.status(400).json({ error: 'Invalid template update.' });
      return;
    }
    try {
      const updates: Record<string, unknown> = { updatedAt: new Date() };
      if (parsed.data.name !== undefined) updates['name'] = parsed.data.name;
      if (parsed.data.priceInr !== undefined) updates['priceInr'] = String(parsed.data.priceInr);
      if (parsed.data.bodyTemplate !== undefined) updates['bodyTemplate'] = parsed.data.bodyTemplate;
      if (parsed.data.approvalStatus !== undefined) {
        updates['approvalStatus'] = parsed.data.approvalStatus;
        if (parsed.data.approvalStatus === 'approved') {
          updates['approvedById'] = req.dbUser!.id;
          updates['approvedAt'] = new Date();
        }
      }
      const [updated] = await db
        .update(legalTemplates)
        .set(updates)
        .where(eq(legalTemplates.id, id))
        .returning();
      if (!updated) {
        res.status(404).json({ error: 'Template not found.' });
        return;
      }
      await logAudit(req, 'update', 'legal_template', id, `Updated legal template "${updated.name}"`, {
        approvalStatus: updated.approvalStatus,
      });
      res.json({ template: updated });
    } catch (error) {
      console.error('Update template failed:', error);
      res.status(500).json({ error: 'Could not update template.' });
    }
  });

  app.get('/api/admin/agreements', requireAdmin, async (_req, res) => {
    try {
      const rows = await db
        .select()
        .from(rentalAgreements)
        .orderBy(desc(rentalAgreements.createdAt))
        .limit(200);
      res.json({ agreements: rows });
    } catch (error) {
      console.error('Admin agreements failed:', error);
      res.status(500).json({ error: 'Could not load rental agreements.' });
    }
  });

  app.patch('/api/admin/agreements/:id', requireAdmin, async (req: AuthRequest, res) => {
    const id = Number(req.params['id']);
    const schema = z.object({
      status: z.enum(['pending_payment', 'in_review', 'approved', 'delivered', 'cancelled']),
    });
    const parsed = schema.safeParse(req.body);
    if (!Number.isInteger(id) || !parsed.success) {
      res.status(400).json({ error: 'Invalid agreement update.' });
      return;
    }
    try {
      const [updated] = await db
        .update(rentalAgreements)
        .set({ status: parsed.data.status, updatedAt: new Date() })
        .where(eq(rentalAgreements.id, id))
        .returning();
      if (!updated) {
        res.status(404).json({ error: 'Agreement not found.' });
        return;
      }
      await logAudit(req, 'update', 'rental_agreement', id, `Agreement ${updated.documentNumber} -> ${updated.status}`);
      res.json({ agreement: updated });
    } catch (error) {
      console.error('Update agreement failed:', error);
      res.status(500).json({ error: 'Could not update agreement.' });
    }
  });

  // Marketing Orders
  app.get('/api/admin/marketing-orders', requireAdmin, async (_req, res) => {
    try {
      const rows = await db
        .select({
          id: marketingOrders.id,
          userEmail: users.email,
          propertyTitle: properties.title,
          packageName: marketingOrders.packageName,
          amountInr: marketingOrders.amountInr,
          status: marketingOrders.status,
          campaignNotes: marketingOrders.campaignNotes,
          createdAt: marketingOrders.createdAt,
        })
        .from(marketingOrders)
        .innerJoin(users, eq(marketingOrders.userId, users.id))
        .leftJoin(properties, eq(marketingOrders.propertyId, properties.id))
        .orderBy(desc(marketingOrders.createdAt))
        .limit(200);
      res.json({ orders: rows });
    } catch (error) {
      console.error('Admin marketing orders failed:', error);
      res.status(500).json({ error: 'Could not load marketing orders.' });
    }
  });

  app.patch('/api/admin/marketing-orders/:id', requireAdmin, async (req: AuthRequest, res) => {
    const id = Number(req.params['id']);
    const schema = z.object({
      status: z.enum(['pending_payment', 'paid', 'in_progress', 'completed', 'cancelled']),
      campaignNotes: z.string().max(1000).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!Number.isInteger(id) || !parsed.success) {
      res.status(400).json({ error: 'Invalid marketing order update.' });
      return;
    }
    try {
      const [updated] = await db
        .update(marketingOrders)
        .set({ ...parsed.data, updatedAt: new Date() })
        .where(eq(marketingOrders.id, id))
        .returning();
      if (!updated) {
        res.status(404).json({ error: 'Marketing order not found.' });
        return;
      }
      await logAudit(req, 'update', 'marketing_order', id, `Updated marketing order #${id} to ${updated.status}`);
      res.json({ order: updated });
    } catch (error) {
      console.error('Update marketing order failed:', error);
      res.status(500).json({ error: 'Could not update marketing order.' });
    }
  });

  // WhatsApp Templates & Dispatch
  app.get('/api/admin/whatsapp-templates', requireAdmin, async (_req, res) => {
    try {
      const rows = await db.select().from(whatsappTemplates).orderBy(whatsappTemplates.id);
      res.json({ templates: rows });
    } catch (error) {
      console.error('WhatsApp templates failed:', error);
      res.status(500).json({ error: 'Could not load WhatsApp templates.' });
    }
  });

  app.patch('/api/admin/whatsapp-templates/:id', requireAdmin, async (req: AuthRequest, res) => {
    const id = Number(req.params['id']);
    const schema = z.object({
      name: z.string().min(2).max(120).optional(),
      body: z.string().min(5).max(1500).optional(),
      isActive: z.boolean().optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!Number.isInteger(id) || !parsed.success) {
      res.status(400).json({ error: 'Invalid template update.' });
      return;
    }
    try {
      const [updated] = await db
        .update(whatsappTemplates)
        .set({ ...parsed.data, updatedAt: new Date() })
        .where(eq(whatsappTemplates.id, id))
        .returning();
      if (!updated) {
        res.status(404).json({ error: 'Template not found.' });
        return;
      }
      await logAudit(req, 'update', 'whatsapp_template', id, `Updated WhatsApp template "${updated.name}"`);
      res.json({ template: updated });
    } catch (error) {
      console.error('Update WhatsApp template failed:', error);
      res.status(500).json({ error: 'Could not update template.' });
    }
  });

  app.post('/api/admin/whatsapp/send', requireAdmin, async (req: AuthRequest, res) => {
    const schema = z.object({
      toPhone: z.string().min(8).max(20),
      messageBody: z.string().min(3).max(1500),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid phone or message.' });
      return;
    }
    try {
      const result = await dispatchWhatsAppTemplate(parsed.data);
      if (!result.sent && result.status === 'integration_not_configured') {
        res.status(503).json({
          error:
            'WhatsApp Business API is not configured. Set WHATSAPP_ACCESS_TOKEN and WHATSAPP_PHONE_NUMBER_ID in server environment variables.',
          status: result.status,
        });
        return;
      }
      await logAudit(req, 'send', 'whatsapp_message', null, `WhatsApp dispatch to ${parsed.data.toPhone}: ${result.status}`);
      res.json(result);
    } catch (error) {
      console.error('WhatsApp send failed:', error);
      res.status(500).json({ error: 'WhatsApp dispatch failed.' });
    }
  });

  // Business Settings & Notification Settings
  app.get('/api/admin/settings', requireAdmin, async (_req, res) => {
    try {
      const rows = await db.select().from(businessSettings);
      const settings = Object.fromEntries(rows.map((r) => [r.key, r.value]));
      res.json({ settings, integrations: getIntegrationStatus() });
    } catch (error) {
      console.error('Admin settings failed:', error);
      res.status(500).json({ error: 'Could not load settings.' });
    }
  });

  app.put('/api/admin/settings/:key', requireSuperAdmin, async (req: AuthRequest, res) => {
    const key = String(req.params['key'] ?? '');
    if (!['business_profile', 'listing_policy', 'notification_settings'].includes(key)) {
      res.status(400).json({ error: 'Unsupported settings key.' });
      return;
    }
    if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) {
      res.status(400).json({ error: 'Settings payload must be an object.' });
      return;
    }
    try {
      const [updated] = await db
        .insert(businessSettings)
        .values({
          key,
          value: req.body as Record<string, unknown>,
          updatedById: req.dbUser!.id,
          updatedAt: new Date(),
        })
        .onConflictDoUpdate({
          target: businessSettings.key,
          set: {
            value: req.body as Record<string, unknown>,
            updatedById: req.dbUser!.id,
            updatedAt: new Date(),
          },
        })
        .returning();
      await logAudit(req, 'update', 'settings', key, `Updated setting "${key}"`);
      res.json({ setting: updated });
    } catch (error) {
      console.error('Update settings failed:', error);
      res.status(500).json({ error: 'Could not update settings.' });
    }
  });

  // Audit Logs
  app.get('/api/admin/audit-logs', requireAdmin, async (_req, res) => {
    try {
      const rows = await db.select().from(auditLogs).orderBy(desc(auditLogs.createdAt)).limit(200);
      res.json({ logs: rows });
    } catch (error) {
      console.error('Audit logs failed:', error);
      res.status(500).json({ error: 'Could not load audit logs.' });
    }
  });

  // Formula-neutralized CSV/Excel Exports
  app.get('/api/admin/export/:entity', requireAdmin, async (req: AuthRequest, res) => {
    const entity = String(req.params['entity'] ?? '');
    try {
      let csv = '';
      if (entity === 'properties') {
        const rows = await db.select().from(properties).orderBy(desc(properties.createdAt));
        csv = rowsToCsv(
          ['id', 'title', 'intent', 'propertyType', 'priceInr', 'city', 'locality', 'bhk', 'areaSqft', 'status', 'isFeatured', 'isVerified', 'isSample', 'createdAt'],
          rows as unknown as Array<Record<string, unknown>>,
        );
      } else if (entity === 'users') {
        const rows = await db
          .select({
            id: users.id,
            email: users.email,
            fullName: users.fullName,
            phone: users.phone,
            role: users.role,
            accountStatus: users.accountStatus,
            city: users.city,
            isSample: users.isSample,
            createdAt: users.createdAt,
          })
          .from(users)
          .orderBy(desc(users.createdAt));
        csv = rowsToCsv(
          ['id', 'email', 'fullName', 'phone', 'role', 'accountStatus', 'city', 'isSample', 'createdAt'],
          rows as unknown as Array<Record<string, unknown>>,
        );
      } else if (entity === 'enquiries') {
        const rows = await db.select().from(enquiries).orderBy(desc(enquiries.createdAt));
        csv = rowsToCsv(
          ['id', 'propertyId', 'name', 'email', 'phone', 'channel', 'status', 'message', 'createdAt'],
          rows as unknown as Array<Record<string, unknown>>,
        );
      } else if (entity === 'transactions') {
        const rows = await db.select().from(transactions).orderBy(desc(transactions.createdAt));
        csv = rowsToCsv(
          ['id', 'userId', 'purpose', 'amountInr', 'currency', 'gateway', 'gatewayOrderId', 'gatewayPaymentId', 'signatureVerified', 'status', 'createdAt'],
          rows as unknown as Array<Record<string, unknown>>,
        );
      } else if (entity === 'agreements') {
        const rows = await db.select().from(rentalAgreements).orderBy(desc(rentalAgreements.createdAt));
        csv = rowsToCsv(
          ['id', 'documentNumber', 'packageTier', 'priceInr', 'landlordName', 'tenantName', 'city', 'monthlyRentInr', 'status', 'createdAt'],
          rows as unknown as Array<Record<string, unknown>>,
        );
      } else {
        res.status(400).json({ error: 'Unsupported export entity.' });
        return;
      }

      await logAudit(req, 'export', entity, null, `Exported ${entity} CSV`);
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="freeproperty-${entity}.csv"`);
      res.send(csv);
    } catch (error) {
      console.error('Export failed:', error);
      res.status(500).json({ error: 'Could not generate CSV export.' });
    }
  });
}
