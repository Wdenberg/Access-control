"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { leituraSchema } from "@/modules/veicular/veicular.schema";
import { api, mensagemErro } from "./api";
import {
  FormDispositivo,
  FormPonto,
  type Ponto,
  type Dispositivo,
  type Alterar,
} from "./FormCadastro";

const grupos = [
  { titulo: "Faciais", tipos: ["IDFACE_MAX", "IDFACE"] },
  { titulo: "Antenas", tipos: ["IDUHF_LITE", "IDUHF"] },
  { titulo: "Câmeras LPR", tipos: ["HIKVISION_LPR"] },
  { titulo: "Outros dispositivos", tipos: ["SECBOX", "OUTRO"] },
];

async function listar<T, K extends string>(path: string, chave: K) {
  const itens: T[] = [];
  let cursor: string | undefined;
  do {
    const url =
      path +
      "?take=100" +
      (cursor ? "&cursor=" + encodeURIComponent(cursor) : "");
    const pagina: Record<K, T[]> & { nextCursor?: string } = await api(url);
    itens.push(...pagina[chave]);
    cursor = pagina.nextCursor;
  } while (cursor);
  return itens;
}

function Simulador({
  dispositivo,
  concluir,
}: {
  dispositivo: Dispositivo;
  concluir: (operacao: () => Promise<string>) => Promise<boolean>;
}) {
  const [cenario, setCenario] = useState("ONLINE");
  const [externo, setExterno] = useState("");
  const base = "/devices/" + dispositivo.id;
  const camera = dispositivo.tipo === "HIKVISION_LPR";
  const veicular = camera || dispositivo.tipo === "IDUHF" || dispositivo.tipo === "IDUHF_LITE";
  function ler(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const valor = new FormData(e.currentTarget).get("valor");
    return concluir(async () => {
      const leitura = leituraSchema.safeParse({
        eventoId: crypto.randomUUID(), origemEm: new Date().toISOString(),
        ...(camera ? { placa: valor || null } : { tag: valor }),
      });
      if (!leitura.success) throw new Error("Confira a leitura veicular.");
      const r = await api<{ evento: { resultado: string } }>(base + "/veicular-simulado", "POST", leitura.data);
      return "Leitura registrada · " + r.evento.resultado.replaceAll("_", " ");
    });
  }
  function testar() {
    return concluir(async () => {
      const { teste } = await api<{
        teste: { acessivel: boolean; latenciaMs: number | null };
      }>(base + "/connection-test", "POST", { cenario });
      return (
        dispositivo.modelo +
        (teste.acessivel
          ? " respondeu ao simulador em " + teste.latenciaMs + " ms."
          : " excedeu o tempo de resposta simulado.")
      );
    });
  }
  function emitir(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    return concluir(async () => {
      const r = await api<{
        repetido: boolean;
        evento: { sentido: string; tipo: string };
      }>(base + "/eventos-simulados", "POST", {
        eventoExterno: externo.trim(),
        horarioOrigem: new Date().toISOString(),
      });
      return [
        r.repetido ? "Evento já registrado" : "Evento simulado registrado",
        dispositivo.modelo,
        r.evento.tipo,
        r.evento.sentido,
      ].join(" · ");
    });
  }
  return (
    <details className="config-details">
      <summary>Simular comunicação e evento</summary>
      <div className="config-form">
        <label>
          Resposta do simulador
          <select
            className="input"
            value={cenario}
            onChange={(e) => setCenario(e.target.value)}
          >
            <option value="ONLINE">Online</option>
            <option value="TIMEOUT">Tempo esgotado</option>
          </select>
        </label>
        <button type="button" className="btn btn-outline" onClick={testar}>
          Testar comunicação
        </button>
      </div>
      <form className="config-form" onSubmit={emitir}>
        <label>
          Identificador externo do evento
          <input
            className="input"
            value={externo}
            maxLength={128}
            onChange={(e) => setExterno(e.target.value)}
            required
          />
        </label>
        <button className="btn btn-outline">Registrar evento simulado</button>
      </form>
      {veicular && <form className="config-form" onSubmit={ler}>
        <label>{camera ? "Placa LPR (vazia para falha de OCR)" : "Tag UHF"}
          <input className="input" name="valor" required={!camera} maxLength={camera ? 32 : 128} />
        </label>
        <button className="btn btn-outline">Simular leitura veicular</button>
      </form>}
    </details>
  );
}

