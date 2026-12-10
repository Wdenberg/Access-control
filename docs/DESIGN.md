# Design da portaria

| Tema | Principal — 60% | Secundária — 30% | Destaque — 10% |
|---|---|---|---|
| Dia | Marfim Guarita `#F4F1E9` | Azul Patrimonial `#003E51` | Ouro Velho `#C9A23A` |
| Noite | Noite Petróleo `#061A21` | Azul Patrimonial `#003E51` | Dourado Âmbar `#E8864C` |

Use CSS custom properties por tema para fundo, superfícies, texto, bordas, foco, destaque e estados. A distribuição descreve a hierarquia visual. Teste contraste de texto, botões e foco nas duas paletas. Use texto e ícones junto à cor de estado. Mantenha seletor Dia/Noite e preferência por operador, com tema do sistema como padrão inicial.

## Menus

- **Controle de Acesso**. Fluxo facial, filtros de ponto e período, fila Aguardando morador.
- **Controle de Acesso Veicular**. Foto, placa, dados do morador, sentido, horários e estados de desconhecido e divergência.
- **Cadastros**. Busca e três formulários condicionais reutilizando campos de pessoa e unidade.
- **Configurações**. Usuários e permissões, pontos e seções Faciais, Antenas e Câmeras LPR.

Concentre peças reutilizáveis em componentes para navegação, foto com fallback, unidade, status, sentido, horário, filtros, campos Zod, confirmação e estados de carregamento. Mantenha endpoints e regras de permissão no servidor. A interface oculta ações indisponíveis e explica impedimentos. Suporte teclado e foco no diálogo. Mascaramento do CPF começa na resposta padrão da API.
