import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requirePermission, type AuthUser } from "@/lib/auth/middleware";
import { hashPassword } from "@/lib/auth/password";
import { usuarioSchema } from "./auth.schema";
import { alterarContaSchema, gestao, liberacao, novaContaSchema } from "./contas.schema";

const camposConta = {
  id: true, nome: true, email: true, ativo: true, papel: true,
  permissoes: { select: { permissao: { select: { codigo: true } } } },
} satisfies Prisma.UsuarioSelect;
type Conta = Prisma.UsuarioGetPayload<{ select: typeof camposConta }>;

function dto(conta: Conta) {
  return usuarioSchema.parse({ ...conta, permissoes: conta.permissoes.map((p) => p.permissao.codigo).sort() });
}

function concedeEmTodosOsPontos(ator: { papel: string; permissoes: string[] }) {
  return ator.papel === "administrador" && ator.permissoes.includes(liberacao);
}

export async function listarContas(usuario: AuthUser, take: number, cursor?: string) {
  const negado = requirePermission(usuario, gestao);
  if (negado) return negado;
  const [contas, catalogo, pontos] = await Promise.all([
    prisma.usuario.findMany({
      select: camposConta, orderBy: { id: "asc" }, take: take + 1,
      where: cursor ? { id: { gt: cursor } } : {},
    }),
    prisma.permissao.findMany({
      where: { codigo: { in: usuario.permissoes } },
      select: { codigo: true, descricao: true }, orderBy: { descricao: "asc" },
    }),
    concedeEmTodosOsPontos(usuario)
      ? prisma.ponto.findMany({ select: { id: true, nome: true }, orderBy: { nome: "asc" } })
      : [],
  ]);
  const permissoes = new Map(catalogo.map((p) => [p.codigo, p]));
  for (const ponto of pontos) {
    const codigo = liberacao + ":" + ponto.id;
    permissoes.set(codigo, { codigo, descricao: "Liberar manualmente em " + ponto.nome });
  }
  return {
    usuarios: contas.slice(0, take).map(dto),
    permissoesDisponiveis: [...permissoes.values()],
    nextCursor: contas.length > take ? contas[take - 1]?.id : undefined,
  };
}

function podeConceder(ator: ReturnType<typeof dto>, codigo: string) {
  return ator.permissoes.includes(codigo) ||
    (concedeEmTodosOsPontos(ator) && codigo.startsWith(liberacao + ":"));
}

async function permissoesParaGravar(tx: Prisma.TransactionClient, codigos: string[]) {
  const registros = await tx.permissao.findMany({ where: { codigo: { in: codigos } } });
  const existentes = new Set(registros.map((r) => r.codigo));
  const faltantes = codigos.filter((c) => !existentes.has(c));
  if (!faltantes.length) return registros;
  if (faltantes.some((c) => !c.startsWith(liberacao + ":"))) return null;
  const pontos = await tx.ponto.findMany({
    where: { id: { in: faltantes.map((c) => c.slice(liberacao.length + 1)) } },
    select: { id: true, nome: true },
  });
  if (pontos.length !== faltantes.length) return null;
  for (const ponto of pontos) {
    registros.push(await tx.permissao.create({ data: {
      codigo: liberacao + ":" + ponto.id, descricao: "Liberar manualmente em " + ponto.nome,
      modulo: "acesso", acao: "escrita",
    } }));
  }
  return registros;
}

type Mudanca = {
  nome?: string; email?: string; ativo?: boolean; papel?: string; permissoes?: string[]; senhaHash?: string;
};

