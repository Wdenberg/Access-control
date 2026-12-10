import { prisma } from "@/lib/prisma";
import { Prisma } from "@prisma/client";
import { requirePermission } from "@/lib/auth/middleware";
import type { AuthUser } from "@/lib/auth/middleware";

export async function listarAuditoria({
  cursor,
  take = 20,
  entidade,
  usuario,
}: {
  cursor?: string;
  take?: number;
  entidade?: string;
  usuario: AuthUser;
}) {
  const perm = requirePermission(usuario, "consultar_auditoria_administrativa");
  if (perm) return perm;

  const registros = await prisma.auditoria.findMany({
    take: take + 1,
    skip: cursor ? 1 : 0,
    cursor: cursor ? { id: cursor } : undefined,
    where: entidade ? { entidade } : {},
    include: { usuario: { select: { id: true, email: true, nome: true } } },
    orderBy: [{ criadoEm: "desc" }, { id: "desc" }],
  });

  const nextCursor = registros.length > take ? registros[take - 1]?.id : undefined;
  const data = registros.slice(0, take);

  return {
    auditoria: data.map((a) => ({
      id: a.id,
      acao: a.acao,
      entidade: a.entidade,
      entidadeId: a.entidadeId ?? null,
      usuario: a.usuario
        ? { id: a.usuario.id, email: a.usuario.email, nome: a.usuario.nome }
        : null,
      ip: a.ip ?? null,
      criadoEm: a.criadoEm.toISOString(),
    })),
    total: data.length,
    nextCursor,
  };
}

export async function registrarAuditoria({
  usuarioId,
  acao,
  entidade,
  entidadeId,
  antes,
  depois,
  ip,
  userAgent,
}: {
  usuarioId?: string;
  acao: string;
  entidade: string;
  entidadeId?: string;
  antes?: Prisma.InputJsonValue | null;
  depois?: Prisma.InputJsonValue | null;
  ip?: string;
  userAgent?: string;
}) {
  await prisma.auditoria.create({
    data: {
      usuarioId,
      acao,
      entidade,
      entidadeId,
      antes: antes === null ? Prisma.JsonNull :antes,
      depois: depois === null ? Prisma.JsonNull :depois,
      ip,
      userAgent,
    },
  });
}

export async function auditarAcao(
  usuario: { usuarioId?: string; papel: string },
  acao: string,
  entidade: string,
  entidadeId?: string,
  antes?: Prisma.InputJsonValue | null,
  depois?: Prisma.InputJsonValue | null,
  req?: { headers: { get: (key: string) => string | null } }
) {
  const ip = req?.headers.get("x-forwarded-for") || req?.headers.get("x-real-ip") || undefined;
  const userAgent = req?.headers.get("user-agent") || undefined;

  await registrarAuditoria({
    usuarioId: usuario.usuarioId,
    acao,
    entidade,
    entidadeId,
    antes: antes as Prisma.InputJsonValue | null | undefined,
    depois: depois as Prisma.InputJsonValue | null | undefined,
    ip,
    userAgent,
  });
}
