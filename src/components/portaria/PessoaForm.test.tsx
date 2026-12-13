import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { api } from "@/components/configuracoes/api";
import { PessoaForm } from "./PessoaForm";

vi.mock("@/components/configuracoes/api", () => ({ api: vi.fn() }));

it("preserva espaços ao digitar, formata ao sair e limpa o envio mesmo sem blur", async () => {
  vi.mocked(api).mockResolvedValueOnce({ pessoa: { id: "teste" } });
  render(<PessoaForm unidades={[]} salvar={vi.fn()} cancelar={vi.fn()}/>);
  fireEvent.change(screen.getByLabelText("Tipo de pessoa"), { target: { value: "VISITANTE" } });
  const campo = screen.getByLabelText<HTMLInputElement>("Nome completo");
  fireEvent.change(campo, { target: { value: "  JOÃO   de  " } });
  expect(campo).toHaveValue("  JOÃO   de  ");
  fireEvent.blur(campo);
  expect(campo).toHaveValue("João de");
  fireEvent.change(campo, { target: { value: "  MARIA  DA conceição  " } });
  fireEvent.submit(campo.form!);
  await waitFor(() => expect(api).toHaveBeenCalledWith("/pessoas", "POST",
    expect.objectContaining({ nome: "Maria da Conceição" })));
});
