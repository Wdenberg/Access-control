# ADR 002 — Sessão e segurança HTTP

**Status** Proposta de parâmetros para implementar a sessão de sete dias.

- JWT de acesso com 15 minutos, algoritmo permitido explicitamente e validação de expiração, emissor e audiência. Vincule a usuário e sessão. Verifique sessão e permissões atuais no backend.
- Refresh token opaco aleatório com pelo menos 256 bits. Persista somente o hash. Rotacione a cada uso em transação com bloqueio, registre o sucessor e revogue a família se detectar reutilização. Serialize refresh no cliente, inclusive entre abas quando suportado. Após resultado ambíguo que impeça renovação segura, solicite login novamente.
- A sessão expira no máximo 168 horas após o login inicial. A rotação não prorroga esse prazo. Calcule os prazos dos dois cookies pelo tempo remanescente. Logout é idempotente, revoga a sessão e limpa cookies com os mesmos atributos de escopo.
- Cookies de tokens HttpOnly, SameSite=Lax, host-only e Secure no ambiente operacional HTTPS. Access no path /, refresh no path /api/v1/auth para cobrir refresh e logout. HTTP sem Secure fica restrito ao desenvolvimento explícito em loopback.
- Valide origem e token CSRF em mutações do navegador, incluindo login, refresh e logout. Use proteção pré-sessão no login. Sem efeitos colaterais em GET. Cookies de tokens ficam fora do JavaScript e do armazenamento da página.
- CORS fica fechado para origens externas por padrão. Se houver cliente web em outra origem autorizado, permita origens exatas configuradas, credenciais e cabeçalhos necessários, responda ao preflight e envie Vary: Origin. Nenhum wildcard com credenciais. Callbacks de hardware usam autenticação de dispositivo em rotas separadas.
- Use hash de senha Argon2id, mensagens de login genéricas e logs sem tokens, credenciais ou CPF. Mostre vínculo de sessão revogada imediatamente nas operações protegidas.

Referência: [OWASP CSRF Prevention Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html).
