# Tela de espera da iDFace Max

A arte usa o símbolo de public/favicon.svg. O vídeo de 10 segundos tem 800 × 1280 pixels e usa H.264 em MP4. A data e a hora dependem do relógio nativo do terminal.

1. Use o computador do projeto com Node.js e .env.local na rede isolada da bancada. A conexão HTTP não cifra a senha nem a sessão.
2. Guarde o vídeo anterior se quiser reutilizá-lo. O envio substitui a mídia anterior, inclusive se a ativação falhar depois.
3. Abra Aplicar.cmd e confirme com SIM. Informe a conta administrativa da facial na janela local.
4. Confira a tela em repouso e teste o reconhecimento. A opção hide_device_name é documentada para o nome do dispositivo em modo online. A ocultação do serial depende da implementação do firmware.
5. Para sair do modo propaganda, abra Desativar.cmd. Isso mantém o vídeo enviado e as preferências de sobreposição do modo propaganda. Para recuperar um vídeo anterior, reenvie a cópia salva.

[Manual do modo propaganda da Control iD](https://www.controlid.com.br/docs/access-api-pt/fotos-e-logotipo/gerenciar-modo-propaganda/)
