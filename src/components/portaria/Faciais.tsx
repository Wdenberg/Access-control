import { useCallback, useEffect, useState } from "react";
import { api } from "@/components/configuracoes/api";
import { vinculo, type Vinculos } from "@/modules/facial/facial.schema";
import { useOperacao, type Pessoa } from "./comum";

export function Faciais({ pessoa }: { pessoa: Pessoa }) {
  const [dados, setDados] = useState<Vinculos>();
  const [cenario, setCenario] = useState("ACIONADO");
  const { executar, ocupado, aviso, erro, setAviso } = useOperacao();
  const atualizar = useCallback(async () => {
    setDados(await api<Vinculos>("/faciais?pessoaId=" + encodeURIComponent(pessoa.id)));
  }, [pessoa.id]);
  useEffect(() => { void executar(atualizar); }, [atualizar, executar]);

  return <section aria-label="Credenciais faciais">
    <h3>Credenciais faciais</h3>
    {dados && <>
      <p>{dados.simulado ? "Simulação local · Uma entrada autorizada consome a confirmação da visita."
        : "Bancada · Vincule o ID já cadastrado no terminal. A revogação bloqueia o acesso central."}</p>
      {pessoa.ativo && (dados.dispositivos.length ? <form className="config-form" onSubmit={e => {
        e.preventDefault();
        const form = e.currentTarget;
        void executar(async () => {
          const body = vinculo.parse({ ...Object.fromEntries(new FormData(form)), pessoaId: pessoa.id });
          await api("/faciais", "POST", body);
          form.reset();
          await atualizar();
          setAviso("Credencial vinculada.");
        });
      }}>
        <label>Terminal facial<select className="input" name="dispositivoId" required defaultValue="">
          <option value="">Selecione o iDFace Max</option>
          {dados.dispositivos.map(d => <option key={d.id} value={d.id}>{d.ponto.nome} · {d.modelo}</option>)}
        </select></label>
        <label>ID do usuário no terminal<input className="input" required inputMode="numeric" name="userId" maxLength={19}/></label>
        <button disabled={ocupado} className="btn btn-primary">Vincular facial</button>
      </form> : <p>Configure um iDFace Max responsável pelo acionamento em um ponto de pedestres.</p>)}
      {dados.simulado && dados.credenciais.length > 0 && <label>Resposta da SecBox simulada
        <select className="input" value={cenario} onChange={e => setCenario(e.target.value)}>
          <option value="ACIONADO">Acionamento confirmado</option>
          <option value="PASSAGEM">Acionamento e passagem</option>
          <option value="TIMEOUT">Tempo esgotado</option>
        </select></label>}
      {dados.credenciais.map(c => <article key={c.id}>
        <p>{dados.dispositivos.find(d => d.id === c.dispositivoId)?.ponto.nome ?? "Terminal indisponível"} · ID {c.valor} · {c.ativa ? "Ativa" : "Revogada"}</p>
        {c.ativa && <button className="btn btn-secondary" disabled={ocupado} onClick={() => {
          if (window.confirm("Revogar o vínculo facial " + c.valor + " de " + pessoa.nome + "?")) void executar(async () => {
            await api("/faciais/" + c.id, "PATCH", { ativa: false });
            await atualizar();
            setAviso("Credencial revogada.");
          });
        }}>Revogar facial</button>}
        {dados.simulado && <button className="btn btn-secondary" disabled={ocupado} onClick={() => void executar(async () => {
          const r = await api<{ resultado: string }>("/devices/" + c.dispositivoId + "/facial-simulado", "POST", {
            userId: c.valor, eventoExterno: crypto.randomUUID(), horarioOrigem: new Date().toISOString(), cenario,
          });
          setAviso("Reconhecimento simulado · " + r.resultado);
        })}>Simular reconhecimento</button>}
      </article>)}
    </>}
    {erro && <p role="alert">{erro}</p>}<p role="status">{ocupado ? "Consultando terminal…" : aviso}</p>
  </section>;
}
