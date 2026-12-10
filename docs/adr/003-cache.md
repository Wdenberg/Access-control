# ADR 003 — Redis para cache e rate limit

**Status** Proposta de implementação.

Redis armazena leituras descartáveis e contadores atômicos com expiração. Comece pelo cache de consultas de configuração sem segredos, TTL de 60 segundos como valor inicial e invalidação após commit. Autorizações, revogação, unicidade, auditoria e idempotência durável permanecem no PostgreSQL. Em falha do cache, consulte o banco.

Para rate limit, use chaves por rota e identidade. Valores iniciais ajustáveis: login 10 tentativas por IP por 5 min e 5 por conta por 15 min, refresh 20 por sessão/min, API humana 120 por usuário/min e callbacks 120 por dispositivo/min, com ajuste por firmware e fluxo medido. Use IP encaminhado apenas de proxy confiável. Se Redis cair, bloqueie operações protegidas pelo limitador com 503 e alerte a operação, preservando o fluxo de contingência homologado no hardware. Retorne 429 e Retry-After quando o limite for atingido.
