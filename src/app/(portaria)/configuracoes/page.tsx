import { devNotice as DevNotice, DevSection } from "@/components/ui/DevState";

export default function ConfiguracoesPage() {
  return (
    <div className="space-y-6">
      <header className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-text-primary">Configurações</h1>
          <p className="text-text-muted mt-1">
            Usuários e permissões, pontos e seções Faciais, Antenas e Câmeras LPR
          </p>
        </div>
        <span className="dev-badge">DEV</span>
      </header>

      <DevNotice>
        <strong>Estado de Desenvolvimento:</strong> Esta página ainda não possui fluxo implementado.
        O módulo de configurações será desenvolvido na etapa Z04.
      </DevNotice>

      <section className="grid gap-6 md:grid-cols-2 lg:grid-cols-4">
        <DevSection
          title="Usuários e Permissões"
          description="Contas individuais, RBAC, gestão de acesso"
        >
          <div className="space-y-3">
            <div className="p-3 rounded-lg border border-border bg-surface-hover">
              <p className="font-medium">admin@zartdomus.local</p>
              <p className="text-sm text-text-muted">Administrador do Sistema</p>
              <div className="mt-2 flex gap-2">
                <span className="badge badge-info">Admin</span>
                <span className="badge badge-success">Ativo</span>
              </div>
            </div>
            <div className="p-3 rounded-lg border border-border bg-surface-hover">
              <p className="font-medium">porteiro@zartdomus.local</p>
              <p className="text-sm text-text-muted">Operador de Portaria</p>
              <div className="mt-2 flex gap-2">
                <span className="badge badge-neutral">Operador</span>
                <span className="badge badge-success">Ativo</span>
              </div>
            </div>
            <div className="dev-placeholder">
              <span className="dev-placeholder-icon">👤</span>
              <p>Mais usuários...</p>
            </div>
          </div>
        </DevSection>

        <DevSection
          title="Pontos de Acesso"
          description="Cadastro e configuração de pontos físicos"
        >
          <div className="space-y-3">
            <div className="p-3 rounded-lg border border-border bg-surface-hover">
              <p className="font-medium">Entrada Principal</p>
              <p className="text-sm text-text-muted">ENTRADA_PEDESTRE</p>
              <p className="text-sm text-text-muted font-mono">192.168.1.100:8080</p>
              <div className="mt-2 flex gap-2">
                <span className="badge badge-success">Ativo</span>
                <span className="badge badge-neutral">2 dispositivos</span>
              </div>
            </div>
            <div className="p-3 rounded-lg border border-border bg-surface-hover">
              <p className="font-medium">Garagem</p>
              <p className="text-sm text-text-muted">ENTRADA_VEICULAR</p>
              <p className="text-sm text-text-muted font-mono">192.168.1.101:8080</p>
              <div className="mt-2 flex gap-2">
                <span className="badge badge-success">Ativo</span>
                <span className="badge badge-neutral">3 dispositivos</span>
              </div>
            </div>
            <div className="dev-placeholder">
              <span className="dev-placeholder-icon">🚪</span>
              <p>Mais pontos...</p>
            </div>
          </div>
        </DevSection>

        <DevSection
          title="Faciais (iDFace)"
          description="iDFace Max, iDFace - reconhecimento facial"
        >
          <div className="space-y-3">
            <div className="p-3 rounded-lg border border-border bg-surface-hover">
              <p className="font-medium">iDFace Max - Portaria</p>
              <p className="text-sm text-text-muted">Modelo: iDFace Max</p>
              <p className="text-sm text-text-muted">Firmware: 3.2.1</p>
              <div className="mt-2 flex items-center justify-between">
                <span className="badge badge-success">Online</span>
                <span className="text-xs text-text-muted">Última: 10:30:00</span>
              </div>
            </div>
            <div className="p-3 rounded-lg border border-border bg-surface-hover">
              <p className="font-medium">iDFace - Garagem</p>
              <p className="text-sm text-text-muted">Modelo: iDFace</p>
              <p className="text-sm text-text-muted">Firmware: 2.8.4</p>
              <div className="mt-2 flex items-center justify-between">
                <span className="badge badge-warning">Instável</span>
                <span className="text-xs text-text-muted">Última: 10:25:12</span>
              </div>
            </div>
            <div className="dev-placeholder">
              <span className="dev-placeholder-icon">📷</span>
              <p>Mais faciais...</p>
            </div>
          </div>
        </DevSection>

        <DevSection
          title="Antenas (iDUHF)"
          description="iDUHF Lite, iDUHF - leitura de tags UHF"
        >
          <div className="space-y-3">
            <div className="p-3 rounded-lg border border-border bg-surface-hover">
              <p className="font-medium">iDUHF Lite - Entrada</p>
              <p className="text-sm text-text-muted">Modelo: iDUHF Lite</p>
              <p className="text-sm text-text-muted">Firmware: 1.5.2</p>
              <div className="mt-2 flex items-center justify-between">
                <span className="badge badge-success">Online</span>
                <span className="text-xs text-text-muted">Última: 10:30:05</span>
              </div>
            </div>
            <div className="p-3 rounded-lg border border-border bg-surface-hover">
              <p className="font-medium">iDUHF - Saída</p>
              <p className="text-sm text-text-muted">Modelo: iDUHF</p>
              <p className="text-sm text-text-muted">Firmware: 2.1.0</p>
              <div className="mt-2 flex items-center justify-between">
                <span className="badge badge-success">Online</span>
                <span className="text-xs text-text-muted">Última: 10:30:03</span>
              </div>
            </div>
            <div className="dev-placeholder">
              <span className="dev-placeholder-icon">📡</span>
              <p>Mais antenas...</p>
            </div>
          </div>
        </DevSection>

        <DevSection
          title="Câmeras LPR (Hikvision)"
          description="Leitura de placas veiculares"
        >
          <div className="space-y-3">
            <div className="p-3 rounded-lg border border-border bg-surface-hover">
              <p className="font-medium">Hikvision LPR - Entrada</p>
              <p className="text-sm text-text-muted">Modelo: DS-2CD4A26FWD-IZHS</p>
              <p className="text-sm text-text-muted">Firmware: 5.5.8</p>
              <div className="mt-2 flex items-center justify-between">
                <span className="badge badge-success">Online</span>
                <span className="text-xs text-text-muted">Última: 10:30:01</span>
              </div>
            </div>
            <div className="p-3 rounded-lg border border-border bg-surface-hover">
              <p className="font-medium">Hikvision LPR - Saída</p>
              <p className="text-sm text-text-muted">Modelo: DS-2CD4A26FWD-IZHS</p>
              <p className="text-sm text-text-muted">Firmware: 5.5.8</p>
              <div className="mt-2 flex items-center justify-between">
                <span className="badge badge-success">Online</span>
                <span className="text-xs text-text-muted">Última: 10:30:02</span>
              </div>
            </div>
            <div className="dev-placeholder">
              <span className="dev-placeholder-icon">🎥</span>
              <p>Mais câmeras...</p>
            </div>
          </div>
        </DevSection>

        <DevSection
          title="Teste de Comunicação"
          description="Verificação de conectividade com dispositivos"
        >
          <div className="space-y-3">
            <button className="btn btn-primary w-full" disabled>
              Testar Todos os Dispositivos
            </button>
            <div className="space-y-2">
              <div className="flex items-center justify-between p-2 rounded border border-border">
                <span>iDFace Max - Portaria</span>
                <span className="badge badge-success">OK (12ms)</span>
              </div>
              <div className="flex items-center justify-between p-2 rounded border border-border">
                <span>iDUHF Lite - Entrada</span>
                <span className="badge badge-success">OK (8ms)</span>
              </div>
              <div className="flex items-center justify-between p-2 rounded border border-border">
                <span>Hikvision LPR - Entrada</span>
                <span className="badge badge-warning">Lento (250ms)</span>
              </div>
            </div>
          </div>
        </DevSection>

        <DevSection
          title="Última Atividade"
          description="Monitoramento de heartbeat dos equipamentos"
        >
          <div className="space-y-2">
            <div className="p-2 rounded border border-border bg-surface-hover text-sm">
              <div className="flex justify-between">
                <span>iDFace Max - Portaria</span>
                <span className="font-mono">10:30:15</span>
              </div>
              <div className="text-text-muted text-xs">Evento facial: João Silva - Autorizado</div>
            </div>
            <div className="p-2 rounded border border-border bg-surface-hover text-sm">
              <div className="flex justify-between">
                <span>iDUHF Lite - Entrada</span>
                <span className="font-mono">10:30:10</span>
              </div>
              <div className="text-text-muted text-xs">Tag lida: TAG-001234 - Veículo ABC-1D34</div>
            </div>
            <div className="p-2 rounded border border-border bg-surface-hover text-sm">
              <div className="flex justify-between">
                <span>Hikvision LPR - Entrada</span>
                <span className="font-mono">10:30:08</span>
              </div>
              <div className="text-text-muted text-xs">Placa: DEF-2E56 - Confiança 98%</div>
            </div>
          </div>
        </DevSection>
      </section>
    </div>
  );
}