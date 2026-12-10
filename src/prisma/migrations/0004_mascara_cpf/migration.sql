-- Recalcular também os DTOs desnormalizados das pessoas criadas com a máscara antiga.
WITH documentos AS (
  SELECT id, regexp_replace(cpf, '[^0-9]', '', 'g') AS digitos FROM pessoas
), mascaras AS (
  SELECT id, CASE WHEN length(digitos) = 11
    THEN '***.' || substr(digitos, 4, 3) || '.' || substr(digitos, 7, 3) || '-**'
    END AS mascara FROM documentos
)
UPDATE pessoas p SET "cpfMascarado" = m.mascara
FROM mascaras m WHERE p.id = m.id AND p."cpfMascarado" IS DISTINCT FROM m.mascara;
