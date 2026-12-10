# ADR 004 — Acesso, dispositivos e acionamento

**Status** Regra do negócio definida. Contratos de hardware sujeitos a homologação.

A autorização é central. Cadastro de pessoa e autorização de visita têm ciclos separados. Visitantes e prestadores precisam de aprovação do morador a cada chegada. Ponto de acesso identifica o local operado pelo porteiro. O adaptador interpreta o hardware e o serviço decide a permissão. A configuração indica um único responsável pelo acionamento por ponto. No piloto, use iDFace Max e SecBox. As primeiras leituras LPR são registradas como observação. A ativação de qualquer política autônoma exige testes de perda de comunicação, revogação e saída. Guarde separadamente decisão, comando e evidência física.
