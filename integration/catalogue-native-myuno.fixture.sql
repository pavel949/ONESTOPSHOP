-- Disposable native-column fixture only; not a production migration.
CREATE TABLE public.providers (
 id uuid PRIMARY KEY, name text NOT NULL, user_id uuid, business_category text DEFAULT 'services',
 commission_rate numeric DEFAULT 10, is_active boolean DEFAULT true, is_verified boolean DEFAULT false,
 approval_status text DEFAULT 'pending', created_by_uno_team boolean DEFAULT false,
 city_id uuid, booking_flow text DEFAULT 'call_provider', is_demo boolean DEFAULT false,
 stripe_account_id text, stripe_charges_enabled boolean NOT NULL DEFAULT false,
 stripe_payouts_enabled boolean NOT NULL DEFAULT false, stripe_onboarded_at timestamptz
);
CREATE TABLE public.services (
 id uuid PRIMARY KEY, provider_id uuid NOT NULL REFERENCES public.providers(id),
 name_en text NOT NULL, name_ru text NOT NULL, description_en text, description_ru text,
 price numeric,currency text,commission_rate numeric,is_active boolean DEFAULT true,is_verified boolean DEFAULT false,
 approval_status text DEFAULT 'approved',created_by_uno_team boolean DEFAULT false,availability_mode text DEFAULT 'request',
 category_id uuid, location_id uuid, booking_flow text DEFAULT 'call_provider'
);
CREATE TABLE catalogue_hub_private.native_receipts(
 key text PRIMARY KEY,supplier_id text NOT NULL,provider_id uuid NOT NULL,service_id uuid UNIQUE NOT NULL,
 version bigint NOT NULL,digest text NOT NULL
);
REVOKE ALL ON public.providers,public.services,catalogue_hub_private.native_receipts FROM PUBLIC;
GRANT SELECT,INSERT ON public.providers,public.services,catalogue_hub_private.native_receipts TO catalogue_hub_worker;
-- Only service text and receipt revision may be refreshed by this test worker.
GRANT UPDATE(name_en,name_ru,description_en,description_ru) ON public.services TO catalogue_hub_worker;
GRANT UPDATE(version,digest) ON catalogue_hub_private.native_receipts TO catalogue_hub_worker;
GRANT SELECT ON public.providers,public.services TO anon,authenticated;
ALTER TABLE public.providers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.services ENABLE ROW LEVEL SECURITY;
ALTER TABLE catalogue_hub_private.native_receipts ENABLE ROW LEVEL SECURITY;
ALTER TABLE catalogue_hub_private.native_receipts FORCE ROW LEVEL SECURITY;
CREATE POLICY worker_native_provider ON public.providers TO catalogue_hub_worker USING(true) WITH CHECK(true);
CREATE POLICY worker_native_service ON public.services TO catalogue_hub_worker USING(true) WITH CHECK(true);
CREATE POLICY worker_native_receipt ON catalogue_hub_private.native_receipts TO catalogue_hub_worker USING(true) WITH CHECK(true);
CREATE VIEW public.public_provider_catalog AS SELECT id,name FROM public.providers WHERE is_active IS TRUE AND approval_status='approved';
CREATE VIEW public.public_service_catalog AS SELECT s.id,s.name_en FROM public.services s JOIN public.public_provider_catalog p ON p.id=s.provider_id WHERE s.is_active IS TRUE AND s.approval_status='approved';
GRANT SELECT ON public.public_provider_catalog,public.public_service_catalog TO anon,authenticated;
