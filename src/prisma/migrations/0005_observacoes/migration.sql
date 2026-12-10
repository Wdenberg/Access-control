BEGIN;

-- A chave única existente impede a fusão silenciosa de placas legadas equivalentes.
UPDATE "veiculos" SET "placa" = upper(replace(trim("placa"), '-', ''))
WHERE "placa" ~* '^ *[a-z]{3}-?[0-9][a-z0-9][0-9]{2} *$'
  AND "placa" <> upper(replace(trim("placa"), '-', ''));

CREATE TABLE "observacoes_veiculares_simuladas" (
  "id" TEXT PRIMARY KEY,
  "dispositivoId" TEXT NOT NULL REFERENCES "dispositivos"("id") ON UPDATE CASCADE,
  "eventoExterno" TEXT NOT NULL,
  "pontoId" TEXT NOT NULL REFERENCES "pontos"("id") ON UPDATE CASCADE,
  "faixa" TEXT NOT NULL,
  "tipo" "AcessoTipo" NOT NULL CHECK ("tipo" IN ('TAG', 'PLACA')),
  "valor" TEXT,
  "veiculoId" TEXT,
  "horarioOrigem" TIMESTAMP(3) NOT NULL,
  "horarioRecebimento" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "resultado" TEXT NOT NULL,
  "parId" TEXT UNIQUE REFERENCES "observacoes_veiculares_simuladas"("id"),
  UNIQUE ("dispositivoId", "eventoExterno")
);
CREATE INDEX "observacoes_veiculares_simuladas_pontoId_faixa_horarioOrigem_idx"
ON "observacoes_veiculares_simuladas" ("pontoId", "faixa", "horarioOrigem");

COMMIT;
