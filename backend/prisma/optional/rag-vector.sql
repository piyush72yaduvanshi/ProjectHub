-- Explicit optional provisioning after core migrations, PostgreSQL 16 + pgvector.
-- Execute as the database owner in a reviewed environment; do not expose this schema to customers.
CREATE EXTENSION IF NOT EXISTS vector WITH SCHEMA public;
CREATE SCHEMA IF NOT EXISTS projecthub_vector;
REVOKE ALL ON SCHEMA projecthub_vector FROM PUBLIC;
CREATE TABLE IF NOT EXISTS projecthub_vector.evidence_embeddings (
 company_id uuid NOT NULL,
 project_id uuid NOT NULL,
 actor_id uuid NOT NULL,
 model text NOT NULL CHECK (model = 'text-embedding-3-small'),
 digest text NOT NULL CHECK (digest ~ '^[0-9a-f]{64}$'),
 embedding public.vector(1536) NOT NULL,
 expires_at timestamptz NOT NULL,
 PRIMARY KEY (company_id,project_id,actor_id,model,digest),
 FOREIGN KEY (company_id,project_id) REFERENCES public.projects("companyId",id) ON DELETE CASCADE,
 FOREIGN KEY (company_id,actor_id) REFERENCES public.users("companyId",id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS evidence_embeddings_expiry_idx ON projecthub_vector.evidence_embeddings(expires_at);
-- The scoped primary-key index is used to constrain eligible rows before exact pgvector
-- cosine ranking; no unfiltered ANN retrieval or cross-tenant index scan is required.
REVOKE ALL ON TABLE projecthub_vector.evidence_embeddings FROM PUBLIC;
