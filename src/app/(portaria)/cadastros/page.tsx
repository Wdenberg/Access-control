import { devNotice as DevNotice, DevSection } from "@/components/ui/DevState";

export default function CadastrosPage() {
  return (
    <div className="space-y-6">
      <header className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-text-primary">Cadastros</h1>
          <p className="text-text-muted mt-1">
            Busca e três formulários condicionais reutilizando campos de pessoa e unidade
          </p>
        </div>
        <span className="dev-badge">DEV</span>
      </header>

      <DevNotice>
        <strong>Estado de Desenvolvimento:</strong> Esta página ainda não possui fluxo implementado.
        O módulo de cadastros (moradores, visitantes, prestadores) será desenvolvido na etapa Z03.
      </DevNotice>

      <DevSection
        title="Busca Unificada"
        description="Busca por nome, CPF, bloco/apartamento, placa ou tag"
      >
        <div className="flex flex-col sm:flex-row gap-4">
          <div className="flex-1">
            <label htmlFor="busca" className="label">
              Buscar
            </label>
            <input
              id="busca"
              type="search"
              className="input"
              placeholder="Nome, CPF, bloco/apartamento, placa, tag..."
              disabled
            />
          </div>
          <div className="flex gap-2">
            <select className="input w-auto" disabled>
              <option>Todos os tipos</option>
              <option>Moradores</option>
              <option>Visitantes</option>
              <option>Prestadores</option>
            </select>
            <button className="btn btn-primary" disabled>
              Buscar
            </button>
            <button className="btn btn-accent" disabled>
              Novo Cadastro
            </button>
          </div>
        </div>
      </DevSection>

      <section className="grid gap-6 md:grid-cols-3">
        <DevSection
          title="Moradores"
          description="Cadastro completo com vinculação de veículos, placas e tags"
        >
          <div className="space-y-3">
            <div className="p-3 rounded-lg border border-border bg-surface-hover">
              <p className="font-medium">João Silva</p>
              <p className="text-sm text-text-muted">Bloco A - Ap 101</p>
              <p className="text-sm text-text-muted">CPF: ***.123.456-**</p>
              <div className="mt-2 flex gap-2">
                <span className="badge badge-info">Ativo</span>
                <span className="badge badge-neutral">2 veículos</span>
                <span className="badge badge-neutral">1 tag</span>
              </div>
            </div>
            <div className="p-3 rounded-lg border border-border bg-surface-hover">
              <p className="font-medium">Maria Santos</p>
              <p className="text-sm text-text-muted">Bloco B - Ap 202</p>
              <p className="text-sm text-text-muted">CPF: ***.789.012-**</p>
              <div className="mt-2 flex gap-2">
                <span className="badge badge-info">Ativo</span>
                <span className="badge badge-neutral">1 veículo</span>
              </div>
            </div>
            <div className="dev-placeholder">
              <span className="dev-placeholder-icon">👤</span>
              <p>Mais moradores...</p>
            </div>
          </div>
        </DevSection>

        <DevSection
          title="Visitantes"
          description="Visitantes com confirmação por morador a cada chegada"
        >
          <div className="space-y-3">
            <div className="p-3 rounded-lg border border-border bg-surface-hover">
              <p className="font-medium">Carlos Oliveira (Visita)</p>
              <p className="text-sm text-text-muted">Visitando: Bloco A - Ap 101</p>
              <p className="text-sm text-text-muted">CPF: ***.345.678-**</p>
              <div className="mt-2 flex gap-2">
                <span className="badge badge-warning">Visitante</span>
                <span className="badge badge-aguardando">Aguardando</span>
              </div>
            </div>
            <div className="dev-placeholder">
              <span className="dev-placeholder-icon">👥</span>
              <p>Mais visitantes...</p>
            </div>
          </div>
        </DevSection>

        <DevSection
          title="Prestadores"
          description="Prestadores com destino do serviço e área comum"
        >
          <div className="space-y-3">
            <div className="p-3 rounded-lg border border-border bg-surface-hover">
              <p className="font-medium">Roberto Lima (Prestador)</p>
              <p className="text-sm text-text-muted">Serviço: Manutenção AR Condicionado</p>
              <p className="text-sm text-text-muted">Destino: Área Comum - Sala de Máquinas</p>
              <p className="text-sm text-text-muted">CPF: ***.901.234-**</p>
              <div className="mt-2 flex gap-2">
                <span className="badge badge-info">Prestador</span>
                <span className="badge badge-aguardando">Aguardando</span>
              </div>
            </div>
            <div className="dev-placeholder">
              <span className="dev-placeholder-icon">🔧</span>
              <p>Mais prestadores...</p>
            </div>
          </div>
        </DevSection>
      </section>

      <DevSection
        title="Formulário de Pessoa (Estrutura)"
        description="Campos compartilhados entre os três tipos"
      >
        <form className="space-y-4 max-w-2xl">
          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <label htmlFor="tipo" className="label">Tipo *</label>
              <select id="tipo" className="input">
                <option value="MORADOR">Morador</option>
                <option value="VISITANTE">Visitante</option>
                <option value="PRESTADOR">Prestador</option>
              </select>
            </div>
            <div>
              <label htmlFor="nome" className="label">Nome Completo *</label>
              <input id="nome" type="text" className="input" placeholder="João da Silva" />
            </div>
          </div>
          <div className="grid gap-4 md:grid-cols-3">
            <div>
              <label htmlFor="cpf" className="label">CPF</label>
              <input id="cpf" type="text" className="input" placeholder="000.000.000-00" />
            </div>
            <div>
              <label htmlFor="email" className="label">E-mail</label>
              <input id="email" type="email" className="input" placeholder="joao@email.com" />
            </div>
            <div>
              <label htmlFor="telefone" className="label">Telefone</label>
              <input id="telefone" type="tel" className="input" placeholder="(11) 99999-9999" />
            </div>
          </div>
          <div>
            <label htmlFor="unidade" className="label">Unidade (Bloco/Apartamento)</label>
            <select id="unidade" className="input">
              <option value="">Selecione...</option>
              <option value="A-101">Bloco A - Ap 101</option>
              <option value="A-102">Bloco A - Ap 102</option>
              <option value="B-201">Bloco B - Ap 201</option>
              <option value="B-202">Bloco B - Ap 202</option>
            </select>
          </div>
          <div>
            <label htmlFor="foto" className="label">Foto</label>
            <input id="foto" type="file" className="input" accept="image/*" />
          </div>
          <div>
            <label htmlFor="observacoes" className="label">Observações</label>
            <textarea id="observacoes" className="input min-h-[80px] resize-y" placeholder="Observações adicionais..." />
          </div>
          <div className="flex justify-end gap-3 pt-4 border-t border-border">
            <button type="button" className="btn btn-secondary">Cancelar</button>
            <button type="submit" className="btn btn-primary">Salvar</button>
          </div>
        </form>
      </DevSection>
    </div>
  );
}