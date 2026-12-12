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
| GET /api/v1/access-events                                                   | Histórico por ponto, sentido e período previsto para a integração física |
| GET /api/v1/access-events/stream                                            | Atualização autenticada com cursor prevista para a integração física |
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

### Homologação em bancada

- Faciais Control iD. Homologue cadastro e revogação, identificação, consulta de autorização, sessão do dispositivo e acionamento. O iDFace Max aciona a SecBox no fluxo de acesso. Para abertura manual, valide o comando adequado ao modelo. Use identidade de dispositivo, sem cookies humanos.
- Antenas Control iD. Verifique formato e comprimento do identificador da tag, efeito de leituras repetidas e leitura cruzada entre faixas. Capture o comportamento da entrada de presença quando usada.
- Hikvision LPR. Homologue primeiro a iDS-2CD7A46G0/P-IZHS e registre variante, firmware, transporte, corpo, anexos e semântica de faixa. Teste placas Mercosul e anteriores, leitura sem imagem e duplicatas. A DS-2CD2021G1-I fica fora da lista de ANPR homologado.

Interfaces de hardware são definidas com o contrato oficial e amostras sanitizadas do firmware real. Registre identidade de origem, tamanho máximo, timeout e estratégia de repetição. A API do equipamento deve permanecer na rede interna. Para testes de comunicação, limite alvos à rede operacional autorizada e bloqueie redirecionamentos inesperados.

Fontes: [Control iD Access API](https://www.controlid.com.br/docs/access-api-pt/) [Control_ID_Documentacao] em docs/Control_ID_Documentacao, [Hikvision ISAPI Developer Guide](https://tpp.hikvision.com/download/), [Ficha Hikvision iDS-2CD7A46G0/P-IZHS(Y)](https://www.hikvision.com/content/dam/hikvision/pt-br/iDS-2CD7A46G0_P-IZHSY-C_Datasheet_20231122.pdf).
