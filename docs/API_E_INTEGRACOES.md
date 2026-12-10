# API e integrações

A API humana começa em `/api/v1`. Valide entrada e saída pública com schemas Zod. Publique OpenAPI 3.1 e Swagger UI com acesso administrativo. Mantenha exemplos fictícios. Exponha erros com código estável e identificador de requisição.

| Método e caminho inicial | Uso |
|---|---|
| POST /api/v1/auth/{login,refresh,logout} | Login, rotação e encerramento |
| GET /api/v1/auth/me | Sessão e permissões atuais |
| GET/POST /api/v1/{users,people,units,devices,access-points,visits,vehicles} | Listagem e criação, com filtro e cursor onde aplicável |
| POST /api/v1/visits/{id}/confirmation | Registrar decisão do morador |
| POST /api/v1/access-points/{id}/release | Liberação com motivo e referência ao atendimento, quando aplicável |
| POST /api/v1/devices/{id}/connection-test | Teste com timeout para dispositivo previamente cadastrado |
| GET /api/v1/access-events | Histórico filtrado por ponto, sentido e período |
| GET /api/v1/access-events/stream | Atualização autenticada com cursor |
| GET /api/v1/openapi.json | Contrato OpenAPI |

Use 401 para sessão ausente/inválida, 403 para permissão insuficiente, 409 para conflito de estado, 422 para validação e 429 com Retry-After ao exceder o limite. Separe autorização de mídia do acesso à lista.

## Adaptadores

- Faciais Control iD. Homologue cadastro e revogação, identificação, consulta de autorização, sessão do dispositivo e acionamento. O iDFace Max aciona a SecBox no fluxo de acesso. Para abertura manual, valide o comando adequado ao modelo. Use identidade de dispositivo, sem cookies humanos.
- Antenas Control iD. Verifique formato e comprimento do identificador da tag, efeito de leituras repetidas e leitura cruzada entre faixas. Capture o comportamento da entrada de presença quando usada.
- Hikvision LPR. Homologue primeiro a iDS-2CD7A46G0/P-IZHS e registre variante, firmware, transporte, corpo, anexos e semântica de faixa. Teste placas Mercosul e anteriores, leitura sem imagem e duplicatas. A DS-2CD2021G1-I fica fora da lista de ANPR homologado.

Interfaces de hardware são definidas com o contrato oficial e amostras sanitizadas do firmware real. Registre identidade de origem, tamanho máximo, timeout e estratégia de repetição. A API do equipamento deve permanecer na rede interna. Para testes de comunicação, limite alvos à rede operacional autorizada e bloqueie redirecionamentos inesperados.

Fontes: [Control iD Access API](https://www.controlid.com.br/docs/access-api-pt/), [Hikvision ISAPI Developer Guide](https://tpp.hikvision.com/download/), [Ficha Hikvision iDS-2CD7A46G0/P-IZHS(Y)](https://www.hikvision.com/content/dam/hikvision/pt-br/iDS-2CD7A46G0_P-IZHSY-C_Datasheet_20231122.pdf).
