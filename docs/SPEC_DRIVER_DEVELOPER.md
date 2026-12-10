# Spec Driver Developer — ZartDomus v0.1

## Objetivo

Controle de acesso local para condomínio. O porteiro usa uma tela para pessoas e outra para veículos. O primeiro piloto usa um iDFace Max com SecBox. A estrutura aceita múltiplos pontos e equipamentos e prevê iDFace, iDUHF Lite, iDUHF e Hikvision LPR após homologação por modelo e firmware.

## Requisitos

| ID | Requisito e critério de aceite |
|---|---|
| RF01 | Controle de Acesso exibe eventos faciais com foto disponível, nome, tipo, horário, ponto, resultado e sentido. Morador mostra bloco e apartamento. Visitante mostra CPF mascarado e unidade visitada. Prestador mostra CPF mascarado e destino do serviço. |
| RF02 | Controle de Acesso Veicular exibe foto LPR quando recebida, placa, horário, ponto e sentido. Veículo cadastrado mostra morador, bloco e apartamento. Placa conhecida pelo OCR e ausente do cadastro exibe **VEÍCULO NÃO CADASTRADO**. Falha de OCR tem estado próprio. |
| RF03 | Cadastros permite ao porteiro autorizado buscar, criar e editar moradores, visitantes e prestadores. A ficha do morador vincula veículos, placas e tags. |
| RF04 | Visitante e prestador aguardam confirmação a cada chegada. O porteiro registra o morador ativo da unidade responsável, o canal de confirmação e o horário. Para serviço em área comum, registra-se também a unidade responsável separadamente do destino. |
| RF05 | Configurações gerencia contas individuais, permissões, pontos e listas separadas de Faciais, Antenas e Câmeras LPR. Exibe teste de comunicação e última atividade por equipamento. |
| RF06 | O iDFace Max reconhece localmente no piloto. A autorização central verifica pessoa, credencial, ponto, sentido e regra ativa. Liberação, acionamento e passagem são registros distintos. |
| RF07 | O operador autorizado libera manualmente com motivo, respeitando RF04 e o escopo do ponto. Tentativa, decisão, autorização do morador e ator são auditáveis. |
| RF08 | Sem internet externa, a operação funciona pela LAN. Perda do servidor ou comunicação tem estado operacional distinto. O comportamento autônomo é homologado em bancada antes da ativação em campo. |

## Fluxos e invariantes

- Atendimento temporário segue `AGUARDANDO_MORADOR → AUTORIZADO | NEGADO | EXPIRADO | CANCELADO`. A autorização informa validade e pontos elegíveis. A primeira entrada consome a autorização de entrada. A saída pode ser registrada no mesmo atendimento. Nova chegada exige nova confirmação.
- Sem confirmação válida, o backend recusa entrada manual e facial para visitante e prestador. Uma permissão de operador não substitui a autorização do morador.
- Uma decisão de acesso produz no máximo uma intenção de acionamento. Em timeout de acionamento com resultado incerto, indique o estado ao operador e reconcilie quando houver evidência. Preserve a saída de emergência sob responsabilidade da instalação.
- Eventos repetidos são deduplicados por dispositivo e identificador confiável, com fallback documentado após observar o firmware. Leituras de tag e placa são correlacionadas por ponto, faixa, janela e identidade compatível. Divergência fica explícita e a câmera inicia em modo de observação.
- O sentido deriva do ponto, canal ou configuração do dispositivo validada em campo. Registre horário da origem e do recebimento. Armazene UTC e apresente no fuso configurado.
- O CPF completo exige permissão específica e auditoria. Proteja imagens e credenciais de dispositivos. Use marcadores quando faltar imagem e mantenha a retenção de dados configurada antes do piloto real.

## Critério do primeiro piloto

Em bancada, cadastrar morador e facial, reconhecer, autorizar, observar o acionamento da SecBox, revogar e confirmar a negativa. Abrir um atendimento temporário, demonstrar recusa enquanto pendente e liberar após confirmação válida. Repetir com indisponibilidade e registrar os estados observados.
