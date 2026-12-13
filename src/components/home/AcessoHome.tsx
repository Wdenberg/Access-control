"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import ArrowRight02Icon from "@hugeicons/core-free-icons/ArrowRight02Icon";
import FingerPrintIcon from "@hugeicons/core-free-icons/FingerPrintIcon";
import LockKeyIcon from "@hugeicons/core-free-icons/LockKeyIcon";
import Mail01Icon from "@hugeicons/core-free-icons/Mail01Icon";
import ViewIcon from "@hugeicons/core-free-icons/ViewIcon";
import ViewOffSlashIcon from "@hugeicons/core-free-icons/ViewOffSlashIcon";
import { Icone } from "@/components/ui/Icone";
import { api, mensagemErro } from "@/components/configuracoes/api";
import { loginSchema } from "@/modules/identidade/auth.schema";
import styles from "./home.module.css";

type Sessao = { usuario: { nome: string }; permissoes: string[] };

function destino(sessao: Sessao) {
  return sessao.permissoes.includes("acessar_painel_e_historico") ? "/controle-acesso" : "/configuracoes";
}

export function AcessoHome({ verificarSessao }: { verificarSessao: boolean }) {
  const router = useRouter();
  const [sessao, setSessao] = useState<Sessao>();
  const [ocupado, setOcupado] = useState(verificarSessao);
  const [visivel, setVisivel] = useState(false);
  const [erro, setErro] = useState("");

  useEffect(() => {
    if (!verificarSessao) return;
    let ativo = true;
    api<Sessao>("/auth/me")
      .then(dados => { if (ativo) setSessao(dados); })
      .catch(() => { if (ativo) setSessao(undefined); })
      .finally(() => { if (ativo) setOcupado(false); });
    return () => { ativo = false; };
  }, [verificarSessao]);

  async function entrar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (ocupado) return;
    const dados = loginSchema.safeParse(Object.fromEntries(new FormData(e.currentTarget)));
    if (!dados.success) {
      setErro(dados.error.issues[0]?.message ?? "Confira os dados de acesso.");
      return;
    }
    setErro("");
    setOcupado(true);
    try {
      await api("/auth/login", "POST", dados.data);
      const atual = await api<Sessao>("/auth/me");
      setSessao(atual);
      router.replace(destino(atual));
    } catch (error) {
      setErro(mensagemErro(error));
    } finally {
      setOcupado(false);
    }
  }

  return (
    <section className={styles["acesso"]} aria-labelledby="acesso-titulo">
      <div className={styles["marca"]}><Icone icon={FingerPrintIcon} size={32} /></div>
      <h2 id="acesso-titulo">{sessao ? "Olá, " + sessao.usuario.nome : "Acesso à portaria"}</h2>
      {sessao ? (
        <Link className={styles["entrar"]} href={destino(sessao)}>
          Continuar no sistema <Icone icon={ArrowRight02Icon} />
        </Link>
      ) : <>
        <p>Entre com sua conta do ZartDomus.</p>
        <form onSubmit={entrar} aria-busy={ocupado}>
          <div>
            <label htmlFor="email">E-mail</label>
            <div className={styles["campo"]}>
              <Icone icon={Mail01Icon} size={19} />
              <input id="email" type="email" name="email" autoComplete="username" placeholder="seu@email.com" required />
            </div>
          </div>
          <div>
            <label htmlFor="senha">Senha</label>
            <div className={styles["campo"]}>
              <Icone icon={LockKeyIcon} size={19} />
              <input id="senha" name="senha" type={visivel ? "text" : "password"} autoComplete="current-password"
                placeholder="Digite sua senha" required />
              <button type="button" aria-label={visivel ? "Ocultar senha" : "Mostrar senha"} onClick={() => setVisivel(!visivel)}>
                <Icone icon={visivel ? ViewOffSlashIcon : ViewIcon} size={19} />
              </button>
            </div>
          </div>
          {erro && <p role="alert">{erro}</p>}
          <button className={styles["entrar"]} disabled={ocupado}>
            {ocupado ? "Aguarde…" : "Entrar"} <Icone icon={ArrowRight02Icon} />
          </button>
        </form>
      </>}
    </section>
  );
}
