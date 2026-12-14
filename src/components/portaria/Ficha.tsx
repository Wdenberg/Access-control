import Link from "next/link";
import Image from "next/image";
import { fotoAtual, ReenviarFoto } from "./FotoMorador";
import { Faciais } from "./Faciais";
import type { FormEvent } from "react";
import { api } from "@/components/configuracoes/api";
import { atendimentoSchema } from "@/modules/atendimento/atendimento.schema";
import { tagSchema, veiculoSchema } from "@/modules/veiculos/veiculo.schema";
import { nomeUnidade, tipos, TituloFoco, type Pessoa, type Unidade, type Ponto, type Veiculo, useOperacao } from "./comum";

type DadosFicha = { pessoa: Pessoa; editar: boolean; atualizar: (pessoa: Pessoa) => void };

function Veiculos({ pessoa, editar, atualizar }: DadosFicha) {
  const veiculos = pessoa.veiculos;
  const op = useOperacao();
  function vincular(e: FormEvent<HTMLFormElement>, id?: string) {
    e.preventDefault();
    const form = e.currentTarget;
    const valores = Object.fromEntries(new FormData(form));
    void op.executar(async () => {
      if (id) {
        const dados = tagSchema.parse({ ...valores, veiculoId: id });
        const { tag } = await api<{tag: { id: string; tag: string }}>("/veiculos/" + id + "/tags", "POST", { tag: dados.tag });
        atualizar({ ...pessoa, veiculos: veiculos.map(v => v.id === id ? {...v, tags: [...v.tags, tag]} : v) });
      } else {
        const dados = veiculoSchema.parse({...valores, proprietarioId: pessoa.id});
        const { veiculo } = await api<{veiculo: Veiculo}>("/veiculos", "POST", dados);
        atualizar({ ...pessoa, veiculos: [...veiculos, {...veiculo, tags: []}] });
      }
      op.setAviso(id ? "Tag vinculada." : "Veículo vinculado."); form.reset();
    });
  }
  return <section><h3>Veículos e tags</h3>
    {!veiculos.length && <p>Nenhum veículo vinculado.</p>}
    {veiculos.map(v => <article key={v.id}><h4>{v.placa} {v.modelo}</h4>
      {!v.tags.length && <p>Sem tags vinculadas.</p>}
      {v.tags.map(t => <div key={t.id} className="config-header">
        <span>Tag · {t.tag}</span>
        {editar && <button className="btn btn-outline" disabled={op.ocupado} onClick={() => {
          if (!window.confirm("Revogar a tag " + t.tag + " do veículo " + v.placa + "?")) return;
          void op.executar(async () => {
            await api("/veiculos/" + v.id + "/tags/" + t.id + "/revogar", "POST", {});
            atualizar({ ...pessoa, veiculos: veiculos.map(item => item.id === v.id
              ? { ...v, tags: v.tags.filter(tag => tag.id !== t.id) } : item) });
            op.setAviso("Tag revogada.");
          });
        }}>Revogar tag</button>}
      </div>)}
      {editar && v.ativo && <form className="config-form" onSubmit={e => vincular(e, v.id)}>
        <label>Identificador da tag<input className="input" name="tag" required/></label>
        <button className="btn btn-secondary" disabled={op.ocupado}>Vincular tag</button></form>}</article>)}
    {editar && <form className="config-form" onSubmit={e => vincular(e)}>
      <label>Placa<input name="placa" className="input" required maxLength={8}/></label>
      <label>Modelo<input name="modelo" className="input"/></label>
      <button className="btn btn-secondary" disabled={op.ocupado}>Vincular veículo</button></form>}
    {op.erro && <p role="alert">{op.erro}</p>}<p role="status">{op.aviso}</p></section>;
}

export function Ficha({pessoa, admin, editar, unidades, pontos, abrirEdicao, atualizar, resultado, limparResultado}: DadosFicha & {
  resultado?: string; limparResultado?: () => void;
  admin: boolean; unidades: Unidade[]; pontos: Ponto[]; abrirEdicao: () => void;
}) {
  const op = useOperacao();
  function abrir(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    void op.executar(async () => {
      const dados = atendimentoSchema.parse({...Object.fromEntries(f), pessoaId: pessoa.id});
      await api("/atendimentos", "POST", dados);
      op.setAviso("Chegada registrada. Aguardando morador.");
    });
  }
  return <section className="config-card portaria-ficha">
    <TituloFoco>{pessoa.nome}</TituloFoco><p>{tipos[pessoa.tipo]} · {pessoa.ativo ? "Ativo" : "Inativo"}</p>
    {resultado && <p role="status">{resultado}</p>}
    {pessoa.tipo === "MORADOR" && pessoa.fotoVersao && (editar || admin) &&
      <Image src={fotoAtual(pessoa)} alt="Foto do morador" width={144} height={180} unoptimized className="foto-ficha"/>}
    <dl>{pessoa.unidade && <><dt>Unidade</dt><dd>{nomeUnidade(pessoa.unidade)}</dd></>}
      {pessoa.cpfMascarado && <><dt>CPF</dt><dd>{pessoa.cpfMascarado}</dd></>}
      {pessoa.email && <><dt>E-mail</dt><dd>{pessoa.email}</dd></>}
      {pessoa.telefone && <><dt>Telefone</dt><dd>{pessoa.telefone}</dd></>}</dl>
    {editar && <button className="btn btn-secondary" onClick={abrirEdicao}>Editar pessoa</button>}
    {admin && editar && pessoa.tipo === "MORADOR" && pessoa.fotoVersao && pessoa.ativo &&
      <ReenviarFoto pessoa={pessoa} aoEnviar={limparResultado}/>}
    {admin && <Faciais pessoa={pessoa}/>}
    {pessoa.tipo === "MORADOR" ? <Veiculos pessoa={pessoa} editar={editar && pessoa.ativo} atualizar={atualizar}/> : editar && pessoa.ativo &&
      <section><h3>Nova chegada</h3><form onSubmit={abrir} className="config-form">
        <label>Unidade responsável<select name="unidadeResponsavelId" className="input" required defaultValue="">
          <option value="">Selecione a unidade</option>{unidades.map(u => <option key={u.id} value={u.id}>{nomeUnidade(u)}</option>)}</select></label>
        {pessoa.tipo === "PRESTADOR" && <label>Destino do serviço<input className="input" name="destinoServico" required maxLength={300}/></label>}
        <label>Ponto de chegada<select name="pontoId" className="input" required defaultValue="">
          <option value="">Selecione o ponto</option>{pontos.map(p => <option value={p.id} key={p.id}>{p.nome}</option>)}</select></label>
        {(!unidades.length || !pontos.length) && <p role="status">A chegada exige uma unidade ativa e um ponto de entrada ativo.</p>}
        <button className="btn btn-primary" disabled={op.ocupado || !unidades.length || !pontos.length}>Registrar chegada</button>
      </form>{op.erro && <p role="alert">{op.erro}</p>}<p role="status">{op.aviso}</p>
      {(op.aviso || op.erro) && <Link className="btn btn-secondary" href="/controle-acesso">Consultar fila de chegadas</Link>}</section>}
  </section>;
}
