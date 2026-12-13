"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "@/components/configuracoes/api";
import type { listarAtendimentos } from "@/modules/atendimento/atendimento.service";
import { nomeUnidade, Painel, type Ponto, tipos, useOperacao } from "./comum";
import { Confirmar, Liberar } from "./Decisao";
import { EventosFaciais } from "./EventosFaciais";

type Pagina = Extract<Awaited<ReturnType<typeof listarAtendimentos>>, { atendimentos: unknown[] }>;
export type Atendimento = Pagina["atendimentos"][number];

const estados = {
  AGUARDANDO_MORADOR: "Aguardando morador",
  AUTORIZADO: "Autorizado",
  NEGADO: "Negado",
  EXPIRADO: "Expirado",
  CANCELADO: "Cancelado",
};

function Resumo({ visita, horario }: { visita: Atendimento; horario: Intl.DateTimeFormat }) {
  const pessoa = visita.visitante ?? visita.pessoa;
  return <div>
    <h3>{pessoa.nome}</h3>
    <p>{tipos[pessoa.tipo]}{pessoa.cpfMascarado && " · " + pessoa.cpfMascarado}</p>
    <p>{visita.unidadeResponsavel ? nomeUnidade(visita.unidadeResponsavel) : "Unidade não informada"}
      {visita.destinoServico && " · " + visita.destinoServico}</p>
    <p>{visita.ponto.nome} · {horario.format(new Date(visita.criadoEm))}</p>
  </div>;
}

function consultar(fila: boolean, cursor?: string) {
  const params = new URLSearchParams();
  if (fila) params.set("status", "AGUARDANDO_MORADOR");
  if (cursor) params.set("cursor", cursor);
  return api<Pagina>("/atendimentos?" + params);
}

export function ControleAcesso({ fuso }: { fuso: string }) {
  return <Painel titulo="Controle de Acesso">
    {permissoes => <>
      <EventosFaciais permissoes={permissoes} fuso={fuso} />
      <Atendimentos permissoes={permissoes} fuso={fuso} />
    </>}
  </Painel>;
}

