BEGIN;
ALTER TABLE "refresh_tokens" ADD COLUMN "sessionId" TEXT;

-- Tokens legados eram JWTs persistidos integralmente. Associe-os à sessão
-- original antes de substituir os valores por hashes SHA-256.
CREATE FUNCTION pg_temp.legacy_session_id(token text) RETURNS text
LANGUAGE plpgsql AS $$
DECLARE
    segment text := translate(split_part(token, '.', 2), '-_', '+/');
BEGIN
    RETURN convert_from(decode(rpad(segment, (length(segment) + 3) / 4 * 4, '='), 'base64'), 'UTF8')::jsonb ->> 'sessionId';
EXCEPTION WHEN data_exception THEN
    RETURN NULL;
END;
$$;

UPDATE "refresh_tokens" r SET "sessionId" = s.id
FROM "sessoes" s
WHERE s.id = pg_temp.legacy_session_id(r."tokenHash") AND s."usuarioId" = r."usuarioId";
-- Uma credencial órfã ou ilegível já não identificava uma sessão válida.
DELETE FROM "refresh_tokens" WHERE "sessionId" IS NULL;
UPDATE "refresh_tokens" SET "tokenHash" = encode(sha256(convert_to("tokenHash", 'UTF8')), 'hex');
UPDATE "sessoes" SET "tokenHash" = encode(sha256(convert_to("tokenHash", 'UTF8')), 'hex'),
    "expiraEm" = LEAST("expiraEm", "criadoEm" + INTERVAL '168 hours');
ALTER TABLE "refresh_tokens" ALTER COLUMN "sessionId" SET NOT NULL;
ALTER TABLE "refresh_tokens" ADD CONSTRAINT "refresh_tokens_sessionId_fkey"
    FOREIGN KEY ("sessionId") REFERENCES "sessoes"(id) ON DELETE CASCADE ON UPDATE CASCADE;
CREATE INDEX "refresh_tokens_sessionId_idx" ON "refresh_tokens"("sessionId");
COMMIT;
