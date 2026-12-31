-- FreeProperty.in — Portable Supabase PostgreSQL Migration & RLS Policies
-- Apply in Supabase SQL Editor when migrating off managed Cloud SQL.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- Example RLS baseline (enable on all tables holding user-owned or private records):
ALTER TABLE IF EXISTS public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.auth_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.properties ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.property_media ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.property_reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.shortlists ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.contact_unlocks ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.enquiries ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.legal_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.rental_agreements ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.service_providers ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.service_enquiries ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.marketing_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.whatsapp_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.business_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.audit_logs ENABLE ROW LEVEL SECURITY;

-- Public read policies (owner contact columns should be served via SECURITY DEFINER RPC or server API)
CREATE POLICY "public_read_published_properties"
  ON public.properties FOR SELECT
  USING (status = 'published');

CREATE POLICY "public_read_active_plans"
  ON public.plans FOR SELECT
  USING (is_active = true);

CREATE POLICY "public_read_active_service_providers"
  ON public.service_providers FOR SELECT
  USING (is_active = true);

CREATE POLICY "public_read_approved_templates"
  ON public.legal_templates FOR SELECT
  USING (approval_status = 'approved');

-- Owner-scoped policies mapped to Supabase auth.uid()
CREATE POLICY "users_read_own_profile"
  ON public.users FOR SELECT
  USING (uid = auth.uid()::text);

CREATE POLICY "users_manage_own_shortlists"
  ON public.shortlists FOR ALL
  USING (EXISTS (SELECT 1 FROM public.users u WHERE u.id = shortlists.user_id AND u.uid = auth.uid()::text));

CREATE POLICY "users_read_own_subscriptions"
  ON public.subscriptions FOR SELECT
  USING (EXISTS (SELECT 1 FROM public.users u WHERE u.id = subscriptions.user_id AND u.uid = auth.uid()::text));

CREATE POLICY "users_read_own_transactions"
  ON public.transactions FOR SELECT
  USING (EXISTS (SELECT 1 FROM public.users u WHERE u.id = transactions.user_id AND u.uid = auth.uid()::text));

CREATE POLICY "users_read_own_unlocks"
  ON public.contact_unlocks FOR SELECT
  USING (EXISTS (SELECT 1 FROM public.users u WHERE u.id = contact_unlocks.user_id AND u.uid = auth.uid()::text));

CREATE POLICY "users_read_own_agreements"
  ON public.rental_agreements FOR SELECT
  USING (EXISTS (SELECT 1 FROM public.users u WHERE u.id = rental_agreements.user_id AND u.uid = auth.uid()::text));

CREATE POLICY "users_read_own_notifications"
  ON public.notifications FOR SELECT
  USING (EXISTS (SELECT 1 FROM public.users u WHERE u.id = notifications.user_id AND u.uid = auth.uid()::text));
