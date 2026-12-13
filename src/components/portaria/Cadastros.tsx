"use client";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { api } from "@/components/configuracoes/api";
import { cadastro, gestao, Painel, tipos, todasUnidades, type ListaPessoas, type Pessoa, type Ponto, type Unidade, useOperacao } from "./comum";
import { Ficha } from "./Ficha";
import { PessoaForm } from "./PessoaForm";
import { Unidades } from "./Unidades";

export default function Cadastros() {
  return <Painel titulo="Cadastros">{permissoes => <Lista permissoes={permissoes}/>}</Painel>;
}

function Lista({permissoes}: {permissoes: string[]}) {
  const editar = permissoes.includes(cadastro);
  const admin = permissoes.includes(gestao);
  const [unidades, setUnidades] = useState<Unidade[]>([]);
  const [pontos, setPontos] = useState<Ponto[]>([]);
  const [campo, setCampo] = useState("nome");
  const [filtro, setFiltro] = useState<Record<string, string>>({});
  const [pagina, setPagina] = useState<ListaPessoas>({pessoas: []});
  const [pessoa, setPessoa] = useState<Pessoa>();
  const [form, setForm] = useState(false);
  const [resultado, setResultado] = useState("");
  const novoCadastro = useRef<HTMLButtonElement>(null);
  const op = useOperacao();
  const executar = op.executar;
  useEffect(() => {
    void executar(async () => {
      const [us, ps, lista] = await Promise.all([todasUnidades(!admin), api<{pontos:Ponto[]}>("/atendimentos/pontos"), api<ListaPessoas>("/pessoas")]);
      setUnidades(us); setPontos(ps.pontos); setPagina(lista);
    });
  }, [admin, executar]);
  async function listar(criterios: Record<string,string>, cursor?: string) {
    const data = await api<ListaPessoas>("/pessoas/busca", "POST", {...criterios, cursor, take: 20});
    setPagina(anterior => ({...data, pessoas: cursor ? [...anterior.pessoas, ...data.pessoas] : data.pessoas}));
  }
  function buscar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const criterios: Record<string,string> = {};
    for (const [k,v] of f.entries()) if (String(v).trim()) criterios[k] = String(v).trim();
    void executar(async () => {await listar(criterios); setFiltro(criterios); setPessoa(undefined); setForm(false); setResultado("");});
  }
  const ativas = unidades.filter(u => u.ativa);
  return <>
    <section className="config-card"><div className="config-header"><h2>Buscar pessoas</h2>
      {editar && <button className="btn btn-primary" ref={novoCadastro} disabled={op.ocupado} onClick={() => {setPessoa(undefined); setForm(true);}}>Novo cadastro</button>}</div>
      <form className="portaria-busca" onSubmit={buscar}>
        <label>Buscar por<select className="input" value={campo} onChange={e => setCampo(e.target.value)}>
          {Object.entries({nome:"Nome", cpf:"CPF exato", unidade:"Unidade", placa:"Placa", tag:"Tag"}).map(([v,n]) => <option key={v} value={v}>{n}</option>)}</select></label>
        {campo === "unidade" ? <><label>Bloco<input className="input" name="bloco"/></label>
          <label>Apartamento<input className="input" name="apartamento"/></label></>
          : <label>Termo da busca<input key={campo} className="input" type="search" name={campo} autoComplete="off" required={campo === "cpf"}/></label>}
        <label>Tipo de cadastro<select name="tipo" className="input"><option value="">Todos</option>
          {Object.entries(tipos).map(([v,n]) => <option key={v} value={v}>{n}</option>)}</select></label>
        <button className="btn btn-secondary" disabled={op.ocupado}>Buscar</button>
      </form>
      {op.erro && <p role="alert">{op.erro}</p>}<p role="status">{op.ocupado ? "Consultando cadastros…" : op.aviso}</p>
      {pagina.pessoas.map(p => <article className="config-header" key={p.id}>
        <div><strong>{p.nome}</strong><p>{tipos[p.tipo]}{p.cpfMascarado && " · " + p.cpfMascarado}{!p.ativo && " · Inativo"}</p></div>
        <button className="btn btn-secondary" aria-label={"Abrir ficha de " + p.nome} onClick={() => {setResultado("");setPessoa(p);setForm(false);}}>Abrir ficha</button>
      </article>)}
      {!pagina.pessoas.length && !op.ocupado && !op.erro && <p>Nenhuma pessoa encontrada.</p>}
      {pagina.nextCursor && <button className="btn btn-secondary" onClick={() => void executar(() => listar(filtro,pagina.nextCursor))} disabled={op.ocupado}>Carregar mais pessoas</button>}
    </section>
    {form ? <PessoaForm admin={admin} key={pessoa?.id ?? "nova"} pessoa={pessoa} unidades={ativas} cancelar={() => {
        setForm(false);
        if (!pessoa) novoCadastro.current?.focus();
      }}
      salvar={(p, aviso) => {setPessoa(p);setResultado(aviso);setForm(false);void executar(() => listar(filtro));}}/>
      : pessoa && <Ficha key={pessoa.id} pessoa={pessoa} admin={admin} editar={editar} pontos={pontos} unidades={ativas}
          resultado={resultado} limparResultado={() => setResultado("")} abrirEdicao={() => {setResultado("");setForm(true);}}
          atualizar={atualizada => {
            setPessoa(atual => atual?.id === atualizada.id ? atualizada : atual);
            setPagina(atual => ({...atual, pessoas: atual.pessoas.map(p => p.id === atualizada.id ? atualizada : p)}));
          }}/>}
    {admin && <Unidades unidades={unidades} recarregar={async () => setUnidades(await todasUnidades(false))}/>}
  </>;
}
