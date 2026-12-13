import { act, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { EventosFaciais } from "./EventosFaciais";

vi.mock("@/components/configuracoes/api", () => ({ api: async () => ({ pontos: [] }) }));

afterEach(() => vi.unstubAllGlobals());

it("mostra apenas os dados essenciais e o horário de origem no fuso da portaria", async () => {
  let receber: (msg: MessageEvent) => void;
  vi.stubGlobal("EventSource", class {
    set onmessage(callback: typeof receber) { receber = callback; }
    close() {}
  });
  render(<EventosFaciais fuso="America/Sao_Paulo" permissoes={[]}/>);
  const acesso = {
    ponto: "Entrada Academia", sentido: "ENTRADA", origem: "FACIAL",
    horarioOrigem: "2026-12-13T19:29:33Z", horarioRecebimento: "2026-12-13T19:29:34Z",
  };
  const items = [
    { ...acesso, id: "1", nome: "WDENBERG RAMOS DE BARROS", tipo: "MORADOR", bloco: "A",
      apartamento: "102", cpfMascarado: "***", destinoServico: "Portaria",
      resultado: "AUTORIZADO", releObservadoEm: acesso.horarioRecebimento },
    { ...acesso, id: "2", nome: null, resultado: "NAO_CADASTRADO", motivo: "Credencial desconhecida" },
  ];
  await act(async () => receber(new MessageEvent("message", { data: JSON.stringify({ items }) })));
  const linhas = screen.getAllByRole("article").map(card =>
    Array.from(card.querySelectorAll("span, h3, p, strong"), item => item.textContent));
  expect(linhas).toEqual([
    ["Sem foto", "Wdenberg Ramos de Barros", "Morador · Bloco A · Ap. 102",
      "Entrada Academia · Entrada · Facial", "13/12/2026, 16:29:33", "AUTORIZADO"],
    ["Sem foto", "Pessoa não identificada",
      "Entrada Academia · Entrada · Facial", "13/12/2026, 16:29:33", "NÃO CADASTRADO"],
  ]);
});
