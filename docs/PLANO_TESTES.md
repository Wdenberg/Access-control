# Plano de testes

Use Vitest para domínio e componentes. Teste HTTP, PostgreSQL e Redis em ambiente isolado. Use navegador para o fluxo essencial e fixtures sanitizadas para hardware. O agente de testes informa o que executou e o que ainda depende de bancada.

| ID | Nível | Aceite |
|---|---|---|
| T01 | Unitário | Morador ativo permitido no ponto correto, bloqueado após revogação ou fora da regra. |
| T02 | Unitário | Visitante e prestador pendentes, negados ou expirados são recusados, inclusive na abertura manual. |
| T03 | Unitário | Confirmação exige morador ativo da unidade responsável e uma nova chegada exige nova confirmação. |
| T04 | Integração | Duas tentativas concorrentes consomem a autorização de entrada uma vez e registram no máximo uma intenção de acionamento. |
| T05 | Unitário e integração | JWT expira em 15 min, sessão em 168 h, refresh gira uma vez, reuso revoga a família e logout invalida acesso. |
| T06 | HTTP | CORS e CSRF aceitam a configuração autorizada e rejeitam origem externa. Porteiro sem privilégio recebe 403 para ações administrativas. |
| T07 | Integração | Rate limit retorna 429, contador expira, Redis indisponível segue o ADR e cache nunca autoriza credencial revogada. |
| T08 | Unitário | CPF mascarado no DTO padrão, campos condicionais, horários e direção. |
| T09 | Integração | Evento repetido não duplica acionamento. Tag e placa coincidentes correlacionam. Divergência, placa desconhecida e OCR vazio são distintos. |
| T10 | Navegador | Operador cadastra, registra confirmação, libera e consulta histórico. Verifique tema, teclado e contraste. |
| T11 | Bancada | Max com SecBox reconhece, aciona, registra e recusa após revogação. Simule queda e retorno do servidor. |
| T12 | Bancada | Cada modelo UHF e LPR entrega evento válido. Teste leituras repetidas, faixa adjacente, ausência de foto e reinício do equipamento. |

Validação por tarefa: lint, typecheck, unitários e build. Etapas com migração, autenticação, Redis ou concorrência incluem testes de integração pertinentes. Faça testes em bancada com credenciais temporárias e dados fictícios.

## Z02 — execução de 11/12/2026

Bancada descartável no Docker Desktop, projeto Compose `z02lab`, com Next.js em produção, Nginx 1.28, PostgreSQL 16 e Redis 7. Duas estações Node 22 em contêineres separados acessaram por TLS o Nginx na mesma bridge. O Chrome headless acessou `https://z02.localhost:18443/configuracoes` pelo host com perfil temporário e confiança restrita à chave do certificado de teste. As portas do banco e Redis da bancada foram 15432 e 16379 em loopback.

| Verificação | Resultado observado |
|---|---|
| Limite da estação | A (`172.21.0.6`) fez três logins e sete tentativas contra contas fictícias diferentes. A 11ª recebeu 429 com `Retry-After: 297`. B (`172.21.0.7`) entrou com a mesma credencial que havia sido bloqueada em A. As duas estações enviaram `X-Real-IP: 192.0.2.199`. As chaves no Redis e as sessões no PostgreSQL registraram os dois IPs de origem. |
| Limite da conta | Três logins em A e dois em B aceitaram e-mail com maiúsculas e espaços. Na sexta tentativa, B enviou o e-mail canônico e recebeu 429 com `Retry-After: 897`. O Vitest também verificou expiração real do contador e preservação dos espaços da senha. |
| Sessão, CORS e CSRF | T05–T07 passaram, incluindo rotação, reuso, revogação, preflight 204 com origem exata, credenciais e `Vary: Origin`, e 403 para origem externa e mutação sem CSRF. Com o Redis da bancada parado, o login via Nginx respondeu 503. |
| Navegador | O administrador viu Usuários e permissões e obteve 200 em `/api/v1/users`. O porteiro viu a mensagem de permissão e obteve 403 na mesma API. Após sair pela tela, ambos receberam 401 em `/api/v1/auth/me`. |
| Banco e simuladores | As sete migrações aplicaram em uma base vazia. Em schema descartável, a 0007 reverteu uma colisão com os IDs envolvidos e normalizou os registros após resolução. As integrações administrativas e os adaptadores simulados de equipamentos passaram. A consulta prévia à base configurada encontrou uma conta, zero e-mails fora do formato e zero colisões. |

