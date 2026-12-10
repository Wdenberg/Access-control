-- CreateEnum
CREATE TYPE "PessoaTipo" AS ENUM ('MORADOR', 'VISITANTE', 'PRESTADOR');

-- CreateEnum
CREATE TYPE "CredencialTipo" AS ENUM ('FACIAL', 'TAG', 'SENHA', 'BIOMETRIA');

-- CreateEnum
CREATE TYPE "PontoTipo" AS ENUM ('ENTRADA_PEDESTRE', 'SAIDA_PEDESTRE', 'ENTRADA_VEICULAR', 'SAIDA_VEICULAR', 'MISTO');

-- CreateEnum
CREATE TYPE "DispositivoTipo" AS ENUM ('IDFACE_MAX', 'IDFACE', 'IDUHF_LITE', 'IDUHF', 'HIKVISION_LPR', 'SECBOX', 'OUTRO');

-- CreateEnum
CREATE TYPE "AcessoTipo" AS ENUM ('FACIAL', 'TAG', 'PLACA', 'MANUAL', 'SENHA', 'BIOMETRIA');

-- CreateEnum
CREATE TYPE "Sentido" AS ENUM ('ENTRADA', 'SAIDA', 'DESCONHECIDO');

-- CreateEnum
CREATE TYPE "AcessoResultado" AS ENUM ('AUTORIZADO', 'NEGADO', 'AGUARDANDO', 'ERRO', 'TIMEOUT', 'NAO_CADASTRADO', 'DIVERGENCIA', 'FALHA_OCR');

-- CreateEnum
CREATE TYPE "AtendimentoStatus" AS ENUM ('AGUARDANDO_MORADOR', 'AUTORIZADO', 'NEGADO', 'EXPIRADO', 'CANCELADO');

-- CreateTable
CREATE TABLE "usuarios" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "nome" TEXT NOT NULL,
    "senhaHash" TEXT NOT NULL,
    "ativo" BOOLEAN NOT NULL DEFAULT true,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizadoEm" TIMESTAMP(3) NOT NULL,
    "ultimoLogin" TIMESTAMP(3),

    CONSTRAINT "usuarios_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sessoes" (
    "id" TEXT NOT NULL,
    "usuarioId" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "userAgent" TEXT,
    "ip" TEXT,
    "expiraEm" TIMESTAMP(3) NOT NULL,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "revogadaEm" TIMESTAMP(3),

    CONSTRAINT "sessoes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "permissoes" (
    "id" TEXT NOT NULL,
    "codigo" TEXT NOT NULL,
    "descricao" TEXT NOT NULL,
    "modulo" TEXT NOT NULL,
    "acao" TEXT NOT NULL,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "permissoes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "usuario_permissoes" (
    "usuarioId" TEXT NOT NULL,
    "permissaoId" TEXT NOT NULL,
    "concedidaEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "concedidaPor" TEXT,

    CONSTRAINT "usuario_permissoes_pkey" PRIMARY KEY ("usuarioId","permissaoId")
);

