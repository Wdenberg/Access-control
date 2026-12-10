# Roteiro de homologação técnica interna

Status: NÃO EXECUTADO. Aplicar a matriz CSV individualmente por modelo, firmware, licença, portal e modo operacional.

## Etapas
1. Bancada isolada, inventário, configuração exportada e plano de retorno.
2. Testes REST de autenticação, CRUD, leitura posterior e revogação.
3. Comunicação bidirecional e autorização central; testar mensagens e tipos MIME do firmware.
4. Testes específicos facial/UHF conforme README do modelo.
5. Testes de falha, duplicação, concorrência, reboot, segurança e recuperação.
6. Teste físico com técnico e circuito seguro; medir latência, distância e interferência; registrar resultados reais.
7. Anexar logs sanitizados, versões, capturas e decisão de aceite assinada pelo responsável.

Critério proposto: todos os testes críticos aprovados; zero liberação indevida e zero abertura duplicada nos cenários executados; metas de latência e distância definidas antes da execução; nenhuma falha crítica aberta. Não confundir aprovação em bancada com homologação oficial Control iD ou certificação Anatel. Solicitar ao suporte procedimento formal, declaração de compatibilidade e certificados aplicáveis ao número de série. https://www.controlid.com.br/contato-suporte/
