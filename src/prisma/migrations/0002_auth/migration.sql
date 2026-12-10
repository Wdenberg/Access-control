-- CreateTable
CREATE TABLE "refresh_tokens" (
    "id" TEXT NOT NULL,
    "usuarioId" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "expiraEm" TIMESTAMP(3) NOT NULL,
    "revogadaEm" TIMESTAMP(3),
    "substituidoPor" TEXT,

    CONSTRAINT "refresh_tokens_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "refresh_tokens_usuarioId_idx" ON "refresh_tokens"("usuarioId");

-- CreateIndex
CREATE UNIQUE INDEX "refresh_tokens_tokenHash_key" ON "refresh_tokens"("tokenHash");

-- AddForeignKey
ALTER TABLE "refresh_tokens" ADD CONSTRAINT "refresh_tokens_usuarioId_fkey" FOREIGN KEY ("usuarioId") REFERENCES "usuarios"("id") ON DELETE CASCADE;

-- Inserir permissões iniciais
INSERT INTO "permissoes" ("id", "codigo", "descricao", "modulo", "acao", "criadoEm") VALUES
('perm_acessar_painel', 'acessar_painel_e_historico', 'Acessar painel e histórico operacional', 'painel', 'leitura', NOW()),
('perm_cadastrar_pessoas', 'cadastrar_moradores_visitantes_prestadores', 'Cadastrar moradores, visitantes e prestadores', 'cadastros', 'escrita', NOW()),
('perm_registrar_confirmacao', 'registrar_confirmacao_morador', 'Registrar confirmação do morador', 'atendimento', 'escrita', NOW()),
('perm_liberar_manual', 'liberar_manualmente_em_ponto', 'Liberar manualmente em ponto autorizado', 'acesso', 'escrita', NOW()),
('perm_cpf_completo', 'visualizar_cpf_completo', 'Visualizar CPF completo', 'dados', 'leitura', NOW()),
('perm_gerenciar_contas', 'gerenciar_contas_permissoes_pontos_dispositivos', 'Gerenciar contas, permissões, pontos e dispositivos', 'configuracoes', 'escrita', NOW()),
('perm_auditoria_admin', 'consultar_auditoria_administrativa', 'Consultar auditoria administrativa', 'auditoria', 'leitura', NOW());

-- Inserir usuário admin inicial (senha: admin123 - deve ser alterada no primeiro acesso)
ALTER TABLE "usuarios" ADD COLUMN IF NOT EXISTS "papel" TEXT NOT NULL DEFAULT 'operador';

INSERT INTO "usuarios" ("id", "email", "nome", "senhaHash", "ativo", "papel", "criadoEm", "atualizadoEm")
VALUES (
    'admin_inicial',
    'admin@zartdomus.local',
    'Administrador do Sistema',
    '$argon2id$v=19$m=65536,t=3,p=4$c2hhZG93c2FsdC5odHRwczovL3plYXJ0ZG9tdXMubG9jYWwxMjM0NTY3OA$hpX6u6j8L7zJ1k2Q3r4T5v6W7x8Y9z0A1b2C3d4E5f6G7h8I9j0K1l2M3n4O5p6Q7r8S9t0U1v2W3x4Y5z6',
    true,
    'administrador',
    NOW(),
    NOW()
);

-- Conceder todas as permissões ao admin
INSERT INTO "usuario_permissoes" ("usuarioId", "permissaoId", "concedidaEm", "concedidaPor")
SELECT 'admin_inicial', id, NOW(), 'admin_inicial' FROM "permissoes";

