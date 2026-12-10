// @vitest-environment node
import { randomUUID } from "node:crypto";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { prisma } from "@/lib/prisma";
import { hashPassword } from "@/lib/auth/password";
import { login, refreshSession, logout, getSessionFromToken } from "@/lib/auth/service";
import { resetConfig } from "@/lib/config";

vi.hoisted(() => {
  process.env["DATABASE_URL"] = process.env["TEST_DATABASE_URL"] || "postgresql://postgres:postgres@localhost:5432/zartdomus_test";
  process.env["JWT_SECRET"] = "segredo-de-testes-para-assinatura-de-tokens";
  process.env["ENCRYPTION_KEY"] = "chave-ficticia-de-criptografia-para-testes";
  process.env["JWT_ACCESS_TTL"] = "900";
  process.env["JWT_REFRESH_TTL"] = "604800";
});

const inicio = Date.UTC(2026, 0, 1);
const prazo = inicio + 168 * 60 * 60 * 1000;
const usuariosCriados: string[] = [];
let senhaHash: string;

beforeAll(async () => {
  await prisma.$connect();
  senhaHash = await hashPassword("senha-de-teste");
});

beforeEach(() => {
  resetConfig();
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(inicio);
});

afterEach(async () => {
  vi.useRealTimers();
  if (usuariosCriados.length) {
    await prisma.usuario.deleteMany({ where: { id: { in: usuariosCriados } } });
    usuariosCriados.length = 0;
  }
});

afterAll(async () => { await prisma.$disconnect(); });

async function criarUsuario(ativo = true) {
  const usuario = await prisma.usuario.create({
    data: { email: `teste-${randomUUID()}@example.invalid`, nome: "Operador de teste", senhaHash, ativo, papel: "operador" },
  });
  usuariosCriados.push(usuario.id);
  return usuario;
}

async function entrar() {
  const usuario = await criarUsuario();
  return login({ email: usuario.email, senha: "senha-de-teste" });
}

describe("T05 — sessões no PostgreSQL", () => {
  it("autentica o usuário e valida a sessão", async () => {
    const sessao = await entrar();
    expect(await getSessionFromToken(sessao.accessToken)).toMatchObject({ usuarioId: sessao.usuario.id });
  });

  it("recusa senha inválida e conta inativa", async () => {
    const ativo = await criarUsuario();
    const inativo = await criarUsuario(false);
    await expect(login({ email: ativo.email, senha: "senha-errada" })).rejects.toThrow("Credenciais inválidas");
    await expect(login({ email: inativo.email, senha: "senha-de-teste" })).rejects.toThrow("Credenciais inválidas");
  });

  it("armazena somente o hash do refresh opaco", async () => {
    const sessao = await entrar();
    const registros = await prisma.refreshToken.findMany({ where: { usuarioId: sessao.usuario.id } });
    expect(registros).toHaveLength(1);
    const registro = registros[0];
    expect(registro?.tokenHash).not.toEqual(sessao.refreshToken);
    expect(sessao.refreshToken.split(".")).toHaveLength(1);
  });

  it("preserva o prazo absoluto na rotação e expira no limite de 168 horas", async () => {
    const sessao = await entrar();
    vi.setSystemTime(prazo - 1000);
    const rotacao = await refreshSession({ refreshToken: sessao.refreshToken });
    expect(rotacao).toBeTruthy();
    expect(await getSessionFromToken(rotacao!.accessToken)).toBeTruthy();
    vi.setSystemTime(prazo);
    expect(await getSessionFromToken(rotacao!.accessToken)).toBeNull();
    expect(await refreshSession({ refreshToken: rotacao!.refreshToken })).toBeNull();
  });

  it("concede uma única rotação concorrente e revoga a família no reuso", async () => {
    const sessao = await entrar();
    const tentativas = await Promise.all([
      refreshSession({ refreshToken: sessao.refreshToken }),
      refreshSession({ refreshToken: sessao.refreshToken }),
    ]);
    const aceitas = tentativas.filter((resultado) => resultado !== null);
    expect(aceitas).toHaveLength(1);
    expect(await getSessionFromToken(aceitas[0]!.accessToken)).toBeNull();
    expect(await refreshSession({ refreshToken: aceitas[0]!.refreshToken })).toBeNull();
  });

  it("logout repetido revoga também o access token ainda válido", async () => {
    const sessao = await entrar();
    await logout({ refreshToken: sessao.refreshToken });
    await logout({ refreshToken: sessao.refreshToken });
    expect(await getSessionFromToken(sessao.accessToken)).toBeNull();
    expect(await refreshSession({ refreshToken: sessao.refreshToken })).toBeNull();
  });

  it("aceita o JWT até o segundo anterior à expiração de 15 minutos", async () => {
    const sessao = await entrar();
    vi.setSystemTime(inicio + 899_000);
    expect(await getSessionFromToken(sessao.accessToken)).toBeTruthy();
    vi.setSystemTime(inicio + 900_000);
    expect(await getSessionFromToken(sessao.accessToken)).toBeNull();
  });
});