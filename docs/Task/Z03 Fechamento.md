# Fechamento da Z03 — cadastros, confirmações e auditoria da portaria

Critério de aceite: um porteiro autorizado consegue buscar, cadastrar e editar uma pessoa, abrir um atendimento, registrar a decisão do morador, liberar a entrada dentro do seu escopo e consultar o resultado no histórico. Uma nova chegada exige nova confirmação. Duas liberações simultâneas para a mesma entrada produzem uma única intenção registrada.

A implementação parte dos serviços existentes e dos 27 testes unitários aprovados na auditoria. O trabalho concentra-se em conectar esses serviços às telas, completar os contratos e demonstrar o fluxo com PostgreSQL e navegador reais.

## 1. Completar os cadastros e os contratos da API

- Conectar Cadastros às unidades e pessoas reais, com formulários condicionais para morador, visitante e prestador. Expor PATCH /api/v1/pessoas/{id} para editar e desativar pessoas, com autorização no servidor e validação Zod. Na ficha do morador, reutilizar as rotas existentes de veículos, placas e tags.
- Implementar busca paginada por nome, bloco/apartamento, placa e tag. Para CPF, usar correspondência exata e enviar o documento no corpo de uma consulta autenticada, evitando sua inclusão em URLs e logs. Manter CPF mascarado nas respostas padrão e preservar os consumidores atuais de GET /pessoas.
- Disponibilizar seleção de unidades ativas nos formulários. Reutilizar os serviços de criação, edição e desativação de unidades com a permissão administrativa existente. O porteiro pode selecionar a unidade responsável sem receber permissão para administrá-la.
- Adicionar destinoServico ao atendimento. Exigi-lo em novas chegadas de prestadores, inclusive em área comum, mantendo unidadeResponsavelId como vínculo separado. Usar migration aditiva com campo anulável para o histórico anterior e apresentar “Destino não informado” nos registros antigos.

## 2. Entregar o fluxo do porteiro e a trilha de auditoria

- Em Cadastros, permitir abrir uma chegada a partir da ficha de visitante ou prestador. Em Controle de Acesso, conectar a fila “Aguardando morador” às rotas de atendimento e confirmação. Exibir pessoa, unidade responsável, destino do serviço quando aplicável e ponto de chegada.
- Na confirmação, selecionar um morador ativo da unidade e registrar canal e decisão. Para aprovação, exigir validade futura e pontos de entrada ativos e elegíveis. O servidor registra horário e operador. A validade será informada explicitamente enquanto o condomínio não definir um prazo operacional.
- Reutilizar a rota de liberação manual com motivo obrigatório. Validar no servidor permissão, escopo do ponto, vigência e consumo da autorização. Exibir no histórico operacional a decisão, o horário e a intenção de liberação. Evidência de passagem física pertence à integração posterior com hardware.
- Gravar alterações de pessoas e unidades junto com a auditoria na mesma transação. Preservar os registros de chegada, confirmação, liberação e negativa. Distinguir o porteiro que registrou a decisão do morador que confirmou. Manter a consulta administrativa protegida pela permissão própria e os dados sensíveis fora dos registros de auditoria.
- Atualizar OpenAPI, documentação de permissões e plano de testes com as rotas, campos, respostas de conflito e critérios executados.

## 3. Demonstrar o aceite

| Verificação               | Evidência para fechar a etapa                                                                                                                                                                                                                                                                        |
| ------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Domínio — T02, T03 e T08  | Cobrir pendência, negativa, expiração, morador inativo ou de outra unidade, nova chegada, CPF mascarado e destino obrigatório para prestador.                                                                                                                                                        |
| Integração — T04          | Em schema PostgreSQL isolado, enviar duas liberações concorrentes para a mesma entrada pelas rotas reais. Exigir um sucesso, um conflito e exatamente uma intenção persistida. Verificar também que uma tentativa fora do ponto autorizado recebe 403 e preserva a autorização para o ponto correto. |
| Persistência e permissões | Aplicar as migrations sobre dados anteriores, ler um atendimento legado e concluir um novo atendimento de prestador em área comum. Verificar que a falha na gravação da auditoria desfaz a alteração cadastral e que chamadas diretas às rotas respeitam as permissões.                              |
| Navegador — T10           | Com conta fictícia de porteiro, buscar, cadastrar, editar, abrir chegada, confirmar, liberar e consultar histórico. Repetir uma chegada e verificar a nova pendência. Exercitar teclado, foco, mensagens de impedimento e contraste nos temas Dia e Noite.                                           |

Divisão da execução: zartdomus-dev fica com aplicação, migration, OpenAPI e documentação funcional. zartdomus-testes fica com fixtures, testes e registro das evidências. A etapa fecha quando lint, typecheck, suíte completa e build passarem, com T04 demonstrado em banco real e T10 demonstrado no navegador. A Z03 pode ser aceita integralmente com dados fictícios e sem equipamento físico.
