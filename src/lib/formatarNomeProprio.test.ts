import { describe, expect, it } from "vitest";
import { alterarContaSchema } from "@/modules/identidade/contas.schema";
import { editarPessoaSchema, pessoaSchema } from "@/modules/pessoas/pessoa.schema";
import { formatarNomeProprio } from "./formatarNomeProprio";

describe("formatarNomeProprio", () => {
  it.each([
    ["  wdenberg   ramos DE barros ", "Wdenberg Ramos de Barros"],
    ["JOÃO da conceição E d'ávila", "João da Conceição e D'Ávila"],
    ["de SOUZA dos santos DAS neves do vale", "De Souza dos Santos das Neves do Vale"],
    ["e\tMARIA-CLARA\nD’ÁVILA", "E Maria-Clara D’Ávila"],
    ["joa\u0303o  DE   sa\u0301", "João de Sá"],
    ["   ", ""],
    ["", ""],
  ])("formata %j sem alterar o resultado em uma segunda aplicação", (entrada, esperado) => {
    expect(formatarNomeProprio(entrada)).toBe(esperado);
    expect(formatarNomeProprio(esperado)).toBe(esperado);
  });

  it("normaliza no envio, inclusive sem sair do campo", () => {
    const nome = "  aNA   DA  silva ";
    expect(pessoaSchema.parse({ tipo: "MORADOR", nome }).nome).toBe("Ana da Silva");
    expect(editarPessoaSchema.parse({ nome }).nome).toBe("Ana da Silva");
    expect(alterarContaSchema.parse({ nome }).nome).toBe("Ana da Silva");
    expect(pessoaSchema.safeParse({ tipo: "MORADOR", nome: "   " }).success).toBe(false);
  });
});