function Atendimentos({ permissoes, fuso }: { permissoes: string[]; fuso: string }) {
  const [fila, setFila] = useState<Pagina>();
  const [historico, setHistorico] = useState<Pagina>();
  const [pontos, setPontos] = useState<Ponto[]>([]);
  const [aberto, setAberto] = useState<string>();
  const [agora, setAgora] = useState(Date.now);
  const ultimoBotao = useRef<HTMLButtonElement | null>(null);
  const feedback = useRef<HTMLParagraphElement>(null);
  const { executar, erro, ocupado, aviso, setAviso } = useOperacao();
  const horario = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "medium", timeZone: fuso });
  const podeConfirmar = permissoes.includes("registrar_confirmacao_morador");

  const atualizar = useCallback(() => executar(async () => {
    const [pendentes, pagina, entradas] = await Promise.all([
      consultar(true), consultar(false), api<{ pontos: Ponto[] }>("/atendimentos/pontos"),
    ]);
    setFila(pendentes);
    setHistorico(pagina);
    setPontos(entradas.pontos);
    setAgora(Date.now());
    setAberto(undefined);
  }), [executar]);

  useEffect(() => {
    void atualizar();
    const relogio = window.setInterval(() => setAgora(Date.now()), 10000);
    return () => window.clearInterval(relogio);
  }, [atualizar]);

  function carregarMais(pendentes: boolean, pagina: Pagina) {
    void executar(async () => {
      const proxima = await consultar(pendentes, pagina.nextCursor);
      const definir = pendentes ? setFila : setHistorico;
      definir({ ...proxima, atendimentos: [...pagina.atendimentos, ...proxima.atendimentos] });
    });
  }

  function abrir(botao: HTMLButtonElement, visita: Atendimento) {
    ultimoBotao.current = botao;
    setAberto(visita.id);
  }
  function cancelar() {
    setAberto(undefined);
    ultimoBotao.current?.focus();
  }
  async function concluir(mensagem: string) {
    setAberto(undefined);
    await atualizar();
    setAviso(mensagem);
    feedback.current?.focus();
  }

  return <>
    <div className="config-header">
      <p role="status" tabIndex={-1} ref={feedback}>{ocupado ? "Consultando atendimentos…" : aviso}</p>
      <button className="btn btn-secondary" disabled={ocupado || !!aberto} onClick={atualizar}>Atualizar fila e histórico</button>
    </div>
    {erro && <p role="alert">{erro}</p>}
    <section className="config-card" aria-labelledby="fila">
      <h2 id="fila">Aguardando morador</h2>
      {fila?.atendimentos.length === 0 && <p>Nenhuma chegada pendente.</p>}
      {fila?.atendimentos.map(visita => <article key={visita.id}>
        <div className="config-header">
          <Resumo visita={visita} horario={horario}/>
          {podeConfirmar && visita.unidadeResponsavel
            ? <button className="btn btn-primary" disabled={ocupado || !!aberto && aberto !== visita.id}
                onClick={e => abrir(e.currentTarget, visita)}>Registrar decisão</button>
            : <p>{podeConfirmar ? "A chegada exige uma unidade responsável." : "Sua conta precisa de permissão para registrar a decisão."}</p>}
        </div>
        {aberto === visita.id && visita.unidadeResponsavel && <Confirmar visita={visita} pontos={pontos}
          unidadeId={visita.unidadeResponsavel.id} fuso={fuso} cancelar={cancelar} concluir={concluir} />}
      </article>)}
      {fila?.nextCursor && <button className="btn btn-secondary" disabled={ocupado || !!aberto}
        onClick={() => carregarMais(true, fila)}>Carregar mais chegadas</button>}
    </section>
    <section className="config-card" aria-labelledby="historico">
      <h2 id="historico">Histórico operacional</h2>
      {historico?.atendimentos.length === 0 && <p>Nenhum atendimento registrado.</p>}
      {historico?.atendimentos.map(visita => {
        const intencao = visita.intencaoLiberacao;
        const autorizada = visita.status === "AUTORIZADO" && !intencao && !visita.entradaEm && !visita.finalizadoEm;
        const expirada = autorizada && !!visita.validadeFim && Date.parse(visita.validadeFim) <= agora;
        const elegiveis = pontos.filter(p => p.liberacaoPermitida && visita.pontosElegiveis.includes(p.id));
        const pontoLiberado = pontos.find(p => p.id === intencao?.pontoId);
        return <article key={visita.id}>
          <div className="config-header">
            <Resumo visita={visita} horario={horario} />
            <span className="badge badge-neutral">{expirada ? "Expirado" : estados[visita.status]}</span>
          </div>
          {visita.decisao && visita.confirmadoEm && <p>{visita.decisao === "AUTORIZADO" ? "Autorizado" : "Negado"} por {visita.moradorConfirmador?.nome ?? "morador"}
            {" · "}{visita.canalConfirmacao} · {horario.format(new Date(visita.confirmadoEm))}
            {visita.operadorConfirmacao && " · Registro de " + visita.operadorConfirmacao.nome}</p>}
          {visita.validadeFim && <p>Validade até {horario.format(new Date(visita.validadeFim))}</p>}
          {!intencao && visita.entradaEm && <p>Entrada facial autorizada em {horario.format(new Date(visita.entradaEm))}</p>}
          {visita.entradaEm && visita.finalizadoEm && <p>Saída autorizada em {horario.format(new Date(visita.finalizadoEm))}</p>}
          {visita.liberacoesNegadas.map((negativa, indice) => <p key={indice}>
            Liberação recusada em {horario.format(new Date(negativa.criadoEm))} · {negativa.razao}
          </p>)}
          {intencao && <strong>Intenção de liberação registrada em {horario.format(new Date(intencao.criadoEm))}
            {pontoLiberado && " · " + pontoLiberado.nome}</strong>}
          {autorizada && !expirada && (elegiveis.length
            ? <button className="btn btn-primary" disabled={ocupado || !!aberto && aberto !== visita.id}
                onClick={e => abrir(e.currentTarget, visita)}>Liberar entrada</button>
            : <p>Nenhum ponto autorizado está disponível para sua conta.</p>)}
          {autorizada && aberto === visita.id && <Liberar visita={visita} pontos={elegiveis}
            expirada={expirada} cancelar={cancelar} concluir={concluir} />}
        </article>;
      })}
      {historico?.nextCursor && <button className="btn btn-secondary" disabled={ocupado || !!aberto}
        onClick={() => carregarMais(false, historico)}>Carregar mais atendimentos</button>}
    </section>
  </>;
}
