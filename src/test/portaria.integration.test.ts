// @vitest-environment node
import { execFileSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { prisma } from "@/lib/prisma";
import { redis } from "@/lib/redis";
import { signAccessToken } from "@/lib/auth/jwt";
import { GET as preSessao } from "@/app/api/v1/auth/csrf/route";
import * as pessoas from "@/app/api/v1/pessoas/route";
import { PATCH as editarPessoa } from "@/app/api/v1/pessoas/[id]/route";
import { POST as buscar } from "@/app/api/v1/pessoas/busca/route";
import { POST as cadastrarVeiculo } from "@/app/api/v1/veiculos/route";
import { POST as cadastrarTag } from "@/app/api/v1/veiculos/[id]/tags/route";
import { GET as pontosDeEntrada } from "@/app/api/v1/atendimentos/pontos/route";
import * as unidades from "@/app/api/v1/unidades/route";
import { PATCH as editarUnidade } from "@/app/api/v1/unidades/[id]/route";
import * as fila from "@/app/api/v1/atendimentos/route";
import { POST as confirmar } from "@/app/api/v1/atendimentos/[id]/confirmacao/route";
import { POST as liberar } from "@/app/api/v1/access-points/[id]/release/route";
import { GET as auditar } from "@/app/api/v1/auditoria/route";

const { schema, habilitado } = vi.hoisted(() => {
  const base = process.env["TEST_DATABASE_URL"];
  const schema = "z03_" + crypto.randomUUID().replaceAll("-", "");
  const db = new URL(base || "postgresql://localhost/zartdomus_test");
  db.searchParams.set("schema", schema);
  process.env["DATABASE_URL"] = db.toString();
  process.env["REDIS_URL"] = process.env["TEST_REDIS_URL"] || "redis://localhost:6379/15";
  process.env["APP_URL"] = "http://localhost:3000";
  process.env["JWT_SECRET"] = "segredo-ficticio-para-os-testes-de-portaria";
  process.env["ENCRYPTION_KEY"] = "chave-ficticia-para-os-testes-de-portaria";
  return { schema, habilitado: Boolean(base) };
});

const origem = "http://localhost:3000";
const params = (id: string) => ({ params: Promise.resolve({ id }) });
let csrf: string;
let porteiro: string;
let administrador: string;
let semPermissoes: string;
let operadorId: string;

function requisicao(path: string, method = "GET", body?: unknown, token = porteiro) {
  return new Request(origem + "/api/v1/" + path, {
    method, headers: { Authorization: "Bearer " + token, Origin: origem, Cookie: "csrf_token=" + csrf,
      "X-CSRF-Token": csrf, "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

function migrar(schemaPath: string) {
  execFileSync(process.execPath, ["node_modules/prisma/build/index.js", "migrate", "deploy",
    "--schema", schemaPath], { stdio: "pipe", timeout: 60_000 });
}

async function prepararHistorico() {
  const pasta = mkdtempSync(join(tmpdir(), "portaria-legado-"));
  try {
    cpSync("src/prisma/schema.prisma", join(pasta, "schema.prisma"));
    mkdirSync(join(pasta, "migrations"));
    for (const nome of readdirSync("src/prisma/migrations")) {
      if (!/^000[1-7]_/.test(nome) && nome !== "migration_lock.toml") continue;
      cpSync(join("src/prisma/migrations", nome), join(pasta, "migrations", nome), { recursive: true });
    }
    migrar(join(pasta, "schema.prisma"));
  } finally {
    rmSync(pasta, { recursive: true, force: true });
  }
  await prisma.unidade.createMany({ data: [
    { id: "unidade-a", bloco: "A", apartamento: "101" }, { id: "unidade-b", bloco: "B", apartamento: "102" },
    { id: "unidade-inativa", bloco: "C", apartamento: "103", ativa: false },
  ] });
  await prisma.ponto.createMany({ data: [
    { id: "entrada", nome: "Portaria principal", codigo: "entrada", tipo: "ENTRADA_PEDESTRE" },
    { id: "entrada-b", nome: "Portaria secundária", codigo: "entrada-b", tipo: "ENTRADA_PEDESTRE" },
    { id: "saida", nome: "Saída", codigo: "saida", tipo: "SAIDA_PEDESTRE" },
    { id: "inativa", nome: "Portaria fechada", codigo: "inativa", tipo: "ENTRADA_PEDESTRE", ativo: false },
  ] });
  await prisma.pessoa.createMany({ data: [
    { id: "prestador", tipo: "PRESTADOR", nome: "Prestador fictício" },
    { id: "morador", tipo: "MORADOR", nome: "Morador fictício", unidadeId: "unidade-a" },
    { id: "vizinho", tipo: "MORADOR", nome: "Vizinho fictício", unidadeId: "unidade-b" },
    { id: "inativo", tipo: "MORADOR", nome: "Ex-morador", unidadeId: "unidade-a", ativo: false },
  ] });
  await prisma.atendimento.create({ data: { id: "visita-legada", pessoaId: "prestador", pontoId: "entrada",
    unidadeResponsavelId: "unidade-a", status: "NEGADO", pontosElegiveis: [] }, select: { id: true } });
  migrar("src/prisma/schema.prisma");
}

async function tokenPara(id: string) {
  const usuario = await prisma.usuario.findUniqueOrThrow({ where: { id } });
  const sessao = await prisma.sessao.create({ data: { usuarioId: id, tokenHash: crypto.randomUUID(),
    expiraEm: new Date(Date.now() + 3_600_000) } });
  return signAccessToken({ usuarioId: id, email: usuario.email, papel: usuario.papel, sessionId: sessao.id });
}

describe.skipIf(!habilitado)("Z03 — fluxo HTTP com PostgreSQL e Redis isolados", () => {
  beforeAll(async () => {
    await prepararHistorico();
    await redis.ping();
    const codigo = "liberar_manualmente_em_ponto:entrada";
    await prisma.permissao.create({ data: { codigo, modulo: "acesso", acao: "escrita", descricao: "Entrada" } });
    const permissao = [codigo, "liberar_manualmente_em_ponto", "acessar_painel_e_historico",
      "cadastrar_moradores_visitantes_prestadores", "registrar_confirmacao_morador"];
    const operador = await prisma.usuario.create({ data: { nome: "Porteiro", email: "porteiro@example.invalid",
      papel: "porteiro", senhaHash: "teste",
      permissoes: { create: permissao.map(codigo => ({ permissao: { connect: { codigo } } })) } } });
    operadorId = operador.id;
    porteiro = await tokenPara(operador.id);
    const leitor = await prisma.usuario.create({ data: { nome: "Sem concessões", email: "sem@example.invalid", senhaHash: "teste" } });
    semPermissoes = await tokenPara(leitor.id);
    administrador = await tokenPara("admin_inicial");
    csrf = (await (await preSessao(new Request(origem + "/api/v1/auth/csrf"))).json()).csrfToken;
  }, 150_000);

  afterAll(async () => {
    try {
      await prisma.$executeRawUnsafe('DROP SCHEMA IF EXISTS "' + schema + '" CASCADE');
    } finally {
      redis.disconnect();
      await prisma.$disconnect();
    }
  });

  it("lê pelo histórico o atendimento gravado antes da 0008", async () => {
    const resposta = await fila.GET(requisicao("atendimentos?status=NEGADO"));
    expect(resposta.status).toBe(200);
    expect((await resposta.json()).atendimentos).toContainEqual(expect.objectContaining({
      id: "visita-legada", destinoServico: "Destino não informado", unidadeResponsavel: expect.objectContaining({ id: "unidade-a" }),
    }));
  });

  it("T02–T04 — conclui serviço em área comum, consome uma intenção concorrente e exige nova confirmação", async () => {
    const dados = { pessoaId: "prestador", unidadeResponsavelId: "unidade-a", pontoId: "entrada" };
    const abrir = (destinoServico?: string) => fila.POST(requisicao("atendimentos", "POST", { ...dados, destinoServico }));
    expect((await abrir()).status).toBe(422);
    const saida = await fila.POST(requisicao("atendimentos", "POST", {
      ...dados, pontoId: "saida", destinoServico: "Casa de máquinas",
    }));
    expect(saida.status).toBe(422);
    const chegada = await abrir("Casa de máquinas");
    expect(chegada.status).toBe(201);
    expect((await abrir("Outra chegada")).status).toBe(409);
    const visita = (await chegada.json()).atendimento.id as string;
    const decisao = (moradorId: string, pontosElegiveis = ["entrada"]) => confirmar(requisicao(
      "atendimentos/" + visita + "/confirmacao", "POST", { unidadeResponsavelId: dados.unidadeResponsavelId, moradorId, pontosElegiveis,
        canalConfirmacao: "interfone", decisao: "AUTORIZADO", validadeFim: new Date(Date.now() + 600_000).toISOString() },
    ), params(visita));
    const liberarNo = (id: string, atendimentoId = visita) => liberar(requisicao("access-points/" + id + "/release",
      "POST", { atendimentoId, motivo: "Confirmação pelo interfone" }), params(id));
    expect((await liberarNo("entrada")).status).toBe(409);
    expect((await decisao("vizinho")).status).toBe(403);
    expect((await decisao("inativo")).status).toBe(403);
    expect((await decisao("morador", ["saida"])).status).toBe(422);
    expect((await decisao("morador", ["inativa"])).status).toBe(422);
    expect((await decisao("morador")).status).toBe(200);
    expect((await liberarNo("entrada-b")).status).toBe(403);
    expect(await prisma.liberacaoManual.count({ where: { atendimentoId: visita } })).toBe(0);
    const respostas = await Promise.all([liberarNo("entrada"), liberarNo("entrada")]);
    expect(respostas.map(r => r.status).sort()).toEqual([200, 409]);
    expect(await prisma.liberacaoManual.findMany({ where: { atendimentoId: visita } })).toEqual([
      expect.objectContaining({ operadorId, pontosEscopo: ["entrada"] }),
    ]);
    const historico = await fila.GET(requisicao("atendimentos"));
    expect((await historico.json()).atendimentos).toContainEqual(expect.objectContaining({
      id: visita, destinoServico: "Casa de máquinas", confirmadoPor: "morador", confirmadoEm: expect.any(String),
      decisao: "AUTORIZADO", moradorConfirmador: expect.objectContaining({ id: "morador" }),
      operadorConfirmacao: expect.objectContaining({ id: operadorId }),
      liberacoesNegadas: expect.arrayContaining([expect.objectContaining({ pontoId: "entrada-b" })]),
      intencaoLiberacao: expect.objectContaining({ operadorId, pontoId: "entrada", criadoEm: expect.any(String) }),
    }));
    const acoes = await prisma.auditoria.findMany({ where: { entidadeId: visita, usuarioId: operadorId } });
    expect(acoes.map(a => a.acao)).toEqual(expect.arrayContaining([
      "CRIAR_ATENDIMENTO", "CONFIRMAR_ATENDIMENTO", "LIBERACAO_MANUAL", "LIBERACAO_NEGADA",
    ]));
    const repetida = await abrir("Casa de máquinas");
    expect(repetida.status).toBe(201);
    const nova = (await repetida.json()).atendimento;
    expect(nova.status).toBe("AGUARDANDO_MORADOR");
    expect(nova.id).not.toBe(visita);
    expect((await liberarNo("entrada", nova.id)).status).toBe(409);
  });

  it("T08 — busca por CPF exato, nome, unidade, placa e tag com paginação e DTO mascarado", async () => {
    const dados = { nome: "Moradora Busca", tipo: "MORADOR", unidadeId: "unidade-a", cpf: "123.456.789-00" };
    const criada = await pessoas.POST(requisicao("pessoas", "POST", dados));
    expect(criada.status).toBe(201);
    const { pessoa } = await criada.json();
    expect(pessoa).toMatchObject({ cpfMascarado: "***.456.789-**" });
    expect(pessoa).not.toHaveProperty("cpf");
    const vinculo = await cadastrarVeiculo(requisicao("veiculos", "POST", { placa: "tst-1a23", proprietarioId: pessoa.id }));
    expect(vinculo.status).toBe(201);
    const { veiculo } = await vinculo.json();
    const registro = await cadastrarTag(requisicao("veiculos/" + veiculo.id + "/tags", "POST", { tag: "TAG-FICTICIA" }), params(veiculo.id));
    expect(registro.status).toBe(201);
    const consulta = (filtro: object) => buscar(requisicao("pessoas/busca", "POST", filtro));
    for (const filtro of [{ cpf: dados.cpf }, { cpf: "12345678900" }, { nome: "Moradora Busca" }, { placa: "TST1A23" }, { tag: "TAG-FICTICIA" }]) {
      const resposta = await consulta(filtro);
      expect(resposta.status).toBe(200);
      const registros = (await resposta.json()).pessoas;
      expect(registros).toEqual([expect.objectContaining({ id: pessoa.id, cpfMascarado: "***.456.789-**" })]);
      expect(registros[0]).not.toHaveProperty("cpf");
    }
    expect((await (await consulta({ cpf: "12345678999" })).json()).pessoas).toEqual([]);
    const listar = await pessoas.GET(requisicao("pessoas?tipo=MORADOR"));
    const lista = (await listar.json()).pessoas;
    expect(lista).toContainEqual(expect.objectContaining({ id: pessoa.id, cpfMascarado: "***.456.789-**" }));
    expect(JSON.stringify(lista)).not.toContain(dados.cpf);
    expect((await consulta({ cpf: "123.456" })).status).toBe(422);
    const filtro = { bloco: "A", apartamento: "101", ativo: true, take: 1 };
    const pagina = await (await consulta(filtro)).json();
    expect(pagina.pessoas).toHaveLength(1);
    expect(pagina.nextCursor).toBeTruthy();
    const seguinte = await (await consulta({ ...filtro, cursor: pagina.nextCursor })).json();
    expect(seguinte.pessoas).toHaveLength(1);
    expect(seguinte.pessoas[0].id).not.toBe(pagina.pessoas[0].id);
    const trilha = await prisma.auditoria.findMany({ where: { entidadeId: pessoa.id } });
    expect(trilha.length).toBeGreaterThan(0);
    expect(JSON.stringify(trilha)).not.toContain(dados.cpf);
    expect(JSON.stringify(trilha)).not.toContain("12345678900");
  });

  it("protege as mutações e a auditoria e permite ao porteiro selecionar unidades ativas", async () => {
    expect((await auditar(requisicao("auditoria"))).status).toBe(403);
    expect((await auditar(requisicao("auditoria", "GET", undefined, administrador))).status).toBe(200);
    expect((await pontosDeEntrada(requisicao("atendimentos/pontos", "GET", undefined, semPermissoes))).status).toBe(403);
    const pontos = await (await pontosDeEntrada(requisicao("atendimentos/pontos"))).json();
    expect(pontos.pontos).toEqual([
      expect.objectContaining({ id: "entrada", liberacaoPermitida: true }),
      expect.objectContaining({ id: "entrada-b", liberacaoPermitida: false }),
    ]);
    expect((await unidades.POST(requisicao("unidades", "POST", { bloco: "X", apartamento: "1" }))).status).toBe(403);
    expect((await editarUnidade(requisicao("unidades/unidade-a", "PATCH", { ativa: false }), params("unidade-a"))).status).toBe(403);
    expect((await editarPessoa(requisicao("pessoas/morador", "PATCH", { ativo: false }, semPermissoes), params("morador"))).status).toBe(403);
    expect((await buscar(requisicao("pessoas/busca", "POST", { cpf: "123.456.789-00" }, semPermissoes))).status).toBe(403);
    const selecao = await unidades.GET(requisicao("unidades?ativas=true"));
    expect(selecao.status).toBe(200);
    const registros = (await selecao.json()).unidades;
    expect(registros).toContainEqual(expect.objectContaining({ id: "unidade-a" }));
    expect(registros).not.toContainEqual(expect.objectContaining({ id: "unidade-inativa" }));
  });

  it("registra a edição e a desativação de cadastros com os respectivos operadores", async () => {
    const criar = () => unidades.POST(requisicao("unidades", "POST", { bloco: "D", apartamento: "12" }, administrador));
    const unidade = (await (await criar()).json()).unidade;
    expect((await criar()).status).toBe(409);
    const alterarUnidade = (dados: object) => editarUnidade(
      requisicao("unidades/" + unidade.id, "PATCH", dados, administrador), params(unidade.id)
    );
    expect((await alterarUnidade({ apartamento: "13" })).status).toBe(200);
    const dados = { tipo: "MORADOR", nome: "Morador temporário", unidadeId: unidade.id };
    const pessoa = (await (await pessoas.POST(requisicao("pessoas", "POST", dados))).json()).pessoa;
    const alterarPessoa = (campos: object) => editarPessoa(
      requisicao("pessoas/" + pessoa.id, "PATCH", campos), params(pessoa.id)
    );
    expect((await alterarPessoa({ tipo: "VISITANTE" })).status).toBe(422);
    const edicao = await alterarPessoa({ nome: "Moradora temporária", cpf: "789.654.321-11" });
    expect((await edicao.json()).pessoa).toMatchObject({ nome: "Moradora Temporária", cpfMascarado: "***.654.321-**" });
    const desativada = await alterarPessoa({ ativo: false });
    expect(desativada.status).toBe(200);
    expect((await desativada.json()).pessoa).toMatchObject({ ativo: false, cpfMascarado: "***.654.321-**" });
    expect((await prisma.pessoa.findUniqueOrThrow({ where: { id: pessoa.id } })).cpf).toBe("789.654.321-11");
    expect((await alterarUnidade({ ativa: false })).status).toBe(200);
    expect((await pessoas.POST(requisicao("pessoas", "POST", dados))).status).toBe(409);
    for (const [entidadeId, usuarioId] of [[pessoa.id, operadorId], [unidade.id, "admin_inicial"]]) {
      const trilha = await prisma.auditoria.findMany({ where: { entidadeId, usuarioId } });
      expect(trilha.map(a => a.acao).sort()).toEqual(["CRIAR", "DESATIVAR", "EDITAR"]);
      expect(JSON.stringify(trilha)).not.toContain("789.654.321-11");
    }
  });

  it("falha de auditoria desfaz alterações de pessoa e unidade na mesma transação", async () => {
    // Restrição temporária apenas no schema criado por esta suíte. Bloqueia novas inserções.
    await prisma.$executeRawUnsafe('ALTER TABLE auditoria ADD CONSTRAINT simular_falha CHECK (false) NOT VALID');
    try {
      const pessoa = await editarPessoa(requisicao("pessoas/morador", "PATCH", { nome: "Alteração fictícia" }), params("morador"));
      expect(pessoa.status).toBe(500);
      const unidade = await editarUnidade(requisicao("unidades/unidade-a", "PATCH", { ativa: false }, administrador), params("unidade-a"));
      expect(unidade.status).toBe(500);
      expect((await prisma.pessoa.findUniqueOrThrow({ where: { id: "morador" } })).nome).toBe("Morador fictício");
      expect((await prisma.unidade.findUniqueOrThrow({ where: { id: "unidade-a" } })).ativa).toBe(true);
    } finally {
      await prisma.$executeRawUnsafe('ALTER TABLE auditoria DROP CONSTRAINT simular_falha');
    }
  });
});
