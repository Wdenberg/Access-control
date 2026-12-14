import Image from "next/image";
import { useState } from "react";
import { api } from "@/components/configuracoes/api";
import { formatarNomeProprio } from "@/lib/formatarNomeProprio";
import { type Evento } from "@/modules/facial/facial.schema";
import { gestao, tipos } from "./comum";
import { useEventos } from "./useEventos";

type Pagina = { items: Evento[]; nextCursor?: string; simulacaoAtiva: boolean };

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

export function EventosFaciais({ fuso, permissoes, periodo }: { fuso: string; permissoes: string[]; periodo?: string }) {
  const { id, cabecalho, pagina, falha, anterior, navegar, op, setRevisao, hora, filtrosPainel } = useEventos<Pagina>(fuso, "/access-events", periodo);
  function confirmar(e: Evento, estado: "ACIONADO" | "PASSAGEM") {
    void op.executar(async () => {
      await api("/access-events/" + e.id + "/evidencia-simulada", "POST", { estado });
      setRevisao(v => v + 1);
    });
  }

  return <section aria-labelledby={id} className="config-card">
    {cabecalho}
    {filtrosPainel}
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
        {periodo === undefined && pagina.simulacaoAtiva && e.simulado && e.comando && permissoes.includes(gestao) &&
          (!e.acionadoEm || !e.passagemEm) && <footer className="flex basis-full flex-wrap gap-2">
          {!e.acionadoEm && <button className="btn btn-secondary" disabled={op.ocupado}
            onClick={() => confirmar(e, "ACIONADO")}>Simular acionamento</button>}
          {!e.passagemEm && <button className="btn btn-secondary" disabled={op.ocupado}
            onClick={() => confirmar(e, "PASSAGEM")}>Simular passagem</button>}
        </footer>}
      </article>;
    })}
    {periodo === undefined && pagina?.nextCursor && <button className="btn btn-secondary" onClick={() => navegar(pagina.nextCursor)}>Acessos anteriores</button>}
  </section>;
}
