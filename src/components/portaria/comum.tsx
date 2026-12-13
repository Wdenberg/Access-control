"use client";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { api, ErroApi, mensagemErro } from "@/components/configuracoes/api";
import { ZodError } from "zod";

export const cadastro = "cadastrar_moradores_visitantes_prestadores";
export const gestao = "gerenciar_contas_permissoes_pontos_dispositivos";
export type Unidade = { id: string; bloco: string; apartamento: string; descricao?: string | null; ativa?: boolean };
export type Ponto = { id: string; nome: string; liberacaoPermitida: boolean };
export type Tipo = "MORADOR" | "VISITANTE" | "PRESTADOR";
export const tipos = { MORADOR: "Morador", VISITANTE: "Visitante", PRESTADOR: "Prestador" };
export type Veiculo = { id: string; placa: string; modelo: string | null; ativo: boolean; tags: {id: string; tag: string}[] };
export type Pessoa = { id: string; nome: string; tipo: Tipo; ativo: boolean; unidade: Unidade | null; fotoVersao?: string | null;
  cpfMascarado: string | null; email: string | null; telefone: string | null; veiculos: Veiculo[] };
export type ListaPessoas = { pessoas: Pessoa[]; nextCursor?: string };
export const nomeUnidade = (u: Unidade) => "Bloco " + u.bloco + " · Ap. " + u.apartamento;

export async function todasUnidades(ativas: boolean) {
  const unidades: Unidade[] = [];
  let cursor: string | undefined;
  do {
    const params = new URLSearchParams({take: "100"});
    if (ativas) params.set("ativas", "true");
    if (cursor) params.set("cursor", cursor);
    const pagina: { unidades: Unidade[]; nextCursor?: string } = await api("/unidades?" + params);
    unidades.push(...pagina.unidades);
    cursor = pagina.nextCursor;
  } while (cursor);
  return unidades;
}

export function useOperacao() {
  const [erro, setErro] = useState("");
  const [aviso, setAviso] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const executando = useRef(false);
  const executar = useCallback(async (acao: () => Promise<void>) => {
    if (executando.current) return;
    executando.current = true;
    setOcupado(true); setErro(""); setAviso("");
    try { await acao(); }
    catch (e) { setErro(e instanceof ZodError ? e.issues[0]?.message ?? "Verifique os campos." : mensagemErro(e)); }
    finally { executando.current = false; setOcupado(false); }
  }, []);
  return { erro, aviso, setAviso, ocupado, executar };
}

export function Painel({ titulo, children }: {titulo: string; children: (permissoes: string[]) => ReactNode}) {
  const [permissoes, setPermissoes] = useState<string[]>();
  const [entrar, setEntrar] = useState(false);
  const [erro, setErro] = useState("");
  const [tentativa, setTentativa] = useState(0);
  useEffect(() => {
    let ativo = true;
    const expirar = () => { setPermissoes(undefined); setEntrar(true); };
    window.addEventListener("sessao-expirada", expirar);
    api<{permissoes: string[]}>("/auth/me").then(s => {
      if (ativo) setPermissoes(s.permissoes);
    }).catch(e => {
      if (!ativo) return;
      if (e instanceof ErroApi && e.status === 401) expirar();
      else setErro(mensagemErro(e));
    });
    return () => { ativo = false; window.removeEventListener("sessao-expirada", expirar); };
  }, [tentativa]);
  return <div className="config-page portaria-page"><h1>{titulo}</h1>
    {entrar ? <Link className="btn btn-primary" href="/configuracoes">Entrar na portaria</Link>
      : erro ? <div role="alert">{erro} <button onClick={() => { setErro(""); setTentativa(t => t + 1); }}>Tentar novamente</button></div>
      : !permissoes ? <p role="status">Consultando sessão…</p>
      : permissoes.includes("acessar_painel_e_historico") ? children(permissoes)
      : <p role="status">Sua conta precisa de permissão para consultar o painel.</p>}
  </div>;
}

export function TituloFoco({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLHeadingElement>(null);
  useEffect(() => { ref.current?.focus(); }, []);
  return <h2 ref={ref} tabIndex={-1}>{children}</h2>;
}
