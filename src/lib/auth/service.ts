import { createHash, randomBytes } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { config } from "@/lib/config";
import { verifyPassword } from "./password";
import { signAccessToken, verifyToken } from "./jwt";

function tokenHash(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

export async function login({ email, senha, ip, userAgent }: {
  email: string; senha: string; ip?: string; userAgent?: string;
}) {
  const user = await prisma.usuario.findUnique({ where: { email } });
  if (!user?.ativo || !(await verifyPassword(senha, user.senhaHash))) {
    throw new Error("Credenciais inválidas");
  }

  const now = new Date();
  const expiraEm = new Date(now.getTime() + config.JWT_REFRESH_TTL * 1000);
  const refreshToken = randomBytes(32).toString("base64url");
  const hash = tokenHash(refreshToken);
  return prisma.$transaction(async (tx) => {
    // Serializa logins da mesma conta e verifica se a senha mudou desde a leitura.
    const active = await tx.usuario.updateMany({
      where: { id: user.id, ativo: true, senhaHash: user.senhaHash },
      data: { ultimoLogin: now },
    });
    if (!active.count) throw new Error("Credenciais inválidas");
    await tx.sessao.updateMany({
      where: { usuarioId: user.id, revogadaEm: null }, data: { revogadaEm: now },
    });
    const session = await tx.sessao.create({
      data: { usuarioId: user.id, tokenHash: hash, ip, userAgent, expiraEm },
    });
    await tx.refreshToken.create({
      data: { usuarioId: user.id, sessionId: session.id, tokenHash: hash, expiraEm },
    });
    const { id, nome, papel } = user;
    const accessToken = await signAccessToken({ usuarioId: id, sessionId: session.id, email, papel }, expiraEm);
    return { accessToken, refreshToken, expiraEm, usuario: { id, email, nome, papel } };
  });
}

export async function findRefreshSessionId(refreshToken: string) {
  const stored = await prisma.refreshToken.findUnique({
    where: { tokenHash: tokenHash(refreshToken) }, select: { sessionId: true },
  });
  return stored?.sessionId;
}

export async function refreshSession({ refreshToken }: {
  refreshToken: string; ip?: string; userAgent?: string;
}) {
  const hash = tokenHash(refreshToken);
  return prisma.$transaction(async (tx) => {
    const token = await tx.refreshToken.findUnique({ where: { tokenHash: hash } });
    if (!token) return null;
    // Tanto rotações concorrentes quanto o logout disputam esta mesma linha.
    await tx.$queryRaw`SELECT "id" FROM "sessoes" WHERE "id" = ${token.sessionId} FOR UPDATE`;
    const session = await tx.sessao.findUnique({
      where: { id: token.sessionId }, include: { usuario: true },
    });
    const now = new Date();
    if (!session || session.revogadaEm || session.expiraEm <= now || !session.usuario.ativo) return null;
    const consumed = await tx.refreshToken.updateMany({
      where: { id: token.id, revogadaEm: null, expiraEm: { gt: now } }, data: { revogadaEm: now },
    });
    if (!consumed.count) {
      await tx.sessao.update({ where: { id: session.id }, data: { revogadaEm: now } });
      return null;
    }
    const next = randomBytes(32).toString("base64url");
    const successor = await tx.refreshToken.create({
      data: { usuarioId: session.usuarioId, sessionId: session.id, tokenHash: tokenHash(next), expiraEm: session.expiraEm },
    });
    await tx.refreshToken.update({ where: { id: token.id }, data: { substituidoPor: successor.id } });
    const { email, papel } = session.usuario;
    const accessToken = await signAccessToken({ usuarioId: session.usuarioId, sessionId: session.id, email, papel }, session.expiraEm);
    return { accessToken, refreshToken: next, expiraEm: session.expiraEm };
  });
}

export async function logout({ refreshToken, sessionId }: { refreshToken?: string; sessionId?: string }) {
  const refreshSessionId = refreshToken ? await findRefreshSessionId(refreshToken) : undefined;
  const ids = [sessionId, refreshSessionId].filter((id): id is string => !!id);
  if (ids.length) {
    await prisma.sessao.updateMany({ where: { id: { in: ids }, revogadaEm: null }, data: { revogadaEm: new Date() } });
  }
}

export async function getSessionFromToken(accessToken: string) {
  const payload = await verifyToken(accessToken);
  if (!payload) return null;
  const session = await prisma.sessao.findUnique({
    where: { id: payload.sessionId },
    include: { usuario: { include: { permissoes: { include: { permissao: true } } } } },
  });
  if (!session || session.usuarioId !== payload.usuarioId || session.revogadaEm ||
      session.expiraEm <= new Date() || !session.usuario.ativo) return null;

  return {
    usuarioId: session.usuarioId, nome: session.usuario.nome, email: session.usuario.email, papel: session.usuario.papel,
    permissoes: session.usuario.permissoes.map((p) => p.permissao.codigo),
  };
}
