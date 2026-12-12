import { prisma } from "@/lib/prisma";
import { Prisma } from "@prisma/client";
import { unidadeSchema } from "./unidade.schema";
import { requirePermission, type AuthUser } from "@/lib/auth/middleware";

export async function listarUnidades({
  cursor,
  take = 20,
  ativas,
  usuario,
}: {
  cursor?: string;
  take?: number;
  ativas?: boolean;
  usuario: AuthUser;
}) {
  const perm = requirePermission(usuario, "acessar_painel_e_historico");
  if (perm) return perm;

  const unidades = await prisma.unidade.findMany({
    where: { ativa: ativas },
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

const alterarUnidade = unidadeSchema.partial().strict().refine(dados => Object.keys(dados).length > 0);

async function salvarUnidade(entrada: unknown, usuario: AuthUser, id?: string) {
  const perm = requirePermission(usuario, "gerenciar_contas_permissoes_pontos_dispositivos");
  if (perm) return perm;
  const parsed = id === undefined
    ? unidadeSchema.transform(dados => ({ id: undefined, dados })).safeParse(entrada)
    : alterarUnidade.transform(dados => ({ id, dados })).safeParse(entrada);
  if (!parsed.success) return { error: "Dados inválidos", status: 422 };
  const operacao = parsed.data;
  try {
    return await prisma.$transaction(async tx => {
      const unidade = operacao.id === undefined
        ? await tx.unidade.create({ data: operacao.dados })
        : await tx.unidade.update({ where: { id: operacao.id }, data: operacao.dados });
      await tx.auditoria.create({
        data: {
          entidade: "Unidade", entidadeId: unidade.id, usuarioId: usuario.usuarioId,
          acao: id === undefined ? "CRIAR" : operacao.dados.ativa === false ? "DESATIVAR" : "EDITAR",
          depois: { campos: Object.keys(operacao.dados) },
        },
      });
      return { unidade: { ...unidade, criadoEm: unidade.criadoEm.toISOString(), atualizadoEm: unidade.atualizadoEm.toISOString() } };
    });
  } catch (erro) {
    if (erro instanceof Prisma.PrismaClientKnownRequestError) {
      if (erro.code === "P2002") return { error: "Unidade já cadastrada", status: 409 };
      if (erro.code === "P2025") return { error: "Unidade não encontrada", status: 404 };
    }
    throw erro;
  }
}

export const criarUnidade = (dados: unknown, usuario: AuthUser) => salvarUnidade(dados, usuario);
export const atualizarUnidade = (id: string, dados: unknown, usuario: AuthUser) => salvarUnidade(dados, usuario, id);
export const desativarUnidade = (id: string, usuario: AuthUser) => atualizarUnidade(id, { ativa: false }, usuario);
