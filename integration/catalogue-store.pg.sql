-- TEST-ONLY schema for a disposable catalogue_hub_test PostgreSQL database.
-- No production migration. The test bootstrap must create the named roles.
BEGIN;
CREATE SCHEMA catalogue_hub_private;
REVOKE ALL ON SCHEMA catalogue_hub_private FROM PUBLIC;
CREATE TABLE catalogue_hub_private.principals (
 actor_id text PRIMARY KEY, active boolean NOT NULL, roles text[] NOT NULL,
 channels text[] NOT NULL, suppliers text[] NOT NULL
);
CREATE TABLE catalogue_hub_private.drafts (
 key text PRIMARY KEY, record jsonb NOT NULL
);
CREATE TABLE catalogue_hub_private.revisions (
 key text NOT NULL, version bigint NOT NULL, record jsonb NOT NULL, PRIMARY KEY(key,version)
);
CREATE TABLE catalogue_hub_private.decisions (
 key text NOT NULL, version bigint NOT NULL, record jsonb NOT NULL, PRIMARY KEY(key,version)
);
CREATE TABLE catalogue_hub_private.audit (
 key text NOT NULL, version bigint NOT NULL, digest text NOT NULL, action text NOT NULL, PRIMARY KEY(key,version)
);
CREATE TABLE catalogue_hub_private.failures (
 channel text NOT NULL, key text, code text NOT NULL, created_at timestamptz NOT NULL DEFAULT now()
);
REVOKE ALL ON ALL TABLES IN SCHEMA catalogue_hub_private FROM PUBLIC;
GRANT USAGE ON SCHEMA catalogue_hub_private TO catalogue_hub_worker;
GRANT SELECT ON catalogue_hub_private.principals TO catalogue_hub_worker;
GRANT SELECT,INSERT,UPDATE ON catalogue_hub_private.drafts TO catalogue_hub_worker;
GRANT SELECT,INSERT ON catalogue_hub_private.revisions,catalogue_hub_private.decisions,catalogue_hub_private.audit TO catalogue_hub_worker;
GRANT INSERT ON catalogue_hub_private.failures TO catalogue_hub_worker;
DO $$ DECLARE t text; BEGIN
 FOR t IN SELECT unnest(ARRAY['principals','drafts','revisions','decisions','audit','failures']) LOOP
  EXECUTE format('ALTER TABLE catalogue_hub_private.%I ENABLE ROW LEVEL SECURITY',t);
  EXECUTE format('ALTER TABLE catalogue_hub_private.%I FORCE ROW LEVEL SECURITY',t);
  EXECUTE format('CREATE POLICY worker_boundary ON catalogue_hub_private.%I TO catalogue_hub_worker USING (true) WITH CHECK (true)',t);
 END LOOP;
END $$;
COMMIT;
