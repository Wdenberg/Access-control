import Camera01Icon from "@hugeicons/core-free-icons/Camera01Icon";
import { Icone } from "@/components/ui/Icone";
import { devNotice as DevNotice, DevSection } from "@/components/ui/DevState";

export default function ControleAcessoVeicularPage() {
  return (
    <div className="space-y-6">
      <header className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-text-primary">Controle de Acesso Veicular</h1>
          <p className="text-text-muted mt-1">
            Foto LPR, placa, dados do morador, sentido, horários e estados de desconhecido e divergência
          </p>
        </div>
        <span className="dev-badge">DEV</span>
      </header>

      <DevNotice>
        <strong>Estado de Desenvolvimento:</strong> Esta página ainda não possui fluxo implementado.
        O módulo de controle de acesso veicular será desenvolvido na etapa Z06.
      </DevNotice>

      <section className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
        <DevSection
          title="Identificação LPR"
          description="Foto da placa, OCR, dados do veículo e morador"
        >
          <div className="space-y-3">
            <div className="aspect-video bg-bg-secondary rounded-lg flex items-center justify-center border border-border">
              <span className="flex flex-col items-center gap-2 text-text-secondary">
                <Icone icon={Camera01Icon} size={32} />
                Foto LPR indisponível
              </span>
            </div>
            <div className="grid gap-2 sm:grid-cols-2 text-sm">
              <div>
                <span className="text-text-secondary block">Placa</span>
                <span className="font-mono font-medium text-lg">ABC-1D34</span>
              </div>
              <div>
                <span className="text-text-secondary block">Horário</span>
                <span>10/12/2026 10:30:15</span>
              </div>
              <div>
                <span className="text-text-secondary block">Ponto</span>
                <span>Entrada Veicular</span>
              </div>
              <div>
                <span className="text-text-secondary block">Sentido</span>
                <span><span className="badge badge-neutral">Entrada</span></span>
              </div>
            </div>
          </div>
        </DevSection>

        <DevSection
          title="Veículo Cadastrado"
          description="Dados do morador proprietário"
        >
          <div className="space-y-3 text-sm">
            <div className="flex items-center gap-3 p-3 bg-surface-hover rounded-lg">
              <div className="w-12 h-12 rounded-full bg-brand-primary flex items-center justify-center text-text-inverse font-bold">
                JS
              </div>
              <div>
                <p className="font-medium">João Silva</p>
                <p className="text-text-muted">Bloco A - Ap 101</p>
              </div>
            </div>
            <div className="grid gap-2 sm:grid-cols-2">
              <div>
                <span className="text-text-secondary block">Marca/Modelo</span>
                <span>Honda Civic</span>
              </div>
              <div>
                <span className="text-text-secondary block">Cor</span>
                <span>Prata</span>
              </div>
            </div>
          </div>
        </DevSection>

        <DevSection
          title="Estados Especiais"
          description="Veículo não cadastrado, falha OCR, divergência"
        >
          <div className="space-y-2">
            <div className="p-3 rounded-lg border border-warning bg-warning-bg">
              <p className="font-medium text-warning flex flex-wrap items-center gap-2">
                <span className="badge badge-warning">VEÍCULO NÃO CADASTRADO</span>
                Placa XYZ-9876 não encontrada no cadastro
              </p>
            </div>
            <div className="p-3 rounded-lg border border-error bg-error-bg">
              <p className="font-medium text-error flex flex-wrap items-center gap-2">
                <span className="badge badge-error">FALHA OCR</span>
                Não foi possível ler a placa da imagem
              </p>
            </div>
            <div className="p-3 rounded-lg border border-[var(--color-divergencia)] bg-[var(--color-divergencia-bg)]">
              <p className="font-medium text-[var(--color-divergencia)] flex flex-wrap items-center gap-2">
                <span className="badge badge-divergencia">DIVERGÊNCIA</span>
                Tag UHF não confere com placa LPR
              </p>
            </div>
          </div>
        </DevSection>
      </section>

      <DevSection
        title="Eventos Recentes (Simulado)"
        description="Histórico de acessos veiculares"
      >
        <div className="table-container">
          <table className="table" role="table">
            <thead>
              <tr>
                <th scope="col">Horário</th>
                <th scope="col">Ponto</th>
                <th scope="col">Placa</th>
                <th scope="col">Morador / Status</th>
                <th scope="col">Sentido</th>
                <th scope="col">Estado</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>10:30:15</td>
                <td>Entrada Veicular</td>
                <td><code className="font-mono">ABC-1D34</code></td>
                <td>João Silva (Bloco A - Ap 101)</td>
                <td><span className="badge badge-neutral">Entrada</span></td>
                <td><span className="badge badge-autorizado">Autorizado</span></td>
              </tr>
              <tr>
                <td>10:25:40</td>
                <td>Saída Veicular</td>
                <td><code className="font-mono">DEF-2E56</code></td>
                <td>Maria Santos (Bloco B - Ap 202)</td>
                <td><span className="badge badge-neutral">Saída</span></td>
                <td><span className="badge badge-autorizado">Autorizado</span></td>
              </tr>
              <tr>
                <td>10:20:12</td>
                <td>Entrada Veicular</td>
                <td><code className="font-mono">XYZ-9876</code></td>
                <td><span className="text-error">Não cadastrado</span></td>
                <td><span className="badge badge-neutral">Entrada</span></td>
                <td><span className="badge badge-nao-cadastrado">Não Cadastrado</span></td>
              </tr>
              <tr>
                <td>10:15:33</td>
                <td>Entrada Veicular</td>
                <td><code className="font-mono">---</code></td>
                <td><span className="text-error">Falha OCR</span></td>
                <td><span className="badge badge-neutral">Entrada</span></td>
                <td><span className="badge badge-falha-ocr">Falha OCR</span></td>
              </tr>
            </tbody>
          </table>
        </div>
        <div className="card-footer">
          <span className="text-sm text-text-muted">Dados simulados para desenvolvimento</span>
        </div>
      </DevSection>
    </div>
  );
}