`pnpm db:migrate:deploy` preparou a base isolada. Com `TEST_DATABASE_URL` nessa base e `TEST_REDIS_URL` no banco lógico 15 do Redis da bancada, `pnpm test` passou em 81 testes de 12 arquivos. `pnpm typecheck` passou. `pnpm lint` passou com avisos de variáveis sem uso em auditoria e no teste de configuração. `pnpm build` passou no Dockerfile de produção, e o Compose iniciou a aplicação saudável.

**Pendências de campo.** Repetir nas duas estações físicas pela origem HTTPS definitiva, com a CA instalada, e verificar os IPs recebidos pelo Nginx após eventual NAT. A homologação física T11 (iDFace Max e SecBox) e T12 (UHF e LPR) permanece pendente por modelo e firmware.

## Z03 — execução de 11/12/2026

Os 38 testes selecionados passaram com `node node_modules/vitest/vitest.mjs run src/modules/atendimento/atendimento.service.test.ts src/modules/pessoas/pessoa.schema.test.ts src/test/portaria.integration.test.ts`. A execução usou `TEST_DATABASE_URL` no PostgreSQL 16 da bancada em loopback na porta 15433 e `TEST_REDIS_URL` no Redis 7, porta 16380, banco lógico 15. A integração criou um schema aleatório e o removeu ao encerrar.

| Verificação | Evidência |
|---|---|
| T02 e T03 | Visitantes e prestadores pendentes, negados, cancelados ou expirados tiveram a liberação recusada. A confirmação recusou morador inativo ou de outra unidade com 403. A aprovação exigiu canal, validade futura e ponto de entrada ativo. Uma nova chegada criou outra pendência. |
| T04 | Duas chamadas simultâneas ao Route Handler `POST /api/v1/access-points/{id}/release` para a mesma chegada produziram 200 e 409. O banco registrou uma intenção de liberação. Uma tentativa anterior fora do escopo retornou 403 e preservou a autorização. O histórico distinguiu o morador confirmador do operador. |
| T08 | `POST /api/v1/pessoas/busca` validou CPF exato no corpo, nome, bloco e apartamento, placa e tag com paginação. A busca e `GET /api/v1/pessoas` devolveram CPF mascarado. O PATCH de desativação preservou o documento. |
| Migração e destino | Um atendimento gravado após a 0007 exibiu “Destino não informado” com a 0008. Uma chegada de prestador sem destino recebeu 422. O fluxo completo registrou “Casa de máquinas” com a unidade responsável em campo próprio. |
| Permissões e auditoria | O porteiro selecionou unidades ativas e recebeu 403 ao tentar administrá-las ou consultar auditoria. Criação, edição e desativação de pessoas e unidades registraram o operador. A falha induzida na inserção da auditoria desfez ambas as alterações cadastrais. |

### T10 no navegador

O Chrome headless acessou o Next.js em `http://127.0.0.1:13003` com perfil temporário e conta fictícia de porteiro com escopo em um ponto. O operador entrou por Configurações, buscou por nome, cadastrou e editou um prestador e abriu sua ficha a partir da busca. Na chegada, selecionou o bloco T, apartamento 210, o destino “Casa de máquinas” e a entrada “Portaria T10”.

Na fila, a tela recusou uma validade passada. Com validade futura, o operador registrou a aprovação da moradora por interfone, selecionou o ponto e informou o motivo da liberação. O histórico mostrou o horário, a moradora, o porteiro e uma intenção registrada. Ao abrir nova chegada para o mesmo prestador, a fila e o histórico exibiram “Aguardando morador”.

Enter abriu o cadastro, Tab moveu o foco para o tipo de pessoa e Escape devolveu o foco ao botão de decisão. O seletor do ponto recebeu foco ao abrir a liberação. O menor contraste de texto observado nas amostras de botões, títulos, campos, alertas e estados foi 7,31:1 no tema Dia e 6,75:1 no tema Noite.

