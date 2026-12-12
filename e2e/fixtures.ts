import { randomUUID } from "node:crypto";
import { PrismaClient } from "@prisma/client";
import { hashPassword } from "../src/lib/auth/password";
import { gestao } from "../src/modules/identidade/contas.schema";

export const administrador = {
  papel: "administrador", nome: "Administradora Z04", email: `admin-${randomUUID()}@example.invalid`,
  senha: randomUUID(), permissao: gestao,
};
export const porteiro = {
  papel: "porteiro", nome: "Porteiro Z04", email: `porteiro-${randomUUID()}@example.invalid`,
  senha: randomUUID(), permissao: "acessar_painel_e_historico",
};

export async function prepararContas() {
  const url = process.env["DATABASE_URL"];
  if (!url || !/^z04_e2e_[a-f0-9]{32}$/.test(new URL(url).searchParams.get("schema") ?? "")) {
    throw new Error("Use pnpm test:e2e:z04 para preparar o schema temporário.");
  }
  const banco = new PrismaClient({ datasourceUrl: url });
  try {
    for (const { papel, nome, email, senha, permissao } of [administrador, porteiro]) {
      await banco.usuario.create({ data: {
        papel, nome, email, senhaHash: await hashPassword(senha),
        permissoes: { create: { permissao: { connect: { codigo: permissao } } } },
      } });
    }
  } finally {
    await banco.$disconnect();
  }
}
