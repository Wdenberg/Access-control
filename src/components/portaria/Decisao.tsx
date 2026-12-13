import { useEffect, useRef, useState, type FormEvent } from "react";
import { api } from "@/components/configuracoes/api";
import { confirmacaoSchema, liberacaoManualSchema } from "@/modules/atendimento/atendimento.schema";
import type { Atendimento } from "./ControleAcesso";
import { type ListaPessoas, type Pessoa, type Ponto, useOperacao } from "./comum";

type Acao = {
  visita: Atendimento;
  pontos: Ponto[];
  cancelar: () => void;
  concluir: (mensagem: string) => Promise<void>;
};

// O campo datetime-local expressa a hora da portaria mesmo em uma estação com outro fuso.
export function instanteUtc(valor: string, fuso: string) {
  const formato = new Intl.DateTimeFormat("sv-SE", {
    timeZone: fuso, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit",
  });
  const local = (ms: number) => formato.format(new Date(ms)).replace(" ", "T");
  const base = Date.parse(valor + "Z");
  let instante = base;
  for (let i = 0; i < 2; i++) instante += base - Date.parse(local(instante) + "Z");
  if (local(instante) !== valor) throw new Error("Horário inválido no fuso da portaria.");
  return new Date(instante).toISOString();
}

function validadeUtc(valor: string, fuso: string) {
  const fim = instanteUtc(valor, fuso);
  if (Date.parse(fim) <= Date.now()) throw new Error("Informe uma validade futura no fuso da portaria.");
  return fim;
}

export function Confirmar({ visita, pontos, unidadeId, fuso, cancelar, concluir }: Acao & { unidadeId: string; fuso: string }) {
  const [moradores, setMoradores] = useState<Pessoa[]>();
  const [decisao, setDecisao] = useState("");
  const { erro, ocupado, executar } = useOperacao();
  const titulo = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    titulo.current?.focus();
    void executar(async () => {
      const ativos: Pessoa[] = [];
      let cursor: string | undefined;
      do {
        const pagina: ListaPessoas = await api("/pessoas/busca", "POST", { tipo: "MORADOR", ativo: true, unidadeId, cursor, take: 100 });
        ativos.push(...pagina.pessoas);
        cursor = pagina.nextCursor;
      } while (cursor);
      setMoradores(ativos);
    });
  }, [unidadeId, executar]);

  function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const formulario = new FormData(e.currentTarget);
    void executar(async () => {
      const dados = confirmacaoSchema.parse({
        unidadeResponsavelId: unidadeId, moradorId: formulario.get("moradorId"),
        canalConfirmacao: formulario.get("canalConfirmacao"), decisao,
        pontosElegiveis: formulario.getAll("pontosElegiveis"),
        validadeFim: decisao === "AUTORIZADO" ? validadeUtc(String(formulario.get("validadeFim")), fuso) : undefined,
      });
      await api("/atendimentos/" + visita.id + "/confirmacao", "POST", dados);
      await concluir(decisao === "AUTORIZADO" ? "Autorização registrada. Consulte a entrada no histórico." : "Negativa registrada.");
    });
  }
  return <form className="config-form portaria-decisao" onSubmit={enviar} onKeyDown={e => {
    if (e.key === "Escape" && !ocupado) cancelar();
  }}>
    <h4 ref={titulo} tabIndex={-1}>Decisão do morador</h4>
    {!moradores && ocupado && <p role="status">Consultando moradores…</p>}
    {moradores?.length === 0 && <p role="alert">A unidade precisa de um morador ativo para confirmar a chegada.</p>}
    {!!moradores?.length && <>
      <label>Morador responsável<select className="input" required name="moradorId" defaultValue="">
        <option value="">Selecione o morador</option>
        {moradores.map(m => <option key={m.id} value={m.id}>{m.nome}</option>)}
      </select></label>
      <label>Canal de confirmação<input className="input" name="canalConfirmacao" required placeholder="Ex. interfone" /></label>
      <label>Decisão<select className="input" required name="decisao" value={decisao} onChange={e => setDecisao(e.target.value)}>
        <option value="">Selecione a decisão</option>
        <option value="AUTORIZADO">Autorizar</option>
        <option value="NEGADO">Negar</option>
      </select></label>
      {decisao === "AUTORIZADO" && <>
        <label>Validade até ({fuso})<input className="input" name="validadeFim" type="datetime-local" required /></label>
        <fieldset>
          <legend>Pontos de entrada autorizados</legend>
          {!pontos.length && <p role="alert">Ative um ponto de entrada para registrar a autorização.</p>}
          {pontos.map(p => <label key={p.id}>
            <input type="checkbox" name="pontosElegiveis" value={p.id} /> {p.nome}
          </label>)}
        </fieldset>
      </>}
    </>}
    {erro && <p role="alert">{erro}</p>}
    <div className="portaria-acoes">
      {!!moradores?.length && <button className="btn btn-primary" disabled={ocupado || decisao === "AUTORIZADO" && !pontos.length}>Salvar decisão</button>}
      <button type="button" className="btn btn-secondary" disabled={ocupado} onClick={cancelar}>Cancelar</button>
    </div>
  </form>;
}

export function Liberar({ visita, pontos, expirada, cancelar, concluir }: Acao & { expirada: boolean }) {
  const { erro, ocupado, executar } = useOperacao();
  const seletor = useRef<HTMLSelectElement>(null);
  useEffect(() => { seletor.current?.focus(); }, []);

  function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const formulario = new FormData(e.currentTarget);
    void executar(async () => {
      const dados = liberacaoManualSchema.parse({ atendimentoId: visita.id, motivo: formulario.get("motivo") });
      await api("/access-points/" + formulario.get("pontoId") + "/release", "POST", dados);
      await concluir("Intenção de liberação registrada.");
    });
  }
  return <form className="config-form portaria-decisao" onSubmit={enviar} onKeyDown={e => {
    if (e.key === "Escape" && !ocupado) cancelar();
  }}>
    <label>Ponto de entrada<select className="input" name="pontoId" ref={seletor} defaultValue="" required>
      <option value="">Selecione o ponto</option>
      {pontos.map(p => <option key={p.id} value={p.id}>{p.nome}</option>)}
    </select></label>
    <label>Motivo da liberação<input className="input" name="motivo" maxLength={500} required /></label>
    {expirada && <p role="alert">A autorização expirou.</p>}
    {erro && <p role="alert">{erro}</p>}
    <div className="portaria-acoes">
      <button className="btn btn-primary" disabled={ocupado || expirada}>Confirmar liberação</button>
      <button type="button" className="btn btn-secondary" disabled={ocupado} onClick={cancelar}>Cancelar</button>
    </div>
  </form>;
}
