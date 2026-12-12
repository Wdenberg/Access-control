import { useState, type FormEvent } from "react";
import { api } from "@/components/configuracoes/api";
import { unidadeSchema } from "@/modules/unidades/unidade.schema";
import { nomeUnidade, type Unidade, useOperacao } from "./comum";

export function Unidades({ unidades, recarregar }: { unidades: Unidade[]; recarregar: () => Promise<void> }) {
  const [id, setId] = useState("");
  const unidade = unidades.find(u => u.id === id);
  const op = useOperacao();
  function salvar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const f = new FormData(form);
    void op.executar(async () => {
      const dados = unidadeSchema.parse({bloco: f.get("bloco"), apartamento: f.get("apartamento"),
        descricao: f.get("descricao"), ativa: f.has("ativa")});
      await api(unidade ? "/unidades/" + id : "/unidades", unidade ? "PATCH" : "POST", dados);
      await recarregar(); setId(""); form.reset(); op.setAviso("Unidade salva.");
    });
  }
  return <details className="config-card"><summary>Administrar unidades</summary>
    <label>Unidade para edição<select className="input" value={id} onChange={e => setId(e.target.value)}>
      <option value="">Nova unidade</option>
      {unidades.map(u => <option value={u.id} key={u.id}>{nomeUnidade(u)}{u.ativa ? "" : " (inativa)"}</option>)}
    </select></label>
    <form key={id} className="config-form" onSubmit={salvar}>
      <label>Bloco<input className="input" name="bloco" maxLength={10} defaultValue={unidade?.bloco} required/></label>
      <label>Apartamento<input className="input" name="apartamento" maxLength={10} defaultValue={unidade?.apartamento} required/></label>
      <label>Descrição<input className="input" name="descricao" maxLength={200} defaultValue={unidade?.descricao ?? ""}/></label>
      <label><input type="checkbox" name="ativa" defaultChecked={unidade?.ativa ?? true}/> Unidade ativa</label>
      <button className="btn btn-primary" disabled={op.ocupado}>Salvar unidade</button>
      {op.erro && <p role="alert">{op.erro}</p>}<p role="status">{op.aviso}</p>
    </form></details>;
}