export function Equipamentos({ fuso }: { fuso: string }) {
  const [dados, setDados] = useState<{
    pontos: Ponto[];
    dispositivos: Dispositivo[];
  }>();
  const [erro, setErro] = useState("");
  const [mensagem, setMensagem] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const carregar = useCallback(async () => {
    const [pontos, dispositivos] = await Promise.all([
      listar<Ponto, "pontos">("/access-points", "pontos"),
      listar<Dispositivo, "dispositivos">("/devices", "dispositivos"),
    ]);
    setDados({ pontos, dispositivos });
  }, []);
  async function atualizar() {
    setErro("");
    setOcupado(true);
    try {
      await carregar();
    } catch (e) {
      setErro(mensagemErro(e));
    } finally {
      setOcupado(false);
    }
  }
  useEffect(() => {
    carregar().catch((e) => setErro(mensagemErro(e)));
  }, [carregar]);

  async function executar(operacao: () => Promise<string>) {
    setErro("");
    setMensagem("");
    setOcupado(true);
    try {
      setMensagem(await operacao());
      try {
        await carregar();
      } catch (e) {
        setErro("Cadastro da tela desatualizado. " + mensagemErro(e));
      }
      return true;
    } catch (e) {
      setErro(mensagemErro(e));
      return false;
    } finally {
      setOcupado(false);
    }
  }
  const alterar: Alterar = (path, method, body) =>
    executar(async () => {
      await api(path, method, body);
      return "Cadastro salvo.";
    });
  const horario = (v: string | null) =>
    v
      ? new Intl.DateTimeFormat("pt-BR", {
          dateStyle: "short",
          timeStyle: "medium",
          timeZone: fuso,
        }).format(new Date(v))
      : "Sem registro";
  return (
    <section aria-label="Pontos e dispositivos">
      <div className="config-header">
        <h2>Pontos e dispositivos</h2>
        <button
          className="btn btn-outline"
          disabled={ocupado}
          onClick={atualizar}
        >
          Atualizar lista
        </button>
      </div>
      <p role="status" aria-live="polite">
        {mensagem}
      </p>
      {erro && <p role="alert">{erro}</p>}
      {!dados && !erro && <p>Carregando equipamentos…</p>}
      {dados && (
        <fieldset disabled={ocupado} className="config-grid">
          <section className="config-card" aria-labelledby="titulo-pontos">
            <h3 id="titulo-pontos">Pontos de acesso</h3>
            <FormPonto alterar={alterar} erro={setErro} />
            {!dados.pontos.length && <p>Nenhum ponto cadastrado.</p>}
            {dados.pontos.map((p) => (
              <article key={p.id}>
                <strong>{p.nome}</strong>
                <p>
                  {p.codigo} · {p.tipo.toLowerCase().replaceAll("_", " ")} ·{" "}
                  {p.ativo ? "Ativo" : "Inativo"}
                </p>
                <FormPonto ponto={p} alterar={alterar} erro={setErro} />
              </article>
            ))}
          </section>
          <section
            className="config-card"
            aria-labelledby="titulo-cadastro-equipamento"
          >
            <h3 id="titulo-cadastro-equipamento">Cadastro de equipamento</h3>
            {dados.pontos.some((p) => p.ativo) ? (
              <FormDispositivo
                pontos={dados.pontos}
                alterar={alterar}
                erro={setErro}
              />
            ) : (
              <p>Cadastre ou ative um ponto para vincular um dispositivo.</p>
            )}
          </section>
          {grupos.map(({ titulo, tipos }) => {
            const itens = dados.dispositivos.filter((d) =>
              tipos.includes(d.tipo),
            );
            const tituloId = "grupo-" + tipos[0];
            return (
              <section
                key={titulo}
                className="config-card"
                aria-labelledby={tituloId}
              >
                <h3 id={tituloId}>{titulo}</h3>
                {!itens.length && <p>Nenhum dispositivo cadastrado.</p>}
                {itens.map((d) => {
                  const ponto = dados.pontos.find((p) => p.id === d.pontoId);
                  const modeloId = "modelo-" + d.id;
                  return (
                    <article key={d.id} aria-labelledby={modeloId}>
                      <h4 id={modeloId}>{d.modelo}</h4>
                      <p>
                        {ponto?.nome} · {d.tipo} ·{" "}
                        {d.ativo ? "Ativo" : "Inativo"}
                      </p>
                      {["HIKVISION_LPR", "IDUHF", "IDUHF_LITE"].includes(d.tipo) && <p>Faixa {d.faixa}</p>}
                      {d.responsavelAcionamento && (
                        <p>Responsável pelo acionamento</p>
                      )}
                      <dl>
                        <dt>Última comunicação física</dt>
                        <dd>{horario(d.ultimaComunicacao)}</dd>
                        <dt>Última atividade simulada</dt>
                        <dd>{horario(d.ultimaAtividadeSimulada)}</dd>
                        <dt>Comunicação simulada</dt>
                        <dd>
                          {d.estadoComunicacaoSimulada === "ONLINE"
                            ? "Online"
                            : d.estadoComunicacaoSimulada === "TIMEOUT"
                              ? "Tempo esgotado"
                              : "Sem registro"}
                        </dd>
                      </dl>
                      <FormDispositivo
                        dispositivo={d}
                        pontos={dados.pontos}
                        alterar={alterar}
                        erro={setErro}
                      />
                      {d.ativo && ponto?.ativo ? (
                        <Simulador dispositivo={d} concluir={executar} />
                      ) : (
                        <p>
                          Simulação indisponível enquanto o ponto ou dispositivo
                          estiver inativo.
                        </p>
                      )}
                    </article>
                  );
                })}
              </section>
            );
          })}
        </fieldset>
      )}
    </section>
  );
}
