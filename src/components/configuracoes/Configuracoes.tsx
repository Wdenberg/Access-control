"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { loginSchema } from "@/modules/identidade/auth.schema";
import { Contas } from "./Contas";
import { Equipamentos } from "./Equipamentos";
import { api, ErroApi, mensagemErro } from "./api";

type Sessao = {
  usuario: { id: string; nome: string; papel: string };
  permissoes: string[];
};

export function Configuracoes({ fuso }: { fuso: string }) {
  const [sessao, setSessao] = useState<Sessao | null>();
  const [erro, setErro] = useState("");
  const [ocupado, setOcupado] = useState(false);

  const carregar = useCallback(async () => {
    setErro("");
    try {
      setSessao(await api<Sessao>("/auth/me"));
    } catch (e) {
      if (e instanceof ErroApi && e.status === 401) setSessao(null);
      else setErro(mensagemErro(e));
    }
  }, []);
  useEffect(() => {
    const sair = () => setSessao(null);
    window.addEventListener("sessao-expirada", sair);
    void carregar();
    return () => window.removeEventListener("sessao-expirada", sair);
  }, [carregar]);

  async function entrar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const parsed = loginSchema.safeParse(
      Object.fromEntries(new FormData(e.currentTarget)),
    );
    if (!parsed.success) {
      setErro(
        parsed.error.issues[0]?.message ?? "Verifique os dados de acesso.",
      );
      return;
    }
    setOcupado(true);
    setErro("");
    try {
      await api("/auth/login", "POST", parsed.data);
      await carregar();
    } catch (ex) {
      setErro(mensagemErro(ex));
    } finally {
      setOcupado(false);
    }
  }
  async function sair() {
    setOcupado(true);
    try {
      await api("/auth/logout", "POST");
      setSessao(null);
      setErro("");
    } catch (ex) {
      setErro(mensagemErro(ex));
    } finally {
      setOcupado(false);
    }
  }

  return (
    <div className="config-page">
      <header className="config-header">
        <h1>Configurações</h1>
        {sessao && (
          <div>
            {sessao.usuario.nome}{" "}
            <button
              className="btn btn-outline"
              disabled={ocupado}
              onClick={sair}
            >
              Sair
            </button>
          </div>
        )}
      </header>
      {erro && <p role="alert">{erro}</p>}
      {sessao === undefined &&
        (erro ? (
          <button className="btn btn-outline" onClick={carregar}>
            Tentar novamente
          </button>
        ) : (
          <p role="status">Consultando sessão…</p>
        ))}
      {sessao === null && (
        <form className="config-card config-form" onSubmit={entrar}>
          <h2>Entrar na portaria</h2>
          <label>
            E-mail
            <input
              className="input"
              type="email"
              name="email"
              autoComplete="username"
              required
            />
          </label>
          <label>
            Senha
            <input
              className="input"
              type="password"
              name="senha"
              autoComplete="current-password"
              required
            />
          </label>
          <button className="btn btn-primary" disabled={ocupado}>
            Entrar
          </button>
        </form>
      )}
      {sessao &&
        (sessao.permissoes.includes(
          "gerenciar_contas_permissoes_pontos_dispositivos",
        ) ? (
          <>
            <Equipamentos fuso={fuso} />
            <Contas
              permissoes={sessao.permissoes}
              papel={sessao.usuario.papel}
              usuarioId={sessao.usuario.id}
            />
          </>
        ) : (
          <p role="status">
            Sua conta precisa de permissão para gerenciar as configurações.
          </p>
        ))}
    </div>
  );
}
