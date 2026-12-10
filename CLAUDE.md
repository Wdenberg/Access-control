# ZartDomus

Leia `docs/SPEC_DRIVER_DEVELOPER.md`, o item do plano e os ADRs relacionados antes de alterar código. O escopo vem da tarefa atual e das decisões registradas. Se houver conflito, registre-o e mantenha a decisão de negócio explícita.

- Projeto novo. Use Next.js App Router, TypeScript strict e PostgreSQL. Organize o MVC em páginas e componentes, Route Handlers e serviços de domínio.
- Valide entradas com Zod. Aplique autorização no servidor, inclusive nas rotas chamadas diretamente. Use transação nas mudanças de estado e audite ações operacionais.
- Separe identidade humana de credenciais de dispositivos. Use simuladores nos testes automatizados e fixtures fictícias.
- Siga o design por tokens e componentes reutilizáveis. Preserve os quatro menus operacionais.
- Use `zartdomus-dev` para implementar a tarefa e `zartdomus-testes` para escrever ou revisar seus testes. Coordene alterações concorrentes para evitar editar o mesmo arquivo.
- Encerre com arquivos alterados, comandos executados, resultados e pendências verificáveis. Mantenha a documentação alinhada ao que foi implementado.
