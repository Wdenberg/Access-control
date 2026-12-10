import { devNotice as DevNotice, DevSection } from "@/components/ui/DevState";

export default function ControleAcessoPage() {
  return (
    <div className="space-y-6">
      <header className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-text-primary">Controle de Acesso</h1>
          <p className="text-text-muted mt-1">
            Fluxo facial, filtros de ponto e período, fila aguardando morador
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span className="dev-badge">DEV</span>
        </div>
      </header>

      <DevNotice>
        <strong>Estado de Desenvolvimento:</strong> Esta página ainda não possui fluxo implementado.
        O módulo de controle de acesso facial será desenvolvido na etapa Z05.
      </DevNotice>

      <section className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
        <DevSection
          title="Eventos Faciais"
          description="Foto, nome, tipo, horário, ponto, resultado e sentido"
        >
          <div className="space-y-2 text-sm">
            <div className="flex justify-between">
              <span className="text-text-secondary">Morador</span>
              <span className="font-medium">Bloco / Apartamento</span>
            </div>
            <div className="flex justify-between">
              <span className="text-text-secondary">Visitante</span>
              <span className="font-medium">CPF mascarado + Unidade visitada</span>
            </div>
            <div className="flex justify-between">
              <span className="text-text-secondary">Prestador</span>
              <span className="font-medium">CPF mascarado + Destino do serviço</span>
            </div>
          </div>
        </DevSection>

        <DevSection
          title="Filtros"
          description="Ponto de acesso, período, tipo de pessoa e resultado"
        >
          <div className="space-y-3">
            <div>
              <label className="label">Ponto de Acesso</label>
              <select className="input" disabled>
                <option>Todos os pontos</option>
                <option>Entrada Principal</option>
                <option>Saída Principal</option>
                <option>Garagem</option>
              </select>
            </div>
            <div>
              <label className="label">Período</label>
              <input type="date" className="input" disabled />
            </div>
            <div>
              <label className="label">Tipo</label>
              <select className="input" disabled>
                <option>Todos</option>
                <option>Morador</option>
                <option>Visitante</option>
                <option>Prestador</option>
              </select>
            </div>
          </div>
        </DevSection>

        <DevSection
          title="Fila Aguardando Morador"
          description="Atendimentos temporários aguardando confirmação"
        >
          <div className="dev-placeholder">
            <span className="dev-placeholder-icon">📋</span>
            <p>Nenhum atendimento aguardando</p>
            <p className="text-xs mt-1">Fluxo será implementado em Z03/Z05</p>
          </div>
        </DevSection>
      </section>

      <DevSection
        title="Eventos Recentes (Simulado)"
        description="Histórico de acessos"
      >
        <div className="table-container">
          <table className="table" role="table">
            <thead>
              <tr>
                <th scope="col">Horário</th>
                <th scope="col">Ponto</th>
                <th scope="col">Pessoa</th>
                <th scope="col">Tipo</th>
                <th scope="col">Sentido</th>
                <th scope="col">Resultado</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>10:30:15</td>
                <td>Entrada Principal</td>
                <td>João Silva</td>
                <td><span className="badge badge-info">Morador</span></td>
                <td><span className="badge badge-neutral">Entrada</span></td>
                <td><span className="badge badge-autorizado">Autorizado</span></td>
              </tr>
              <tr>
                <td>10:28:42</td>
                <td>Entrada Principal</td>
                <td>Maria Santos (Visita)</td>
                <td><span className="badge badge-warning">Visitante</span></td>
                <td><span className="badge badge-neutral">Entrada</span></td>
                <td><span className="badge badge-aguardando">Aguardando</span></td>
              </tr>
              <tr>
                <td>10:25:10</td>
                <td>Garagem</td>
                <td>Carlos Oliveira</td>
                <td><span className="badge badge-info">Prestador</span></td>
                <td><span className="badge badge-neutral">Entrada</span></td>
                <td><span className="badge badge-negado">Negado</span></td>
              </tr>
              <tr>
                <td>10:20:05</td>
                <td>Saída Principal</td>
                <td>Ana Costa</td>
                <td><span className="badge badge-info">Morador</span></td>
                <td><span className="badge badge-neutral">Saída</span></td>
                <td><span className="badge badge-autorizado">Autorizado</span></td>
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