"use client";

import Image from "next/image";
import { useState } from "react";
import type { EventoVeicular } from "@/modules/veicular/veicular.schema";
import { Painel } from "./comum";
import { useEventos } from "./useEventos";

type Pagina = { eventos: EventoVeicular[]; nextCursor: string | null };

function FotoLpr({ evento }: { evento: EventoVeicular }) {
  const [erro, setErro] = useState(false);
  if (!evento.foto || erro) return <span className="badge badge-neutral">Sem foto</span>;
  return <Image unoptimized src={`/api/v1/vehicle-events/${evento.id}/foto`} width={180} height={110}
    className="rounded-lg object-contain" alt="Foto da câmera LPR" onError={() => setErro(true)} />;
}

export function Leituras({ fuso, periodo }: { fuso: string; periodo?: string }) {
  const { id, cabecalho, pagina, falha, anterior, navegar, op, hora, filtrosPainel } = useEventos<Pagina>(fuso, "/vehicle-events", periodo);
  return <section className="config-card" aria-labelledby={id}>
    {cabecalho}
    {filtrosPainel}
    {op.erro && <p role="alert">{op.erro}</p>}
    {falha ? <p role="alert">Sem atualização do servidor. Os registros podem estar desatualizados.</p> :
      <p role="status">{!pagina ? "Consultando leituras…" : !pagina.eventos.length ? "Nenhuma leitura neste período." :
        anterior ? "Histórico · atualização pausada" : "Atualização a cada 5 segundos · " + fuso}</p>}
    {pagina?.eventos.map(e => {
      const par = pagina.eventos.find(outro => outro.id === e.parId);
      const camera = e.tipo === "PLACA";
      const estado = {
        NAO_CADASTRADO: camera ? "VEÍCULO NÃO CADASTRADO" : "TAG NÃO CADASTRADA",
        FALHA_OCR: "FALHA DE OCR", DIVERGENCIA: "DIVERGÊNCIA", CORRELACIONADO: "TAG E PLACA CONFEREM",
        OBSERVADO: camera ? "PLACA IDENTIFICADA" : "TAG IDENTIFICADA",
      }[e.resultado];
      return <article key={e.id} className="config-header">
        {camera && <FotoLpr evento={e} />}
        <div className="flex-1 min-w-48">
          <h3>{e.placa ?? "Sem placa"} · {camera ? "Câmera LPR" : "Tag UHF"}</h3>
          {e.nome && <p>{e.nome} · Bloco {e.bloco} · Ap. {e.apartamento}</p>}
          <p>{e.ponto} · Faixa {e.faixa} · {e.sentido === "SAIDA" ? "Saída" : "Entrada"} · {e.simulado ? "Simulação" : "Bancada"}</p>
          <p>Origem <time dateTime={e.origemEm}>{hora(e.origemEm)}</time></p>
          <p>Recebimento <time dateTime={e.recebidoEm}>{hora(e.recebidoEm)}</time></p>
        </div>
        <div>
          <strong className={"badge " + (e.resultado === "DIVERGENCIA" ? "badge-divergencia" : "badge-neutral")}
            style={{ color: "var(--color-text-primary)" }}>{estado}</strong>
          {e.resultado === "DIVERGENCIA" && <p>Confira a placa e a tag{par && " · " + par.placa}</p>}
          <p>{camera ? "Somente observação" : e.decisao === "AUTORIZADO" ? "Autorizado · intenção registrada" : "Negado · " + e.motivo}</p>
        </div>
      </article>;
    })}
    {periodo === undefined && pagina?.nextCursor && <button className="btn btn-secondary" onClick={() => navegar(pagina.nextCursor ?? undefined)}>Leituras anteriores</button>}
  </section>;
}

export function ControleVeicular({ fuso }: { fuso: string }) {
  return <Painel titulo="Controle de Acesso Veicular">{() => <Leituras fuso={fuso} />}</Painel>;
}
