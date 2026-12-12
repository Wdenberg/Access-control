BEGIN;

ALTER TABLE "dispositivos"
  ADD COLUMN "responsavelAcionamento" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "ultimaAtividadeSimulada" TIMESTAMP(3),
  ADD COLUMN "estadoComunicacaoSimulada" TEXT CHECK ("estadoComunicacaoSimulada" IN ('ONLINE', 'TIMEOUT')),
  ADD CONSTRAINT "lpr_somente_observacao" CHECK (NOT ("responsavelAcionamento" AND "tipo" = 'HIKVISION_LPR'));

CREATE UNIQUE INDEX "dispositivos_acionador_ativo_por_ponto"
  ON "dispositivos" ("pontoId") WHERE "responsavelAcionamento" AND "ativo";

-- Aproveita a atividade fictícia que a versão anterior já havia registrado.
UPDATE "dispositivos" AS d
SET "ultimaAtividadeSimulada" = o.ultima, "estadoComunicacaoSimulada" = 'ONLINE'
FROM (
  SELECT "dispositivoId", MAX("horarioRecebimento") AS ultima
  FROM "observacoes_veiculares_simuladas"
  GROUP BY "dispositivoId"
) AS o
WHERE d."id" = o."dispositivoId";

CREATE TABLE "eventos_simulados" (
  "id" TEXT PRIMARY KEY,
  "dispositivoId" TEXT NOT NULL REFERENCES "dispositivos"("id") ON UPDATE CASCADE ON DELETE RESTRICT,
  "pontoId" TEXT NOT NULL REFERENCES "pontos"("id") ON UPDATE CASCADE ON DELETE RESTRICT,
  "eventoExterno" TEXT NOT NULL,
  "tipo" TEXT NOT NULL CHECK ("tipo" IN ('FACIAL', 'TAG', 'PLACA', 'ATIVIDADE')),
  "sentido" "Sentido" NOT NULL,
  "horarioOrigem" TIMESTAMP(3) NOT NULL,
  "horarioRecebimento" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE ("dispositivoId", "eventoExterno")
);
CREATE INDEX "eventos_simulados_pontoId_horarioRecebimento_idx"
  ON "eventos_simulados" ("pontoId", "horarioRecebimento");

COMMIT;
