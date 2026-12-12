# Dados e permissões

| Entidade | Campos ou relacionamentos principais |
|---|---|
| users, roles, permissions | Login, senha com hash Argon2id, estado da conta, papel e permissões efetivas |
| sessions, refresh_tokens | Usuário, prazo absoluto, revogação, hash do refresh e vínculo com o sucessor |
| people, units, resident_links | Pessoa, bloco e apartamento únicos em conjunto, vínculo de morador ativo |
| visits, resident_confirmations | Pessoa, categoria, unidade responsável, destino, pontos, estado, validade, morador confirmador e operador |
| vehicles, vehicle_tags | Placa normalizada única, vínculo ao morador, tag ativa única no formato homologado |
| access_points, devices | Nome, tipo, sentido, configuração do ponto e vínculo por equipamento/canal |
| device_credentials | Identidade do dispositivo, configuração protegida e referência à chave empregada |
| face_enrollments | Pessoa, dispositivo, identificador externo e status da sincronização |
| access_events, access_commands | Origem, identificador externo, horários, sentido, decisão, resultado de acionamento e confirmação física |
| media, audit_events | Referência de imagem, retenção, ator, ação, alvo, data e campos seguros |

Use IDs UUID, FKs explícitas e índices para unidade, histórico por ponto/horário e eventos deduplicados. Leia e atualize o estado do atendimento dentro da mesma transação. Registre a decisão e a intenção de acionamento antes de enviar o comando. A exclusão de um cadastro operacional é substituída por desativação quando houver histórico relacionado.

| Permissão | Administrador inicial | Porteiro inicial |
|---|---|---|
| acessar painel e histórico operacional | Sim | Sim |
| cadastrar moradores, visitantes e prestadores | Sim | Sim |
| registrar confirmação do morador | Sim | Sim |
| liberar manualmente em ponto autorizado | Sim | Sim, por ponto |
| visualizar CPF completo | Habilitação explícita | Habilitação explícita |
| gerenciar contas, permissões, pontos e dispositivos | Sim | Concessão explícita |
| consultar auditoria administrativa | Sim | Concessão explícita |

Concessão exige permissão administrativa e só pode incluir privilégios que o administrador concedente possui. Preserve pelo menos um administrador ativo. Revogue sessões quando a conta for desativada. Confirme permissões atuais no servidor em operações protegidas.

## Cadastros e atendimentos da Z03

| Permissão efetiva | Operação |
|---|---|
| `acessar_painel_e_historico` | Consultar pessoas, unidades e histórico operacional. O seletor usa `GET /unidades?ativas=true`. A busca por CPF é exata, no corpo de `POST /pessoas/busca`. O DTO devolve apenas `cpfMascarado`. |
| `cadastrar_moradores_visitantes_prestadores` | Criar, editar e desativar pessoas, vincular veículos e tags e registrar chegadas. O tipo é fixo. O cadastro do morador exige uma unidade ativa. |
| `gerenciar_contas_permissoes_pontos_dispositivos` | Criar unidades e alterar bloco, apartamento, descrição e estado pelo cadastro de unidades. A combinação de bloco e apartamento é única. |
| `registrar_confirmacao_morador` | Registrar autorização ou negativa do morador ativo da unidade responsável. A sessão identifica o operador e o servidor registra o horário. |
| `liberar_manualmente_em_ponto` | Registrar a intenção com motivo obrigatório. Para o porteiro, exija também `liberar_manualmente_em_ponto:{id}` para o ponto escolhido. O administrador com permissão geral tem escopo em todos os pontos. A entrada deve estar ativa e constar da confirmação. |
| `consultar_auditoria_administrativa` | Consultar `GET /auditoria`. A tela operacional usa o histórico de atendimentos com os participantes, as decisões, as negativas de liberação e a intenção registrada. |

As alterações de pessoas e unidades gravam na mesma transação o operador, a ação, o ID do registro e os nomes dos campos alterados. Na edição, omitir o CPF conserva o documento. Enviar `null` remove o CPF e a máscara.

Cada chegada vincula a unidade responsável ao atendimento. Para prestadores, `destinoServico` identifica separadamente o local do serviço, inclusive em área comum. A migração 0008 preserva o histórico anterior com o campo nulo. A consulta exibe “Destino não informado” para esses prestadores.

O operador informa o canal, a decisão e, para aprovar, a validade futura e os pontos de entrada. O horário é apresentado no fuso da instalação. Uma nova chegada exige outra confirmação e cancela a autorização anterior ainda disponível. Na liberação, o bloqueio do atendimento serializa as tentativas. A primeira intenção consome a entrada. A evidência de passagem depende do equipamento.