A intenção de liberação foi validada com dados fictícios. Os testes dos adaptadores simulados passaram. A homologação de acionamento e passagem física com iDFace Max e SecBox (T11) e de leituras UHF e LPR (T12) segue pendente por modelo e firmware.

### Verificações finais

`pnpm db:migrate:deploy` aplicou as oito migrações na base descartável. `pnpm test` passou com 92 testes em 13 arquivos. `pnpm typecheck`, `pnpm build` e `git diff --check` passaram. `pnpm lint` concluiu com aviso de variável sem uso em `src/lib/config.test.ts`, além dos avisos da configuração do Next.js. A validação do OpenAPI resolveu as 305 referências internas e conferiu 16 operações da etapa contra os arquivos de rotas.

## Z04 — Configurações em Chromium

### Reprodução em cópia limpa

Em um clone sem `.env`, use Node.js 22 ou posterior e pnpm 12.26.0. Prepare uma base exclusiva para testes no PostgreSQL 16 com permissão para criar schemas e um Redis 7 de teste. O exemplo em PowerShell usa as portas de loopback da bancada e credenciais fictícias. Execute na raiz do clone, sem outro Next.js usando a pasta `.next`.

```powershell
$env:TEST_DATABASE_URL = "postgresql://z04:z04_lab@127.0.0.1:15434/z04_test?schema=public"
$env:TEST_REDIS_URL = "redis://127.0.0.1:16381/15"
$env:DATABASE_URL = $env:TEST_DATABASE_URL
$env:REDIS_URL = $env:TEST_REDIS_URL
pnpm install --frozen-lockfile
pnpm db:generate
pnpm db:migrate:deploy
pnpm exec playwright install chromium --only-shell
pnpm lint
pnpm typecheck
pnpm test --reporter=verbose
pnpm build
pnpm test:e2e:z04
```

O Vitest pode pular as integrações sem `TEST_DATABASE_URL`. Confira os nomes em `src/test/configuracoes.integration.test.ts`. Dos oito casos, dois pertencem à Z02. Os seis da Z04 cobrem sessão, CSRF e permissões (T06), vínculo e comunicação (RF05), disputa pelo acionador (ADR 004), ponto misto e desativação (RF05), repetição concorrente (T09) e proteção das contas administrativas (RF05). Somam-se oito casos do adaptador simulado e três de componentes.

O comando `pnpm test:e2e:z04` exige as duas variáveis `TEST_*`. Ele migra um schema `z04_e2e_<uuid>`, usa esse nome como prefixo das chaves no Redis e gera segredos temporários. O Playwright inicia o Next.js em desenvolvimento com `APP_URL=http://127.0.0.1:13004` e espera a prontidão do banco e do Redis. Cada cenário abre um contexto novo no Chromium. As duas contas fictícias entram pelo formulário com cookies e CSRF reais. Ao final, inclusive em falha de teste, o Playwright encerra o servidor e o script remove o schema e as chaves da execução. No Windows, o processo precisa poder encerrar a árvore do Next.js.

### Evidências de 12/12/2026

A revisão `ad591d3cb7e1b0ecd4d5347a4677d7a88947c906` passou em clone local feito com `git clone --no-hardlinks`, sem `.env` ou dependências pré-instaladas no diretório. A execução usou Windows, Node.js 26.14.0, pnpm 12.26.0, Playwright 1.66.0 e Chromium headless 160.0.8195.19. PostgreSQL 16 e Redis 7 rodaram em contêineres descartáveis nas portas do exemplo.

