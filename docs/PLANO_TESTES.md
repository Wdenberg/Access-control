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
