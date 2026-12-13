import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requirePermission, type AuthUser } from "@/lib/auth/middleware";
import { responderCadastro } from "@/modules/pessoas/cadastro.http";
import { lerFoto } from "@/modules/pessoas/foto";
import { destinoFoto, enviarFoto, ErroTerminal } from "@/modules/facial/foto-terminal";

function permissao(u: AuthUser) {
  return requirePermission(u, "gerenciar_contas_permissoes_pontos_dispositivos") ??
    requirePermission(u, "cadastrar_moradores_visitantes_prestadores");
}

async function terminais() {
  const lista = await prisma.dispositivo.findMany({
    where: { ativo: true, tipo: { in: ["IDFACE", "IDFACE_MAX"] }, ponto: { ativo: true } },
    select: { id: true, modelo: true, numeroSerie: true, ponto: { select: { nome: true, enderecoIp: true, porta: true } } },
  });
  return lista.flatMap(d => {
    const alvo = destinoFoto(d);
    return alvo ? [{ id: d.id, nome: d.ponto.nome + " · " + d.modelo, alvo }] : [];
  });
}

export function GET(req: Request) {
  return responderCadastro(req, 200, async u => {
    const negar = permissao(u);
    if (negar) return negar;
    const pessoaId = new URL(req.url).searchParams.get("pessoaId");
    const pessoa = pessoaId ? await prisma.pessoa.findUnique({ where: { id: pessoaId }, select: { fotoUrl: true } }) : null;
    const lista = await terminais();
    return { terminais: await Promise.all(lista.map(async ({ id, nome, alvo }) => {
      const ultimo = pessoaId && pessoa?.fotoUrl ? await prisma.auditoria.findFirst({
        where: { entidade: "Pessoa", entidadeId: pessoaId, acao: "FOTO_ENVIADA",
          AND: [{ depois: { path: ["deviceId"], equals: alvo.deviceId } },
            { depois: { path: ["foto"], equals: pessoa.fotoUrl } }] },
        orderBy: { criadoEm: "desc" }, select: { depois: true },
      }) : null;
      const dado = z.object({ userId: z.string() }).safeParse(ultimo?.depois);
      return { id, nome, userId: dado.success ? dado.data.userId : null, http: alvo.url.startsWith("http:") };
    })) };
  });
}

const entrada = z.object({
  pessoaId: z.string().min(1), versao: z.string().min(1), dispositivoId: z.string().min(1),
  login: z.string().trim().min(1).max(100), password: z.string().min(1).max(256),
}).strict();

export function POST(req: Request) {
  return responderCadastro(req, 200, async u => {
    const negar = permissao(u);
    if (negar) return negar;
    const dados = entrada.safeParse(await req.json().catch(() => null));
    if (!dados.success) return { status: 422, error: "Confira o terminal e as credenciais." };
    const { pessoaId, versao, dispositivoId, login, password } = dados.data;
    const terminal = (await terminais()).find(d => d.id === dispositivoId);
    if (!terminal) return { status: 409, error: "Terminal indisponível ou sem configuração de fotos." };
    try {
      return await prisma.$transaction(async tx => {
        await tx.$queryRaw`SELECT id FROM pessoas WHERE id = ${pessoaId} FOR UPDATE NOWAIT`;
        const pessoa = await tx.pessoa.findFirst({
          where: { id: pessoaId, tipo: "MORADOR", ativo: true, unidade: { ativa: true } },
          select: { id: true, nome: true, fotoUrl: true },
        });
        if (!pessoa?.fotoUrl || pessoa.fotoUrl !== versao + ".jpg")
          return { status: 409, error: "Confira a unidade, o cadastro ativo e a foto atual do morador." };
        const foto = await lerFoto(pessoa.fotoUrl);
        if (!foto) return { status: 404, error: "Foto indisponível. Salve uma nova imagem." };
        const userId = await enviarFoto(terminal.alvo, { login, password }, pessoa, foto, async valor => {
          const c = await tx.credencial.findFirst({
            where: { dispositivoId, simulado: false, tipo: "FACIAL", valor }, select: { pessoaId: true, ativa: true },
          });
          if (c && (!c.ativa || c.pessoaId !== pessoaId)) throw new ErroTerminal("O ID está revogado ou pertence a outra pessoa.");
        });
        await tx.auditoria.create({ data: { usuarioId: u.usuarioId, acao: "FOTO_ENVIADA", entidade: "Pessoa",
          entidadeId: pessoaId, depois: { dispositivoId, deviceId: terminal.alvo.deviceId, userId, foto: pessoa.fotoUrl } } });
        return { userId };
      }, { timeout: 35000 });
    } catch (e) {
      return { status: 502, error: e instanceof ErroTerminal ? e.message :
        "Envio sem confirmação. Confira o terminal e tente novamente pela ficha." };
    }
  });
}
