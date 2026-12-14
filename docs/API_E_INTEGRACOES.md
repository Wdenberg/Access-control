# API e integrações

A API humana começa em `/api/v1`. Valide entrada e saída pública com schemas Zod. Publique OpenAPI 3.1 e Swagger UI com acesso administrativo. Mantenha exemplos fictícios. Exponha erros com código estável e identificador de requisição.

| Método e caminho inicial                                                    | Uso                                                                |
| --------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| POST /api/v1/auth/{login,refresh,logout}                                    | Login, rotação e encerramento                                      |
| GET /api/v1/auth/me                                                         | Sessão e permissões atuais                                         |
| GET/POST /api/v1/{users,devices,access-points}                               | Listagem e criação de contas, dispositivos e pontos                 |
| PATCH /api/v1/{devices,access-points}/{id}                                  | Edição e desativação de dispositivos e pontos                      |
| GET/POST /api/v1/{pessoas,unidades,veiculos,atendimentos}                    | Consulta paginada e cadastro                                       |
| PATCH /api/v1/pessoas/{id} ou /api/v1/unidades/{id}                          | Edição e desativação do cadastro                                   |
| POST /api/v1/pessoas/busca                                                  | Consulta com filtros no corpo, incluindo CPF exato                 |
| POST /api/v1/veiculos/{id}/tags                                             | Vincular uma tag ao veículo do morador                             |
| GET /api/v1/atendimentos/pontos                                             | Entradas ativas e escopo de liberação do operador                  |
| POST /api/v1/atendimentos/{id}/confirmacao                                  | Registrar decisão do morador                                       |
| POST /api/v1/access-points/{id}/release                                     | Registrar intenção de liberação com motivo e atendimento           |
| GET /api/v1/auditoria                                                       | Consultar auditoria administrativa por entidade                    |
| POST /api/v1/devices/{id}/connection-test                                   | Teste de comunicação com o simulador local                         |
| POST /api/v1/devices/{id}/eventos-simulados                                  | Registro idempotente por dispositivo e identificador externo       |
| GET /api/v1/access-events                                                   | Histórico facial e de decisões manuais simuladas por ponto, sentido e período |
| GET /api/v1/access-events/stream                                            | Página atual por SSE com versão para retomada |
| GET /api/v1/openapi.json                                                    | Contrato OpenAPI                                                   |

Use 401 para sessão ausente/inválida, 403 para permissão insuficiente, 409 para conflito de estado, 422 para validação e 429 com Retry-After ao exceder o limite. Separe autorização de mídia do acesso à lista.

## Operação da portaria na Z03

Envie o cookie de sessão. Nas chamadas POST e PATCH, inclusive na busca, use a origem autorizada e o token de `GET /api/v1/auth/csrf` no cabeçalho `X-CSRF-Token` com o cookie correspondente. Nas consultas paginadas, `take` aceita de 1 a 100 e o padrão é 20. O campo `total` conta os itens da página. Para continuar, envie `nextCursor` como `cursor` e repita os filtros.

1. Use `GET /pessoas` para listar por tipo e `POST /pessoas/busca` para combinar nome, bloco, apartamento, placa, tag, tipo, unidade e estado ativo. Para CPF, envie os onze dígitos ou a versão pontuada no campo `cpf` do corpo JSON. A consulta compara o documento inteiro e devolve `cpfMascarado`. Mantenha o CPF fora da URL e dos logs.
2. Cadastre o morador com uma unidade de `GET /unidades?ativas=true`. Na ficha, envie a placa e o `proprietarioId` a `POST /veiculos`, depois a tag a `POST /veiculos/{id}/tags`. O serviço normaliza a placa em maiúsculas e remove o hífen. Para desativar uma pessoa ou unidade, envie respectivamente `{"ativo":false}` ou `{"ativa":false}` por PATCH. A auditoria participa da transação cadastral.
3. Abra uma chegada em `POST /atendimentos` com `pessoaId`, `unidadeResponsavelId` e `pontoId`. Para o prestador, informe também `destinoServico`, inclusive se a atividade ocorrer em área comum. O histórico mostra “Destino não informado” para prestadores anteriores à migração 0008 sem destino registrado. Uma pendência duplicada retorna 409.
4. Consulte `GET /atendimentos?status=AGUARDANDO_MORADOR`. Para selecionar o confirmador, busque pessoas com `tipo=MORADOR`, `ativo=true` e o `unidadeId` responsável no corpo JSON. Registre `moradorId`, `unidadeResponsavelId`, `canalConfirmacao` e `decisao` em `POST /atendimentos/{id}/confirmacao`. Use `NEGADO` para recusar. Para `AUTORIZADO`, informe `validadeFim` futura com fuso e ao menos um ID de entrada ativa em `pontosElegiveis`. O servidor registra o horário e identifica o operador pela sessão. Um vínculo inválido retorna 403, uma decisão repetida retorna 409 e um prazo encerrado retorna 422.
5. Envie `atendimentoId` e `motivo` a `POST /access-points/{id}/release`. O ponto deve pertencer à autorização e ao escopo do operador. Uma recusa por ponto retorna 403 e preserva a autorização. A primeira liberação válida consome a entrada. Tentativas concorrentes posteriores, pendentes, negadas ou vencidas retornam 409. Uma nova chegada exige nova confirmação.
6. Consulte `GET /atendimentos` para conferir `moradorConfirmador`, `operadorConfirmacao`, `confirmadoEm`, `decisao`, `liberacoesNegadas` e `intencaoLiberacao`. O filtro `pontoId` corresponde ao ponto de chegada. A passagem física depende de evidência posterior do equipamento. A consulta administrativa em `GET /auditoria` exige `consultar_auditoria_administrativa`.

