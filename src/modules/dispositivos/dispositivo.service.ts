import { prisma } from "@/lib/prisma";
import { createChildLogger } from "@/lib/logger";
import { pontoSchema, dispositivoSchema } from "./dispositivo.schema";
import { requirePermission } from "@/lib/auth/middleware";
import type { AuthUser } from "@/lib/auth/middleware";

const log = createChildLogger({ modulo: "dispositivos" });

export async function listarPontos({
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

  const pontos = await prisma.ponto.findMany({
    take: take + 1,
    cursor: cursor ? { id: cursor } : undefined,
    skip: cursor ? 1 : 0,
    include: {
      dispositivos: true,
      _count: { select: { acessos: true } },
    },
    orderBy: [{ nome: "asc" }, { id: "asc" }],
  });

  const nextCursor = pontos.length > take ? pontos[take - 1]?.id : undefined;
  const data = pontos.slice(0, take);

  return {
    pontos: data.map((p) => ({
      id: p.id,
      codigo: p.codigo,
      nome: p.nome,
      tipo: p.tipo,
      enderecoIp: p.enderecoIp ?? null,
      porta: p.porta ?? null,
      ativo: p.ativo,
      dispositivos: p.dispositivos.filter((d) => d.ativo).map((d) => ({
        id: d.id,
        tipo: d.tipo,
        modelo: d.modelo,
        firmware: d.firmware ?? null,
        ultimaComunicacao: d.ultimaComunicacao?.toISOString() ?? null,
      })),
    })),
    total: data.length,
    nextCursor,
  };
}

export async function listarDispositivos({ cursor, take, usuario }: {
  cursor?: string;
  take: number;
  usuario: AuthUser;
}) {
  const perm = requirePermission(usuario, "gerenciar_contas_permissoes_pontos_dispositivos");
  if (perm) return perm;

  const devices = await prisma.dispositivo.findMany({
    orderBy: [{ tipo: "asc" }, { id: "asc" }],
    take: take + 1,
    cursor: cursor ? { id: cursor } : undefined,
    skip: cursor ? 1 : 0,
    select: {
      id: true, pontoId: true, tipo: true, modelo: true,
      firmware: true, ativo: true, ultimaComunicacao: true,
    },
  });
  const dispositivos = devices.slice(0, take);
  return {
    dispositivos,
    total: dispositivos.length,
    nextCursor: devices.length > take ? dispositivos[take - 1]?.id : undefined,
  };
}

export async function criarPonto(
  dados: { codigo: string; nome: string; tipo: string; enderecoIp?: string; porta?: number },
  usuario: AuthUser
) {
  const perm = requirePermission(usuario, "gerenciar_contas_permissoes_pontos_dispositivos");
  if (perm) return perm;

  const parsed = pontoSchema.safeParse(dados);
  if (!parsed.success) {
    return { error: "Dados inválidos", details: parsed.error.flatten().fieldErrors, status: 422 };
  }

  const existente = await prisma.ponto.findUnique({ where: { codigo: parsed.data.codigo } });
  if (existente) {
    return { error: "Ponto já cadastrado com este código", status: 409 };
  }

  const ponto = await prisma.ponto.create({
    data: {
      codigo: parsed.data.codigo,
      nome: parsed.data.nome,
      tipo: parsed.data.tipo,
      ativo: parsed.data.ativo,
      enderecoIp: parsed.data.enderecoIp,
      porta: parsed.data.porta,
    },
  });

  await log.info("Ponto criado", {
    pontoId: ponto.id,
    codigo: ponto.codigo,
    tipo: ponto.tipo,
    usuarioId: usuario.usuarioId,
  });

  return { ponto: {
    id: ponto.id,
    codigo: ponto.codigo,
    nome: ponto.nome,
    tipo: ponto.tipo,
    ativo: ponto.ativo,
  }};
}

export async function criarDispositivo(
  dados: { pontoId: string; tipo: string; modelo: string; firmware?: string; numeroSerie?: string; macAddress?: string },
  usuario: AuthUser
) {
  const perm = requirePermission(usuario, "gerenciar_contas_permissoes_pontos_dispositivos");
  if (perm) return perm;

  const parsed = dispositivoSchema.safeParse(dados);
  if (!parsed.success) {
    return { error: "Dados inválidos", details: parsed.error.flatten().fieldErrors, status: 422 };
  }

  const ponto = await prisma.ponto.findUnique({ where: { id: parsed.data.pontoId } });
  if (!ponto) {
    return { error: "Ponto não encontrado", status: 404 };
  }

  if (!ponto.ativo) return { error: "Ponto inativo", status: 409 };

  const dispositivo = await prisma.dispositivo.create({
    data: {
      pontoId: parsed.data.pontoId,
      tipo: parsed.data.tipo,
      ativo: parsed.data.ativo,
      modelo: parsed.data.modelo,
      firmware: parsed.data.firmware,
      numeroSerie: parsed.data.numeroSerie,
      macAddress: parsed.data.macAddress,
    },
  });

  await log.info("Dispositivo cadastrado", {
    dispositivoId: dispositivo.id,
    pontoId: dispositivo.pontoId,
    tipo: dispositivo.tipo,
    modelo: dispositivo.modelo,
    usuarioId: usuario.usuarioId,
  });

  return { dispositivo: {
    id: dispositivo.id,
    tipo: dispositivo.tipo,
    modelo: dispositivo.modelo,
    firmware: dispositivo.firmware ?? null,
    ativo: dispositivo.ativo,
  }};
}

export async function testarConexaoDispositivo(
  dispositivoId: string,
  usuario: AuthUser
) {
  const perm = requirePermission(usuario, "gerenciar_contas_permissoes_pontos_dispositivos");
  if (perm) return perm;

  const dispositivo = await prisma.dispositivo.findUnique({
    where: { id: dispositivoId },
    include: { ponto: true },
  });

  if (!dispositivo) {
    return { error: "Dispositivo não encontrado", status: 404 };
  }

  if (!dispositivo.ativo || !dispositivo.ponto.ativo) {
    return { error: "Dispositivo ou ponto inativo", status: 409 };
  }

  const resultado = {
    dispositivoId,
    ponto: dispositivo.ponto.nome,
    tipo: dispositivo.tipo,
    simulado: true,
    acessivel: null,
    latenciaMs: null,
    timestamp: new Date().toISOString(),
  };

  await log.info("Teste de comunicação dispositivo", {
    dispositivoId,
    ponto: dispositivo.ponto.nome,
    acessivel: resultado.acessivel,
    usuarioId: usuario.usuarioId,
  });

  return { teste: resultado };
}