# Backlog de desenvolvimento

| Etapa | Entrega                                                                 | Aceite                                                                                                                                                            |
| ----- | ----------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Z01   | Fundação Next.js, TS, PostgreSQL, Redis, Docker, Vitest, layout e temas | Aplicação sobe em LAN, health responde, migração inicial e checks passam                                                                                          |
| Z02   | Identidade, autenticação, usuários, permissões, CSRF, CORS, rate limit  | Sessão de sete dias, rotação, logout e RBAC validados                                                                                                             |
| Z03   | Unidades, pessoas, atendimentos, confirmações e auditoria               | Porteiro cadastra, registra confirmação e respeita escopo                                                                                                         |
| Z04   | Configurações, pontos, dispositivos e adaptador simulado                | Múltiplos dispositivos vinculados, teste de comunicação e eventos simulados. [Fechamento validado em cópia limpa](PLANO_TESTES.md#z04--configurações-em-chromium) |
| Z05   | Fluxo facial e integração iDFace Max + SecBox                           | [Simulação e contrato de bancada](PLANO_TESTES.md#z05--fluxo-facial). Aceite físico T11 pendente |
| Z06   | Veículos, tags UHF, Hikvision LPR e fluxo veicular                      | [Identificação, desconhecidos, correlação e divergência validados com simuladores](PLANO_TESTES.md#z06--fluxo-veicular). T12 físico pendente |
| Z07   | Operação e homologação local                                            | Backup restaurado, perda de comunicação testada, Swagger conferido contra API                                                                                     |

Swagger cresce com as rotas a partir da fundação. Para iniciar, use o prompt Z01. Para as demais etapas, use o prompt de tarefa com o ID correspondente. Decisões abertas antes da operação real: política de contingência por ponto, prazo operacional das visitas, retenção de mídia e dados, e combinações de firmware homologadas. Use configurações explícitas de ambiente de teste até validar essas decisões.