## Adaptadores

### Simulação local da Z04

Em Configurações, um usuário com `gerenciar_contas_permissoes_pontos_dispositivos` pode cadastrar um ponto e vincular vários equipamentos pelo mesmo `pontoId`. A tela agrupa os modelos em Faciais, Antenas, Câmeras LPR e Outros dispositivos. Um ponto admite até um responsável ativo pelo acionamento. A câmera LPR opera em observação. O porteiro com acesso ao painel pode consultar os pontos, mas precisa da permissão de gestão para ver os controles administrativos e consultar `GET /api/v1/devices`. Sem ela, a rota devolve 403.

- `POST /api/v1/devices/{id}/connection-test` aceita `{"cenario":"ONLINE"}` ou `{"cenario":"TIMEOUT"}`. Ambos retornam 200. Em ONLINE, o simulador informa a latência em milissegundos. Ao vencer o prazo de 100 ms, retorna TIMEOUT com `acessivel=false` e `latenciaMs=null`. Cada tentativa atualiza o estado e a última atividade simulada do equipamento, preservando a última comunicação física.
- `POST /api/v1/devices/{id}/eventos-simulados` recebe, por exemplo, `{"eventoExterno":"teste-001","horarioOrigem":"2026-01-15T12:00:00Z"}`. A primeira ocorrência retorna 201, marca o estado simulado como ONLINE e registra o horário de recebimento. Repetir o identificador no mesmo equipamento retorna 200 com `repetido=true` e o evento original, sem atualizar a atividade. O sentido deriva do ponto e fica desconhecido em ponto misto.
- Os testes e eventos novos exigem ponto e equipamento ativos. A API retorna 409 em caso de desativação. A simulação registra observações sem comandar uma porta ou cancela.

A validação física permanece pendente por modelo e firmware. T11 cobre reconhecimento, SecBox, revogação e indisponibilidade. T12 cobre UHF e LPR, incluindo leituras repetidas, faixa adjacente, ausência de foto e reinício.

### Z05 — iDFace Max com SecBox

Em Configurações crie uma entrada ou saída de pedestres. Vincule um iDFace Max ativo e marque-o como responsável pelo acionamento. A SecBox é comandada pela ação do Max. Um segundo acionador no mesmo ponto não é necessário. Use uma base isolada por ambiente porque a confirmação de visita é compartilhada entre as vias de entrada.

Para simular, deixe `CONTROL_ID_DEVICES` vazio e defina `FACIAL_SIMULATION=true` na base de teste. Em desenvolvimento a simulação é padrão na ausência da flag. Em produção a ativação exige a flag explícita. Qualquer valor não vazio em `CONTROL_ID_DEVICES` desabilita a simulação facial, inclusive JSON inválido. Nunca alterne o modo em uma base operacional.

