import { describe, it, expect } from "vitest";
import { pessoaSchema, cpfSchema, mascararCpf, unidadeSchema } from "./pessoa.schema";

describe("Pessoa Schema", () => {
  it("deve validar morador com dados válidos", () => {
    const result = pessoaSchema.safeParse({
      tipo: "MORADOR",
      nome: "João da Silva",
      cpf: "123.456.789-00",
      email: "joao@email.com",
      telefone: "(11) 99999-9999",
      unidadeId: "unidade-ficticia",
      ativo: true,
    });

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.nome).toBe("João da Silva");
      expect(result.data.tipo).toBe("MORADOR");
    }
  });

  it("deve validar visitante com dados válidos", () => {
    const result = pessoaSchema.safeParse({
      tipo: "VISITANTE",
      nome: "Maria Santos",
      cpf: "987.654.321-00",
      email: "maria@email.com",
      ativo: true,
    });

    expect(result.success).toBe(true);
  });

  it("deve validar prestador com dados válidos", () => {
    const result = pessoaSchema.safeParse({
      tipo: "PRESTADOR",
      nome: "Carlos Oliveira",
      cpf: "111.222.333-44",
      ativo: true,
    });

    expect(result.success).toBe(true);
  });

  it("deve rejeitar nome muito curto", () => {
    const result = pessoaSchema.safeParse({
      tipo: "MORADOR",
      nome: "J",
      cpf: "123.456.789-00",
    });

    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.errors[0]?.message).toContain("2 caracteres");
    }
  });

  it("deve rejeitar CPF em formato inválido", () => {
    const result = pessoaSchema.safeParse({
      tipo: "MORADOR",
      nome: "João",
      cpf: "12345678900",
    });

    expect(result.success).toBe(false);
  });

  it("deve aceitar CPF opcional", () => {
    const result = pessoaSchema.safeParse({
      tipo: "VISITANTE",
      nome: "Visitante Teste",
    });

    expect(result.success).toBe(true);
  });
});

describe("CPF Schema", () => {
  it("T08 — mascara as pontas do CPF e preserva a ausência de documento", () => {
    expect(mascararCpf("123.456.789-00")).toBe("***.456.789-**");
    expect(mascararCpf("12345678900")).toBe("***.456.789-**");
    expect(mascararCpf(null)).toBeNull();
  });
  it("deve validar CPF com formatação", () => {
    const result = cpfSchema.safeParse("123.456.789-00");
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data).toBe("12345678900");
    }
  });

  it("deve rejeitar CPF com dígitos insuficientes", () => {
    const result = cpfSchema.safeParse("123456789");
    expect(result.success).toBe(false);
  });
});

describe("Unidade Schema", () => {
  it("deve validar unidade com bloco e apartamento", () => {
    const result = unidadeSchema.safeParse({
      bloco: "A",
      apartamento: "101",
      descricao: "Térreo frente",
      ativa: true,
    });

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.bloco).toBe("A");
      expect(result.data.apartamento).toBe("101");
    }
  });

  it("deve rejeitar bloco vazio", () => {
    const result = unidadeSchema.safeParse({
      bloco: "",
      apartamento: "101",
    });

    expect(result.success).toBe(false);
  });
});
