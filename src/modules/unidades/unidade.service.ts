import { prisma } from "@/lib/prisma";
import { Prisma } from "@prisma/client";
import { createChildLogger } from "@/lib/logger";
import { unidadeSchema } from "./unidade.schema";
import { requirePermission } from "@/lib/auth/middleware";
import type { AuthUser } from "@/lib/auth/middleware";

const log = createChildLogger({ modulo: "unidades" });

export async function listarUnidades({
  cursor,
  take = 20,
  usuario,
}: {
  cursor?: string;
  take?: number;
  usuario: AuthUser;
}) {
  const perm = requirePermission(usuario, "acessar_painel_e_historico");
  if (perm) return perm;

  const unidades = await prisma.unidade.findMany({
    take: take + 1,
    skip: cursor ? 1 : 0,
    cursor: cursor ? { id: cursor } : undefined,
    orderBy: [{ bloco: "asc" }, { apartamento: "asc" }, { id: "asc" }],
    include: {
      _count: { select: { moradores: true, veiculos: true } },
    },
  });

  const nextCursor = unidades.length > take ? unidades[take - 1]?.id : undefined;
  const data = unidades.slice(0, take);

  return {
    unidades: data.map((u) => ({
      id: u.id,
      bloco: u.bloco,
      apartamento: u.apartamento,
      descricao: u.descricao ?? null,
      ativa: u.ativa,
      criadoEm: u.criadoEm.toISOString(),
      atualizadoEm: u.atualizadoEm.toISOString(),
      moradoresCount: u._count.moradores,
      veiculosCount: u._count.veiculos,
    })),
    total: data.length,
    nextCursor,
  };
}

export async function criarUnidade(
  dados: { bloco: string; apartamento: string; descricao?: string; ativa?: boolean },
  usuario: AuthUser
) {
  const perm = requirePermission(usuario, "gerenciar_contas_permissoes_pontos_dispositivos");
  if (perm) return perm;

  const parsed = unidadeSchema.safeParse(dados);
  if (!parsed.success) {
    return { error: "Dados inválidos", details: parsed.error.flatten().fieldErrors, status: 422 };
  }

  const existente = await prisma.unidade.findUnique({
    where: { bloco_apartamento: { bloco: parsed.data.bloco, apartamento: parsed.data.apartamento } },
  });

  if (existente) {
    return { error: "Unidade já cadastrada", status: 409 };
  }

  const unidade = await prisma.unidade.create({
    data: {
      bloco: parsed.data.bloco,
      apartamento: parsed.data.apartamento,
      descricao: parsed.data.descricao,
      ativa: parsed.data.ativa ?? true,
    },
  }).catch((e: unknown) => {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") return null;
    throw e;
  });
  if (!unidade) return { error: "Unidade já cadastrada", status: 409 };

  await log.info("Unidade criada", {
    unidadeId: unidade.id,
    bloco: unidade.bloco,
    apartamento: unidade.apartamento,
    usuarioId: usuario.usuarioId,
  });

  return { unidade: {
    id: unidade.id,
    bloco: unidade.bloco,
    apartamento: unidade.apartamento,
    descricao: unidade.descricao ?? null,
    ativa: unidade.ativa,
    criadoEm: unidade.criadoEm.toISOString(),
    atualizadoEm: unidade.atualizadoEm.toISOString(),
  }};
}

export async function atualizarUnidade(
  id: string,
  dados: { bloco?: string; apartamento?: string; descricao?: string; ativa?: boolean },
  usuario: AuthUser
) {
  const perm = requirePermission(usuario, "gerenciar_contas_permissoes_pontos_dispositivos");
  if (perm) return perm;

  const unidade = await prisma.unidade.findUnique({ where: { id } });
  if (!unidade) {
    return { error: "Unidade não encontrada", status: 404 };
  }

  const atualizada = await prisma.unidade.update({
    where: { id },
    data: {
      bloco: dados.bloco,
      apartamento: dados.apartamento,
      descricao: dados.descricao,
      ativa: dados.ativa,
    },
  });

  return { unidade: {
    id: atualizada.id,
    bloco: atualizada.bloco,
    apartamento: atualizada.apartamento,
    descricao: atualizada.descricao ?? null,
    ativa: atualizada.ativa,
    criadoEm: atualizada.criadoEm.toISOString(),
    atualizadoEm: atualizada.atualizadoEm.toISOString(),
  }};
}

export async function desativarUnidade(
  id: string,
  usuario: AuthUser
) {
  const perm = requirePermission(usuario, "gerenciar_contas_permissoes_pontos_dispositivos");
  if (perm) return perm;

  const unidade = await prisma.unidade.update({
    where: { id },
    data: { ativa: false },
  });

  return { unidade: {
    id: unidade.id,
    bloco: unidade.bloco,
    apartamento: unidade.apartamento,
    descricao: unidade.descricao ?? null,
    ativa: unidade.ativa,
  }};
}
