BEGIN;

-- Bloqueia escritas entre a verificação de colisões e a atualização.
LOCK TABLE "usuarios" IN SHARE ROW EXCLUSIVE MODE;

-- Os caracteres de borda são os mesmos de String.trim(). O cadastro aceita
-- endereços ASCII e usa minúsculas independentemente do locale do servidor.
CREATE TEMP TABLE emails_normalizados ON COMMIT DROP AS
SELECT "id", lower(btrim("email",
    U&'\0009\000a\000b\000c\000d\0020\00a0\1680\2000\2001\2002\2003\2004\2005\2006\2007\2008\2009\200a\2028\2029\202f\205f\3000\feff'
) COLLATE "C") AS email
FROM "usuarios";

DO $$
DECLARE
    grupos text;
BEGIN
    SELECT string_agg(ids, '; ' ORDER BY ids) INTO grupos
    FROM (
        SELECT string_agg("id", ', ' ORDER BY "id") AS ids
        FROM emails_normalizados
        GROUP BY email
        HAVING count(*) > 1
    ) AS colisoes;
    IF grupos IS NOT NULL THEN
        RAISE EXCEPTION 'Contas com e-mails convergentes. Resolva os grupos de IDs: %', grupos;
    END IF;
END $$;

UPDATE "usuarios" AS u
SET "email" = n.email, "atualizadoEm" = CURRENT_TIMESTAMP
FROM emails_normalizados AS n
WHERE u."id" = n."id" AND u."email" <> n.email;

COMMIT;
