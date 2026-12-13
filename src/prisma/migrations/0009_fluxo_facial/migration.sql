BEGIN;

ALTER TABLE "credenciais"
  ADD COLUMN "dispositivoId" TEXT REFERENCES "dispositivos"("id") ON UPDATE CASCADE ON DELETE RESTRICT,
  ADD COLUMN "pontoId" TEXT REFERENCES "pontos"("id") ON UPDATE CASCADE ON DELETE RESTRICT,
  ADD COLUMN "tipoPonto" "PontoTipo",
  ADD COLUMN "simulado" BOOLEAN NOT NULL DEFAULT false;

CREATE UNIQUE INDEX "credenciais_dispositivoId_simulado_tipo_valor_key"
  ON "credenciais" ("dispositivoId", "simulado", "tipo", "valor");

-- O consumo é compartilhado pela entrada manual e facial. Preserve o histórico da Z03.
ALTER TABLE "atendimentos" ADD COLUMN "entradaEm" TIMESTAMP(3);
UPDATE "atendimentos" AS a SET "entradaEm" = l.primeira
FROM (
  SELECT "atendimentoId", MIN("criadoEm") AS primeira
  FROM "liberacoes_manuais" GROUP BY "atendimentoId"
) AS l WHERE a."id" = l."atendimentoId";

ALTER TABLE "acessos"
  ADD COLUMN "eventoExterno" TEXT,
  ADD COLUMN "simulado" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "motivo" TEXT,
  ADD COLUMN "atendimentoId" TEXT REFERENCES "atendimentos"("id") ON UPDATE CASCADE ON DELETE RESTRICT;

CREATE UNIQUE INDEX "acessos_dispositivoId_simulado_eventoExterno_key"
  ON "acessos" ("dispositivoId", "simulado", "eventoExterno");
CREATE INDEX "acessos_pontoId_horarioRecebimento_idx" ON "acessos" ("pontoId", "horarioRecebimento");
CREATE UNIQUE INDEX "acessos_autorizados_atendimento_sentido"
  ON "acessos" ("atendimentoId", "sentido") WHERE "resultado" = 'AUTORIZADO';

CREATE TABLE "comandos_acesso" (
  "id" TEXT PRIMARY KEY,
  "acessoId" TEXT NOT NULL UNIQUE REFERENCES "acessos"("id") ON UPDATE CASCADE ON DELETE RESTRICT,
  "estado" TEXT NOT NULL DEFAULT 'PENDENTE' CHECK ("estado" IN ('PENDENTE', 'INCERTO', 'ACIONADO')),
  "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "acionadoEm" TIMESTAMP(3),
  "passagemEm" TIMESTAMP(3)
);

COMMIT;
