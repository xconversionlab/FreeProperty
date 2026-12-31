import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import multer from 'multer';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import { and, asc, desc, eq, gte, ilike, lte, or, sql } from 'drizzle-orm';
import { z } from 'zod';
import { db } from './src/db/index.ts';
import {
  auditLogs,
  authSessions,
  businessSettings,
  contactUnlocks,
  enquiries,
  legalTemplates,
  marketingOrders,
  notifications,
  plans,
  properties,
  propertyMedia,
  propertyReviews,
  rentalAgreements,
  serviceEnquiries,
  serviceProviders,
  shortlists,
  subscriptions,
  transactions,
  uploadedFiles,
  users,
} from './src/db/schema.ts';
import { optionalAuth, requireAuth, type AuthRequest } from './src/middleware/auth.ts';
import {
  createRazorpayOrder,
  getIntegrationStatus,
  verifyRazorpaySignature,
  verifyRazorpayWebhookSignature,
} from './src/server/integrations.ts';
import { runPropertyAssistant } from './src/server/ai.ts';
import { generateRentalAgreementPdf } from './src/server/pdf.ts';
import { registerAdminRoutes } from './src/server/admin-routes.ts';
import {
  generateSessionToken,
  hashPassword,
  hashSessionToken,
  verifyPassword,
} from './src/server/passwords.ts';
import { safeUrl, toSlug } from './src/lib/format.ts';

function toPublicUser(u: typeof users.$inferSelect) {
  return {
    id: u.id,
    email: u.email,
    fullName: u.fullName,
    phone: u.phone,
    city: u.city,
    companyName: u.companyName,
    role: u.role,
    avatarUrl: u.avatarUrl,
    createdAt: u.createdAt,
  };
}

// Lightweight in-memory rate limiter for password auth routes
const authAttempts = new Map<string, number[]>();
const AUTH_WINDOW_MS = 15 * 60 * 1000;
const AUTH_MAX_ATTEMPTS = 25;

function allowAuthAttempt(ip: string): boolean {
  const now = Date.now();
  const recent = (authAttempts.get(ip) ?? []).filter((ts) => now - ts < AUTH_WINDOW_MS);
  if (recent.length >= AUTH_MAX_ATTEMPTS) {
    authAttempts.set(ip, recent);
    return false;
  }
  recent.push(now);
  authAttempts.set(ip, recent);
  return true;
}

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const UPLOAD_DIR = path.resolve(__dirname, 'uploads');
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

