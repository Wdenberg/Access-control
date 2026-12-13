// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import { avaliarRegraFacial } from "./facial.service";

vi.mock("@/lib/prisma", () => ({ prisma: {} }));

const regra = {
  pontoAtivo: true, tipoPonto: "ENTRADA_PEDESTRE", dispositivoAtivo: true, responsavel: true,
  credencialAtiva: true, mesmoPonto: true, pessoaAtiva: true, morador: true, unidadeAtiva: true,
} as const;

describe("T01 — regra central do vínculo facial de morador", () => {
  it.each(["ENTRADA_PEDESTRE", "SAIDA_PEDESTRE"] as const)("aceita o ponto %s vinculado e ativo", tipoPonto => {
    expect(avaliarRegraFacial({ ...regra, tipoPonto })).toBeNull();
  });

  it.each(["pontoAtivo", "dispositivoAtivo", "responsavel", "credencialAtiva", "mesmoPonto", "pessoaAtiva",
    "unidadeAtiva"] as const)("recusa quando %s é falso", campo => {
    expect(avaliarRegraFacial({ ...regra, [campo]: false })).toEqual(expect.any(String));
  });

  it.each(["MISTO", "ENTRADA_VEICULAR", "SAIDA_VEICULAR"] as const)("recusa ponto %s", tipoPonto => {
    expect(avaliarRegraFacial({ ...regra, tipoPonto })).toEqual(expect.any(String));
  });
});
