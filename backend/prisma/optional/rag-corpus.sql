-- Optional expansion, AFTER rag-vector.sql. Review index build cost before enabling corpus mode.
CREATE INDEX IF NOT EXISTS evidence_embeddings_hnsw_idx
ON projecthub_vector.evidence_embeddings USING hnsw (embedding public.vector_cosine_ops);

-- Dedicated retention job can be granted EXECUTE without reading evidence vectors.
CREATE OR REPLACE FUNCTION projecthub_vector.purge_expired_embeddings(batch_size integer DEFAULT 1000)
RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog
AS $$
DECLARE removed integer;
BEGIN
 IF batch_size IS NULL OR batch_size < 1 OR batch_size > 1000 THEN
   RAISE EXCEPTION 'Invalid retention batch size';
 END IF;
 WITH expired AS (
   SELECT ctid FROM projecthub_vector.evidence_embeddings
   WHERE expires_at <= now() ORDER BY expires_at
   LIMIT batch_size FOR UPDATE SKIP LOCKED
 ), deleted AS (
   DELETE FROM projecthub_vector.evidence_embeddings e
   USING expired WHERE e.ctid = expired.ctid RETURNING 1
 )
 SELECT count(*)::integer INTO removed FROM deleted;
 RETURN removed;
END;
$$;
REVOKE ALL ON FUNCTION projecthub_vector.purge_expired_embeddings(integer) FROM PUBLIC;
