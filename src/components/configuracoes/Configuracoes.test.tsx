import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { Configuracoes } from "./Configuracoes";
import { api, ErroApi } from "./api";

vi.mock("./api", async (original) => ({
  ...await original<typeof import("./api")>(), api: vi.fn(),
}));

const mockApi = vi.mocked(api);
const sessao = { usuario: { id: "ator", nome: "Ana Silva", email: "gestora@example.invalid", papel: "administrador" } };

beforeEach(() => { mockApi.mockReset(); });
afterEach(cleanup);

it("exibe o nome da pessoa logada ao lado de Sair e oculta o e-mail no cabeçalho", async () => {
  mockApi.mockResolvedValue({ ...sessao, permissoes: ["acessar_painel_e_historico"] });
  render(<Configuracoes fuso="America/Sao_Paulo" />);
  const cabecalho = screen.getByRole("banner");
  expect(await within(cabecalho).findByRole("button", { name: "Sair" })).toBeVisible();
  expect(cabecalho).toHaveTextContent(sessao.usuario.nome);
  expect(cabecalho).not.toHaveTextContent(sessao.usuario.email);
});

it("oferece login quando a sessão expirou", async () => {
  mockApi.mockRejectedValue(new ErroApi(401, "Sessão expirada"));
  render(<Configuracoes fuso="America/Sao_Paulo" />);
  expect(await screen.findByLabelText("E-mail")).toBeRequired();
  expect(screen.getByLabelText("Senha")).toHaveAttribute("type", "password");
  expect(screen.getByRole("button", { name: "Entrar" })).toBeEnabled();
});

it("informa falta de permissão sem consultar os cadastros administrativos", async () => {
  mockApi.mockResolvedValue({ ...sessao, permissoes: ["acessar_painel_e_historico"] });
  render(<Configuracoes fuso="America/Sao_Paulo" />);
  expect(await screen.findByText(/precisa de permissão/i)).toBeVisible();
  expect(mockApi).toHaveBeenCalledTimes(1);
});

it("agrupa os modelos por função, apresenta hora local e mostra o resultado do simulador", async () => {
  mockApi.mockImplementation(async (path) => {
    if (path === "/auth/me") return { ...sessao, permissoes: ["gerenciar_contas_permissoes_pontos_dispositivos"] };
    if (path.startsWith("/users?")) return { usuarios: [], permissoesDisponiveis: [] };
    if (path.startsWith("/access-points?")) return { pontos: [{ id: "p1", nome: "Entrada", codigo: "P1", tipo: "MISTO", ativo: true }] };
    if (path.startsWith("/devices?")) {
      return { dispositivos: ["IDFACE_MAX", "IDUHF_LITE", "HIKVISION_LPR"].map(tipo => ({
        id: tipo, pontoId: "p1", tipo, modelo: "Simulador " + tipo, ativo: true,
        ultimaComunicacao: null, ultimaAtividadeSimulada: "2026-01-01T13:20:30Z", estadoComunicacaoSimulada: "ONLINE",
      })) };
    }
    if (path === "/devices/IDFACE_MAX/connection-test") return { teste: { acessivel: false, latenciaMs: null } };
    throw new Error("Rota inesperada " + path);
  });
  render(<Configuracoes fuso="America/Sao_Paulo" />);
  for (const [titulo, tipo] of [["Faciais", "IDFACE_MAX"], ["Antenas", "IDUHF_LITE"], ["Câmeras LPR", "HIKVISION_LPR"]] as const) {
    const grupo = (await screen.findByRole("heading", { name: titulo })).closest("section")!;
    expect(within(grupo).getByRole("heading", { name: "Simulador " + tipo })).toBeVisible();
    expect(within(grupo).getByText(/10:20:30/)).toBeVisible();
  }
  const facial = screen.getByRole("heading", { name: "Simulador IDFACE_MAX" }).closest("article")!;
  const editor = within(facial);
  fireEvent.click(editor.getByText("Editar dispositivo"));
  expect(editor.queryByLabelText(/Faixa/)).toBeNull();
  const seletor = editor.getByLabelText("Tipo de dispositivo");
  for (const value of ["IDUHF", "IDUHF_LITE", "HIKVISION_LPR"]) {
    fireEvent.change(seletor, { target: { value } });
    expect(editor.getByLabelText(/Faixa/)).toBeRequired();
  }
  for (const value of ["IDFACE", "SECBOX", "OUTRO", "IDFACE_MAX"]) {
    fireEvent.change(seletor, { target: { value } });
    expect(editor.queryByLabelText(/Faixa/)).toBeNull();
  }
  fireEvent.click(within(facial).getByText("Simular comunicação e evento"));
  fireEvent.change(within(facial).getByLabelText("Resposta do simulador"), { target: { value: "TIMEOUT" } });
  fireEvent.click(within(facial).getByRole("button", { name: "Testar comunicação" }));
  expect(await screen.findByText(/excedeu o tempo de resposta simulado/i)).toBeVisible();
  expect(mockApi).toHaveBeenCalledWith("/devices/IDFACE_MAX/connection-test", "POST", { cenario: "TIMEOUT" });
});
