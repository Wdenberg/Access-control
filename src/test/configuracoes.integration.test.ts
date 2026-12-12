// @vitest-environment node
import { execFileSync, spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { prisma } from "@/lib/prisma";
import { redis } from "@/lib/redis";
import { signAccessToken } from "@/lib/auth/jwt";
import { GET as emitirCsrf } from "@/app/api/v1/auth/csrf/route";
import { POST as entrar } from "@/app/api/v1/auth/login/route";
import { POST as sair } from "@/app/api/v1/auth/logout/route";
import { GET as minhaSessao } from "@/app/api/v1/auth/me/route";
import * as pontos from "@/app/api/v1/access-points/route";
import * as ponto from "@/app/api/v1/access-points/[id]/route";
import * as equipamentos from "@/app/api/v1/devices/route";
import * as equipamento from "@/app/api/v1/devices/[id]/route";
import * as testeConexao from "@/app/api/v1/devices/[id]/connection-test/route";
import * as eventos from "@/app/api/v1/devices/[id]/eventos-simulados/route";
import * as contas from "@/app/api/v1/users/route";
import * as conta from "@/app/api/v1/users/[id]/route";

// O schema exclusivo inclui o bootstrap real das permissões da migration.
const { schema, executar } = vi.hoisted(() => {
  const base = process.env["TEST_DATABASE_URL"];
  const schema = "z04_" + crypto.randomUUID().replaceAll("-", "");
  const db = new URL(base || "postgresql://localhost/zartdomus_test");
  db.searchParams.set("schema", schema);
  process.env["DATABASE_URL"] = db.toString();
  process.env["REDIS_URL"] = process.env["TEST_REDIS_URL"] || "redis://localhost:6379/15";
  process.env["APP_URL"] = "http://localhost:3000";
  process.env["TRUST_PROXY_IP"] = "true";
  process.env["JWT_SECRET"] = "segredo-ficticio-do-teste-de-configuracoes";
  process.env["ENCRYPTION_KEY"] = "chave-ficticia-do-teste-de-configuracoes";
  return { schema, executar: Boolean(base) };
});

const origem = "http://localhost:3000";
const gerir = "gerenciar_contas_permissoes_pontos_dispositivos";
const ler = "acessar_painel_e_historico";
const params = (id: string) => ({ params: Promise.resolve({ id }) });
let csrf: string;
let admin: string;
let porteiro: string;

async function tokenPara(usuarioId: string) {
  const usuario = await prisma.usuario.findUniqueOrThrow({ where: { id: usuarioId } });
  const sessao = await prisma.sessao.create({
    data: { usuarioId, tokenHash: randomUUID(), expiraEm: new Date(Date.now() + 60_000) },
  });
  return signAccessToken({ usuarioId, email: usuario.email, papel: usuario.papel, sessionId: sessao.id });
}

function request(path: string, method = "GET", dados?: unknown, token = admin) {
  return new Request(origem + "/api/v1/" + path, {
    method,
    headers: {
      Authorization: "Bearer " + token, Origin: origem, Cookie: "csrf_token=" + csrf,
      "X-CSRF-Token": csrf, "Content-Type": "application/json",
    },
    body: dados === undefined ? undefined : JSON.stringify(dados),
  });
}

async function criarPonto(tipo = "ENTRADA_PEDESTRE") {
  const resposta = await pontos.POST(request("access-points", "POST", {
    codigo: randomUUID(), nome: "Portaria de teste", tipo,
  }));
  expect(resposta.status).toBe(201);
  return String((await resposta.json()).ponto.id);
}

async function criarEquipamento(pontoId: string, tipo: string, responsavelAcionamento = false) {
  return equipamentos.POST(request("devices", "POST", {
    pontoId, tipo, modelo: "Simulador " + tipo, responsavelAcionamento,
  }));
}

describe.skipIf(!executar)("Z04 — PostgreSQL e Redis isolados com os Route Handlers reais", () => {
  beforeAll(async () => {
    execFileSync(process.execPath, [
      "node_modules/prisma/build/index.js", "migrate", "deploy", "--schema", "src/prisma/schema.prisma",
    ], { stdio: "pipe", timeout: 60_000 });
    await redis.ping();
    const resposta = await emitirCsrf(new Request(origem + "/api/v1/auth/csrf"));
    csrf = (await resposta.json()).csrfToken;
    admin = await tokenPara("admin_inicial");
    const usuario = await prisma.usuario.create({
      data: { nome: "Porteiro fictício", email: "porteiro@example.invalid", senhaHash: "teste",
        permissoes: { create: { permissao: { connect: { codigo: ler } } } } },
    });
    porteiro = await tokenPara(usuario.id);
  }, 90_000);

  afterAll(async () => {
    try {
      // Nome gerado localmente, sem componentes recebidos do ambiente ou do usuário.
      await prisma.$executeRawUnsafe('DROP SCHEMA IF EXISTS "' + schema + '" CASCADE');
    } finally {
      redis.disconnect();
      await prisma.$disconnect();
    }
  });

  it("T06 — valida sessão, CSRF, origem e permissão nas chamadas diretas", async () => {
    expect((await equipamentos.GET(new Request(origem + "/api/v1/devices"))).status).toBe(401);
    const semCsrf = request("access-points", "POST", {});
    semCsrf.headers.delete("X-CSRF-Token");
    expect((await pontos.POST(semCsrf)).status).toBe(403);
    const externa = request("devices", "POST", {});
    externa.headers.set("Origin", "https://externa.invalid");
    expect((await equipamentos.POST(externa)).status).toBe(403);
    expect((await equipamentos.GET(request("devices", "GET", undefined, porteiro))).status).toBe(403);
    expect((await contas.GET(request("users", "GET", undefined, porteiro))).status).toBe(403);
    expect((await testeConexao.POST(request("devices/fixture/connection-test", "POST", {}, porteiro), params("fixture"))).status).toBe(403);
  });

  it("Z02 — cadastro, edição e login identificam a mesma conta nas duas estações", async () => {
    const idTeste = randomUUID();
    const email = idTeste + "@example.invalid";
    const senha = "  senha-ficticia-de-teste  ";
    const criada = await contas.POST(request("users", "POST", {
      nome: "Operadora fictícia", email: "  ORIGINAL-" + email.toUpperCase() + " ",
      senha, papel: "porteiro", permissoes: [ler],
    }));
    expect(criada.status).toBe(201);
    const { usuario } = await criada.json();
    expect(usuario.email).toBe("original-" + email);
    const editada = await conta.PATCH(request("users/" + usuario.id, "PATCH", {
      email: "  " + email.toUpperCase() + " ",
    }), params(usuario.id));
    expect(editada.status).toBe(200);
    expect((await editada.json()).usuario.email).toBe(email);

    const rede = "2001:db8:" + idTeste.slice(0, 4) + ":" + idTeste.slice(4, 8) + "::";
    async function tentativa(endereco: string, identidade: string, segredo: string) {
      const req = request("auth/login", "POST", { email: identidade, senha: segredo });
      req.headers.delete("Authorization");
      req.headers.set("X-Real-IP", rede + endereco);
      return entrar(req);
    }
    const autenticada = await tentativa("1", "  " + email.toUpperCase() + "  ", senha);
    expect(autenticada.status).toBe(200);
    const token = autenticada.cookies.get("access_token")!.value;
    expect((await minhaSessao(request("auth/me", "GET", undefined, token))).status).toBe(200);
    expect((await sair(request("auth/logout", "POST", undefined, token))).status).toBe(200);
    expect((await minhaSessao(request("auth/me", "GET", undefined, token))).status).toBe(401);
    for (const endereco of ["2", "1", "2", "1"]) {
      expect((await tentativa(endereco, email, senha.trim())).status).toBe(401);
    }
    const limitada = await tentativa("2", email.toUpperCase(), senha);
    expect(limitada.status).toBe(429);
    const segundos = Number(limitada.headers.get("Retry-After"));
    expect(segundos).toBeGreaterThan(0);
    expect(segundos).toBeLessThanOrEqual(900);
  });

  it("Z02 — migração informa os IDs em colisão e só normaliza após resolução", async () => {
    const contasLegadas = [
      { id: "legado-a", email: "  LEGADO@EXAMPLE.INVALID  " },
      { id: "legado-b", email: "legado@example.invalid" },
      { id: "legado-c", email: "\tOUTRA@EXAMPLE.INVALID\u00a0" },
    ];
    await prisma.usuario.createMany({ data: contasLegadas.map(dados => ({
      ...dados, nome: "Legado fictício", senhaHash: "teste",
    })) });
    const migrar = () => spawnSync(process.execPath, [
      "node_modules/prisma/build/index.js", "db", "execute", "--schema", "src/prisma/schema.prisma",
      "--file", "src/prisma/migrations/0007_normalizar_email_contas/migration.sql",
    ], { encoding: "utf8", timeout: 30_000 });
    const recusada = migrar();
    expect(recusada.status).toBe(1);
    expect(recusada.stderr).toContain("legado-a");
    expect(recusada.stderr).toContain("legado-b");
    const lerLegados = () => prisma.usuario.findMany({ where: { id: { startsWith: "legado-" } },
      select: { id: true, email: true }, orderBy: { id: "asc" } });
    expect(await lerLegados()).toEqual(contasLegadas);
    await prisma.usuario.update({ where: { id: "legado-b" }, data: { email: "resolvido@example.invalid" } });
    const aplicada = migrar();
    expect(aplicada.status, aplicada.stderr).toBe(0);
    expect((await lerLegados()).map(usuario => usuario.email)).toEqual([
      "legado@example.invalid", "resolvido@example.invalid", "outra@example.invalid",
    ]);
  }, 75_000);

  it("RF05 — vincula vários tipos, persiste comunicação simulada e respeita desativação", async () => {
    const pontoId = await criarPonto();
    const ids: string[] = [];
    for (const tipo of ["IDFACE_MAX", "SECBOX"]) {
      const criada = await criarEquipamento(pontoId, tipo);
      expect(criada.status).toBe(201);
      ids.push((await criada.json()).dispositivo.id);
    }
    const id = ids[0]!;
    const lista = await (await pontos.GET(request("access-points"))).json();
    expect(lista.pontos.find((p: { id: string }) => p.id === pontoId).dispositivos)
      .toEqual(expect.arrayContaining(ids.map(id => expect.objectContaining({ id }))));
    for (const cenario of ["TIMEOUT", "ONLINE"]) {
      const res = await testeConexao.POST(request("devices/" + id + "/connection-test", "POST", { cenario }), params(id));
      expect(res.status).toBe(200);
      expect((await res.json()).teste).toMatchObject({ estado: cenario, acessivel: cenario === "ONLINE", simulado: true });
      const dispositivos = (await (await equipamentos.GET(request("devices"))).json()).dispositivos;
      expect(dispositivos.find((d: { id: string }) => d.id === id))
        .toMatchObject({ estadoComunicacaoSimulada: cenario, ultimaComunicacao: null });
    }
    expect((await equipamento.PATCH(request("devices/" + id, "PATCH", { ativo: false }), params(id))).status).toBe(200);
    expect((await testeConexao.POST(request("devices/" + id + "/connection-test", "POST"), params(id))).status).toBe(409);
    expect(await prisma.auditoria.count({ where: { entidadeId: id, usuarioId: "admin_inicial" } })).toBeGreaterThan(0);
  });

  it("ADR 004 — preserva um responsável ativo quando dois são cadastrados simultaneamente", async () => {
    const pontoId = await criarPonto();
    const respostas = await Promise.all([criarEquipamento(pontoId, "IDFACE_MAX", true), criarEquipamento(pontoId, "IDFACE", true)]);
    expect(respostas.map(r => r.status).sort()).toEqual([201, 409]);
    const dados = await (await equipamentos.GET(request("devices"))).json();
    expect(dados.dispositivos.filter((d: { pontoId: string; responsavelAcionamento: boolean }) =>
      d.pontoId === pontoId && d.responsavelAcionamento)).toHaveLength(1);
    expect((await criarEquipamento(pontoId, "HIKVISION_LPR", true)).status).toBe(422);
  });

  it("RF05 — ponto misto preserva sentido desconhecido e desativação bloqueia eventos novos", async () => {
    const pontoId = await criarPonto("MISTO");
    const res = await criarEquipamento(pontoId, "IDFACE");
    expect(res.status).toBe(201);
    const id = (await res.json()).dispositivo.id;
    const emitir = (eventoExterno: string) => eventos.POST(request("devices/" + id + "/eventos-simulados", "POST",
      { eventoExterno, horarioOrigem: "2026-01-01T13:20:30Z" }), params(id));
    const original = await emitir("anterior");
    expect((await original.json()).evento).toMatchObject({ tipo: "FACIAL", sentido: "DESCONHECIDO" });
    expect((await ponto.PATCH(request("access-points/" + pontoId, "PATCH", { ativo: false }), params(pontoId))).status).toBe(200);
    expect((await emitir("novo")).status).toBe(409);
    expect((await emitir("anterior")).status).toBe(200);
    expect((await criarEquipamento(pontoId, "SECBOX")).status).toBe(409);
    expect((await criarEquipamento("inexistente", "SECBOX")).status).toBe(404);
    expect(await prisma.eventoSimulado.count({ where: { pontoId } })).toBe(1);
  });

  it("T09 — repetição concorrente mantém um evento por origem e equipamento, com horários e sentido", async () => {
    const pontoId = await criarPonto("SAIDA_VEICULAR");
    const dados = { eventoExterno: "mesmo-id-no-firmware", horarioOrigem: "2026-01-01T10:20:30-03:00" };
    for (const [modelo, tipo] of [["IDUHF_LITE", "TAG"], ["HIKVISION_LPR", "PLACA"]] as const) {
      const dispositivo = (await (await criarEquipamento(pontoId, modelo)).json()).dispositivo;
      const emitir = () => eventos.POST(request("devices/" + dispositivo.id + "/eventos-simulados", "POST", dados), params(dispositivo.id));
      const respostas = await Promise.all([emitir(), emitir()]);
      expect(respostas.map(r => r.status).sort()).toEqual([200, 201]);
      const corpos = await Promise.all(respostas.map(r => r.json()));
      expect(corpos[0].evento.id).toBe(corpos[1].evento.id);
      expect(corpos.map(c => c.repetido).sort()).toEqual([false, true]);
      expect(corpos[0]).toMatchObject({ simulado: true, evento: {
        pontoId, dispositivoId: dispositivo.id, eventoExterno: dados.eventoExterno, tipo, sentido: "SAIDA",
        horarioOrigem: "2026-01-01T13:20:30.000Z", horarioRecebimento: expect.any(String),
      } });
    }
    expect(await prisma.acesso.count({ where: { pontoId } })).toBe(0);
  });

  it("RF05 — impede autoconcessão, preserva o último administrador e revoga a sessão na desativação", async () => {
    const dados = { nome: "Gestora fictícia", email: "gestora@example.invalid", senha: "senha-ficticia-de-teste",
      papel: "porteiro", permissoes: [gerir] };
    const criada = await contas.POST(request("users", "POST", dados));
    expect(criada.status).toBe(201);
    const { usuario } = await criada.json();
    expect(usuario).not.toHaveProperty("senhaHash");
    expect((await contas.POST(request("users", "POST", dados))).status).toBe(409);
    const sessao = await tokenPara(usuario.id);
    const editar = (id: string, campos: object, autor = admin) =>
      conta.PATCH(request("users/" + id, "PATCH", campos, autor), params(id));
    expect((await editar(usuario.id, { permissoes: [gerir, "visualizar_cpf_completo"] }, sessao)).status).toBe(403);
    expect((await editar("admin_inicial", { ativo: false })).status).toBe(409);
    expect((await editar(usuario.id, { ativo: false })).status).toBe(200);
    expect((await minhaSessao(request("auth/me", "GET", undefined, sessao))).status).toBe(401);
    expect(await prisma.auditoria.count({ where: { usuarioId: "admin_inicial", entidadeId: usuario.id } })).toBeGreaterThan(0);
  });
});
