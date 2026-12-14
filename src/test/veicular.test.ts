import { describe, expect, it } from "vitest";
import { filtrosSchema, leituraSchema } from "@/modules/veicular/veicular.schema";
import { placaSchema } from "@/modules/veiculos/veiculo.schema";

const origem = { eventoId: "leitor:01.2", origemEm: "2026-12-14T09:20:30-03:00" };

describe("Z06 — contrato normalizado de leituras veiculares", () => {
  it.each([["abc-1234", "ABC1234"], [" tst-1a23 ", "TST1A23"]])(
    "normaliza placa %s pela mesma chave usada no cadastro", (valor, chave) => {
      expect(placaSchema.parse(valor)).toBe(chave);
    },
  );

  it("mantém o identificador UHF textual, inclusive zeros iniciais e valores maiores que 64 bits", () => {
    const tag = "00018446744073709551616";
    expect(leituraSchema.parse({ ...origem, tag })).toMatchObject({ tag });
  });

  it("aceita OCR sem identificação, mas exige o campo placa para indicar leitura LPR", () => {
    expect(leituraSchema.safeParse({ ...origem, placa: null }).success).toBe(true);
    expect(leituraSchema.safeParse(origem).success).toBe(false);
  });

  it.each([
    { tag: " " }, { tag: 123 }, { tag: "a".repeat(129) },
    { tag: "123", placa: "ABC1234" }, { tag: "123", fotoBase64: "/9j/2Q==" },
    { placa: null, sentido: "ENTRADA" }, { placa: "ABC1234", faixa: "2" },
    { tag: "123", pontoId: "outro" }, { tag: "123", simulado: false },
    { tag: "123", origemEm: "2026-12-14T12:20:30" }, { placa: null, eventoId: "" },
  ])("recusa leitura ambígua ou inválida %j", campos => {
    expect(leituraSchema.safeParse({ ...origem, ...campos }).success).toBe(false);
  });

  it("valida os limites de página e compara os instantes de origem com fuso", () => {
    const inicio = origem.origemEm;
    expect(filtrosSchema.safeParse({ inicio, fim: "2026-12-14T12:20:29Z" }).success).toBe(false);
    expect(filtrosSchema.parse({ inicio, fim: "2026-12-14T12:20:31Z", take: "100" }).take).toBe(100);
    for (const take of ["0", "1.5", "101"]) expect(filtrosSchema.safeParse({ take }).success).toBe(false);
  });
});
