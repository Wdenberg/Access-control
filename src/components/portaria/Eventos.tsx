"use client";

import { useState } from "react";
import { Painel } from "./comum";
import { instanteUtc } from "./Decisao";
import { EventosFaciais } from "./EventosFaciais";
import { Leituras } from "./ControleVeicular";

function Historicos({ fuso }: { fuso: string }) {
  const [data, setData] = useState("");
  const [periodo, setPeriodo] = useState("");
  const [erro, setErro] = useState("");

  function filtrar(dia: string) {
    setData(dia);
    setErro("");
    if (!dia) {
      setPeriodo("");
      return;
    }
    try {
      const inicio = instanteUtc(dia + "T00:00", fuso);
      const ultimoMinuto = instanteUtc(dia + "T23:59", fuso);
      const fim = new Date(Date.parse(ultimoMinuto) + 59_999).toISOString();
      setPeriodo(new URLSearchParams({ inicio, fim }).toString());
    } catch {
      setErro("Confira a data no fuso da portaria.");
    }
  }

  return <>
    <div className="config-card flex flex-wrap items-end gap-4">
      <label>Data dos eventos
        <input type="date" className="input" value={data} onChange={e => filtrar(e.target.value)} />
      </label>
      <button className="btn btn-secondary" disabled={!data} onClick={() => filtrar("")}>Limpar filtro</button>
      <p>{data ? "Dia selecionado" : "Todas as datas"} · {fuso}</p>
    </div>
    {erro ? <p role="alert">{erro}</p> :
      <div key={periodo} className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
        <EventosFaciais fuso={fuso} periodo={periodo} permissoes={[]} />
        <Leituras fuso={fuso} periodo={periodo} />
      </div>}
  </>;
}

export function Eventos({ fuso }: { fuso: string }) {
  return <Painel titulo="Monitoramento">{() => <Historicos fuso={fuso} />}</Painel>;
}
