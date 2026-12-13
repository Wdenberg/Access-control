import { Prisma } from "@prisma/client";
import type { z } from "zod";
import { prisma } from "@/lib/prisma";
import { descartarFoto, gravarFoto, normalizarFoto } from "./foto";
import { requirePermission, type AuthUser } from "@/lib/auth/middleware";
import { type buscaPessoaSchema, editarPessoaSchema, mascararCpf, pessoaSchema } from "./pessoa.schema";

const projecao = {
  fotoUrl: true,
  id: true, tipo: true, nome: true, cpfMascarado: true, email: true, telefone: true, ativo: true,
  unidade: { select: { id: true, bloco: true, apartamento: true } },
  credenciais: { where: { ativa: true }, select: { id: true, tipo: true, ativa: true } },
  veiculos: {
    select: {
      id: true, placa: true, marca: true, modelo: true, cor: true, ativo: true,
      tags: { where: { ativa: true }, select: { id: true, tag: true, ativa: true } },
    },
  },
} satisfies Prisma.PessoaSelect;

function apresentar<T extends { fotoUrl: string | null }>({ fotoUrl, ...pessoa }: T) {
  return { ...pessoa, fotoVersao: fotoUrl?.replace(/\.jpg$/, "") ?? null };
}

type Busca = z.input<typeof buscaPessoaSchema>;
export async function listarPessoas({ usuario, ...filtros }: Busca & { usuario: AuthUser }) {
  const perm = requirePermission(usuario, "acessar_painel_e_historico");
  if (perm) return perm;
  const { cursor, take = 20, nome, cpf, placa, tag, bloco, apartamento, ...campos } = filtros;
  const digitos = cpf?.replace(/\D/g, "");
  const contem = (texto?: string) => texto ? { contains: texto, mode: "insensitive" as const } : undefined;
  const pessoas = await prisma.pessoa.findMany({
    take: take + 1, skip: cursor ? 1 : 0, cursor: cursor ? { id: cursor } : undefined,
    where: {
      ...campos,
      nome: contem(nome),
      cpf: digitos ? { in: [digitos, digitos.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, "$1.$2.$3-$4")] } : undefined,
      unidade: bloco || apartamento ? { bloco: contem(bloco), apartamento: contem(apartamento) } : undefined,
      veiculos: placa || tag ? {
        some: {
          placa: contem(placa?.replace(/-/g, "")),
          tags: tag ? { some: { tag: contem(tag), ativa: true } } : undefined,
        },
      } : undefined,
    },
    select: projecao, orderBy: [{ nome: "asc" }, { id: "asc" }],
  });
  const data = pessoas.slice(0, take);
  return { pessoas: data.map(apresentar), total: data.length, nextCursor: pessoas.length > take ? data[take - 1]?.id : undefined };
}

async function salvarPessoa(entrada: unknown, usuario: AuthUser, id?: string) {
  const perm = requirePermission(usuario, "cadastrar_moradores_visitantes_prestadores");
  if (perm) return perm;
  let foto: Buffer | null = null;
  if (entrada && typeof entrada === "object" && "foto" in entrada) {
    const { foto: imagem, ...resto } = entrada;
    entrada = resto;
    foto = await normalizarFoto(imagem);
    if (!foto) return { error: "Foto inválida. Use um JPEG de pelo menos 240 × 240 pixels.", status: 422 };
  }
  const parsed = id === undefined
    ? pessoaSchema.transform(dados => ({ id: undefined, dados })).safeParse(entrada)
    : editarPessoaSchema.transform(dados => ({ id, dados })).safeParse(entrada);
  if (!parsed.success) return { error: "Dados inválidos", details: parsed.error.flatten().fieldErrors, status: 422 };
  const operacao = parsed.data;
  const { dados } = operacao;
  let arquivo: string | undefined;
  let anterior: string | null = null;
  try {
    const resultado = await prisma.$transaction(async tx => {
      if (foto && id) await tx.$queryRaw`SELECT id FROM pessoas WHERE id = ${id} FOR UPDATE`;
      const existente = operacao.id === undefined ? operacao.dados
        : await tx.pessoa.findUnique({ where: { id: operacao.id }, select: { tipo: true, unidadeId: true, fotoUrl: true } });
      if (!existente) return { error: "Pessoa não encontrada", status: 404 };
      const tipo = existente.tipo;
      if (foto && tipo !== "MORADOR") return { error: "A foto é exclusiva para moradores.", status: 422 };
      if (dados.unidadeId && tipo !== "MORADOR") return { error: "Informe a unidade responsável na chegada", status: 422 };
      const unidadeId = dados.unidadeId ?? existente.unidadeId;
      if (tipo === "MORADOR" && (id === undefined || dados.unidadeId || dados.ativo === true)) {
        if (!unidadeId) return { error: "Selecione a unidade do morador", status: 422 };
        const unidade = await tx.unidade.findUnique({ where: { id: unidadeId }, select: { ativa: true } });
        if (!unidade) return { error: "Unidade não encontrada", status: 404 };
        if (!unidade.ativa) return { error: "Unidade inativa", status: 409 };
      }
      const documento = dados.cpf === undefined ? {} : { cpf: dados.cpf || null, cpfMascarado: mascararCpf(dados.cpf) };
      if (foto) {
        anterior = "fotoUrl" in existente ? existente.fotoUrl : null;
        arquivo = await gravarFoto(foto);
      }
      const pessoa = operacao.id === undefined
        ? await tx.pessoa.create({ data: { ...operacao.dados, ...documento, fotoUrl: arquivo }, select: projecao })
        : await tx.pessoa.update({ where: { id: operacao.id }, data: { ...operacao.dados, ...documento, fotoUrl: arquivo }, select: projecao });
      if (dados.unidadeId && dados.unidadeId !== existente.unidadeId) {
        await tx.veiculo.updateMany({ where: { proprietarioId: pessoa.id }, data: { unidadeId: dados.unidadeId } });
      }
      await tx.auditoria.create({
        data: {
          usuarioId: usuario.usuarioId, entidade: "Pessoa", entidadeId: pessoa.id,
          acao: id === undefined ? "CRIAR" : dados.ativo === false ? "DESATIVAR" : "EDITAR",
          depois: { campos: [...Object.keys(dados), ...(foto ? ["foto"] : [])] },
        },
      });
      return { pessoa: apresentar(pessoa) };
    });
    if (anterior) await descartarFoto(anterior);
    return resultado;
  } catch (erro) {
    if (arquivo) await descartarFoto(arquivo);
    if (erro instanceof Prisma.PrismaClientKnownRequestError && erro.code === "P2002") return { error: "CPF já cadastrado", status: 409 };
    throw erro;
  }
}

export const criarPessoa = (dados: unknown, usuario: AuthUser) => salvarPessoa(dados, usuario);
export const atualizarPessoa = (id: string, dados: unknown, usuario: AuthUser) => salvarPessoa(dados, usuario, id);
