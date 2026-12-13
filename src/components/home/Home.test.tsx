import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MainNavigation } from "@/components/layout/MainNavigation";
import { ThemeProvider } from "@/components/layout/ThemeProvider";
import { api } from "@/components/configuracoes/api";
import { AcessoHome } from "./AcessoHome";
import { Proposta } from "./Proposta";

const replace = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({ useRouter: () => ({ replace }), usePathname: () => "/" }));
vi.mock("@/components/configuracoes/api", async original => ({
  ...await original<typeof import("@/components/configuracoes/api")>(), api: vi.fn(),
}));

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
  vi.unstubAllGlobals();
  document.documentElement.removeAttribute("data-theme");
});

it("mantém a marca e o tema na Home e direciona a proposta ao WhatsApp comercial", () => {
  vi.stubGlobal("localStorage", { getItem: () => "light", setItem: vi.fn() });
  render(<ThemeProvider><MainNavigation /><Proposta /></ThemeProvider>);
  expect(screen.getByRole("link", { name: "ZartDomus - Início" })).toHaveAttribute("href", "/");
  expect(screen.queryByText("Cadastros")).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Alternar para tema escuro" }));
  expect(document.documentElement).toHaveAttribute("data-theme", "dark");
  const link = screen.getByRole<HTMLAnchorElement>("link", { name: "Solicitar proposta para meu prédio" });
  const url = new URL(link.href);
  expect(url.origin + url.pathname).toBe("https://wa.me/5581999130863");
  expect(url.searchParams.get("text")).toContain("proposta do ZartDomus");
});

function enviar() {
  fireEvent.change(screen.getByLabelText("E-mail"), { target: { value: "Ana@example.invalid" } });
  fireEvent.change(screen.getByLabelText("Senha"), { target: { value: "fictícia" } });
  fireEvent.click(screen.getByRole("button", { name: "Entrar" }));
}

it.each([
  ["acessar_painel_e_historico", "/controle-acesso"],
  ["gerenciar_contas_permissoes_pontos_dispositivos", "/configuracoes"],
])("entra pela sessão existente da API com a permissão %s", async (permissao, destino) => {
  vi.mocked(api).mockResolvedValueOnce({}).mockResolvedValueOnce({ usuario: { nome: "Ana" }, permissoes: [permissao] });
  render(<AcessoHome verificarSessao={false} />);
  enviar();
  await waitFor(() => expect(replace).toHaveBeenCalledWith(destino));
  expect(api).toHaveBeenCalledWith("/auth/login", "POST", { email: "ana@example.invalid", senha: "fictícia" });
});

it("mantém o formulário aberto após uma recusa", async () => {
  vi.mocked(api).mockRejectedValueOnce(new Error("Credenciais inválidas"));
  render(<AcessoHome verificarSessao={false} />);
  enviar();
  expect(await screen.findByRole("alert")).toHaveTextContent("Credenciais inválidas");
  expect(replace).not.toHaveBeenCalled();
});

it("oferece continuar sem pedir senha novamente quando a sessão está ativa", async () => {
  vi.mocked(api).mockResolvedValueOnce({ usuario: { nome: "Ana" }, permissoes: ["acessar_painel_e_historico"] });
  render(<AcessoHome verificarSessao />);
  expect(await screen.findByRole("link", { name: "Continuar no sistema" })).toHaveAttribute("href", "/controle-acesso");
  expect(screen.getByText("Olá, Ana")).toBeVisible();
  expect(screen.queryByLabelText("Senha")).not.toBeInTheDocument();
});
