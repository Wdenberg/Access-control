import { prisma } from "@/lib/prisma";
import { Prisma } from "@prisma/client";
import { createChildLogger } from "@/lib/logger";
import { mascararCpf, pessoaSchema } from "./pessoa.schema";
import { requirePermission } from "@/lib/auth/middleware";
import type { AuthUser } from "@/lib/auth/middleware";

const log = createChildLogger({ modulo: "pessoas" });

export async function listarPessoas({
  cursor,
  take = 20,
  tipo,
  usuario,
}: {
  cursor?: string;
  take?: number;
  tipo?: "MORADOR" | "VISITANTE" | "PRESTADOR";
  usuario: AuthUser;
}) {
  const perm = requirePermission(usuario, "acessar_painel_e_historico");
  if (perm) return perm;

  const pessoas = await prisma.pessoa.findMany({
    take: take + 1,
    skip: cursor ? 1 : 0,
    cursor: cursor ? { id: cursor } : undefined,
    where: tipo ? { tipo } : {},
    include: { unidade: true, credenciais: { where: { ativa: true }, select: { id: true, tipo: true, ativa: true } } },
    orderBy: [{ nome: "asc" }, { id: "asc" }],
  });

  const nextCursor = pessoas.length > take ? pessoas[take - 1]?.id : undefined;
  const data = pessoas.slice(0, take);

  return {
    pessoas: data.map((p) => ({
      id: p.id,
      tipo: p.tipo,
      nome: p.nome,
      cpfMascarado: p.cpfMascarado,
      email: p.email ?? null,
      telefone: p.telefone ?? null,
      fotoUrl: p.fotoUrl ?? null,
      ativo: p.ativo,
      unidade: p.unidade
        ? { id: p.unidade.id, bloco: p.unidade.bloco, apartamento: p.unidade.apartamento }
        : null,
      credenciais: p.credenciais,
    })),
    total: data.length,
    nextCursor,
  };
}

export async function criarPessoa(
  dados: { tipo: string; nome: string; cpf?: string; email?: string; telefone?: string; unidadeId?: string },
  usuario: AuthUser
) {
  const perm = requirePermission(usuario, "cadastrar_moradores_visitantes_prestadores");
  if (perm) return perm;

  const parsed = pessoaSchema.safeParse(dados);
  if (!parsed.success) {
    return { error: "Dados inválidos", details: parsed.error.flatten().fieldErrors, status: 422 };
  }

  const unidade = parsed.data.unidadeId
    ? await prisma.unidade.findUnique({ where: { id: parsed.data.unidadeId } })
    : null;

  if (parsed.data.unidadeId && !unidade) {
    return { error: "Unidade não encontrada", status: 404 };
  }

  const pessoa = await prisma.pessoa.create({
    data: {
      tipo: parsed.data.tipo,
      nome: parsed.data.nome,
      cpf: parsed.data.cpf,
      cpfMascarado: mascararCpf(parsed.data.cpf),
      email: parsed.data.email,
      telefone: parsed.data.telefone,
      unidadeId: parsed.data.unidadeId,
      ativo: parsed.data.ativo,
    },
    include: { unidade: true },
  }).catch((e: unknown) => {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") return null;
    throw e;
  });
  if (!pessoa) return { error: "CPF já cadastrado", status: 409 };

  await log.info("Pessoa criada", {
    pessoaId: pessoa.id,
    tipo: pessoa.tipo,
    nome: pessoa.nome,
    usuarioId: usuario.usuarioId,
  });

  return {
    pessoa: {
      id: pessoa.id,
      tipo: pessoa.tipo,
      nome: pessoa.nome,
      cpfMascarado: pessoa.cpfMascarado,
      email: pessoa.email ?? null,
      telefone: pessoa.telefone ?? null,
      ativo: pessoa.ativo,
      unidade: pessoa.unidade
        ? { id: pessoa.unidade.id, bloco: pessoa.unidade.bloco, apartamento: pessoa.unidade.apartamento }
        : null,
    },
  };
}

export async function atualizarPessoa(
  id: string,
  dados: { nome?: string; email?: string; telefone?: string; ativo?: boolean; unidadeId?: string },
  usuario: AuthUser
) {
  const perm = requirePermission(usuario, "cadastrar_moradores_visitantes_prestadores");
  if (perm) return perm;

  const pessoa = await prisma.pessoa.findUnique({ where: { id } });
  if (!pessoa) {
    return { error: "Pessoa não encontrada", status: 404 };
  }

  const atualizada = await prisma.pessoa.update({
    where: { id },
    data: {
      nome: dados.nome,
      email: dados.email,
      telefone: dados.telefone,
      ativo: dados.ativo,
      unidadeId: dados.unidadeId,
    },
  });

  return { pessoa: {
    id: atualizada.id,
    nome: atualizada.nome,
    cpfMascarado: atualizada.cpfMascarado,
    ativo: atualizada.ativo,
  }};
}
