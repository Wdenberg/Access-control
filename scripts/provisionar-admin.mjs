import { createInterface } from "node:readline/promises";
import process from "node:process";
import { Writable } from "node:stream";
import { PrismaClient } from "@prisma/client";
import argon2 from "argon2";
import { z } from "zod";

// Identifica somente a credencial de demonstração criada pela migration 0002.
const marcador = "$argon2id$v=19$m=65536,t=3,p=4$c2hhZG93c2FsdC5odHRwczovL3plYXJ0ZG9tdXMubG9jYWwxMjM0NTY3OA$hpX6u6j8L7zJ1k2Q3r4T5v6W7x8Y9z0A1b2C3d4E5f6G7h8I9j0K1l2M3n4O5p6Q7r8S9t0U1v2W3x4Y5z6";
const db = new PrismaClient();

async function provisionar() {
  if (!process.stdin.isTTY || !process.stdout.isTTY) throw new Error("Use um terminal interativo local.");
  let ocultar = false;
  const saida = new Writable({
    write(chunk, encoding, done) {
      if (!ocultar) process.stdout.write(chunk, encoding);
      done();
    },
  });
  const terminal = createInterface({ input: process.stdin, output: saida, terminal: true });
  let senhaHash, nome, email, cpf;
  try {
    nome = z.string().trim().min(1).max(160).parse(await terminal.question("Nome do administrador: "));
    email = z.string().trim().email().max(254).toLowerCase().parse(await terminal.question("E-mail individual: "));
    cpf = (await terminal.question("Conceder visualização de CPF completo? [s/N] ")).trim().toLowerCase() === "s";
    process.stdout.write("Senha inicial (12 a 128 caracteres): ");
    ocultar = true;
    const senha = z.string().min(12).max(128).parse(await terminal.question(""));
    process.stdout.write("\nConfirme a senha: ");
    if (senha !== await terminal.question("")) throw new Error("As senhas informadas diferem.");
    senhaHash = await argon2.hash(senha, { type: argon2.argon2id, memoryCost: 65536, timeCost: 3, parallelism: 4 });
  } finally {
    terminal.close();
    process.stdout.write("\n");
  }
  await db.$transaction(async (tx) => {
    const id = "admin_inicial";
    await tx.$queryRaw`SELECT id FROM permissoes WHERE codigo = 'gerenciar_contas_permissoes_pontos_dispositivos' FOR UPDATE`;
    const conta = await tx.usuario.updateMany({
      where: { id, ativo: true, papel: "administrador", email: "admin@zartdomus.local", senhaHash: marcador, ultimoLogin: null },
      data: { nome, email, senhaHash },
    });
    if (!conta.count) throw new Error("O administrador inicial já foi provisionado ou alterado.");
    if (!cpf) await tx.usuarioPermissao.deleteMany({
      where: { usuarioId: id, permissao: { codigo: "visualizar_cpf_completo" } },
    });
    await tx.sessao.updateMany({ where: { usuarioId: id, revogadaEm: null }, data: { revogadaEm: new Date() } });
    await tx.auditoria.create({ data: {
      usuarioId: id, entidade: "usuario", entidadeId: id, acao: "ADMINISTRADOR_PROVISIONADO",
      depois: { visualizacaoCpfCompleto: cpf },
    } });
  });
  process.stdout.write("Administrador provisionado. Use o e-mail individual para entrar.\n");
}

try {
  await provisionar();
} catch (erro) {
  const mensagem = erro instanceof z.ZodError ? "Nome, e-mail ou senha inválidos."
    : erro?.code ? "Falha ao provisionar. Verifique a conexão, as migrações e a unicidade do e-mail."
    : erro.message;
  process.stderr.write(mensagem + "\n");
  process.exitCode = 1;
} finally {
  await db.$disconnect();
}