async function salvarConta(usuario: AuthUser, id: string | null, mudanca: Mudanca) {
  try {
    return await prisma.$transaction(async (tx) => {
      // Criações, concessões e desativações disputam a mesma linha do catálogo.
      await tx.$queryRaw`SELECT id FROM permissoes WHERE codigo = ${gestao} FOR UPDATE`;
      const origem = await tx.usuario.findUnique({ where: { id: usuario.usuarioId }, select: camposConta });
      const ator = origem && dto(origem);
      if (!ator?.ativo || !ator.permissoes.includes(gestao)) return { error: "Permissão insuficiente", status: 403 };
      const existente = id ? await tx.usuario.findUnique({ where: { id }, select: camposConta }) : null;
      if (id && !existente) return { error: "Conta não encontrada", status: 404 };
      const antes = existente && dto(existente);
      if (ator.papel !== "administrador" && [antes?.papel, mudanca.papel].includes("administrador")) {
        return { error: "A gestão de administradores requer um administrador", status: 403 };
      }
      const envolvidos = [...(antes?.permissoes ?? []), ...(mudanca.permissoes ?? [])];
      if (envolvidos.some((codigo) => !podeConceder(ator, codigo))) {
        return { error: "A conta possui ou solicita permissões fora do seu escopo", status: 403 };
      }
      const { permissoes, ...campos } = mudanca;
      if (antes?.ativo && antes.papel === "administrador" && antes.permissoes.includes(gestao) &&
          (campos.ativo === false || (campos.papel && campos.papel !== "administrador") ||
           (permissoes && !permissoes.includes(gestao)))) {
        const substituto = await tx.usuario.findFirst({
          where: { id: { not: antes.id }, ativo: true, papel: "administrador",
            permissoes: { some: { permissao: { codigo: gestao } } } },
          select: { id: true },
        });
        if (!substituto) return { error: "Preserve pelo menos um administrador ativo com gestão de contas", status: 409 };
      }
      const registros = permissoes && await permissoesParaGravar(tx, permissoes);
      if (registros === null) return { error: "Permissão ou ponto inválido", status: 422 };
      const conta = id
        ? await tx.usuario.update({ where: { id }, data: campos })
        : await tx.usuario.create({ data: {
          ...campos, nome: campos.nome!, email: campos.email!, senhaHash: campos.senhaHash!,
        } });
      if (registros) {
        const ids = registros.map((p) => p.id);
        await tx.usuarioPermissao.deleteMany({ where: { usuarioId: conta.id, permissaoId: { notIn: ids } } });
        await tx.usuarioPermissao.createMany({
          data: ids.map((permissaoId) => ({ usuarioId: conta.id, permissaoId, concedidaPor: ator.id })),
          skipDuplicates: true,
        });
      }
      if (id && (campos.ativo === false || campos.senhaHash)) {
        await tx.sessao.updateMany({ where: { usuarioId: id, revogadaEm: null }, data: { revogadaEm: new Date() } });
      }
      const depois = dto(await tx.usuario.findUniqueOrThrow({ where: { id: conta.id }, select: camposConta }));
      await tx.auditoria.create({ data: {
        usuarioId: ator.id, entidade: "usuario", entidadeId: conta.id, acao: id ? "CONTA_ATUALIZADA" : "CONTA_CRIADA",
        antes: antes ?? undefined, depois: { ...depois, senhaAlterada: !!campos.senhaHash },
      } });
      return { usuario: depois };
    });
  } catch (erro) {
    if (erro instanceof Prisma.PrismaClientKnownRequestError && erro.code === "P2002") {
      return { error: "E-mail já cadastrado", status: 409 };
    }
    throw erro;
  }
}

export async function criarConta(dados: unknown, usuario: AuthUser) {
  const negado = requirePermission(usuario, gestao);
  if (negado) return negado;
  const parsed = novaContaSchema.safeParse(dados);
  if (!parsed.success) return { error: "Dados de conta inválidos", status: 422 };
  const { senha, ...campos } = parsed.data;
  return salvarConta(usuario, null, { ...campos, senhaHash: await hashPassword(senha) });
}

export async function atualizarConta(id: string, dados: unknown, usuario: AuthUser) {
  const negado = requirePermission(usuario, gestao);
  if (negado) return negado;
  const parsed = alterarContaSchema.safeParse(dados);
  if (!parsed.success) return { error: "Dados de conta inválidos", status: 422 };
  const { senha, ...campos } = parsed.data;
  return salvarConta(usuario, id, { ...campos, senhaHash: senha ? await hashPassword(senha) : undefined });
}
