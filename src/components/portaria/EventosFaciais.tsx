import Image from "next/image";
import { useEffect, useState } from "react";
import { api } from "@/components/configuracoes/api";
import { formatarNomeProprio } from "@/lib/formatarNomeProprio";
import { filtros, type Evento } from "@/modules/facial/facial.schema";
import { gestao, tipos, useOperacao } from "./comum";
import { instanteUtc } from "./Decisao";

type Pagina = { items: Evento[]; nextCursor?: string; simulacaoAtiva: boolean };
type Ponto = { nome: string; id: string };

function subtitulo(e: Evento) {
  return [
    e.tipo && tipos[e.tipo],
    e.bloco && "Bloco " + e.bloco,
    e.apartamento && "Ap. " + e.apartamento,
  ].filter(Boolean).join(" · ");
}

function Foto({ evento }: { evento: Evento }) {
  const [falha, setFalha] = useState(false);
  return evento.foto && !falha ?
    <Image src={"/api/v1/access-events/" + evento.id + "/foto"} alt="Foto de identificação" unoptimized
      width={80} height={96} className="rounded-lg object-cover" onError={() => setFalha(true)} /> :
    <span className="badge badge-neutral">Sem foto</span>;
}

export function EventosFaciais({ fuso, permissoes }: { fuso: string; permissoes: string[] }) {
  const [params, setParams] = useState("");
  const [pagina, setPagina] = useState<Pagina>();
  const [pontos, setPontos] = useState<Ponto[]>([]);
  const [falha, setFalha] = useState(false);
  const [revisao, setRevisao] = useState(0);
  const op = useOperacao();
  const horario = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "medium", timeZone: fuso });
  const hora = (iso: string) => horario.format(new Date(iso));
  const anterior = new URLSearchParams(params).has("cursor");
  useEffect(() => {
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
  }, []);
  useEffect(() => {
    let ativo = true;
    let timer: number;
    let fonte: EventSource | undefined;
    async function atualizar() {
      try {
        const r = await api<Pagina>("/access-events?take=5&" + params);
        if (ativo) { setPagina(r); setFalha(false); }
      } catch { if (ativo) setFalha(true); }
      if (ativo && !anterior) timer = window.setTimeout(conectar, 5000);
    }
    function conectar() {
      fonte = new EventSource("/api/v1/access-events/stream?take=5&" + params);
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
  }, [params, anterior, revisao]);

  function navegar(cursor?: string) {
    const alvo = new URLSearchParams(params);
    if (cursor) alvo.set("cursor", cursor);
    else alvo.delete("cursor");
    setPagina(undefined);
    setParams(alvo.toString());
    setRevisao(v => v + 1);
  }

  function confirmar(e: Evento, estado: "ACIONADO" | "PASSAGEM") {
    void op.executar(async () => {
      await api("/access-events/" + e.id + "/evidencia-simulada", "POST", { estado });
      setRevisao(v => v + 1);
    });
  }

  return <section aria-labelledby="leituras" className="config-card">
    <div className="config-header">
      <h2 id="leituras">Acessos de pedestres</h2>
      <button className="btn btn-secondary" onClick={() => navegar()}>Ver mais recentes</button>
    </div>
    <details><summary>Filtrar por ponto, sentido e período</summary>
      <form className="config-form" onSubmit={e => {
        e.preventDefault();
        const form = new FormData(e.currentTarget);
        void op.executar(async () => {
          const alvo = new URLSearchParams();
          for (const [k, v] of form) if (typeof v === "string" && v)
            alvo.set(k, k === "inicio" || k === "fim" ? instanteUtc(v, fuso) : v);
          if (!filtros.safeParse(Object.fromEntries(alvo)).success) throw new Error("Confira o intervalo informado.");
          setParams(alvo.toString());
          setPagina(undefined);
          setRevisao(v => v + 1);
        });
      }}>
        <label>Ponto<select name="pontoId" className="input"><option value="">Todos os pontos</option>
          {pontos.map(p => <option key={p.id} value={p.id}>{p.nome}</option>)}</select></label>
        <label>Sentido<select name="sentido" className="input"><option value="">Todos</option>
          <option value="ENTRADA">Entrada</option><option value="SAIDA">Saída</option>
          <option value="DESCONHECIDO">Desconhecido</option></select></label>
        <label>De<input type="datetime-local" name="inicio" className="input"/></label>
        <label>Até<input type="datetime-local" name="fim" className="input"/></label>
        <button className="btn btn-primary" disabled={op.ocupado}>Aplicar filtros</button>
      </form>
    </details>
    {op.erro && <p role="alert">{op.erro}</p>}
    {falha ? <p role="alert">Sem atualização do servidor. Os registros podem estar desatualizados.</p> :
      <p role="status">{!pagina ? "Consultando acessos…" : !pagina.items.length ? "Nenhum acesso neste período." :
        anterior ? "Histórico · atualização pausada" : "Atualização a cada 5 segundos · " + fuso}</p>}
    {pagina?.items.map(e => {
      const nome = formatarNomeProprio(e.nome ?? "");
      const vinculo = nome && subtitulo(e);
      return <article key={e.id} className="config-header">
        <Foto evento={e}/>
        <div className="flex-1 min-w-48">
          <h3>{nome || "Pessoa não identificada"}</h3>
          {vinculo && <p>{vinculo}</p>}
          <p>{e.ponto} · {e.sentido === "SAIDA" ? "Saída" : e.sentido === "ENTRADA" ? "Entrada" : "Sentido desconhecido"}
            {" · "}{e.origem === "FACIAL" ? "Facial" : "Manual"}{e.simulado && " · Simulação"}</p>
          <p><time dateTime={e.horarioOrigem}>{hora(e.horarioOrigem)}</time></p>
        </div>
        <strong style={{ color: "var(--color-text-primary)" }}
          className={"badge " + (e.resultado === "AUTORIZADO" ? "badge-autorizado" : "badge-negado")}>
          {e.resultado === "NAO_CADASTRADO" ? "NÃO CADASTRADO" : e.resultado.replaceAll("_", " ")}</strong>
        {pagina.simulacaoAtiva && e.simulado && e.comando && permissoes.includes(gestao) &&
          (!e.acionadoEm || !e.passagemEm) && <footer className="flex basis-full flex-wrap gap-2">
          {!e.acionadoEm && <button className="btn btn-secondary" disabled={op.ocupado}
            onClick={() => confirmar(e, "ACIONADO")}>Simular acionamento</button>}
          {!e.passagemEm && <button className="btn btn-secondary" disabled={op.ocupado}
            onClick={() => confirmar(e, "PASSAGEM")}>Simular passagem</button>}
        </footer>}
      </article>;
    })}
    {pagina?.nextCursor && <button className="btn btn-secondary" onClick={() => navegar(pagina.nextCursor)}>Acessos anteriores</button>}
  </section>;
}