| Verificação | Resultado no clone |
|---|---|
| Instalação e Prisma | Lockfile congelado aceito, cliente 5.22.0 gerado e oito migrações aplicadas na base vazia e no schema do navegador. A 0006 já versionada contém a unicidade por equipamento e identificador e a restrição de acionador ativo por ponto. |
| Lint, tipos e build | Os três comandos passaram. Permanecem avisos de `_config` sem uso em `src/lib/config.test.ts:88`, do ESLint do Next.js, da API CJS do Vite e do carregamento de `tailwind.config.ts`. |
| Vitest | 92/92 em 13 arquivos, sem testes pulados. O relatório detalhado confirmou os 17/17 da Z04, com 8 do simulador, 3 da interface e os 6 de integração listados acima. A repetição concorrente devolveu 201 e 200 com o mesmo ID em cada equipamento. |
| Playwright | 4/4 em 28,4 s, sem reaproveitar servidor. Os resultados individuais estão abaixo. |
| OpenAPI e Git | Uma verificação com Node e `yaml` resolveu 305 referências internas e conferiu método, rota, autenticação por cookie e resposta 403 nas oito operações de pontos, equipamentos, comunicação e eventos. `git diff --check` passou e `git status --short` ficou vazio. |

1. **RF05, vínculo.** Depois da recarga, o mesmo ponto de entrada veicular aparecia nos cartões de iDFace Max, iDUHF Lite e Hikvision LPR, nas três categorias correspondentes.
2. **RF05, comunicação.** O facial exibiu o modelo e a latência em ONLINE e o aviso de tempo esgotado em TIMEOUT. A recarga preservou o estado e o horário local da última tentativa. A comunicação física continuou sem registro.
3. **T09, repetição.** A antena informou “Evento simulado registrado” e depois “Evento já registrado” para a mesma leitura de TAG de entrada.
4. **T06, permissões.** Na primeira execução, a navegação fixa interceptou o clique em Sair. A correção reserva espaço acima do conteúdo. O teste verifica a posição do botão e clica sem forçar. `GET /api/v1/devices` respondeu 200 como administrador, 401 após sair e 403 na sessão do porteiro. A tela exibiu a restrição e ocultou os controles de gestão.

Antes do clone, `pnpm test:e2e:z04 --grep T06 --timeout=1000` provocou uma falha controlada. A porta 13004 ficou livre, o schema temporário e as chaves com prefixo da execução desapareceram e uma chave de controle externa permaneceu no Redis. A mesma conferência passou depois da execução completa.

**Hardware pendente.** A Z04 usou simuladores. T11 ainda exige iDFace Max com SecBox e T12 exige antenas UHF e câmeras LPR em bancada, por modelo e firmware. Não houve acionamento físico.

## Z05 — Fluxo facial

