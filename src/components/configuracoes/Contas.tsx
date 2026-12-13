"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { usuarioSchema, type UsuarioDTO } from "@/modules/identidade/auth.schema";
import { alterarContaSchema, gestao, novaContaSchema, papeis } from "@/modules/identidade/contas.schema";
import { api } from "./api";
import { formatarNomeProprio } from "@/lib/formatarNomeProprio";

type Pagina = {
  usuarios: UsuarioDTO[];
  permissoesDisponiveis: { codigo: string; descricao: string }[];
  nextCursor?: string;
};

export function Contas({ permissoes, papel, usuarioId }: {
  permissoes: string[]; papel?: string; usuarioId?: string;
}) {
  const [pagina, setPagina] = useState<Pagina>();
  const [edicao, setEdicao] = useState<UsuarioDTO | "nova" | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState("");
  const [aviso, setAviso] = useState("");
  const permitido = permissoes.includes(gestao);

  const carregar = useCallback(async (cursor?: string) => {
    const dados = await api<Pagina>("/users" + (cursor ? "?cursor=" + encodeURIComponent(cursor) : ""));
    const usuarios = usuarioSchema.array().parse(dados.usuarios);
    setPagina((anterior) => ({
      ...dados, usuarios: cursor ? [...(anterior?.usuarios ?? []), ...usuarios] : usuarios,
    }));
  }, []);

  async function listar(cursor?: string) {
    setErro("");
    setOcupado(true);
    try {
      await carregar(cursor);
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Não foi possível carregar as contas");
    } finally {
      setOcupado(false);
    }
  }
  useEffect(() => {
    if (permitido) carregar().catch((e: Error) => setErro(e.message));
  }, [carregar, permitido]);

  async function abrirFormulario(alvo: UsuarioDTO | "nova") {
    setAviso("");
    setErro("");
    setOcupado(true);
    try {
      // O cadastro de pontos nesta mesma tela pode ter alterado o catálogo.
      const dados = await api<Pagina>("/users?take=1");
      setPagina((anterior) => anterior && { ...anterior, permissoesDisponiveis: dados.permissoesDisponiveis });
      setEdicao(alvo);
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Não foi possível consultar as permissões");
    } finally {
      setOcupado(false);
    }
  }

  const conta = edicao && edicao !== "nova" ? edicao : null;
  async function salvar(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const senha = form.get("senha");
    const dados = {
      nome: form.get("nome"), email: form.get("email"), papel: form.get("papel"),
      ativo: form.has("ativo"), permissoes: form.getAll("permissao"),
      ...(senha || !conta ? { senha } : {}),
    };
    const parsed = (conta ? alterarContaSchema : novaContaSchema).safeParse(dados);
    setAviso("");
    if (!parsed.success) {
      setErro(parsed.error.issues[0]?.message ?? "Dados de conta inválidos");
      return;
    }
    setErro("");
    setOcupado(true);
    try {
      await api(conta ? "/users/" + encodeURIComponent(conta.id) : "/users", conta ? "PATCH" : "POST", parsed.data);
      setEdicao(null);
      if (conta?.id && conta.id === usuarioId) {
        window.location.reload();
        return;
      }
      setAviso("Conta salva.");
      await carregar();
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Não foi possível salvar a conta");
    } finally {
      setOcupado(false);
    }
  }
  if (!permitido) return null;

  const disponiveis = new Set(pagina?.permissoesDisponiveis.map((p) => p.codigo));
  return <section aria-labelledby="titulo-contas" className="card">
    <header className="card-header flex items-center justify-between gap-3">
      <h2 id="titulo-contas" className="text-lg font-semibold">Usuários e permissões</h2>
      {pagina && !edicao && <button className="btn btn-outline" disabled={ocupado}
        onClick={() => abrirFormulario("nova")}>Nova conta</button>}
    </header>
    <div className="card-body space-y-4">
      {erro && <p role="alert" className="error-message">{erro}</p>}
      {aviso && <p role="status">{aviso}</p>}
      {!pagina && (erro
        ? <button className="btn btn-outline" disabled={ocupado} onClick={() => listar()}>Tentar novamente</button>
        : <p role="status">Carregando contas…</p>)}
      {edicao && <form key={conta?.id ?? "nova"} onSubmit={salvar} className="space-y-3">
        <h3 className="font-semibold">{conta ? "Editar conta" : "Criar conta"}</h3>
        <label className="label">Nome<input className="input" name="nome" required maxLength={160}
          defaultValue={formatarNomeProprio(conta?.nome ?? "")}
          onBlur={e => { e.currentTarget.value = formatarNomeProprio(e.currentTarget.value); }} /></label>
        <label className="label">E-mail<input className="input" name="email" type="email" required maxLength={254} defaultValue={conta?.email} /></label>
        <label className="label">{conta ? "Nova senha (opcional)" : "Senha inicial"}
          <input className="input" type="password" autoComplete="new-password" name="senha" minLength={12} maxLength={128} required={!conta} />
        </label>
        <label className="label">Papel<select className="input" name="papel" defaultValue={conta?.papel ?? "porteiro"}>
          {papeis.filter((p) => p !== "administrador" || papel === "administrador").map((p) =>
            <option key={p} value={p}>{p === "administrador" ? "Administrador" : p === "porteiro" ? "Porteiro" : "Operador"}</option>)}
        </select></label>
        <label className="block"><input type="checkbox" name="ativo" defaultChecked={conta?.ativo ?? true} /> Conta ativa</label>
        <fieldset><legend className="label">Permissões</legend>
          {pagina?.permissoesDisponiveis.map((p) => <label className="block" key={p.codigo}>
            <input type="checkbox" name="permissao" value={p.codigo} defaultChecked={conta?.permissoes.includes(p.codigo)} /> {p.descricao}
          </label>)}
        </fieldset>
        <div className="flex gap-2"><button className="btn btn-primary" disabled={ocupado}>Salvar conta</button>
          <button type="button" className="btn btn-outline" disabled={ocupado} onClick={() => setEdicao(null)}>Cancelar</button>
        </div>
      </form>}
      {pagina && <ul className="space-y-3">
        {pagina.usuarios.map((usuario) => {
          const editavel = (usuario.papel !== "administrador" || papel === "administrador") &&
            usuario.permissoes.every((codigo) => disponiveis.has(codigo));
          return <li key={usuario.id} className="flex items-center justify-between gap-3">
            <div><strong>{usuario.nome}</strong><p>{usuario.email}</p>
              <p className="text-sm">{usuario.papel} · {usuario.ativo ? "Ativa" : "Inativa"}</p></div>
            {editavel && !edicao
              ? <button className="btn btn-outline btn-sm" disabled={ocupado} aria-label={"Editar conta de " + usuario.nome}
                onClick={() => abrirFormulario(usuario)}>Editar</button>
              : !editavel && <span className="text-sm">Fora do seu escopo</span>}
          </li>;
        })}
      </ul>}
      {pagina?.nextCursor && <button className="btn btn-outline" disabled={ocupado}
        onClick={() => listar(pagina.nextCursor)}>Carregar mais contas</button>}
    </div>
  </section>;
}