-- CreateTable
CREATE TABLE "unidades" (
    "id" TEXT NOT NULL,
    "bloco" TEXT NOT NULL,
    "apartamento" TEXT NOT NULL,
    "descricao" TEXT,
    "ativa" BOOLEAN NOT NULL DEFAULT true,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizadoEm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "unidades_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pessoas" (
    "id" TEXT NOT NULL,
    "tipo" "PessoaTipo" NOT NULL DEFAULT 'MORADOR',
    "nome" TEXT NOT NULL,
    "cpf" TEXT,
    "cpfMascarado" TEXT,
    "email" TEXT,
    "telefone" TEXT,
    "fotoUrl" TEXT,
    "observacoes" TEXT,
    "ativo" BOOLEAN NOT NULL DEFAULT true,
    "unidadeId" TEXT,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizadoEm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "pessoas_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "credenciais" (
    "id" TEXT NOT NULL,
    "pessoaId" TEXT NOT NULL,
    "tipo" "CredencialTipo" NOT NULL,
    "valor" TEXT NOT NULL,
    "ativa" BOOLEAN NOT NULL DEFAULT true,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "revogadaEm" TIMESTAMP(3),

    CONSTRAINT "credenciais_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "veiculos" (
    "id" TEXT NOT NULL,
    "placa" TEXT NOT NULL,
    "marca" TEXT,
    "modelo" TEXT,
    "cor" TEXT,
    "proprietarioId" TEXT NOT NULL,
    "unidadeId" TEXT,
    "ativo" BOOLEAN NOT NULL DEFAULT true,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizadoEm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "veiculos_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tags_veiculo" (
    "id" TEXT NOT NULL,
    "veiculoId" TEXT NOT NULL,
    "tag" TEXT NOT NULL,
    "ativa" BOOLEAN NOT NULL DEFAULT true,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "tags_veiculo_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pontos" (
    "id" TEXT NOT NULL,
    "codigo" TEXT NOT NULL,
    "nome" TEXT NOT NULL,
    "tipo" "PontoTipo" NOT NULL,
    "enderecoIp" TEXT,
    "porta" INTEGER,
    "ativo" BOOLEAN NOT NULL DEFAULT true,
    "configuracao" JSONB,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizadoEm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "pontos_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "dispositivos" (
    "id" TEXT NOT NULL,
    "pontoId" TEXT NOT NULL,
    "tipo" "DispositivoTipo" NOT NULL,
    "modelo" TEXT NOT NULL,
    "firmware" TEXT,
    "numeroSerie" TEXT,
    "macAddress" TEXT,
    "ativo" BOOLEAN NOT NULL DEFAULT true,
    "ultimaComunicacao" TIMESTAMP(3),
    "configuracao" JSONB,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizadoEm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "dispositivos_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "acessos" (
    "id" TEXT NOT NULL,
    "pontoId" TEXT NOT NULL,
    "dispositivoId" TEXT,
    "pessoaId" TEXT,
    "veiculoId" TEXT,
    "tipo" "AcessoTipo" NOT NULL,
    "sentido" "Sentido" NOT NULL,
    "resultado" "AcessoResultado" NOT NULL,
    "fotoUrl" TEXT,
    "metadados" JSONB,
    "horarioOrigem" TIMESTAMP(3) NOT NULL,
    "horarioRecebimento" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "processadoEm" TIMESTAMP(3),

    CONSTRAINT "acessos_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "atendimentos" (
    "id" TEXT NOT NULL,
    "pessoaId" TEXT NOT NULL,
    "visitanteId" TEXT,
    "unidadeResponsavelId" TEXT,
    "pontoId" TEXT NOT NULL,
    "status" "AtendimentoStatus" NOT NULL DEFAULT 'AGUARDANDO_MORADOR',
    "canalConfirmacao" TEXT,
    "confirmadoPor" TEXT,
    "confirmadoEm" TIMESTAMP(3),
    "validadeInicio" TIMESTAMP(3),
    "validadeFim" TIMESTAMP(3),
    "pontosElegiveis" TEXT[],
    "observacoes" TEXT,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizadoEm" TIMESTAMP(3) NOT NULL,
    "finalizadoEm" TIMESTAMP(3),

    CONSTRAINT "atendimentos_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "liberacoes_manuais" (
    "id" TEXT NOT NULL,
    "atendimentoId" TEXT NOT NULL,
    "operadorId" TEXT NOT NULL,
    "motivo" TEXT NOT NULL,
    "pontosEscopo" TEXT[],
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "liberacoes_manuais_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "auditoria" (
    "id" TEXT NOT NULL,
    "usuarioId" TEXT,
    "acao" TEXT NOT NULL,
    "entidade" TEXT NOT NULL,
    "entidadeId" TEXT,
    "antes" JSONB,
    "depois" JSONB,
    "ip" TEXT,
    "userAgent" TEXT,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "auditoria_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "usuarios_email_key" ON "usuarios"("email");

-- CreateIndex
CREATE UNIQUE INDEX "sessoes_tokenHash_key" ON "sessoes"("tokenHash");

-- CreateIndex
CREATE INDEX "sessoes_usuarioId_idx" ON "sessoes"("usuarioId");

-- CreateIndex
CREATE INDEX "sessoes_tokenHash_idx" ON "sessoes"("tokenHash");

-- CreateIndex
CREATE UNIQUE INDEX "permissoes_codigo_key" ON "permissoes"("codigo");

-- CreateIndex
CREATE UNIQUE INDEX "unidades_bloco_apartamento_key" ON "unidades"("bloco", "apartamento");

-- CreateIndex
CREATE UNIQUE INDEX "pessoas_cpf_key" ON "pessoas"("cpf");

-- CreateIndex
CREATE INDEX "pessoas_tipo_idx" ON "pessoas"("tipo");

-- CreateIndex
CREATE INDEX "pessoas_unidadeId_idx" ON "pessoas"("unidadeId");

-- CreateIndex
CREATE INDEX "pessoas_cpf_idx" ON "pessoas"("cpf");

-- CreateIndex
CREATE INDEX "credenciais_pessoaId_idx" ON "credenciais"("pessoaId");

-- CreateIndex
CREATE INDEX "credenciais_tipo_valor_idx" ON "credenciais"("tipo", "valor");

-- CreateIndex
CREATE UNIQUE INDEX "veiculos_placa_key" ON "veiculos"("placa");

-- CreateIndex
CREATE INDEX "veiculos_proprietarioId_idx" ON "veiculos"("proprietarioId");

-- CreateIndex
CREATE INDEX "veiculos_unidadeId_idx" ON "veiculos"("unidadeId");

-- CreateIndex
CREATE UNIQUE INDEX "tags_veiculo_tag_key" ON "tags_veiculo"("tag");

-- CreateIndex
CREATE UNIQUE INDEX "pontos_codigo_key" ON "pontos"("codigo");

-- CreateIndex
CREATE INDEX "dispositivos_pontoId_idx" ON "dispositivos"("pontoId");

-- CreateIndex
CREATE INDEX "dispositivos_tipo_idx" ON "dispositivos"("tipo");

-- CreateIndex
CREATE INDEX "acessos_pontoId_horarioOrigem_idx" ON "acessos"("pontoId", "horarioOrigem");

-- CreateIndex
CREATE INDEX "acessos_pessoaId_horarioOrigem_idx" ON "acessos"("pessoaId", "horarioOrigem");

-- CreateIndex
CREATE INDEX "acessos_veiculoId_horarioOrigem_idx" ON "acessos"("veiculoId", "horarioOrigem");

-- CreateIndex
CREATE INDEX "acessos_resultado_idx" ON "acessos"("resultado");

-- CreateIndex
CREATE INDEX "atendimentos_pessoaId_status_idx" ON "atendimentos"("pessoaId", "status");

-- CreateIndex
CREATE INDEX "atendimentos_visitanteId_status_idx" ON "atendimentos"("visitanteId", "status");

-- CreateIndex
CREATE INDEX "atendimentos_pontoId_status_idx" ON "atendimentos"("pontoId", "status");

-- CreateIndex
CREATE INDEX "liberacoes_manuais_atendimentoId_idx" ON "liberacoes_manuais"("atendimentoId");

-- CreateIndex
CREATE INDEX "auditoria_usuarioId_criadoEm_idx" ON "auditoria"("usuarioId", "criadoEm");

-- CreateIndex
CREATE INDEX "auditoria_entidade_entidadeId_idx" ON "auditoria"("entidade", "entidadeId");

-- CreateIndex
CREATE INDEX "auditoria_criadoEm_idx" ON "auditoria"("criadoEm");

-- AddForeignKey
ALTER TABLE "sessoes" ADD CONSTRAINT "sessoes_usuarioId_fkey" FOREIGN KEY ("usuarioId") REFERENCES "usuarios"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "usuario_permissoes" ADD CONSTRAINT "usuario_permissoes_usuarioId_fkey" FOREIGN KEY ("usuarioId") REFERENCES "usuarios"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "usuario_permissoes" ADD CONSTRAINT "usuario_permissoes_permissaoId_fkey" FOREIGN KEY ("permissaoId") REFERENCES "permissoes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pessoas" ADD CONSTRAINT "pessoas_unidadeId_fkey" FOREIGN KEY ("unidadeId") REFERENCES "unidades"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "credenciais" ADD CONSTRAINT "credenciais_pessoaId_fkey" FOREIGN KEY ("pessoaId") REFERENCES "pessoas"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "veiculos" ADD CONSTRAINT "veiculos_proprietarioId_fkey" FOREIGN KEY ("proprietarioId") REFERENCES "pessoas"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "veiculos" ADD CONSTRAINT "veiculos_unidadeId_fkey" FOREIGN KEY ("unidadeId") REFERENCES "unidades"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tags_veiculo" ADD CONSTRAINT "tags_veiculo_veiculoId_fkey" FOREIGN KEY ("veiculoId") REFERENCES "veiculos"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "dispositivos" ADD CONSTRAINT "dispositivos_pontoId_fkey" FOREIGN KEY ("pontoId") REFERENCES "pontos"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "acessos" ADD CONSTRAINT "acessos_pontoId_fkey" FOREIGN KEY ("pontoId") REFERENCES "pontos"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "acessos" ADD CONSTRAINT "acessos_dispositivoId_fkey" FOREIGN KEY ("dispositivoId") REFERENCES "dispositivos"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "acessos" ADD CONSTRAINT "acessos_pessoaId_fkey" FOREIGN KEY ("pessoaId") REFERENCES "pessoas"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "acessos" ADD CONSTRAINT "acessos_veiculoId_fkey" FOREIGN KEY ("veiculoId") REFERENCES "veiculos"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "atendimentos" ADD CONSTRAINT "atendimentos_pessoaId_fkey" FOREIGN KEY ("pessoaId") REFERENCES "pessoas"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "atendimentos" ADD CONSTRAINT "atendimentos_visitanteId_fkey" FOREIGN KEY ("visitanteId") REFERENCES "pessoas"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "atendimentos" ADD CONSTRAINT "atendimentos_unidadeResponsavelId_fkey" FOREIGN KEY ("unidadeResponsavelId") REFERENCES "unidades"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "atendimentos" ADD CONSTRAINT "atendimentos_pontoId_fkey" FOREIGN KEY ("pontoId") REFERENCES "pontos"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "liberacoes_manuais" ADD CONSTRAINT "liberacoes_manuais_atendimentoId_fkey" FOREIGN KEY ("atendimentoId") REFERENCES "atendimentos"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "auditoria" ADD CONSTRAINT "auditoria_usuarioId_fkey" FOREIGN KEY ("usuarioId") REFERENCES "usuarios"("id") ON DELETE SET NULL ON UPDATE CASCADE;

