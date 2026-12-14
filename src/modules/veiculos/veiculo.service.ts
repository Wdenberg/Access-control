import { prisma } from "@/lib/prisma";
import { Prisma } from "@prisma/client";
import { veiculoSchema, tagSchema } from "./veiculo.schema";
import { requirePermission } from "@/lib/auth/middleware";
import type {AuthUser} from "@/lib/auth/middleware";



export async function listarVeiculos({
  cursor,
  take = 20,
  placa,
  usuario,
}: {
  cursor?: string;
  take?: number;
  placa?: string;
  usuario: AuthUser;
}) {
  const perm = requirePermission(usuario, "acessar_painel_e_historico");
  if (perm) return perm;

  const veiculos = await prisma.veiculo.findMany({
    take: take + 1,
    cursor: cursor ? { id: cursor } : undefined,
    skip: cursor ? 1 : 0,
    where: placa ? { placa: { contains: placa.trim().replace("-", ""), mode: "insensitive" } } : {},
    include: { proprietario: true, tags: true, unidade: true },
    orderBy: { placa: "asc" },
  });

  const nextCursor = veiculos.length > take ? veiculos[take - 1]?.id : undefined;
  const data = veiculos.slice(0, take);

  return {
    veiculos: data.map((v) => ({
      id: v.id,
      placa: v.placa,
      marca: v.marca ?? null,
      modelo: v.modelo ?? null,
      cor: v.cor ?? null,
      ativo: v.ativo,
      proprietario: {
        id: v.proprietario.id,
        nome: v.proprietario.nome,
        cpfMascarado: v.proprietario.cpfMascarado,
      },
      unidade: v.unidade
        ? { id: v.unidade.id, bloco: v.unidade.bloco, apartamento: v.unidade.apartamento }
        : null,
      tags: v.tags.filter((t) => t.ativa).map((t) => ({ id: t.id, tag: t.tag, ativa: t.ativa })),
    })),
    total: data.length,
    nextCursor,
  };
}

export async function criarVeiculo(
  dados: { placa: string; marca?: string; modelo?: string; cor?: string; proprietarioId: string; unidadeId?: string },
  usuario: AuthUser
) {
  const perm = requirePermission(usuario, "cadastrar_moradores_visitantes_prestadores");
  if (perm) return perm;

  const parsed = veiculoSchema.safeParse(dados);
  if (!parsed.success) {
    return { error: "Dados inválidos", details: parsed.error.flatten().fieldErrors, status: 422 };
  }

  try {
    return await prisma.$transaction(async (tx) => {
      const { proprietarioId, unidadeId } = parsed.data;
      const morador = await tx.pessoa.findUnique({
        where: { id: proprietarioId }, select: { tipo: true, ativo: true, unidadeId: true, unidade: { select: { ativa: true } } },
      });
      if (!morador) return { error: "Proprietário não encontrado", status: 404 };
      if (morador.tipo !== "MORADOR" || !morador.ativo || !morador.unidade?.ativa ||
          (unidadeId && unidadeId !== morador.unidadeId)) {
        return { error: "O veículo exige morador ativo da unidade", status: 409 };
      }
      const veiculo = await tx.veiculo.create({
        data: { ...parsed.data, unidadeId: morador.unidadeId },
        select: { id: true, placa: true, marca: true, modelo: true, cor: true, ativo: true },
      });
      await tx.auditoria.create({ data: {
        usuarioId: usuario.usuarioId, acao: "CRIAR", entidade: "Veiculo", entidadeId: veiculo.id,
      } });
      return { veiculo };
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return { error: "Veículo já cadastrado com esta placa", status: 409 };
    }
    throw error;
  }
}

export async function revogarTag(veiculoId: string, tagId: string, usuario: AuthUser) {
  const erro = requirePermission(usuario, "cadastrar_moradores_visitantes_prestadores");
  if (erro) return erro;
  return prisma.$transaction(async tx => {
    const alteracao = await tx.tagVeiculo.updateMany({
      where: { id: tagId, veiculoId, ativa: true }, data: { ativa: false },
    });
    if (!alteracao.count) return { error: "Tag ativa não encontrada neste veículo.", status: 404 };
    await tx.auditoria.create({ data: {
      usuarioId: usuario.usuarioId, acao: "REVOGAR", entidade: "TagVeiculo", entidadeId: tagId,
      depois: { veiculoId, ativa: false },
    } });
    return { id: tagId, ativa: false };
  });
}

export async function cadastrarTag(
  dados: { veiculoId: string; tag: string; ativa?: boolean },
  usuario: AuthUser
) {
  const perm = requirePermission(usuario, "cadastrar_moradores_visitantes_prestadores");
  if (perm) return perm;

  const parsed = tagSchema.safeParse(dados);
  if (!parsed.success) {
    return { error: "Dados inválidos", details: parsed.error.flatten().fieldErrors, status: 422 };
  }

  try {
    return await prisma.$transaction(async (tx) => {
      const veiculo = await tx.veiculo.findUnique({
        where: { id: parsed.data.veiculoId },
        select: { ativo: true, proprietario: { select: { ativo: true, tipo: true } } },
      });
      if (!veiculo) return { error: "Veículo não encontrado", status: 404 };
      if (!veiculo.ativo || !veiculo.proprietario.ativo || veiculo.proprietario.tipo !== "MORADOR") {
        return { error: "Veículo ou proprietário inelegível", status: 409 };
      }
      const tag = await tx.tagVeiculo.create({
        data: parsed.data,
        select: { id: true, tag: true, ativa: true },
      });
      await tx.auditoria.create({ data: {
        usuarioId: usuario.usuarioId, acao: "CRIAR", entidade: "TagVeiculo", entidadeId: tag.id,
      } });
      return { tag };
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return { error: "Tag já cadastrada", status: 409 };
    }
    throw error;
  }
}
