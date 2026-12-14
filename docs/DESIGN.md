# Design da portaria

| Tema | Principal — 60% | Secundária — 30% | Destaque — 10% |
|---|---|---|---|
| Dia | Marfim Guarita `#F4F1E9` | Azul Patrimonial `#003E51` | Ouro Velho `#C9A23A` |
| Noite | Noite Petróleo `#061A21` | Azul Patrimonial `#003E51` | Dourado Âmbar `#E8864C` |

Use CSS custom properties por tema para fundo, superfícies, texto, bordas, foco, destaque e estados. A distribuição descreve a hierarquia visual. Teste contraste de texto, botões e foco nas duas paletas. Use texto e ícones junto à cor de estado. Mantenha seletor Dia/Noite e preferência por operador, com tema do sistema como padrão inicial.

## Ícones

Use o componente `Icone` com a coleção gratuita Stroke Rounded do [Hugeicons para React](https://hugeicons.com/docs/integrations/react/quick-start). Importe cada desenho pelo caminho individual de `@hugeicons/core-free-icons` para servir os SVGs localmente. Os traços acompanham a cor do texto. O ícone é decorativo e o controle recebe um rótulo acessível mesmo quando o texto visível é abreviado no celular.

A marca, o favicon e o atalho do celular usam `Building03Icon`. Os arquivos em `public/` usam o azul patrimonial e o ouro velho do tema Dia.

## Início e recursos

A Home em `/` e a página pública `/recursos` mantêm a marca e o seletor de tema no cabeçalho. Os menus aparecem nas páginas operacionais. Na Home, o formulário fica à esquerda e a apresentação à direita. No celular, o formulário vem primeiro.

Após o login, quem tem acesso ao painel segue para Controle de Acesso. As demais contas seguem para Configurações, que mantém suas verificações de permissão. Com sessão ativa, a Home apresenta o nome e o link para continuar. O botão de proposta abre o WhatsApp comercial em outra aba com mensagem editável. O envio fica a cargo da pessoa interessada.

## Menus

- **Controle de Acesso**. Fluxo facial, filtros de ponto e período, fila Aguardando morador.
- **Controle de Acesso Veicular**. Foto, placa, dados do morador, sentido, horários e estados de desconhecido e divergência.
- **Monitoramento**. Histórico em duas colunas com pedestres à esquerda e veículos à direita. O filtro por data usa o fuso da portaria nas duas listas. A paginação é independente. No celular, as listas ficam empilhadas.
- **Cadastros**. Busca e três formulários condicionais reutilizando campos de pessoa e unidade.
- **Configurações**. Usuários e permissões, pontos e seções Faciais, Antenas e Câmeras LPR.

Concentre peças reutilizáveis em componentes para navegação, foto com fallback, unidade, status, sentido, horário, filtros, campos Zod, confirmação e estados de carregamento. Mantenha endpoints e regras de permissão no servidor. A interface oculta ações indisponíveis e explica impedimentos. Suporte teclado e foco no diálogo. Mascaramento do CPF começa na resposta padrão da API.
