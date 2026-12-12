# Prompt — Z01 Fundação

Você está na raiz do ZartDomus, projeto novo de controle de acesso local.

Leia CLAUDE.md, docs/SPEC_DRIVER_DEVELOPER.md, o item Z01 do plano, ARQUITETURA.md, DESIGN.md, OPERACAO_LOCAL.md e os ADRs 001 e 005. Implemente somente Z01.

1. Inicialize Next.js App Router com TypeScript strict, pnpm e lockfile. Configure Zod, Vitest, lint e typecheck. Fixe versões compatíveis.
2. Crie a estrutura MVC por módulos e o layout com os quatro menus e os temas Dia/Noite. Exiba estados de desenvolvimento explícitos nas páginas ainda sem fluxo.
3. Prepare PostgreSQL com Prisma e migração inicial executável, Redis, Dockerfile multi-stage e Docker Compose. Documente as variáveis em .env.example. Configure health de processo e prontidão de dependências.
4. Entregue OpenAPI e Swagger para as rotas implementadas, com exposição limitada ao desenvolvimento até o controle administrativo de Z02.
5. Use zartdomus-dev para a implementação e zartdomus-testes para validar a fundação. Execute lint, typecheck, unitários e build. Se Docker estiver disponível, suba o Compose e verifique health e prontidão. Registre qualquer verificação bloqueada e sua causa.

Finalize com arquivos alterados, comandos e resultados. Pare no aceite de Z01.


Modo de operação APEndereço MAC do AP 00:9E:EE:C0:96:90 SSID Positivo-C0968F


O B10 está pronto na branch feat/d1-migration, em dois commits (335aab8 com o código e 552a439 com a documentação). Typecheck, lint, db:check e a suíte inteira passam: 65 arquivos e 779 testes. Não fiz push; o PR para a Developer fica com você. Ainda falta rodar com o export real do D1 em homologação: os testes usam só um D1 fictício.

1. Resumo

- CLI: import:d1 lê o export do D1 em SQL (wrangler d1 export) ou JSON. Migra um proprietário para uma organização, tudo numa transação; com --dry-run, faz tudo e desfaz no fim.
- Idempotência: a tabela legacy_id_map (migration 0006) guarda os ids novos. Rodar de novo não insere nada e não gera convite novo.
- Organização: se o owner_id antigo for UUID, vira o id da organização. Senão, ela ganha um id novo, e a credencial do Auvo é decifrada e cifrada de novo com o id novo, só em memória.
- Usuários: proprietário e membros entram como convidados, com a mesma matriz de permissões. Os links vão para convites.csv, com permissão 600 e aviso de arquivo sensível. Membros suspensos ficam sem link.
- Dados: os payloads viram colunas + jsonb, e as datas do Auvo sem fuso são lidas no AUVO_TIMEZONE. Revisões, notas, processos, anexos e recrutamento são convertidos. A auditoria antiga (system_access_audit) vai para o audit_log.
- Seleções fora do padrão (D6): o CLI recebe --active-selections. As seleções ativas fora do padrão ganham id novo, registrado no legacy_id_map e no selecoes-renomeadas.csv (permissão 600), e os candidatos ganham o UUID calculado com esse id.
- Relatório: contagem e checksum por tabela, registros rejeitados com o motivo, campos descartados listados e a amostra de 22 tarefas. O CLI sai com código 1 em qualquer divergência.

2. Arquivos

Criados
- O comando apps/api/src/cli/import-d1.ts.
- Em src/cli/d1/: d1-export.ts, d1-legacy.ts, d1-convert.ts, d1-selections.ts, d1-import.ts e d1-report.ts, com três arquivos de teste unitário.
- O teste de integração test/integration/import-d1.test.ts, com o D1 fictício em test/fixtures/d1-export.ts.
- A tabela: schema/migration.ts, a migration 0006_legacy_id_map.sql e o snapshot dela.
- O fragmento docs/changelog/unreleased/feat-d1-migration.md.

Alterados
- schema/index.ts, _journal.json e package.json (script import:d1).
- SPEC.md: §7 e §11.
- docs/spec/recrutamento.md e docs/spec/processos.md.
- DEVELOPER.md: §5 e o novo §7.6 (roteiro da migração).
- docs/TAREFAS-RESTANTES.md, e o relatório completo no fim do prompt do B10.