Em 13/12/2026 foram usados Windows, Node.js 26.14.0, pnpm 12.26.0, PostgreSQL 16 e Redis 7 descartáveis. A pasta de referência no repositório é [Control_iD_Documentacao](Control_iD_Documentacao/README.md). A [integração de bancada](API_E_INTEGRACOES.md#contrato-de-bancada) usa identificadores e chaves fictícias nos testes. RF01, RF04, RF06, RF07 e RF08 são os critérios desta fatia. RF03 e RF05 fornecem a ficha e o vínculo com o ponto.

### Reprodução

Use uma cópia com as alterações da etapa, sem servidor ligado à mesma pasta. O exemplo usa bancos exclusivos de teste com as portas de loopback desta execução. Para o navegador, use o Chromium do Playwright conforme Z04.

```powershell
$env:TEST_DATABASE_URL = "postgresql://z05:z05_lab@127.0.0.1:15435/z05_test?schema=public"
$env:TEST_REDIS_URL = "redis://127.0.0.1:16382/15"
$env:DATABASE_URL = $env:TEST_DATABASE_URL
$env:REDIS_URL = $env:TEST_REDIS_URL
pnpm install --frozen-lockfile
pnpm db:generate
pnpm db:migrate:deploy
pnpm lint
pnpm typecheck
pnpm test --no-file-parallelism
pnpm test:e2e:z05 --timeout=150000
pnpm build
```

O script de navegador reutiliza o isolamento da Z04, com schema e prefixo Redis temporários, segredos efêmeros, simulação habilitada e callbacks externos desabilitados. A execução concorrente de arquivos de integração durante um build atingiu o limite do bloqueio de migrations do Prisma na Z03 e o tempo de um teste Z04. A execução em sequência preserva as disputas simultâneas dentro dos testes T04 e T09.

### Evidências

| Verificação | Resultado |
|---|---|
| Banco e contrato | Nove migrations aplicadas em base vazia. OpenAPI 0.5.0 com 408 referências internas resolvidas. Os métodos das 12 operações faciais correspondem às rotas e indicam autenticação e recusa 403. |
| Vitest | 119 testes em 17 arquivos, sem saltos. A Z05 acrescentou 12 casos da regra de morador, 7 do adaptador e 7 de integração. |
| T01–T04 | Revogação, ponto, sentido, credencial, pessoa e unidade inativos ou inelegíveis. Visitante e prestador aguardam confirmação. A liberação manual e a identificação concorrem pela mesma entrada. Só uma vence. A saída é única e uma nova chegada exige outra confirmação. |
| T06–T09 | Sessão humana, CSRF, gestão, autenticação do terminal, 64 bits, origem e portal, recusa de repetições, mídia restrita, horário, CPF mascarado, unidade e destino. O SSE retoma por versão e transmite a evidência tardia sem novo comando. |
| T10 | No Chromium, a conta de teste cadastra um visitante, vincula o ID ao Max, obtém recusa enquanto pendente, confirma a chegada, simula reconhecimento, revoga, recebe nova recusa e consulta o histórico. O teste usa Enter e verifica reconciliação, filtro de sentido e ausência do botão de liberação após consumo facial. |
| T11 simulado | Uma autorização entrega uma única ação SecBox. Falhas injetadas de persistência e do limitador impedem concessão. O retorno do dispositivo atualiza a comunicação. TIMEOUT, ACIONADO e PASSAGEM são observáveis separadamente. |

Em um schema adicional, `prisma db execute` aplicou 0001–0008, inseriu uma visita com duas liberações manuais e outra sem liberação e aplicou 0009. A verificação SQL confirmou o primeiro horário em `entradaEm` e o campo nulo na segunda visita.

O Chromium passou em 1/1 cenário com SSE e conferiu contraste mínimo de 4,5:1 nos três indicadores de decisão em Dia e Noite. A instalação com lockfile congelado, a geração do Prisma 5.22.0, o teste de navegador e o build Next.js 15.5.29 passaram em cópia temporária sem `.env`. A cópia evitou interromper um processo Node que mantinha a DLL do Prisma em uso no diretório original. Typecheck, lint e `git diff --check` passaram. Permanecem avisos de `_config` em `src/lib/config.test.ts`, integração ESLint do Next.js, API CJS do Vite e tipo de módulo de `tailwind.config.ts`.

### T11 físico pendente

O aceite da Z05 continua aberto. Em bancada isolada execute [o procedimento](Control_iD_Documentacao/HOMOLOGACAO/PROCEDIMENTO.md) e registre COM-01 a COM-08 e FAC-01 a FAC-05 na [matriz](Control_iD_Documentacao/matriz_homologacao.csv). Registre modelo, série, firmware, licença, portal, leitor e SecBox. Confira cadastro local com foto e consulta posterior, reconhecimento presencial, revogação, desconhecido, visitante antes e depois da confirmação, negativa sem comando e retransmissão sem dupla abertura. Observe separadamente o acionamento e a passagem.

Valide autenticação e normalização no integrador de rede, IDs e códigos recebidos, precisão do relógio, MIME, latência, correlação do Monitor, acionamento manual específico do modelo, contingência e saída de emergência. Repita com interrupção real e retorno da LAN e do servidor. Registre versões e amostras sanitizadas. Os testes de software não acionaram equipamento físico nem aprovaram firmware, política autônoma ou retenção de biometria.

## Z06 — fluxo veicular

Em 14/12/2026, no Windows com Node.js 26.14.0 e pnpm 12.26.0, foram usados PostgreSQL 16 e Redis 7 exclusivos em loopback. Para repetir em base vazia, use os serviços de teste e o Chromium indicados na Z04. Execute as verificações em sequência.

```powershell
$env:TEST_DATABASE_URL = "postgresql://z06:z06_lab@127.0.0.1:15436/z06_test?schema=public"
$env:TEST_REDIS_URL = "redis://127.0.0.1:16383/15"
$env:DATABASE_URL = $env:TEST_DATABASE_URL
$env:REDIS_URL = $env:TEST_REDIS_URL
pnpm db:generate
pnpm db:migrate:deploy
pnpm lint
pnpm typecheck
pnpm test --no-file-parallelism --testTimeout=30000 --hookTimeout=90000
pnpm test:e2e:z06 --timeout=180000
pnpm build
git diff --check
```

| Critério | Evidência de software |
| --- | --- |
| RF02, RF03 e RF05 | Cadastro por API, tag textual com zeros, placa antiga e Mercosul, revogação auditada via API e nova negativa. Histórico filtrado e paginado, foto privada e marcador sem imagem. |
| T06 e T07 | Gestão, CSRF, autorização independente de foto, segredo por dispositivo, separação entre bancada e simulação e recusa com 503 ao simular a falha de Redis. |
| T09 | Mesmo ID concorrente, retransmissão tardia, rajada com IDs diferentes, correlação nas duas ordens, limite de 5.000 e 5.001 ms, divergência recíproca e ambiguidade sem par. Placa desconhecida, tag desconhecida e OCR vazio permanecem distintos. |
| T10 veicular | Chromium passou em 1/1 cenário em duas abas. Em Configurações, Enter enviou leituras simuladas. O painel recebeu a correlação por SSE, mostrou o vínculo do morador, a intenção única, a placa desconhecida, a falha de OCR e a ausência de foto. Filtrar por saída excluiu as leituras de entrada. |
| T12 simulado | iDUHF, iDUHF Lite e Hikvision LPR por tipo cadastrado. Ponto e faixa adjacentes, repetição após reconexão, foto JPEG com acesso restrito e câmera sem intenção de abertura. |

### Resultado em 14/12/2026

As dez migrations aplicaram em base vazia. O OpenAPI 0.6.0 teve 465 referências internas resolvidas e seis operações da Z06 conferidas contra os métodos e arquivos das rotas. O Vitest passou em 169 testes de 24 arquivos, incluindo 16 unitários e 11 integrações veiculares. O Chromium passou em 38,2 s com preparação do ambiente. Lint, typecheck, build e git diff --check passaram. Permanecem os avisos de _config sem uso, integração ESLint com Next.js, API CJS do Vite e formato de módulo do Tailwind.

A primeira execução mostrou que a consulta de pares excluía autorizações com motivo nulo quando a tag chegava antes da placa. O filtro passou a incluir esses acessos. O teste do navegador localiza o seletor de sentido pelo papel de combobox. A suíte foi repetida com margem para a latência do banco e com o teste da Z03 alinhado à capitalização já aplicada pelo schema de pessoas. O comparativo do Prisma indicou diferenças preexistentes de chaves estrangeiras e nomes de índices em observacoes_veiculares_simuladas. Nenhuma alteração corretiva foi aplicada à tabela legada.

### T12 físico pendente

Execute [o procedimento](Control_iD_Documentacao/HOMOLOGACAO/PROCEDIMENTO.md) para cada variante, firmware, licença, modo e faixa. Registre COM-01 a COM-08 e UHF-01 a UHF-04 na [matriz](Control_iD_Documentacao/matriz_homologacao.csv). Confirme formato e estabilidade do identificador de tag e evento, relógios, portal, leitura cruzada, presença, dois veículos seguidos, posição, distância e velocidade. Meça a janela de correlação e a repetição após reinício e interrupção da LAN. Confira revogação e evidências separadas de acionamento e passagem.

Na Hikvision iDS-2CD7A46G0/P-IZHS, registre variante, firmware, transporte ANPR, corpo, anexo JPEG, faixa, IDs e respostas com e sem imagem. Teste placa antiga, Mercosul, OCR vazio, placa ausente do cadastro e divergência. Mantenha a câmera em observação. O [contrato de bancada](API_E_INTEGRACOES.md#contrato-normalizado-de-bancada) foi exercitado com dados fictícios. Permanecem pendentes a validação do transporte nativo, calibração e retenção de mídia. Nenhum equipamento ou firmware foi homologado.