1. Em Cadastros, abra a ficha com permissão de gestão. Consulte `GET /api/v1/faciais?pessoaId=...` e envie `{"pessoaId":"p1","dispositivoId":"max","userId":"17"}` a `POST /api/v1/faciais`. O vínculo central pressupõe que o ID local foi conferido no terminal. Um ID revogado não é reutilizado no mesmo equipamento e modo. Para revogar envie `{"ativa":false}` a `PATCH /api/v1/faciais/{id}`. O cadastro e a remoção da biometria local são passos separados de bancada.
2. Na ficha, escolha a resposta simulada e use **Simular reconhecimento**. A rota `POST /api/v1/devices/{id}/facial-simulado` recebe `userId` decimal como texto, `eventoExterno`, `horarioOrigem` ISO com fuso e `cenario` opcional. ACIONADO registra o retorno, PASSAGEM acrescenta a evidência de passagem e TIMEOUT mantém a incerteza. A primeira decisão retorna 201, a repetida retorna 200 sem nova intenção. O endpoint de observação da Z04 continua sem efeito de autorização.
3. Em Controle de Acesso filtre por `pontoId`, `sentido`, `inicio` e `fim` (instantes ISO inclusivos na origem). O histórico usa `take` e `cursor`, em ordem de recebimento decrescente. O SSE revalida a sessão e a página a cada cinco segundos. O campo `id` do SSE é a versão da página, incluindo evidências. Ao retomar com `Last-Event-ID` igual, recebe apenas comentário de conexão até a próxima alteração. Use a consulta paginada para recuperar eventos anteriores. Após `DEVICE_TIMEOUT_MS` sem confirmação, o painel apresenta a intenção pendente como incerta. A gestão pode reconciliar em `POST /api/v1/access-events/{id}/evidencia-simulada` com `{"estado":"ACIONADO"}` ou `{"estado":"PASSAGEM"}`, sem reenviar o comando.

#### Contrato de bancada

As rotas de equipamento estão fora da API humana em `/api/control-id/{id}/`. O ID do caminho é interno. Configure `CONTROL_ID_DEVICES` no servidor como um objeto JSON indexado por esse ID. Cada valor exige `deviceId`, `portalId`, `identifierId` (leitor facial), `secBoxId` e `token`, todos strings. Use IDs decimais conferidos em bancada e um segredo aleatório exclusivo de pelo menos 32 bytes por terminal, codificado em hexadecimal. Guarde-o fora do repositório. O integrador de rede deve autenticar a origem e fornecer `Authorization: Bearer` com essa chave via TLS. Não confie em cabeçalhos repassados de redes externas. A compatibilidade nativa com esse cabeçalho não foi comprovada. O limite é 120 requisições por minuto por dispositivo e 8192 bytes por corpo. Sem Redis ou persistência, não conceda acesso.

- `POST session_is_valid.fcgi` valida a identidade de bancada e devolve `session_is_valid`. `POST device_is_alive.fcgi` recebe JSON com `access_logs` inteiro não negativo e responde 200 vazio. Ambos atualizam a última comunicação do Max ativo.
- `POST new_user_identified.fcgi` recebe formulário URL-encoded com `device_id`, `portal_id`, `identifier_id`, `uuid`, `time` Unix em segundos, `event` e `user_id`. A janela de relógio de ±30 segundos e os códigos de entrada 7 (identificado) e 3 (desconhecido) são premissas do simulador. Sem identificador confiável não há fallback. A primeira autorização confirmada no banco retorna `result.event=7` e uma ação `sec_box` para o ID configurado. Uma recusa ou repetição válida retorna 6 sem ação. Não envie uma segunda abertura. A operação manual registra somente a intenção do operador. O comando manual simulado é criado apenas no ambiente de simulação.
- `POST evidencias` recebe JSON normalizado pelo integrador com `uuid` da identificação original e `estado` TIMEOUT, ACIONADO ou PASSAGEM. O Monitor bruto precisa de correlação validada por firmware. A abertura de uma porta por si só não comprova passagem.

