# Guia de integração (síntese técnica independente)

## Arquitetura proposta
Backend central -> API REST dos dispositivos para provisionamento; dispositivos -> callbacks HTTP do backend para decisão; Monitor -> eventos físicos e sincronização. PostgreSQL registra pessoas, credenciais, dispositivos, portais, decisões e evidências. Separar autorização de confirmação física de passagem.

## Provisionamento
1. Inventariar modelo, serial, firmware, licença, endereço, portal e módulo de acionamento. Isolar rede e trocar credenciais iniciais.
2. POST /login.fcgi com login e password; guardar session apenas no servidor. Usar session na query dos comandos e renovar quando inválida.
3. Consultar system_information, load_objects e get_configuration conforme documentação. Usar IDs de 64 bits; em Java long, em JavaScript evitar perda de precisão.
4. Criar usuário com create_objects; consultar com load_objects; alterar com modify_objects; remover com destroy_objects após validar dependências. Manter mapeamento por dispositivo.
5. Criar objeto devices representando o servidor (name, ip, public_key), registrar ID retornado em online_client.server_id. Não confundir com device_id físico.
6. Ativar general.online=1 e general.local_identification=1 para Pro; conferir parâmetros compatíveis. iDFace Max V7 não aceita ihm_enterprise_mode. Consultar configuração após escrita.
7. Implementar callbacks no endereço configurado antes de ativar online. Validar session_is_valid.fcgi e device_is_alive.fcgi. Verificar tráfego real do equipamento, não apenas curl local.

## Contratos essenciais
| Operação | Endpoint | Observação |
|---|---|---|
| Sessão | login.fcgi | JSON |
| Configuração | get_configuration.fcgi / set_configuration.fcgi | JSON |
| Identificação Pro | new_user_identified.fcgi | POST form-urlencoded; device_id, user_id, portal_id, uuid, time, event; uhf_tag quando disponível |
| UHF Enterprise | new_uhf_tag.fcgi | POST form-urlencoded; uhf_tag, uuid, device_id, portal_id, time |
| Facial Enterprise | new_face_template.fcgi | depende de versão, configuração e formato do template |
| Cadastro remoto | remote_enroll.fcgi | operação assíncrona conforme configuração |
| Cadastro de foto | user_set_image.fcgi / user_set_image_list.fcgi | conferir formato; envio individual binário conforme documentação |
| Retorno de cadastro | face_create.fcgi / face_template_create.fcgi | validar persistência e correlação |
| Monitor | /api/notifications/user_image, /api/notifications/face_template, /api/notifications/door, /api/notifications/secbox | rotas conforme função e versão |

A resposta de identificação deve respeitar o objeto result e os códigos de evento/ações da documentação oficial; HTTP 200 sozinho não comprova autorização. Não usar uma rota UHF Enterprise como único receptor no modo Pro.

## Acionamento
Para iDFace, ação sec_box. Para iDUHF, door corresponde ao relé interno e sec_box ao externo. Validar iDFace Max e Lite no equipamento antes de liberar atuação. Não enviar comando de abertura adicional se a resposta de autorização já aciona o relé. Começar em simulação; instalar e testar circuito com profissional qualificado. Preservar saída de emergência e dispositivos antiesmagamento.

## Confiabilidade e segurança
- Autorização deny-by-default para credenciais/dispositivos desconhecidos; contingência explicitamente definida e testada.
- Correlacionar uuid, device_id, portal_id; deduplicar retransmissões com persistência, sem descartar passagens legítimas. Separar decisão de movimento físico.
- Medir latência p50/p95/p99 frente ao request_timeout configurado; alertar sobre perdas e quedas de comunicação.
- Segregar rede, restringir origem de callbacks, HTTPS onde suportado, proteger segredos e não expor FCGI à Internet. Não registrar sessões, fotos, templates ou senhas em logs.
- Minimizar biometria, definir base legal e retenção com responsável de privacidade, criptografar armazenamento e restringir acesso; remover cópias no desligamento conforme política.
- Conferir documentação de contingência, Monitor e Push pelo índice oficial.

## Referência
[Índice de fontes](INDICE.md). Este guia não substitui contratos detalhados de firmware nem representa certificação do fabricante.