3. Decisões fora da documentação

Todas já estão no SPEC §11 e nos arquivos de módulo.
- Confirmadas por você:
  - membro suspenso no D1 entra como convidado sem link;
  - a auditoria antiga vai para o audit_log, e import_history não é migrada;
  - datas sem fuso são lidas no AUVO_TIMEZONE.
- Escopo: um proprietário por execução; --owner-id é obrigatório quando o D1 tem mais de um.
- Rejeição e descarte: registro que não converte fica de fora, com o motivo. Campo fora do formato novo é descartado e listado, e o registro entra sem ele.
- Desfazer automático: só quando um registro gravado na própria execução não bate com a origem na releitura. Diferença num registro que já existia vai só para o relatório.
- Amostra de 22 tarefas: sorteio fixo, sempre o mesmo, entre as tarefas cujo cliente foi migrado. Com menos de 22, confere todas e informa "N de 22", sem contar como divergência.
- Arquivos de saída: --out-dir é obrigatório fora do --dry-run. Os CSVs nunca sobrescrevem um arquivo existente e são apagados se a gravação no banco falhar.
- Anexos: mantêm a chave antiga e são copiados do R2 pelo storage:migrate, sem código novo.
- Autoria por nome: o autor do anexo é o usuário de nome único; responsável que não foi migrado fica vazio e é listado.
- Seleção já migrada: a que foi mantida fora do padrão numa execução anterior conserva a decisão, mesmo sem a lista.
- Auditoria nova: migration.d1_imported.

4. Checklist AGENTS.md §6

Build e qualidade
- ✅ typecheck sem erros.
- ✅ lint sem erros.
- ✅ test: 779 passaram. Os 12 pulados já eram pulados antes.
- ✅ Sem console.log, any ou TODO; o relógio entra por injeção.

Segurança
- N/A config.access: não há rota nova, é um CLI.
- ✅ organization_id: todas as consultas filtram pela organização migrada, com duas exceções intencionais:
  - o e-mail, que é único no sistema todo;
  - o id da organização no legacy_id_map, buscado antes de ela existir.
- ✅ Segredos: o relatório e a auditoria saem sem link, token, credencial cifrada ou e-mail completo, e um teste confere isso.
- ✅ Entradas validadas pelos schemas Zod dos módulos e pelos limites das colunas.

Banco
- ✅ Migration só cria a tabela, e uma migration seguinte pode removê-la; db:check ok.
- ✅ Nomes seguem o §4.3; o teste schema-constraints passa.
- ✅ Uma transação, com a auditoria dentro dela.

Contratos e documentação
- N/A schemas de resposta: não há rota nova.
- ✅ Especificação atualizada (SPEC §7 e §11, recrutamento, processos) e fragmento do changelog criado.
- N/A ADR: os anexos seguem o ADR-015.
- N/A .env: não há variável nova.

Operação
- ✅ Auditoria: organization.created, user.invited e migration.d1_imported.
- N/A métrica: o CLI não chama o Auvo nem o armazenamento.
- N/A cache: o CLI não grava cache.

5. Pendências e riscos

- Teste do CLI com banco: o caminho completo só rodou no PostgreSQL em memória dos testes. O teste do CLI de verdade parou na conexão, porque não há PostgreSQL local.
- Ensaio em homologação: rodar com o export real. O roteiro está no DEVELOPER.md §7.6, e os itens a conferir estão na seção 5 do painel.
- D6: falta a lista das seleções abertas no corte.
- Cache: o CLI não limpa cache. Rode a migração antes de liberar o acesso; como todos entram como convidados, ninguém usa a organização antes.
- Formato do export: se aparecer uma construção SQL que o leitor não cobre, o CLI para com "Export SQL inválido na linha N". A saída é exportar em JSON.
- Colisão de e-mail: e-mail já usado em outra organização rejeita o membro. No caso do proprietário, a execução para; --owner-email resolve.
- Depois do aceite: remover o legacy_id_map com uma migration nova e apagar o export e os dois CSVs.