Confira [modo online](https://www.controlid.com.br/docs/access-api-pt/modos-de-operacao/configurar-modo-online/) e [eventos e respostas](https://www.controlid.com.br/docs/access-api-pt/modos-de-operacao/eventos-de-identificacao-online/) antes da bancada. Preserve a saída de emergência e mantenha a política autônoma desativada até homologação.

### Homologação em bancada

- Faciais Control iD. Homologue cadastro e revogação, identificação, consulta de autorização, sessão do dispositivo e acionamento. O iDFace Max aciona a SecBox no fluxo de acesso. Para abertura manual, valide o comando adequado ao modelo. Use identidade de dispositivo, sem cookies humanos.
- Antenas Control iD. Verifique formato e comprimento do identificador da tag, efeito de leituras repetidas e leitura cruzada entre faixas. Capture o comportamento da entrada de presença quando usada.
- Hikvision LPR. Homologue primeiro a iDS-2CD7A46G0/P-IZHS e registre variante, firmware, transporte, corpo, anexos e semântica de faixa. Teste placas Mercosul e anteriores, leitura sem imagem e duplicatas. A DS-2CD2021G1-I fica fora da lista de ANPR homologado.

Interfaces de hardware são definidas com o contrato oficial e amostras sanitizadas do firmware real. Registre identidade de origem, tamanho máximo, timeout e estratégia de repetição. A API do equipamento deve permanecer na rede interna. Para testes de comunicação, limite alvos à rede operacional autorizada e bloqueie redirecionamentos inesperados.

Fontes: [Control iD Access API](https://www.controlid.com.br/docs/access-api-pt/) [Control_ID_Documentacao] em docs/Control_ID_Documentacao, [Hikvision ISAPI Developer Guide](https://tpp.hikvision.com/download/), [Ficha Hikvision iDS-2CD7A46G0/P-IZHS(Y)](https://www.hikvision.com/content/dam/hikvision/pt-br/iDS-2CD7A46G0_P-IZHSY-C_Datasheet_20231122.pdf).

## Z06 — leituras veiculares

1. Em Cadastros, vincule placa e tag na ficha de um morador ativo. Preserve zeros iniciais. Para revogar, use o botão da ficha ou envie `{}` a `POST /api/v1/veiculos/{id}/tags/{tagId}/revogar` com sessão, CSRF e permissão de cadastro. A tag permanece reservada no histórico.
2. Em Configurações, crie um ponto de entrada ou saída veicular. Vincule a antena iDUHF ou iDUHF Lite como responsável e a câmera Hikvision LPR como observadora. Informe a mesma faixa nos dois cadastros. O sentido deriva do ponto. Pontos mistos e de pedestres retornam 409. Para substituir o tipo de equipamento após leituras, faça novo cadastro.
3. Em laboratório, use `VEHICLE_SIMULATION=true` e deixe `VEHICLE_DEVICES` vazio. Sem opção explícita a simulação é habilitada apenas fora de produção. Com gestão, em “Simular comunicação e evento”, envie a tag ou a placa por “Simular leitura veicular”. A placa vazia simula falha de OCR. O teste genérico de equipamento e o registro legado de observações continuam separados.
4. Em Controle de Acesso Veicular, confira origem e recebimento no fuso da instalação. O painel consulta `GET /api/v1/vehicle-events` e `GET /api/v1/vehicle-events/stream` com sessão e permissão de painel. Há filtros por ponto, sentido e período de origem, paginação por cursor e retomada SSE por Last-Event-ID. A página é ordenada pelo recebimento. Cada leitura mantém sua própria linha e o ID da outra em `parId`.

### Contrato normalizado de bancada

O simulador humano usa `POST /api/v1/devices/{id}/veicular-simulado` com sessão de gestão, origem e CSRF. Retorna `evento` e `repetido`. O integrador de bancada usa `POST /api/integracoes/veicular/{id}`, sem sessão humana, com `Authorization: Bearer <segredo>`. Configure `VEHICLE_DEVICES` no servidor como objeto JSON que associa cada ID interno a um segredo exclusivo de 32 a 256 caracteres. Essa configuração desliga o simulador veicular. Limite de 120 solicitações autenticadas por dispositivo por minuto, com 503 em indisponibilidade do Redis. Use HTTPS e rede restrita.

Exemplos fictícios de corpos independentes em JSON para a antena e a câmera, respectivamente.

```json
{"eventoId":"antena-001","origemEm":"2026-12-14T10:00:00-03:00","tag":"00012"}
```

```json
{"eventoId":"camera-001","origemEm":"2026-12-14T10:00:01-03:00","placa":"ABC1D23"}
```

O limite do corpo é de 1.350.000 bytes. A câmera pode enviar `placa:null` e opcionalmente `fotoBase64` com JPEG puro em Base64. A resposta de bancada contém somente `id` e `repetido`. Uma nova leitura recebe 201 e o reenvio recebe 200. Reutilize o identificador original nas retransmissões, inclusive depois de reiniciar. O recibo não aciona relé nem comprova passagem.

O integrador deve validar modelo, origem e portal antes de normalizar. Para Control iD, confira no [guia local](Control_iD_Documentacao/API/INTEGRACAO.md) os campos device_id, portal_id, uuid, time e uhf_tag dos modos Pro e Enterprise. Para a Hikvision, valide o evento ANPR, a associação do anexo, a faixa e o relógio com amostras da variante instalada. O endpoint recebe JSON normalizado. A tradução de FCGI e do transporte nativo da câmera depende da homologação T12. Não há deduplicação por hash de imagem ou fallback para firmware sem ID confiável.