const ALLOWED_IMAGE_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const upload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, UPLOAD_DIR),
    filename: (_req, file, cb) => {
      const ext =
        file.mimetype === 'image/png' ? '.png' : file.mimetype === 'image/webp' ? '.webp' : '.jpg';
      cb(null, `${crypto.randomUUID()}${ext}`);
    },
  }),
  limits: { fileSize: 8 * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, cb) => {
    if (!ALLOWED_IMAGE_MIMES.has(file.mimetype)) {
      cb(new Error('Only JPEG, PNG, and WebP images up to 8 MB are allowed.'));
      return;
    }
    cb(null, true);
  },
});

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);

  // Capture raw body for Razorpay webhook signature verification
  app.use(
    '/api/webhooks/razorpay',
    express.raw({ type: 'application/json', limit: '2mb' }),
  );
  app.use(express.json({ limit: '4mb' }));

  // Minimal safe security headers (compatible with AI Studio iframe embedding)
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  // Health & Readiness
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'FreeProperty.in' });
  });

  app.get('/api/integrations/status', (_req, res) => {
    res.json(getIntegrationStatus());
  });

  app.get('/api/settings/public', async (_req, res) => {
    try {
      const rows = await db.select().from(businessSettings);
      const map = Object.fromEntries(rows.map((r) => [r.key, r.value]));
      res.json({
        businessProfile: map['business_profile'] ?? {
          brandName: 'FreeProperty.in',
          tagline: 'Zero Brokerage. Zero Hassle.',
          website: 'www.freeproperty.in',
          whatsapp: '+91 9110626731',
          email: 'support@freeproperty.in',
        },
        listingPolicy: map['listing_policy'] ?? {
          requireAdminApproval: true,
          maxImagesPerListing: 8,
          maxImageSizeMb: 8,
        },
      });
    } catch (error) {
      console.error('Public settings failed:', error);
      res.status(500).json({ error: 'Unable to load site settings.' });
    }
  });

  // Validated Media Upload & Safe Serving
  app.post('/api/uploads', requireAuth, (req: AuthRequest, res) => {
    upload.single('file')(req, res, async (err: unknown) => {
      if (err) {
        const message = err instanceof Error ? err.message : 'Upload failed.';
        res.status(400).json({ error: message });
        return;
      }
      if (!req.file) {
        res.status(400).json({ error: 'No image file provided.' });
        return;
      }
      try {
        await db.insert(uploadedFiles).values({
          ownerId: req.dbUser!.id,
          filename: req.file.originalname.slice(0, 180),
          storedName: req.file.filename,
          mimeType: req.file.mimetype,
          sizeBytes: req.file.size,
        });
        res.status(201).json({
          url: `/api/uploads/${req.file.filename}`,
          mimeType: req.file.mimetype,
          sizeBytes: req.file.size,
        });
      } catch (dbErr) {
        console.error('Upload metadata save failed:', dbErr);
        res.status(500).json({ error: 'Could not save uploaded file.' });
      }
    });
  });

  app.get('/api/uploads/:filename', (req, res) => {
    const filename = path.basename(String(req.params['filename'] ?? ''));
    const resolved = path.resolve(UPLOAD_DIR, filename);
    if (!resolved.startsWith(UPLOAD_DIR + path.sep) || !fs.existsSync(resolved)) {
      res.status(404).json({ error: 'File not found.' });
      return;
    }
    res.sendFile(resolved);
  });

  // Native Email/Password Authentication & One-Time First-Run Super Admin Setup
  app.get('/api/auth/status', async (_req, res) => {
    try {
      const superAdmins = await db
        .select({ count: sql<number>`count(*)::int` })
        .from(users)
        .where(eq(users.role, 'super_admin'));
      const envBootstrapEmail = (process.env['ADMIN_BOOTSTRAP_EMAIL'] ?? '').trim();
      res.json({
        canClaimSuperAdmin: (superAdmins[0]?.count ?? 0) === 0,
        bootstrapEmailRestricted: Boolean(envBootstrapEmail),
      });
    } catch (error) {
      console.error('Auth status check failed:', error);
      res.status(500).json({ error: 'Unable to check authentication status.' });
    }
  });

  app.post('/api/auth/register', async (req, res) => {
    const clientIp = req.ip || 'unknown';
    if (!allowAuthAttempt(clientIp)) {
      res.status(429).json({ error: 'Too many authentication attempts. Please wait a few minutes and try again.' });
      return;
    }

    const schema = z.object({
      fullName: z.string().trim().min(2).max(120),
      email: z.string().trim().email().max(180),
      password: z.string().min(8).max(128),
      phone: z.string().trim().max(24).optional().or(z.literal('')),
      city: z.string().trim().max(80).optional().or(z.literal('')),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Enter your name, a valid email, and a password of at least 8 characters.' });
      return;
    }

    const email = parsed.data.email.toLowerCase();
    try {
      const existing = await db
        .select({ id: users.id })
        .from(users)
        .where(sql`lower(${users.email}) = ${email}`)
        .limit(1);
      if (existing.length > 0) {
        res.status(409).json({ error: 'An account with this email already exists. Please sign in instead.' });
        return;
      }

      const bootstrapEmail = (process.env['ADMIN_BOOTSTRAP_EMAIL'] ?? '').toLowerCase().trim();
      const role = bootstrapEmail && email === bootstrapEmail ? 'super_admin' : 'customer';
      const passwordHash = hashPassword(parsed.data.password);
      const session = generateSessionToken();

      const created = await db.transaction(async (tx) => {
        const [newUser] = await tx
          .insert(users)
          .values({
            uid: `local_${crypto.randomUUID()}`,
            email,
            fullName: parsed.data.fullName,
            phone: parsed.data.phone || null,
            city: parsed.data.city || null,
            role,
            passwordHash,
            authProvider: 'email',
          })
          .returning();

        await tx.insert(authSessions).values({
          userId: newUser.id,
          tokenHash: session.tokenHash,
          expiresAt: session.expiresAt,
        });

        await tx.insert(auditLogs).values({
          actorUserId: newUser.id,
          actorEmail: newUser.email,
          action: 'register',
          entityType: 'user',
          entityId: String(newUser.id),
          summary: `Registered account via email/password (${role})`,
        });

        return newUser;
      });

      res.status(201).json({
        token: session.token,
        expiresAt: session.expiresAt.toISOString(),
        user: toPublicUser(created),
      });
    } catch (error) {
      console.error('Email registration failed:', error);
      res.status(500).json({ error: 'Unable to create account right now.' });
    }
  });

  app.post('/api/auth/login', async (req, res) => {
    const clientIp = req.ip || 'unknown';
    if (!allowAuthAttempt(clientIp)) {
      res.status(429).json({ error: 'Too many sign-in attempts. Please wait a few minutes and try again.' });
      return;
    }

    const schema = z.object({
      email: z.string().trim().email().max(180),
      password: z.string().min(1).max(128),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please enter a valid email and password.' });
      return;
    }

    const email = parsed.data.email.toLowerCase();
    try {
      const [account] = await db
        .select()
        .from(users)
        .where(sql`lower(${users.email}) = ${email}`)
        .limit(1);

      if (!account || !account.passwordHash || !verifyPassword(parsed.data.password, account.passwordHash)) {
        res.status(401).json({ error: 'Invalid email or password.' });
        return;
      }

      if (account.accountStatus === 'suspended') {
        res.status(403).json({ error: 'Your account is suspended. Contact support@freeproperty.in.' });
        return;
      }

      const session = generateSessionToken();
      await db.insert(authSessions).values({
        userId: account.id,
        tokenHash: session.tokenHash,
        expiresAt: session.expiresAt,
      });

      res.json({
        token: session.token,
        expiresAt: session.expiresAt.toISOString(),
        user: toPublicUser(account),
      });
    } catch (error) {
      console.error('Email login failed:', error);
      res.status(500).json({ error: 'Unable to sign in right now.' });
    }
  });

  app.post('/api/auth/bootstrap-admin', async (req, res) => {
    const clientIp = req.ip || 'unknown';
    if (!allowAuthAttempt(clientIp)) {
      res.status(429).json({ error: 'Too many attempts. Please wait a few minutes and try again.' });
      return;
    }

    const schema = z.object({
      fullName: z.string().trim().min(2).max(120),
      email: z.string().trim().email().max(180),
      password: z.string().min(8).max(128),
      phone: z.string().trim().max(24).optional().or(z.literal('')),
      city: z.string().trim().max(80).optional().or(z.literal('')),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Enter your full name, a valid email, and a password of at least 8 characters.' });
      return;
    }

    const email = parsed.data.email.toLowerCase();
    const bootstrapEmail = (process.env['ADMIN_BOOTSTRAP_EMAIL'] ?? '').toLowerCase().trim();
    if (bootstrapEmail && email !== bootstrapEmail) {
      res.status(403).json({
        error: 'Initial Super Admin registration is restricted to the configured ADMIN_BOOTSTRAP_EMAIL.',
      });
      return;
    }

    try {
      const passwordHash = hashPassword(parsed.data.password);
      const session = generateSessionToken();

      const result = await db.transaction(async (tx) => {
        // Advisory transaction lock guarantees atomic one-time first Super Admin setup
        await tx.execute(sql`SELECT pg_advisory_xact_lock(6218601)`);

        const existingAdmins = await tx
          .select({ count: sql<number>`count(*)::int` })
          .from(users)
          .where(eq(users.role, 'super_admin'));
        if ((existingAdmins[0]?.count ?? 0) > 0) {
          return { ok: false as const, status: 409, error: 'A Super Admin account has already been configured.' };
        }

        const existingEmail = await tx
          .select({ id: users.id })
          .from(users)
          .where(sql`lower(${users.email}) = ${email}`)
          .limit(1);
        if (existingEmail.length > 0) {
          return {
            ok: false as const,
            status: 409,
            error: 'This email is already registered. Sign in with that account to claim Super Admin access.',
          };
        }

        const [adminUser] = await tx
          .insert(users)
          .values({
            uid: `local_${crypto.randomUUID()}`,
            email,
            fullName: parsed.data.fullName,
            phone: parsed.data.phone || null,
            city: parsed.data.city || null,
            role: 'super_admin',
            passwordHash,
            authProvider: 'email',
          })
          .returning();

        await tx.insert(authSessions).values({
          userId: adminUser.id,
          tokenHash: session.tokenHash,
          expiresAt: session.expiresAt,
        });

        await tx.insert(auditLogs).values({
          actorUserId: adminUser.id,
          actorEmail: adminUser.email,
          action: 'bootstrap',
          entityType: 'user',
          entityId: String(adminUser.id),
          summary: `First-run Super Admin account registered by ${adminUser.email}`,
        });

        return { ok: true as const, user: adminUser };
      });

      if (!result.ok) {
        res.status(result.status).json({ error: result.error });
        return;
      }

      res.status(201).json({
        token: session.token,
        expiresAt: session.expiresAt.toISOString(),
        user: toPublicUser(result.user),
      });
    } catch (error) {
      console.error('Bootstrap admin failed:', error);
      res.status(500).json({ error: 'Unable to complete initial Super Admin setup.' });
    }
  });

  app.post('/api/auth/logout', async (req, res) => {
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      const token = authHeader.slice('Bearer '.length).trim();
      if (token.startsWith('fp_')) {
        try {
          const tokenHash = hashSessionToken(token);
          await db.delete(authSessions).where(eq(authSessions.tokenHash, tokenHash));
        } catch (error) {
          console.error('Session logout delete failed:', error);
        }
      }
    }
    res.json({ ok: true });
  });

  // Authenticated Account Profile & One-Time First Super Admin Claim
  app.get('/api/me', requireAuth, async (req: AuthRequest, res) => {
    try {
      const superAdmins = await db
        .select({ count: sql<number>`count(*)::int` })
        .from(users)
        .where(eq(users.role, 'super_admin'));
      const canClaimSuperAdmin = (superAdmins[0]?.count ?? 0) === 0;

      const activeSubs = await db
        .select({
          id: subscriptions.id,
          planId: subscriptions.planId,
          planName: plans.name,
          planCategory: subscriptions.planCategory,
          status: subscriptions.status,
          contactsUsed: subscriptions.contactsUsed,
          contactsLimit: subscriptions.contactsLimit,
          listingsUsed: subscriptions.listingsUsed,
          listingsLimit: subscriptions.listingsLimit,
          allowedBhks: subscriptions.allowedBhks,
          startsAt: subscriptions.startsAt,
          expiresAt: subscriptions.expiresAt,
        })
        .from(subscriptions)
        .innerJoin(plans, eq(subscriptions.planId, plans.id))
        .where(eq(subscriptions.userId, req.dbUser!.id))
        .orderBy(desc(subscriptions.expiresAt));

      const unreadRows = await db
        .select({ count: sql<number>`count(*)::int` })
        .from(notifications)
        .where(and(eq(notifications.userId, req.dbUser!.id), eq(notifications.isRead, false)));

      res.json({
        user: {
          id: req.dbUser!.id,
          email: req.dbUser!.email,
          fullName: req.dbUser!.fullName,
          phone: req.dbUser!.phone,
          city: req.dbUser!.city,
          companyName: req.dbUser!.companyName,
          role: req.dbUser!.role,
          avatarUrl: req.dbUser!.avatarUrl,
          createdAt: req.dbUser!.createdAt,
        },
        subscriptions: activeSubs,
        unreadNotifications: unreadRows[0]?.count ?? 0,
        canClaimSuperAdmin,
      });
    } catch (error) {
      console.error('GET /api/me failed:', error);
      res.status(500).json({ error: 'Unable to load account details.' });
    }
  });

  app.patch('/api/me', requireAuth, async (req: AuthRequest, res) => {
    const schema = z.object({
      fullName: z.string().min(2).max(120).optional(),
      phone: z.string().max(24).nullable().optional(),
      city: z.string().max(80).nullable().optional(),
      companyName: z.string().max(120).nullable().optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid profile details.' });
      return;
    }
    try {
      const [updated] = await db
        .update(users)
        .set({ ...parsed.data, updatedAt: new Date() })
        .where(eq(users.id, req.dbUser!.id))
        .returning();
      res.json({ user: toPublicUser(updated) });
    } catch (error) {
      console.error('PATCH /api/me failed:', error);
      res.status(500).json({ error: 'Unable to update profile.' });
    }
  });

  app.post('/api/me/claim-super-admin', requireAuth, async (req: AuthRequest, res) => {
    try {
      const result = await db.transaction(async (tx) => {
        await tx.execute(sql`SELECT pg_advisory_xact_lock(6218601)`);
        const existing = await tx
          .select({ count: sql<number>`count(*)::int` })
          .from(users)
          .where(eq(users.role, 'super_admin'));
        if ((existing[0]?.count ?? 0) > 0) {
          return { claimed: false as const };
        }
        const bootstrapEmail = (process.env['ADMIN_BOOTSTRAP_EMAIL'] ?? '').toLowerCase().trim();
        if (bootstrapEmail && req.dbUser!.email.toLowerCase() !== bootstrapEmail) {
          return {
            claimed: false as const,
            error: 'Super Admin setup is restricted to the configured ADMIN_BOOTSTRAP_EMAIL.',
          };
        }
        const [updated] = await tx
          .update(users)
          .set({ role: 'super_admin', updatedAt: new Date() })
          .where(eq(users.id, req.dbUser!.id))
          .returning();
        await tx.insert(auditLogs).values({
          actorUserId: req.dbUser!.id,
          actorEmail: req.dbUser!.email,
          action: 'bootstrap',
          entityType: 'user',
          entityId: String(req.dbUser!.id),
          summary: `Initial Super Admin claimed by ${req.dbUser!.email}`,
        });
        return { claimed: true as const, user: toPublicUser(updated) };
      });

      if (!result.claimed) {
        res.status(result.error ? 403 : 409).json({
          error: result.error ?? 'A Super Admin account has already been configured.',
        });
        return;
      }
      res.json({ user: result.user });
    } catch (error) {
      console.error('Claim super admin failed:', error);
      res.status(500).json({ error: 'Could not assign Super Admin role.' });
    }
  });

  // Public Marketplace Properties Search & Filters
  app.get('/api/properties', optionalAuth, async (req: AuthRequest, res) => {
    try {
      const q = String(req.query['q'] ?? '').trim();
      const city = String(req.query['city'] ?? '').trim();
      const intent = String(req.query['intent'] ?? '').trim().toLowerCase();
      const propertyType = String(req.query['propertyType'] ?? '').trim();
      const bhkParam = req.query['bhk'];
      const minPrice = Number(req.query['minPrice'] ?? NaN);
      const maxPrice = Number(req.query['maxPrice'] ?? NaN);
      const minArea = Number(req.query['minArea'] ?? NaN);
      const maxArea = Number(req.query['maxArea'] ?? NaN);
      const furnishing = String(req.query['furnishing'] ?? '').trim();
      const facing = String(req.query['facing'] ?? '').trim();
      const parking = String(req.query['parking'] ?? '').trim();
      const constructionStatus = String(req.query['constructionStatus'] ?? '').trim();
      const waterSupply = String(req.query['waterSupply'] ?? '').trim();
      const reraStatus = String(req.query['reraStatus'] ?? '').trim();
      const floorMin = Number(req.query['floorMin'] ?? NaN);
      const amenity = String(req.query['amenity'] ?? '').trim();
      const vastu = req.query['vastu'] === 'true';
      const loan = req.query['loan'] === 'true';
      const featured = req.query['featured'] === 'true';
      const trending = req.query['trending'] === 'true';
      const verified = req.query['verified'] === 'true';
      const sort = String(req.query['sort'] ?? 'newest');
      const page = Math.max(1, Number(req.query['page'] ?? 1) || 1);
      const limit = Math.min(36, Math.max(1, Number(req.query['limit'] ?? 12) || 12));
      const offset = (page - 1) * limit;

      const conditions = [eq(properties.status, 'published')];

      if (q) {
        const pattern = `%${q}%`;
        conditions.push(
          or(
            ilike(properties.title, pattern),
            ilike(properties.city, pattern),
            ilike(properties.locality, pattern),
            ilike(properties.description, pattern),
          )!,
        );
      }
      if (city) conditions.push(ilike(properties.city, `%${city}%`));
      if (intent && intent !== 'all') conditions.push(eq(properties.intent, intent));
      if (propertyType && propertyType !== 'all') {
        conditions.push(eq(properties.propertyType, propertyType));
      }
      if (bhkParam !== undefined && String(bhkParam) !== '' && String(bhkParam) !== 'all') {
        const bhkNum = Number(bhkParam);
        if (Number.isInteger(bhkNum)) {
          if (bhkNum >= 4) conditions.push(gte(properties.bhk, 4));
          else conditions.push(eq(properties.bhk, bhkNum));
        }
      }
      if (Number.isFinite(minPrice) && minPrice > 0) {
        conditions.push(gte(properties.priceInr, String(minPrice)));
      }
      if (Number.isFinite(maxPrice) && maxPrice > 0) {
        conditions.push(lte(properties.priceInr, String(maxPrice)));
      }
      if (Number.isFinite(minArea) && minArea > 0) conditions.push(gte(properties.areaSqft, minArea));
      if (Number.isFinite(maxArea) && maxArea > 0) conditions.push(lte(properties.areaSqft, maxArea));
      if (furnishing && furnishing !== 'all') conditions.push(eq(properties.furnishing, furnishing));
      if (facing && facing !== 'all') conditions.push(ilike(properties.facing, `%${facing}%`));
      if (parking && parking !== 'all') {
        if (parking === 'available') conditions.push(sql`${properties.parking} <> 'none'`);
        else conditions.push(ilike(properties.parking, `%${parking}%`));
      }
      if (constructionStatus && constructionStatus !== 'all') {
        conditions.push(eq(properties.constructionStatus, constructionStatus));
      }
      if (waterSupply && waterSupply !== 'all') {
        conditions.push(ilike(properties.waterSupply, `%${waterSupply}%`));
      }
      if (reraStatus && reraStatus !== 'all') {
        conditions.push(eq(properties.reraStatus, reraStatus));
      }
      if (Number.isFinite(floorMin)) conditions.push(gte(properties.floorNumber, floorMin));
      if (vastu) conditions.push(eq(properties.vastuCompliant, true));
      if (loan) conditions.push(eq(properties.loanAvailable, true));
      if (featured) conditions.push(eq(properties.isFeatured, true));
      if (trending) conditions.push(eq(properties.isTrending, true));
      if (verified) conditions.push(eq(properties.isVerified, true));
      if (amenity) {
        conditions.push(sql`${properties.amenities} @> ${JSON.stringify([amenity])}::jsonb`);
      }

      const whereClause = and(...conditions);

      const orderBy =
        sort === 'price_asc'
          ? asc(properties.priceInr)
          : sort === 'price_desc'
            ? desc(properties.priceInr)
            : sort === 'area_desc'
              ? desc(properties.areaSqft)
              : desc(properties.createdAt);

      const [totalRow, rows] = await Promise.all([
        db.select({ count: sql<number>`count(*)::int` }).from(properties).where(whereClause),
        db
          .select({
            id: properties.id,
            title: properties.title,
            slug: properties.slug,
            intent: properties.intent,
            propertyType: properties.propertyType,
            priceInr: properties.priceInr,
            maintenanceInr: properties.maintenanceInr,
            depositInr: properties.depositInr,
            city: properties.city,
            locality: properties.locality,
            state: properties.state,
            latitude: properties.latitude,
            longitude: properties.longitude,
            bhk: properties.bhk,
            bathrooms: properties.bathrooms,
            areaSqft: properties.areaSqft,
            furnishing: properties.furnishing,
            facing: properties.facing,
            parking: properties.parking,
            floorNumber: properties.floorNumber,
            totalFloors: properties.totalFloors,
            constructionStatus: properties.constructionStatus,
            waterSupply: properties.waterSupply,
            reraStatus: properties.reraStatus,
            vastuCompliant: properties.vastuCompliant,
            loanAvailable: properties.loanAvailable,
            amenities: properties.amenities,
            isFeatured: properties.isFeatured,
            isTrending: properties.isTrending,
            isVerified: properties.isVerified,
            isSample: properties.isSample,
            viewsCount: properties.viewsCount,
            createdAt: properties.createdAt,
          })
          .from(properties)
          .where(whereClause)
          .orderBy(orderBy)
          .limit(limit)
          .offset(offset),
      ]);

      const shortlistedIds = new Set<number>();
      if (req.dbUser) {
        const savedRows = await db
          .select({ propertyId: shortlists.propertyId })
          .from(shortlists)
          .where(eq(shortlists.userId, req.dbUser.id));
        savedRows.forEach((s) => shortlistedIds.add(s.propertyId));
      }

      const items = await Promise.all(
        rows.map(async (row) => {
          const media = await db
            .select({ url: propertyMedia.url, caption: propertyMedia.caption })
            .from(propertyMedia)
            .where(eq(propertyMedia.propertyId, row.id))
            .orderBy(propertyMedia.sortOrder)
            .limit(4);
          return {
            ...row,
            images: media,
            isShortlisted: shortlistedIds.has(row.id),
          };
        }),
      );

      res.json({
        items,
        total: totalRow[0]?.count ?? 0,
        page,
        limit,
        totalPages: Math.max(1, Math.ceil((totalRow[0]?.count ?? 0) / limit)),
      });
    } catch (error) {
      console.error('Property search failed:', error);
      res.status(500).json({ error: 'Unable to load properties right now.' });
    }
  });

  // Property Detail (sanitizes owner contact unless unlocked / owner / admin)
  app.get('/api/properties/:id', optionalAuth, async (req: AuthRequest, res) => {
    const id = Number(req.params['id']);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid property id.' });
      return;
    }
    try {
      const [prop] = await db.select().from(properties).where(eq(properties.id, id)).limit(1);
      if (!prop) {
        res.status(404).json({ error: 'Property not found.' });
        return;
      }

      const isAdmin =
        req.dbUser && ['super_admin', 'admin', 'moderator'].includes(req.dbUser.role);
      const isOwner = req.dbUser && req.dbUser.id === prop.ownerId;

      if (prop.status !== 'published' && !isAdmin && !isOwner) {
        res.status(404).json({ error: 'Property is not published.' });
        return;
      }

      // Increment view counter safely
      await db
        .update(properties)
        .set({ viewsCount: sql`${properties.viewsCount} + 1` })
        .where(eq(properties.id, id));

      let isUnlocked = Boolean(isOwner || isAdmin);
      let isShortlisted = false;
      if (req.dbUser) {
        if (!isUnlocked) {
          const unlockRow = await db
            .select({ id: contactUnlocks.id })
            .from(contactUnlocks)
            .where(and(eq(contactUnlocks.userId, req.dbUser.id), eq(contactUnlocks.propertyId, id)))
            .limit(1);
          isUnlocked = unlockRow.length > 0;
        }
        const saved = await db
          .select({ id: shortlists.id })
          .from(shortlists)
          .where(and(eq(shortlists.userId, req.dbUser.id), eq(shortlists.propertyId, id)))
          .limit(1);
        isShortlisted = saved.length > 0;
      }

      const [mediaRows, reviewRows] = await Promise.all([
        db
          .select()
          .from(propertyMedia)
          .where(eq(propertyMedia.propertyId, id))
          .orderBy(propertyMedia.sortOrder),
        db
          .select({
            id: propertyReviews.id,
            rating: propertyReviews.rating,
            comment: propertyReviews.comment,
            authorName: users.fullName,
            createdAt: propertyReviews.createdAt,
          })
          .from(propertyReviews)
          .innerJoin(users, eq(propertyReviews.userId, users.id))
          .where(and(eq(propertyReviews.propertyId, id), eq(propertyReviews.status, 'approved')))
          .orderBy(desc(propertyReviews.createdAt)),
      ]);

      const {
        ownerContactName,
        ownerPhone,
        ownerWhatsapp,
        ownerEmail,
        ...publicFields
      } = prop;

      res.json({
        property: {
          ...publicFields,
          videoUrl: safeUrl(prop.videoUrl),
          media: mediaRows,
          reviews: reviewRows,
          isShortlisted,
          isContactUnlocked: isUnlocked,
          ownerContact: isUnlocked
            ? {
                name: ownerContactName,
                phone: ownerPhone,
                whatsapp: ownerWhatsapp,
                email: ownerEmail,
              }
            : null,
        },
      });
    } catch (error) {
      console.error('Property detail failed:', error);
      res.status(500).json({ error: 'Unable to load property details.' });
    }
  });

  // Create Property Listing (multi-step submit -> pending_review)
  app.post('/api/properties', requireAuth, async (req: AuthRequest, res) => {
    const schema = z.object({
      title: z.string().min(5).max(160),
      intent: z.enum(['buy', 'sell', 'rent', 'lease', 'pg', 'commercial']),
      propertyType: z.string().min(2).max(60),
      priceInr: z.number().positive().max(10000000000),
      maintenanceInr: z.number().min(0).nullable().optional(),
      depositInr: z.number().min(0).nullable().optional(),
      city: z.string().min(2).max(80),
      locality: z.string().min(2).max(120),
      state: z.string().min(2).max(80),
      address: z.string().min(5).max(300),
      latitude: z.number().min(-90).max(90).nullable().optional(),
      longitude: z.number().min(-180).max(180).nullable().optional(),
      bhk: z.number().int().min(0).max(20).nullable().optional(),
      bathrooms: z.number().int().min(0).max(20).nullable().optional(),
      areaSqft: z.number().int().positive().max(500000),
      furnishing: z.enum(['unfurnished', 'semi_furnished', 'fully_furnished']).default('semi_furnished'),
      facing: z.string().max(40).optional(),
      parking: z.string().max(60).optional(),
      floorNumber: z.number().int().min(0).max(200).nullable().optional(),
      totalFloors: z.number().int().min(1).max(200).nullable().optional(),
      constructionStatus: z.enum(['ready_to_move', 'under_construction', 'new_launch']).default('ready_to_move'),
      waterSupply: z.string().max(80).optional(),
      reraStatus: z.enum(['registered', 'applied', 'not_applicable']).default('not_applicable'),
      reraNumber: z.string().max(80).optional(),
      vastuCompliant: z.boolean().default(false),
      loanAvailable: z.boolean().default(false),
      amenities: z.array(z.string().max(60)).max(20).default([]),
      description: z.string().min(15).max(4000),
      videoUrl: z.string().max(500).optional().or(z.literal('')),
      ownerContactName: z.string().min(2).max(120),
      ownerPhone: z.string().min(7).max(24),
      ownerWhatsapp: z.string().min(7).max(24),
      ownerEmail: z.string().email().optional().or(z.literal('')),
      imageUrls: z.array(z.string().max(500)).max(8).default([]),
    });

    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please complete all required listing fields.', details: parsed.error.flatten() });
      return;
    }

    try {
      // Enforce seller listing limit server-side (default Free Listing = 1 active listing unless higher seller plan is active)
      const now = new Date();
      const userRole = req.dbUser!.role;
      const isStaff = ['super_admin', 'admin', 'moderator'].includes(userRole);

      if (!isStaff) {
        const activeSellerSubs = await db
          .select()
          .from(subscriptions)
          .where(
            and(
              eq(subscriptions.userId, req.dbUser!.id),
              eq(subscriptions.planCategory, 'seller'),
              eq(subscriptions.status, 'active'),
              gte(subscriptions.expiresAt, now),
            ),
          )
          .orderBy(desc(subscriptions.expiresAt));

        const existingCountRows = await db
          .select({ count: sql<number>`count(*)::int` })
          .from(properties)
          .where(
            and(
              eq(properties.ownerId, req.dbUser!.id),
              sql`${properties.status} NOT IN ('archived', 'rejected')`,
            ),
          );
        const existingCount = existingCountRows[0]?.count ?? 0;

        let maxAllowed: number | null = 1; // Free Listing default
        if (activeSellerSubs.length > 0) {
          maxAllowed = activeSellerSubs[0].listingsLimit;
        }
        if (maxAllowed !== null && existingCount >= maxAllowed) {
          res.status(403).json({
            error: `Your current seller allowance permits ${maxAllowed} active listing(s). Upgrade your Seller Plan to publish more properties.`,
            code: 'LISTING_LIMIT_REACHED',
          });
          return;
        }
      }

      const policyRow = await db
        .select()
        .from(businessSettings)
        .where(eq(businessSettings.key, 'listing_policy'))
        .limit(1);
      const requireApproval =
        (policyRow[0]?.value?.['requireAdminApproval'] as boolean | undefined) ?? true;

      const { imageUrls, videoUrl, latitude, longitude, maintenanceInr, depositInr, ...rest } =
        parsed.data;
      const slug = `${toSlug(rest.title)}-${Date.now().toString(36)}`;
      const cleanVideo = safeUrl(videoUrl || null);

      const [created] = await db
        .insert(properties)
        .values({
          ...rest,
          ownerId: req.dbUser!.id,
          slug,
          priceInr: String(rest.priceInr),
          maintenanceInr: maintenanceInr !== null && maintenanceInr !== undefined ? String(maintenanceInr) : null,
          depositInr: depositInr !== null && depositInr !== undefined ? String(depositInr) : null,
          latitude: latitude !== null && latitude !== undefined ? String(latitude) : null,
          longitude: longitude !== null && longitude !== undefined ? String(longitude) : null,
          videoUrl: cleanVideo,
          ownerEmail: rest.ownerEmail || null,
          status: requireApproval && !isStaff ? 'pending_review' : 'published',
          publishedAt: requireApproval && !isStaff ? null : new Date(),
          isSample: false,
        })
        .returning();

      const safeImages = imageUrls.map((u) => safeUrl(u)).filter((u): u is string => Boolean(u));
      if (safeImages.length > 0) {
        await db.insert(propertyMedia).values(
          safeImages.map((url, idx) => ({
            propertyId: created.id,
            url,
            mediaType: 'image',
            caption: `${created.title} photo ${idx + 1}`,
            sortOrder: idx,
          })),
        );
      }

      await db.insert(notifications).values({
        userId: req.dbUser!.id,
        title: requireApproval && !isStaff ? 'Listing Submitted for Review' : 'Listing Published',
        message: `"${created.title}" has been submitted${requireApproval && !isStaff ? ' to the moderation queue' : ' and is live'}.`,
        type: 'info',
      });

      res.status(201).json({ property: created });
    } catch (error) {
      console.error('Create property failed:', error);
      res.status(500).json({ error: 'Unable to submit property listing.' });
    }
  });

  // Server-side Atomic Contact Unlock (enforces expiry, BHK restriction & quota)
  app.post('/api/properties/:id/unlock', requireAuth, async (req: AuthRequest, res) => {
    const propertyId = Number(req.params['id']);
    if (!Number.isInteger(propertyId) || propertyId <= 0) {
      res.status(400).json({ error: 'Invalid property id.' });
      return;
    }

    try {
      const outcome = await db.transaction(async (tx) => {
        const [prop] = await tx
          .select()
          .from(properties)
          .where(eq(properties.id, propertyId))
          .limit(1);

        if (!prop || prop.status !== 'published') {
          return { ok: false as const, status: 404, error: 'Published property not found.' };
        }

        const isPrivileged =
          prop.ownerId === req.dbUser!.id ||
          ['super_admin', 'admin', 'moderator'].includes(req.dbUser!.role);

        if (isPrivileged) {
          return {
            ok: true as const,
            alreadyUnlocked: true,
            contact: {
              name: prop.ownerContactName,
              phone: prop.ownerPhone,
              whatsapp: prop.ownerWhatsapp,
              email: prop.ownerEmail,
            },
          };
        }

        const existingUnlock = await tx
          .select()
          .from(contactUnlocks)
          .where(and(eq(contactUnlocks.userId, req.dbUser!.id), eq(contactUnlocks.propertyId, propertyId)))
          .limit(1);

        if (existingUnlock.length > 0) {
          return {
            ok: true as const,
            alreadyUnlocked: true,
            contact: {
              name: prop.ownerContactName,
              phone: prop.ownerPhone,
              whatsapp: prop.ownerWhatsapp,
              email: prop.ownerEmail,
            },
          };
        }

        const now = new Date();
        const activeSubs = await tx
          .select()
          .from(subscriptions)
          .where(
            and(
              eq(subscriptions.userId, req.dbUser!.id),
              eq(subscriptions.planCategory, 'buyer_tenant'),
              eq(subscriptions.status, 'active'),
              gte(subscriptions.expiresAt, now),
            ),
          )
          .orderBy(desc(subscriptions.expiresAt));

        if (activeSubs.length === 0) {
          return {
            ok: false as const,
            status: 403,
            code: 'NO_ACTIVE_PLAN',
            error: 'An active Buyer/Tenant subscription plan is required to unlock direct owner contacts.',
          };
        }

        // Find first eligible active subscription (BHK check + remaining quota)
        const eligibleSub = activeSubs.find((sub) => {
          const hasQuota = sub.contactsLimit === null || sub.contactsUsed < sub.contactsLimit;
          if (!hasQuota) return false;
          if (sub.allowedBhks && Array.isArray(sub.allowedBhks) && sub.allowedBhks.length > 0) {
            if (prop.bhk !== null && !sub.allowedBhks.includes(prop.bhk)) return false;
          }
          return true;
        });

        if (!eligibleSub) {
          return {
            ok: false as const,
            status: 403,
            code: 'PLAN_INELIGIBLE',
            error:
              'Your active subscription either does not cover this BHK configuration or has exhausted its contact limit. Please upgrade your plan.',
          };
        }

        await tx.insert(contactUnlocks).values({
          userId: req.dbUser!.id,
          propertyId,
          subscriptionId: eligibleSub.id,
        });

        await tx
          .update(subscriptions)
          .set({ contactsUsed: sql`${subscriptions.contactsUsed} + 1` })
          .where(eq(subscriptions.id, eligibleSub.id));

        await tx.insert(notifications).values({
          userId: req.dbUser!.id,
          title: 'Owner Contact Unlocked',
          message: `You unlocked direct owner contact for "${prop.title}" (${prop.city}).`,
          type: 'success',
        });

        return {
          ok: true as const,
          alreadyUnlocked: false,
          contact: {
            name: prop.ownerContactName,
            phone: prop.ownerPhone,
            whatsapp: prop.ownerWhatsapp,
            email: prop.ownerEmail,
          },
        };
      });

      if (!outcome.ok) {
        res.status(outcome.status).json({ error: outcome.error, code: (outcome as { code?: string }).code });
        return;
      }
      res.json(outcome);
    } catch (error) {
      console.error('Contact unlock failed:', error);
      res.status(500).json({ error: 'Unable to unlock contact right now.' });
    }
  });

  // Shortlist toggle
  app.post('/api/properties/:id/shortlist', requireAuth, async (req: AuthRequest, res) => {
    const propertyId = Number(req.params['id']);
    if (!Number.isInteger(propertyId) || propertyId <= 0) {
      res.status(400).json({ error: 'Invalid property id.' });
      return;
    }
    try {
      const existing = await db
        .select()
        .from(shortlists)
        .where(and(eq(shortlists.userId, req.dbUser!.id), eq(shortlists.propertyId, propertyId)))
        .limit(1);

      if (existing.length > 0) {
        await db.delete(shortlists).where(eq(shortlists.id, existing[0].id));
        res.json({ shortlisted: false });
      } else {
        await db.insert(shortlists).values({ userId: req.dbUser!.id, propertyId });
        res.json({ shortlisted: true });
      }
    } catch (error) {
      console.error('Shortlist toggle failed:', error);
      res.status(500).json({ error: 'Unable to update shortlist.' });
    }
  });

  // Property Reviews
  app.post('/api/properties/:id/reviews', requireAuth, async (req: AuthRequest, res) => {
    const propertyId = Number(req.params['id']);
    const schema = z.object({
      rating: z.number().int().min(1).max(5),
      comment: z.string().min(5).max(800),
    });
    const parsed = schema.safeParse(req.body);
    if (!Number.isInteger(propertyId) || !parsed.success) {
      res.status(400).json({ error: 'Provide a rating (1–5) and a brief review.' });
      return;
    }
    try {
      const [created] = await db
        .insert(propertyReviews)
        .values({
          propertyId,
          userId: req.dbUser!.id,
          rating: parsed.data.rating,
          comment: parsed.data.comment,
          status: 'approved',
        })
        .returning();
      res.status(201).json({
        review: {
          id: created.id,
          rating: created.rating,
          comment: created.comment,
          authorName: req.dbUser!.fullName,
          createdAt: created.createdAt,
        },
      });
    } catch (error) {
      console.error('Review create failed:', error);
      res.status(500).json({ error: 'Could not save review.' });
    }
  });

  // Property Enquiries (guest or signed-in)
  app.post('/api/properties/:id/enquiries', optionalAuth, async (req: AuthRequest, res) => {
    const propertyId = Number(req.params['id']);
    const schema = z.object({
      name: z.string().min(2).max(120),
      email: z.string().email(),
      phone: z.string().min(7).max(24),
      channel: z.enum(['web', 'whatsapp', 'call']).default('web'),
      message: z.string().min(5).max(1000),
    });
    const parsed = schema.safeParse(req.body);
    if (!Number.isInteger(propertyId) || !parsed.success) {
      res.status(400).json({ error: 'Please complete all enquiry fields.' });
      return;
    }
    try {
      const [created] = await db
        .insert(enquiries)
        .values({
          propertyId,
          userId: req.dbUser?.id ?? null,
          ...parsed.data,
        })
        .returning();
      res.status(201).json({ enquiry: created });
    } catch (error) {
      console.error('Enquiry create failed:', error);
      res.status(500).json({ error: 'Unable to submit enquiry.' });
    }
  });

  // User Dashboard Collections
  app.get('/api/me/shortlists', requireAuth, async (req: AuthRequest, res) => {
    try {
      const rows = await db
        .select({
          id: properties.id,
          title: properties.title,
          intent: properties.intent,
          propertyType: properties.propertyType,
          priceInr: properties.priceInr,
          city: properties.city,
          locality: properties.locality,
          bhk: properties.bhk,
          areaSqft: properties.areaSqft,
          isSample: properties.isSample,
          savedAt: shortlists.createdAt,
        })
        .from(shortlists)
        .innerJoin(properties, eq(shortlists.propertyId, properties.id))
        .where(eq(shortlists.userId, req.dbUser!.id))
        .orderBy(desc(shortlists.createdAt));

      const items = await Promise.all(
        rows.map(async (r) => {
          const media = await db
            .select({ url: propertyMedia.url })
            .from(propertyMedia)
            .where(eq(propertyMedia.propertyId, r.id))
            .orderBy(propertyMedia.sortOrder)
            .limit(1);
          return { ...r, imageUrl: media[0]?.url ?? null };
        }),
      );
      res.json({ items });
    } catch (error) {
      console.error('Shortlists failed:', error);
      res.status(500).json({ error: 'Could not load shortlists.' });
    }
  });

  app.get('/api/me/unlocks', requireAuth, async (req: AuthRequest, res) => {
    try {
      const rows = await db
        .select({
          propertyId: properties.id,
          title: properties.title,
          city: properties.city,
          locality: properties.locality,
          ownerContactName: properties.ownerContactName,
          ownerPhone: properties.ownerPhone,
          ownerWhatsapp: properties.ownerWhatsapp,
          ownerEmail: properties.ownerEmail,
          unlockedAt: contactUnlocks.unlockedAt,
        })
        .from(contactUnlocks)
        .innerJoin(properties, eq(contactUnlocks.propertyId, properties.id))
        .where(eq(contactUnlocks.userId, req.dbUser!.id))
        .orderBy(desc(contactUnlocks.unlockedAt));
      res.json({ items: rows });
    } catch (error) {
      console.error('Unlocks failed:', error);
      res.status(500).json({ error: 'Could not load unlocked contacts.' });
    }
  });

  app.get('/api/me/properties', requireAuth, async (req: AuthRequest, res) => {
    try {
      const rows = await db
        .select()
        .from(properties)
        .where(eq(properties.ownerId, req.dbUser!.id))
        .orderBy(desc(properties.createdAt));
      res.json({ items: rows });
    } catch (error) {
      console.error('My properties failed:', error);
      res.status(500).json({ error: 'Could not load your listings.' });
    }
  });

  app.get('/api/me/transactions', requireAuth, async (req: AuthRequest, res) => {
    try {
      const rows = await db
        .select()
        .from(transactions)
        .where(eq(transactions.userId, req.dbUser!.id))
        .orderBy(desc(transactions.createdAt));
      res.json({ items: rows });
    } catch (error) {
      console.error('My transactions failed:', error);
      res.status(500).json({ error: 'Could not load transaction history.' });
    }
  });

  app.get('/api/me/agreements', requireAuth, async (req: AuthRequest, res) => {
    try {
      const rows = await db
        .select()
        .from(rentalAgreements)
        .where(eq(rentalAgreements.userId, req.dbUser!.id))
        .orderBy(desc(rentalAgreements.createdAt));
      res.json({ items: rows });
    } catch (error) {
      console.error('My agreements failed:', error);
      res.status(500).json({ error: 'Could not load agreements.' });
    }
  });

  app.get('/api/me/notifications', requireAuth, async (req: AuthRequest, res) => {
    try {
      const rows = await db
        .select()
        .from(notifications)
        .where(eq(notifications.userId, req.dbUser!.id))
        .orderBy(desc(notifications.createdAt))
        .limit(50);
      res.json({ items: rows });
    } catch (error) {
      console.error('Notifications failed:', error);
      res.status(500).json({ error: 'Could not load notifications.' });
    }
  });

  app.patch('/api/me/notifications/:id/read', requireAuth, async (req: AuthRequest, res) => {
    const id = Number(req.params['id']);
    if (!Number.isInteger(id)) {
      res.status(400).json({ error: 'Invalid notification id.' });
      return;
    }
    try {
      await db
        .update(notifications)
        .set({ isRead: true })
        .where(and(eq(notifications.id, id), eq(notifications.userId, req.dbUser!.id)));
      res.json({ ok: true });
    } catch (error) {
      console.error('Mark read failed:', error);
      res.status(500).json({ error: 'Unable to update notification.' });
    }
  });

  // Public Plans Catalog
  app.get('/api/plans', async (req, res) => {
    try {
      const category = String(req.query['category'] ?? '').trim();
      const rows = category
        ? await db
            .select()
            .from(plans)
            .where(and(eq(plans.isActive, true), eq(plans.category, category)))
            .orderBy(plans.sortOrder)
        : await db
            .select()
            .from(plans)
            .where(eq(plans.isActive, true))
            .orderBy(plans.category, plans.sortOrder);
      res.json({ plans: rows });
    } catch (error) {
      console.error('Load plans failed:', error);
      res.status(500).json({ error: 'Unable to load plans.' });
    }
  });

  // Server-Side Order Creation (Razorpay) — NEVER trusts client prices
  app.post('/api/payments/create-order', requireAuth, async (req: AuthRequest, res) => {
    const schema = z.object({
      planId: z.number().int().positive(),
      propertyId: z.number().int().positive().nullable().optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid plan selection.' });
      return;
    }

    try {
      const [plan] = await db
        .select()
        .from(plans)
        .where(and(eq(plans.id, parsed.data.planId), eq(plans.isActive, true)))
        .limit(1);

      if (!plan) {
        res.status(404).json({ error: 'Selected plan is no longer available.' });
        return;
      }

      const amountInr = Number(plan.priceInr);

      // Free plan (₹0) activates immediately server-side without payment gateway
      if (amountInr === 0 && plan.category === 'seller') {
        const expiresAt = new Date(Date.now() + plan.validityDays * 86400 * 1000);
        const [sub] = await db
          .insert(subscriptions)
          .values({
            userId: req.dbUser!.id,
            planId: plan.id,
            planCategory: plan.category,
            status: 'active',
            contactsLimit: plan.contactLimit,
            listingsLimit: plan.listingLimit,
            allowedBhks: plan.allowedBhks,
            expiresAt,
          })
          .returning();
        res.json({ activatedFree: true, subscription: sub });
        return;
      }

      const integration = getIntegrationStatus().razorpay;
      if (!integration.configured) {
        const [tx] = await db
          .insert(transactions)
          .values({
            userId: req.dbUser!.id,
            planId: plan.id,
            purpose: plan.category === 'marketing' ? 'marketing' : 'subscription',
            referenceId: parsed.data.propertyId ?? null,
            amountInr: plan.priceInr,
            currency: 'INR',
            gateway: 'razorpay',
            status: 'awaiting_config',
            notes: { planSlug: plan.slug, reason: 'RAZORPAY keys not configured in environment' },
          })
          .returning();

        res.status(503).json({
          code: 'RAZORPAY_NOT_CONFIGURED',
          error:
            'Razorpay live payment keys are not configured yet. Set RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET in server environment secrets to complete checkout.',
          transaction: tx,
          planName: plan.name,
          amountInr,
        });
        return;
      }

      const receipt = `fp_${plan.id}_${Date.now()}`;
      const order = await createRazorpayOrder({
        amountInr,
        receipt,
        notes: {
          userId: String(req.dbUser!.id),
          planId: String(plan.id),
          category: plan.category,
        },
      });

      const [tx] = await db
        .insert(transactions)
        .values({
          userId: req.dbUser!.id,
          planId: plan.id,
          purpose: plan.category === 'marketing' ? 'marketing' : 'subscription',
          referenceId: parsed.data.propertyId ?? null,
          amountInr: plan.priceInr,
          currency: 'INR',
          gateway: 'razorpay',
          gatewayOrderId: order.id,
          status: 'created',
        })
        .returning();

      res.json({
        razorpayKeyId: integration.keyIdPublic,
        orderId: order.id,
        amountPaise: order.amount,
        currency: order.currency,
        transactionId: tx.id,
        planName: plan.name,
      });
    } catch (error) {
      console.error('Create order failed:', error);
      res.status(500).json({ error: 'Unable to initialize payment order.' });
    }
  });

  // Server-side Razorpay HMAC-SHA256 Payment Verification & Entitlement Activation
  app.post('/api/payments/verify', requireAuth, async (req: AuthRequest, res) => {
    const schema = z.object({
      transactionId: z.number().int().positive(),
      razorpayOrderId: z.string().min(4),
      razorpayPaymentId: z.string().min(4),
      razorpaySignature: z.string().min(8),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid verification payload.' });
      return;
    }

    try {
      const valid = verifyRazorpaySignature({
        orderId: parsed.data.razorpayOrderId,
        paymentId: parsed.data.razorpayPaymentId,
        signature: parsed.data.razorpaySignature,
      });
      if (!valid) {
        res.status(400).json({ error: 'Payment signature verification failed.' });
        return;
      }

      const result = await db.transaction(async (tx) => {
        const [txn] = await tx
          .select()
          .from(transactions)
          .where(
            and(
              eq(transactions.id, parsed.data.transactionId),
              eq(transactions.userId, req.dbUser!.id),
              eq(transactions.gatewayOrderId, parsed.data.razorpayOrderId),
            ),
          )
          .limit(1);

        if (!txn) {
          return { ok: false as const, error: 'Transaction record not found.' };
        }
        if (txn.status === 'paid') {
          return { ok: true as const, alreadyVerified: true };
        }

        await tx
          .update(transactions)
          .set({
            status: 'paid',
            gatewayPaymentId: parsed.data.razorpayPaymentId,
            signatureVerified: true,
            updatedAt: new Date(),
          })
          .where(eq(transactions.id, txn.id));

        if (txn.purpose === 'subscription' && txn.planId) {
          const [plan] = await tx.select().from(plans).where(eq(plans.id, txn.planId)).limit(1);
          if (plan) {
            const expiresAt = new Date(Date.now() + plan.validityDays * 86400 * 1000);
            await tx.insert(subscriptions).values({
              userId: req.dbUser!.id,
              planId: plan.id,
              planCategory: plan.category,
              status: 'active',
              contactsLimit: plan.contactLimit,
              listingsLimit: plan.listingLimit,
              allowedBhks: plan.allowedBhks,
              expiresAt,
              transactionId: txn.id,
            });
          }
        } else if (txn.purpose === 'marketing' && txn.planId) {
          const [plan] = await tx.select().from(plans).where(eq(plans.id, txn.planId)).limit(1);
          if (plan) {
            await tx.insert(marketingOrders).values({
              userId: req.dbUser!.id,
              propertyId: txn.referenceId,
              planId: plan.id,
              packageName: plan.name,
              amountInr: plan.priceInr,
              status: 'paid',
              transactionId: txn.id,
            });
          }
        }

        await tx.insert(notifications).values({
          userId: req.dbUser!.id,
          title: 'Payment Verified',
          message: `Your payment (${parsed.data.razorpayPaymentId}) has been verified and activated.`,
          type: 'success',
        });

        return { ok: true as const, alreadyVerified: false };
      });

      if (!result.ok) {
        res.status(404).json({ error: result.error });
        return;
      }
      res.json(result);
    } catch (error) {
      console.error('Payment verify failed:', error);
      res.status(500).json({ error: 'Payment verification error.' });
    }
  });

  app.post('/api/webhooks/razorpay', async (req, res) => {
    const signature = String(req.headers['x-razorpay-signature'] ?? '');
    const raw = Buffer.isBuffer(req.body) ? req.body.toString('utf8') : '';
    if (!verifyRazorpayWebhookSignature(raw, signature)) {
      res.status(401).json({ error: 'Invalid webhook signature.' });
      return;
    }
    res.json({ received: true });
  });

  // Rental Agreements & PDF Generation
  app.get('/api/agreements/templates', async (_req, res) => {
    try {
      const rows = await db
        .select({
          id: legalTemplates.id,
          name: legalTemplates.name,
          packageTier: legalTemplates.packageTier,
          priceInr: legalTemplates.priceInr,
          version: legalTemplates.version,
          clausesSummary: legalTemplates.clausesSummary,
        })
        .from(legalTemplates)
        .where(eq(legalTemplates.approvalStatus, 'approved'))
        .orderBy(legalTemplates.priceInr);
      res.json({ templates: rows });
    } catch (error) {
      console.error('Agreement templates failed:', error);
      res.status(500).json({ error: 'Could not load legal templates.' });
    }
  });

  app.post('/api/agreements', requireAuth, async (req: AuthRequest, res) => {
    const schema = z.object({
      templateId: z.number().int().positive(),
      landlordName: z.string().min(2).max(120),
      landlordAddress: z.string().min(5).max(300),
      tenantName: z.string().min(2).max(120),
      tenantAddress: z.string().min(5).max(300),
      propertyAddress: z.string().min(5).max(300),
      city: z.string().min(2).max(80),
      monthlyRentInr: z.number().positive(),
      securityDepositInr: z.number().min(0),
      leaseMonths: z.number().int().min(1).max(60).default(11),
      startDate: z.string().min(8).max(20),
      specialTerms: z.string().max(2000).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please complete all rental agreement fields.' });
      return;
    }

    try {
      const [tpl] = await db
        .select()
        .from(legalTemplates)
        .where(
          and(
            eq(legalTemplates.id, parsed.data.templateId),
            eq(legalTemplates.approvalStatus, 'approved'),
          ),
        )
        .limit(1);

      if (!tpl) {
        res.status(404).json({ error: 'Selected administrator-approved template not found.' });
        return;
      }

      const documentNumber = `FP-RA-${Date.now().toString(36).toUpperCase()}`;
      const rzpConfigured = getIntegrationStatus().razorpay.configured;

      const [agreement] = await db
        .insert(rentalAgreements)
        .values({
          userId: req.dbUser!.id,
          templateId: tpl.id,
          packageTier: tpl.packageTier,
          priceInr: tpl.priceInr,
          landlordName: parsed.data.landlordName,
          landlordAddress: parsed.data.landlordAddress,
          tenantName: parsed.data.tenantName,
          tenantAddress: parsed.data.tenantAddress,
          propertyAddress: parsed.data.propertyAddress,
          city: parsed.data.city,
          monthlyRentInr: String(parsed.data.monthlyRentInr),
          securityDepositInr: String(parsed.data.securityDepositInr),
          leaseMonths: parsed.data.leaseMonths,
          startDate: parsed.data.startDate,
          specialTerms: parsed.data.specialTerms || null,
          status: rzpConfigured ? 'pending_payment' : 'in_review',
          documentNumber,
        })
        .returning();

      await db.insert(notifications).values({
        userId: req.dbUser!.id,
        title: 'Rental Agreement Draft Ready',
        message: `Draft ${documentNumber} (${tpl.packageTier.toUpperCase()}) is saved under your Documents and ready for PDF download.`,
        type: 'info',
      });

      res.status(201).json({
        agreement,
        paymentNote: rzpConfigured
          ? null
          : 'Razorpay keys are not configured yet; draft PDF generation is available for preview while payment stays pending manual fulfillment.',
      });
    } catch (error) {
      console.error('Create agreement failed:', error);
      res.status(500).json({ error: 'Could not create rental agreement request.' });
    }
  });

  app.get('/api/agreements/:id/pdf', requireAuth, async (req: AuthRequest, res) => {
    const id = Number(req.params['id']);
    if (!Number.isInteger(id)) {
      res.status(400).json({ error: 'Invalid agreement id.' });
      return;
    }
    try {
      const [agreement] = await db
        .select()
        .from(rentalAgreements)
        .where(eq(rentalAgreements.id, id))
        .limit(1);

      if (!agreement) {
        res.status(404).json({ error: 'Agreement not found.' });
        return;
      }

      const isAdmin = ['super_admin', 'admin', 'moderator'].includes(req.dbUser!.role);
      if (agreement.userId !== req.dbUser!.id && !isAdmin) {
        res.status(403).json({ error: 'Access denied.' });
        return;
      }

      const [tpl] = await db
        .select()
        .from(legalTemplates)
        .where(eq(legalTemplates.id, agreement.templateId))
        .limit(1);

      const pdfBuffer = await generateRentalAgreementPdf({
        documentNumber: agreement.documentNumber,
        packageTier: agreement.packageTier,
        templateName: tpl?.name ?? 'Residential Rental Agreement',
        templateBody: tpl?.bodyTemplate ?? '',
        landlordName: agreement.landlordName,
        landlordAddress: agreement.landlordAddress,
        tenantName: agreement.tenantName,
        tenantAddress: agreement.tenantAddress,
        propertyAddress: agreement.propertyAddress,
        city: agreement.city,
        monthlyRentInr: agreement.monthlyRentInr,
        securityDepositInr: agreement.securityDepositInr,
        leaseMonths: agreement.leaseMonths,
        startDate: agreement.startDate,
        specialTerms: agreement.specialTerms,
        createdAt: agreement.createdAt,
      });

      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="${agreement.documentNumber}.pdf"`,
      );
      res.send(pdfBuffer);
    } catch (error) {
      console.error('PDF generation failed:', error);
      res.status(500).json({ error: 'Could not generate rental agreement PDF.' });
    }
  });

  // Home Services Directory & Enquiries
  app.get('/api/services', async (req, res) => {
    try {
      const category = String(req.query['category'] ?? '').trim();
      const city = String(req.query['city'] ?? '').trim();
      const conds = [eq(serviceProviders.isActive, true)];
      if (category && category !== 'all') conds.push(eq(serviceProviders.category, category));
      if (city) conds.push(ilike(serviceProviders.city, `%${city}%`));

      const rows = await db
        .select()
        .from(serviceProviders)
        .where(and(...conds))
        .orderBy(serviceProviders.category, serviceProviders.businessName);
      res.json({ services: rows });
    } catch (error) {
      console.error('Services load failed:', error);
      res.status(500).json({ error: 'Unable to load home services.' });
    }
  });

  app.post('/api/services/enquiries', optionalAuth, async (req: AuthRequest, res) => {
    const schema = z.object({
      providerId: z.number().int().positive().nullable().optional(),
      category: z.string().min(2).max(60),
      customerName: z.string().min(2).max(120),
      phone: z.string().min(7).max(24),
      city: z.string().min(2).max(80),
      details: z.string().min(5).max(1000),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please complete all service enquiry fields.' });
      return;
    }
    try {
      const [created] = await db
        .insert(serviceEnquiries)
        .values({
          ...parsed.data,
          providerId: parsed.data.providerId ?? null,
          userId: req.dbUser?.id ?? null,
        })
        .returning();
      res.status(201).json({ enquiry: created });
    } catch (error) {
      console.error('Service enquiry failed:', error);
      res.status(500).json({ error: 'Could not submit service enquiry.' });
    }
  });

  // Server-side Gemini AI Property Assistant
  app.post('/api/ai/chat', async (req, res) => {
    const schema = z.object({
      messages: z
        .array(
          z.object({
            role: z.enum(['user', 'assistant']),
            text: z.string().min(1).max(2000),
          }),
        )
        .min(1)
        .max(20),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please provide a valid prompt message.' });
      return;
    }
    try {
      const result = await runPropertyAssistant(parsed.data.messages);
      res.json(result);
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Assistant error';
      if (msg === 'GEMINI_NOT_CONFIGURED') {
        res.status(503).json({
          error:
            'GEMINI_API_KEY is not configured on the server. Add it in Settings → Secrets to activate the AI Property Assistant.',
          code: 'GEMINI_NOT_CONFIGURED',
        });
        return;
      }
      console.error('AI Assistant error:', error);
      res.status(500).json({ error: 'AI Property Assistant encountered an error. Please try again.' });
    }
  });

  // Register Super Admin routes
  registerAdminRoutes(app);

  // Vite middleware in dev, static serving in production
  const isProd = process.env['NODE_ENV'] === 'production';
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const port = Number(process.env['PORT'] ?? 3000);
  app.listen(port, '0.0.0.0', () => {
    console.log(`FreeProperty.in server running on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});
