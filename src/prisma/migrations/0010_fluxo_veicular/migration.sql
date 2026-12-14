BEGIN;

ALTER TABLE "dispositivos" ADD COLUMN "faixa" TEXT NOT NULL DEFAULT '1'
  CHECK (char_length(trim("faixa")) BETWEEN 1 AND 64);

-- Não converter as observações da Z03 em decisões ou evidências de acesso.
CREATE TABLE "leituras_veiculares" (
  "id" TEXT PRIMARY KEY,
  "dispositivoId" TEXT NOT NULL REFERENCES "dispositivos"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "simulado" BOOLEAN NOT NULL,
  "eventoId" TEXT NOT NULL,
  "pontoId" TEXT NOT NULL REFERENCES "pontos"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "faixa" TEXT NOT NULL,
  "sentido" "Sentido" NOT NULL CHECK ("sentido" IN ('ENTRADA', 'SAIDA')),
  "origemEm" TIMESTAMP(3) NOT NULL,
  "recebidoEm" TIMESTAMP(3) NOT NULL,
  "tipo" "AcessoTipo" NOT NULL,
  "placa" TEXT,
  "veiculoId" TEXT REFERENCES "veiculos"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "tagId" TEXT REFERENCES "tags_veiculo"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "acessoId" TEXT UNIQUE REFERENCES "acessos"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "resultado" TEXT NOT NULL CHECK ("resultado" IN
    ('OBSERVADO', 'NAO_CADASTRADO', 'FALHA_OCR', 'CORRELACIONADO', 'DIVERGENCIA')),
  "parId" TEXT UNIQUE REFERENCES "leituras_veiculares"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CHECK (("tipo" = 'TAG' AND "acessoId" IS NOT NULL) OR
         ("tipo" = 'PLACA' AND "acessoId" IS NULL AND "tagId" IS NULL)),
  CHECK (("parId" IS NOT NULL) = ("resultado" IN ('CORRELACIONADO', 'DIVERGENCIA'))),
  CHECK ("parId" <> "id"),
  UNIQUE ("dispositivoId", "simulado", "eventoId")
);

CREATE INDEX "leituras_veiculares_pontoId_faixa_simulado_sentido_origemEm_idx"
  ON "leituras_veiculares" ("pontoId", "faixa", "simulado", "sentido", "origemEm");
CREATE INDEX "leituras_veiculares_recebidoEm_id_idx" ON "leituras_veiculares" ("recebidoEm", "id");

CREATE TABLE "fotos_veiculares" (
  "leituraId" TEXT PRIMARY KEY REFERENCES "leituras_veiculares"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "jpeg" BYTEA NOT NULL
);

COMMIT;
