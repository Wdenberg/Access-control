import { useEffect, useState } from "react";
import { api } from "@/components/configuracoes/api";
import { filtros } from "@/modules/facial/facial.schema";
import { filtrosSchema } from "@/modules/veicular/veicular.schema";
import { useOperacao } from "./comum";
import { instanteUtc } from "./Decisao";

type Ponto = { nome: string; id: string };

export function useEventos<Pagina extends { nextCursor?: string | null }>(
  fuso: string, rota: "/access-events" | "/vehicle-events", periodo?: string,
) {
  const conjunto = periodo !== undefined;
  const veicular = rota === "/vehicle-events";
  const [params, setParams] = useState(periodo ?? "");
  const [pagina, setPagina] = useState<Pagina>();
  const [pontos, setPontos] = useState<Ponto[]>([]);
  const [falha, setFalha] = useState(false);
  const [revisao, setRevisao] = useState(0);
  const op = useOperacao();
  const horario = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "medium", timeZone: fuso });
  const hora = (iso: string) => horario.format(new Date(iso));
  const anterior = new URLSearchParams(params).has("cursor");
  useEffect(() => {
    if (conjunto) return;
    let ativo = true;
    async function carregarPontos() {
      let cursor: string | undefined;
      const lista: Ponto[] = [];
      do {
        const r: { pontos: Ponto[]; nextCursor?: string } = await api("/access-points?take=100" + (cursor ? "&cursor=" + cursor : ""));
        lista.push(...r.pontos);
        cursor = r.nextCursor;
      } while (cursor && ativo);
      if (ativo) setPontos(lista);
    }
    void carregarPontos().catch(() => { if (ativo) setPontos([]); });
    return () => { ativo = false; };
  }, [conjunto]);
  useEffect(() => {
    let ativo = true;
    let timer: number;
    let fonte: EventSource | undefined;
    async function atualizar() {
      try {
        const r = await api<Pagina>(rota + "?take=5&" + params);
        if (ativo) { setPagina(r); setFalha(false); }
      } catch { if (ativo) setFalha(true); }
      if (ativo && !anterior) timer = window.setTimeout(conectar, 5000);
    }
    function conectar() {
      fonte = new EventSource("/api/v1" + rota + "/stream?take=5&" + params);
      fonte.onmessage = msg => {
        if (ativo) { setPagina(JSON.parse(msg.data)); setFalha(false); }
      };
      fonte.onerror = () => {
        if (!ativo) return;
        setFalha(true);
        // A consulta paginada também renova a sessão antes de reabrir o fluxo.
        if (fonte?.readyState === EventSource.CLOSED) void atualizar();
      };
      fonte.onopen = () => { if (ativo) setFalha(false); };
    }
    function retomar() {
      if (!anterior && document.visibilityState === "visible") setRevisao(v => v + 1);
    }
    if (anterior) void atualizar();
    else {
      conectar();
      document.addEventListener("visibilitychange", retomar);
    }
    return () => {
      ativo = false;
      fonte?.close();
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", retomar);
    };
  }, [params, anterior, revisao, rota]);

  function navegar(cursor?: string) {
    const alvo = new URLSearchParams(params);
    if (cursor) alvo.set("cursor", cursor);
    else alvo.delete("cursor");
    setPagina(undefined);
    setParams(alvo.toString());
    setRevisao(v => v + 1);
  }


  const id = veicular ? "eventos-veiculares" : "eventos-pedestres";
  const titulo = veicular ? "Controle de Acesso Veicular" : "Controle de Acesso";
  const cabecalho = <div className="config-header">
    <h2 id={id}>{conjunto ? titulo : veicular ? "Leituras UHF e LPR" : "Acessos de pedestres"}</h2>
    <div className="flex flex-wrap gap-2">
      <button className="btn btn-secondary" onClick={() => navegar()}>Ver mais recentes</button>
      {conjunto && <button className="btn btn-secondary" disabled={!pagina?.nextCursor}
        onClick={() => navegar(pagina?.nextCursor ?? undefined)}>Eventos anteriores</button>}
    </div>
  </div>;

  const filtrosPainel = !conjunto && (
    <details><summary>Filtrar por ponto, sentido e período</summary>
      <form className="config-form" onSubmit={e => {
        e.preventDefault();
        const form = new FormData(e.currentTarget);
        void op.executar(async () => {
          const alvo = new URLSearchParams();
          for (const [k, v] of form) if (typeof v === "string" && v)
            alvo.set(k, k === "inicio" || k === "fim" ? instanteUtc(v, fuso) : v);
          if (!(veicular ? filtrosSchema : filtros).safeParse(Object.fromEntries(alvo)).success) throw new Error("Confira o intervalo informado.");
          setParams(alvo.toString());
          setPagina(undefined);
          setRevisao(v => v + 1);
        });
      }}>
        <label>Ponto<select name="pontoId" className="input"><option value="">Todos os pontos</option>
          {pontos.map(p => <option key={p.id} value={p.id}>{p.nome}</option>)}</select></label>
        <label>Sentido<select name="sentido" className="input"><option value="">Todos</option>
          <option value="ENTRADA">Entrada</option><option value="SAIDA">Saída</option>
          {!veicular && <option value="DESCONHECIDO">Desconhecido</option>}</select></label>
        <label>De<input type="datetime-local" name="inicio" className="input"/></label>
        <label>Até<input type="datetime-local" name="fim" className="input"/></label>
        <button className="btn btn-primary" disabled={op.ocupado}>Aplicar filtros</button>
      </form>
    </details>
  );
  return { id, cabecalho, pagina, falha, anterior, navegar, op, setRevisao, hora, filtrosPainel };
}
