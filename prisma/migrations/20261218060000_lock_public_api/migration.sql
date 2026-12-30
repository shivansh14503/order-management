-- Keep portal data out of Supabase's public Data API.
--
-- Supabase exposes the "public" schema over HTTP to anyone holding the
-- publishable key (roles "anon" and "authenticated"). The portal never uses
-- that API: it talks to Postgres directly as the table owner, which bypasses
-- RLS. So we turn RLS on with no policies (deny all over the API) and also
-- remove the API roles' grants, now and for tables created later.
--
-- On plain Postgres (local dev, CI) the Supabase roles don't exist, so the
-- grant changes are skipped; enabling RLS is harmless for the table owner.

DO $$
DECLARE
  t record;
BEGIN
  FOR t IN SELECT tablename FROM pg_tables WHERE schemaname = 'public' LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t.tablename);
  END LOOP;

  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon')
     AND EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon, authenticated;
    REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM anon, authenticated;
    REVOKE ALL ON ALL FUNCTIONS IN SCHEMA public FROM anon, authenticated;
    ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON TABLES FROM anon, authenticated;
    ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON SEQUENCES FROM anon, authenticated;
    ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON FUNCTIONS FROM anon, authenticated;
  END IF;
END
$$;
