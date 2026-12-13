import { useState, type FormEvent } from "react";
import { api } from "@/components/configuracoes/api";
import { nomeUnidade, tipos, TituloFoco, type Pessoa, type Unidade, type Tipo, useOperacao } from "./comum";
import { pessoaSchema } from "@/modules/pessoas/pessoa.schema";
import { formatarNomeProprio } from "@/lib/formatarNomeProprio";
import { CapturaFoto, DestinoFoto, fotoAtual, sincronizarFoto } from "./FotoMorador";

export function PessoaForm({ pessoa, unidades, salvar, cancelar, admin }: {
  pessoa?: Pessoa; unidades: Unidade[]; salvar: (p: Pessoa, aviso: string) => void; cancelar: () => void; admin?: boolean;
}) {
  const [tipo, setTipo] = useState<Tipo>(pessoa?.tipo ?? "MORADOR");
  const [ativo, setAtivo] = useState(pessoa?.ativo ?? true);
  const op = useOperacao();
  const [foto, mudar] = useState("");
  const [capturando, capturar] = useState(false);
  function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (capturando) return;
    const f = new FormData(e.currentTarget);
    void op.executar(async () => {
      const email = String(f.get("email") || "").trim();
      const telefone = String(f.get("telefone") || "").trim();
      const dados = pessoaSchema.parse({tipo, nome: f.get("nome"), email: email || undefined,
        telefone: telefone || undefined, cpf: f.get("cpf") || undefined, ativo,
        unidadeId: f.get("unidadeId") || undefined});
      const { tipo: categoria, ...campos } = dados;
      const alteracoes = { ...campos, ...(foto && tipo === "MORADOR" ? { foto } : {}) };
      const resp = await api<{pessoa: Pessoa}>(pessoa ? "/pessoas/" + pessoa.id : "/pessoas", pessoa ? "PATCH" : "POST",
        pessoa ? {...alteracoes, email: email || null, telefone: telefone || null} : {...alteracoes, tipo: categoria});
      let aviso = foto ? "Cadastro e foto salvos no ZartDomus." : "Cadastro salvo.";
      if (foto && ativo && f.get("terminalFoto")) {
        try { aviso += " " + await sincronizarFoto(resp.pessoa, f); }
        catch (erro) {
          aviso += " Envio sem confirmação. " + (erro instanceof Error ? erro.message : "Tente novamente pela ficha.");
        }
      }
      salvar(resp.pessoa, aviso);
    });
  }
  return <section className="config-card">
    <TituloFoco>{pessoa ? "Editar pessoa" : "Novo cadastro"}</TituloFoco>
    <form onSubmit={enviar} className="config-form" onKeyDown={e => {
      if (e.key === "Escape" && !op.ocupado) cancelar();
    }}>
      <label>Tipo de pessoa<select className="input" name="tipo" value={tipo} onChange={e => {
        mudar(""); capturar(false); setTipo(e.target.value as Tipo);
      }} disabled={!!pessoa || op.ocupado}>
        {Object.entries(tipos).map(([valor, texto]) => <option key={valor} value={valor}>{texto}</option>)}</select></label>
      <label>Nome completo<input className="input" name="nome" defaultValue={formatarNomeProprio(pessoa?.nome ?? "")}
        onBlur={e => { e.currentTarget.value = formatarNomeProprio(e.currentTarget.value); }}
        required minLength={2} maxLength={100}/></label>
      <label>{pessoa ? "Substituir CPF" : "CPF"}<input className="input" name="cpf" inputMode="numeric"
        placeholder={pessoa?.cpfMascarado ?? "000.000.000-00"} pattern="[0-9]{3}\.[0-9]{3}\.[0-9]{3}-[0-9]{2}" autoComplete="off"/></label>
      <label>E-mail<input className="input" type="email" name="email" defaultValue={pessoa?.email ?? ""}/></label>
      <label>Telefone<input className="input" type="tel" name="telefone" defaultValue={pessoa?.telefone ?? ""}/></label>
      {tipo === "MORADOR" && ativo && <label>Unidade do morador<select className="input" name="unidadeId" required defaultValue={pessoa?.unidade?.id ?? ""}>
        <option value="">Selecione a unidade</option>
        {unidades.map(u => <option key={u.id} value={u.id}>{nomeUnidade(u)}</option>)}</select></label>}
      {tipo === "MORADOR" && ativo && !unidades.length && <p role="alert">O morador precisa de uma unidade ativa.</p>}
      {pessoa && <label><input type="checkbox" name="ativo" checked={ativo} onChange={e => setAtivo(e.target.checked)}/> Cadastro ativo</label>}
      {tipo === "MORADOR" && <fieldset disabled={op.ocupado} className="foto-campos">
        <CapturaFoto atual={pessoa?.fotoVersao ? fotoAtual(pessoa) : undefined} foto={foto} mudar={mudar} ocupado={capturar}/>
        {foto && ativo && admin && <DestinoFoto/>}
      </fieldset>}
      {op.erro && <p role="alert">{op.erro}</p>}
      <div className="portaria-acoes"><button className="btn btn-primary" disabled={op.ocupado || capturando}>{op.ocupado ? "Salvando…" : "Salvar cadastro"}</button>
        <button className="btn btn-secondary" type="button" onClick={cancelar} disabled={op.ocupado}>Cancelar</button></div>
    </form>
  </section>;
}
