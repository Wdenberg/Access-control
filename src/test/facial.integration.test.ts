// @vitest-environment node
import { execFileSync } from "node:child_process";
import { createServer } from "node:http";
import sharp from "sharp";
import { POST as criarMorador } from "@/app/api/v1/pessoas/route";
import { PATCH as editarMorador } from "@/app/api/v1/pessoas/[id]/route";
import { GET as obterFoto } from "@/app/api/v1/pessoas/[id]/foto/route";
import { GET as destinos, POST as enviarFoto } from "@/app/api/v1/faciais/fotos/route";
import { mkdirSync, rmdirSync, unlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { prisma } from "@/lib/prisma";
import { redis } from "@/lib/redis";
import { logger } from "@/lib/logger";
import { signAccessToken } from "@/lib/auth/jwt";
import { GET as emitirCsrf } from "@/app/api/v1/auth/csrf/route";
import { POST as cadastrar } from "@/app/api/v1/faciais/route";
import { PATCH as revogar } from "@/app/api/v1/faciais/[id]/route";
import { POST as simular } from "@/app/api/v1/devices/[id]/facial-simulado/route";
import { GET as historico } from "@/app/api/v1/access-events/route";
import { GET as stream } from "@/app/api/v1/access-events/stream/route";
import { GET as foto } from "@/app/api/v1/access-events/[id]/foto/route";
import { POST as reconciliar } from "@/app/api/v1/access-events/[id]/evidencia-simulada/route";
import { POST as chegada } from "@/app/api/v1/atendimentos/route";
import { POST as confirmar } from "@/app/api/v1/atendimentos/[id]/confirmacao/route";
import { POST as liberar } from "@/app/api/v1/access-points/[id]/release/route";
import { POST as identificar } from "@/app/api/control-id/[id]/new_user_identified.fcgi/route";
import { POST as monitor } from "@/app/api/control-id/[id]/evidencias/route";
import { POST as bancada } from "@/app/api/control-id/[id]/bancada/route";
import { POST as conexao } from "@/app/api/control-id/[id]/device_is_alive.fcgi/route";
import { POST as sessao } from "@/app/api/control-id/[id]/session_is_valid.fcgi/route";
import { registrarEvidencia } from "@/modules/facial/facial.service";

const { schema, executar, media } = await vi.hoisted(async () => {
  const base = process.env["TEST_DATABASE_URL"];
  const schema = "z05_" + crypto.randomUUID().replaceAll("-", "");
  const media = (await import("node:path")).join((await import("node:os")).tmpdir(), schema);
  process.env["MEDIA_DIR"] = media;
  const db = new URL(base || "postgresql://localhost/zartdomus_test");
  db.searchParams.set("schema", schema);
  process.env["DATABASE_URL"] = db.toString();
  process.env["REDIS_URL"] = process.env["TEST_REDIS_URL"] || "redis://localhost:6379/15";
  process.env["APP_URL"] = "http://localhost:3000";
  process.env["JWT_SECRET"] = "segredo-ficticio-para-o-piloto-facial";
  process.env["ENCRYPTION_KEY"] = "chave-ficticia-para-o-piloto-facial";
  delete process.env["CONTROL_ID_DEVICES"];
  return { schema, executar: Boolean(base), media };
});

const origem = "http://localhost:3000";
const params = (id: string) => ({ params: Promise.resolve({ id }) });
let csrf: string;
let admin: string;
let porteiro: string;

async function criarSessao(papel: string, codigos: string[]) {
  const usuario = await prisma.usuario.create({ data: {
    nome: papel, email: papel + "@example.invalid", senhaHash: "teste", papel,
    permissoes: { create: codigos.map(codigo => ({ permissao: { connect: { codigo } } })) },
  } });
  const sessao = await prisma.sessao.create({
    data: { usuarioId: usuario.id, tokenHash: crypto.randomUUID(), expiraEm: new Date(Date.now() + 600_000) },
  });
  return signAccessToken({ usuarioId: usuario.id, email: usuario.email, papel, sessionId: sessao.id });
}

function req(path: string, body?: unknown, token = admin, method = body ? "POST" : "GET") {
  return new Request(origem + "/api/v1/" + path, {
    method, headers: { Origin: origem, Cookie: "csrf_token=" + csrf + "; access_token=" + token,
      "X-CSRF-Token": csrf, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

async function vincular(pessoaId: string, userId: string, dispositivoId = "max") {
  const resposta = await cadastrar(req("faciais", { dispositivoId, pessoaId, userId }));
  expect(resposta.status).toBe(201);
  const { id } = await resposta.json();
  expect(id).toEqual(expect.any(String));
  return String(id);
}

async function leitura(userId: string, dispositivo = "max", cenario = "ACIONADO", eventoExterno: string = crypto.randomUUID()) {
  const resposta = await simular(req("devices/" + dispositivo + "/facial-simulado", {
    userId, eventoExterno, horarioOrigem: new Date().toISOString(), cenario,
  }), params(dispositivo));
  const dados = await resposta.json();
  expect(resposta.status).toBe(dados.repetido ? 200 : 201);
  return dados as { acessoId: string; resultado: string; repetido: boolean };
}

async function consultar(acessoId: string) {
  const resposta = await historico(req("access-events", undefined, porteiro));
  expect(resposta.status).toBe(200);
  const { items } = await resposta.json();
  expect(JSON.stringify(items)).not.toContain("12345678900");
  return items.find((item: { id: string }) => item.id === acessoId);
}

async function abrir(pessoaId: string) {
  const resposta = await chegada(req("atendimentos", {
    pessoaId, unidadeResponsavelId: "apto", pontoId: "entrada", destinoServico: "Jardim",
  }));
  expect(resposta.status).toBe(201);
  return String((await resposta.json()).atendimento.id);
}

async function decidir(id: string, decisao = "AUTORIZADO") {
  const resposta = await confirmar(req("atendimentos/" + id + "/confirmacao", {
    unidadeResponsavelId: "apto", moradorId: "morador", pontosElegiveis: ["entrada"],
    canalConfirmacao: "interfone", decisao, validadeFim: new Date(Date.now() + 60_000).toISOString(),
  }), params(id));
  expect(resposta.status).toBe(200);
}

const manual = (atendimentoId: string) => liberar(req("access-points/entrada/release", {
  atendimentoId, motivo: "Entrada na portaria",
}), params("entrada"));

describe.skipIf(!executar)("Z05 — iDFace Max e SecBox simulados, PostgreSQL e Redis", () => {
  beforeAll(async () => {
    execFileSync(process.execPath, [
      "node_modules/prisma/build/index.js", "migrate", "deploy", "--schema", "src/prisma/schema.prisma",
    ], { stdio: "pipe", timeout: 60_000 });
    await redis.ping();
    csrf = (await (await emitirCsrf(new Request(origem + "/api/v1/auth/csrf"))).json()).csrfToken;
    admin = await criarSessao("administrador", ["acessar_painel_e_historico", "gerenciar_contas_permissoes_pontos_dispositivos",
      "cadastrar_moradores_visitantes_prestadores", "registrar_confirmacao_morador", "liberar_manualmente_em_ponto"]);
    porteiro = await criarSessao("porteiro", ["acessar_painel_e_historico"]);
    await prisma.unidade.create({ data: { id: "apto", bloco: "A", apartamento: "101" } });
    await prisma.pessoa.createMany({ data: [
      { id: "morador", nome: "Morador fictício", tipo: "MORADOR", unidadeId: "apto", fotoUrl: "ficticia.jpg" },
      { id: "visitante", nome: "Visita", tipo: "VISITANTE", cpf: "12345678900", cpfMascarado: "***.456.789-**" },
      { id: "prestador", nome: "Jardineiro", tipo: "PRESTADOR", cpf: "98765432100", cpfMascarado: "***.654.321-**" },
      { id: "corrida", nome: "Visita concorrente", tipo: "VISITANTE" },
    ] });
    await prisma.ponto.createMany({ data: [
      { id: "entrada", codigo: "e", tipo: "ENTRADA_PEDESTRE", nome: "Recepção" },
      { id: "saida", codigo: "s", tipo: "SAIDA_PEDESTRE", nome: "Saída" },
      { id: "outra", codigo: "o", tipo: "ENTRADA_PEDESTRE", nome: "Outra entrada" },
    ] });
    for (const [id, pontoId] of [["max", "entrada"], ["max-s", "saida"], ["max-o", "outra"]] as const) {
      await prisma.dispositivo.create({ data: { id, pontoId, modelo: "Max", tipo: "IDFACE_MAX", responsavelAcionamento: true } });
    }
  }, 90_000);

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  afterAll(async () => {
    try {
      await prisma.$executeRawUnsafe('DROP SCHEMA IF EXISTS "' + schema + '" CASCADE');
    } finally {
      redis.disconnect();
      await prisma.$disconnect();
    }
  });

  it("salva foto privada, recusa destino divergente e permite repetir o envio sem duplicar usuários", async () => {
    const caminho = "faciais/fotos";
    let registration = "";
    let criados = 0;
    let fotos = 0;
    const server = createServer(async (request, response) => {
      const url = new URL(request.url!, origem);
      const partes = [];
      for await (const parte of request) partes.push(parte);
      const body = Buffer.concat(partes);
      const enviar = (valor: object) => response.end(JSON.stringify(valor));
      switch (url.pathname) {
        case "/login.fcgi": return enviar({ session: "teste" });
        case "/system_information.fcgi": return enviar({ device_id: "42", serial: "ABC" });
        case "/load_objects.fcgi": return enviar({ users: registration ? [{ id: 30, registration }] : [] });
        case "/create_objects.fcgi":
          criados++;
          registration = JSON.parse(body.toString()).values[0].registration;
          return enviar({ ids: [30] });
        case "/user_set_image.fcgi":
          fotos++;
          return enviar({ user_id: 30, success: fotos > 1 && body[0] === 255 && body[1] === 216 &&
            request.headers["content-type"] === "application/octet-stream" && url.searchParams.get("match") === "1" });
        default: return enviar({});
      }
    });
    await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
    const porta = (server.address() as {port: number}).port;
    const alvo = { deviceId: "42", serial: "ABC", url: "http://127.0.0.1:" + porta };
    const dispositivoId = "max-foto";
    const definir = (serial: string) => vi.stubEnv("CONTROL_ID_PHOTO_TARGETS", JSON.stringify({ [dispositivoId]: { ...alvo, serial } }));
    let versao = "";
    try {
      await prisma.ponto.create({ data: { codigo: "foto", nome: "Foto", tipo: "ENTRADA_PEDESTRE", porta,
        enderecoIp: "127.0.0.1", dispositivos: { create: { id: dispositivoId, tipo: "IDFACE_MAX", modelo: "Max", numeroSerie: "ABC" } } } });
      definir("XYZ");
      expect((await (await destinos(req(caminho))).json()).terminais).toHaveLength(0);
      definir("ABC");
      const imagem = await sharp({ create: { width: 500, height: 600, channels: 3, background: "blue" } }).jpeg().toBuffer();
      const dados = { nome: "Foto teste", tipo: "MORADOR", unidadeId: "apto" };
      expect((await criarMorador(req("pessoas", { ...dados, foto: "invalida" }))).status).toBe(422);
      const foto = "data:image/jpeg;base64," + imagem.toString("base64");
      const { pessoa } = await (await criarMorador(req("pessoas", { ...dados, foto }))).json();
      versao = pessoa.fotoVersao;
      const pessoaId = pessoa.id;
      const path = "pessoas/" + pessoaId;
      expect((await obterFoto(req(path, undefined, porteiro), params(pessoaId))).status).toBe(403);
      expect((await obterFoto(req(path), params(pessoaId))).headers.get("Content-Type")).toBe("image/jpeg");
      const dadosEnvio = () => ({ pessoaId, dispositivoId, versao, login: "teste", password: "teste" });
      expect((await enviarFoto(req(caminho, dadosEnvio(), porteiro))).status).toBe(403);
      expect((await enviarFoto(req(caminho, dadosEnvio()))).status).toBe(502);
      expect((await enviarFoto(req(caminho, dadosEnvio()))).status).toBe(200);
      expect(criados).toBe(1);
      expect((await (await destinos(req(caminho + "?pessoaId=" + pessoaId))).json()).terminais[0].userId).toBe("30");
      const antigo = dadosEnvio();
      const editada = await editarMorador(req(path, { foto, nome: dados.nome }, admin, "PATCH"), params(pessoaId));
      versao = (await editada.json()).pessoa.fotoVersao;
      expect((await enviarFoto(req(caminho, antigo))).status).toBe(409);
      expect(await prisma.credencial.count({ where: { pessoaId } })).toBe(0);
    } finally {
      server.close();
      if (versao) { unlinkSync(join(media, versao + ".jpg")); rmdirSync(media); }
    }
  });

  it("T06 — exige sessão, permissão, CSRF e identificador decimal sem perda de precisão", async () => {
    const dados = { dispositivoId: "max", pessoaId: "morador", userId: "101" };
    expect((await historico(new Request(origem + "/api/v1/access-events"))).status).toBe(401);
    expect((await cadastrar(req("faciais", dados, porteiro))).status).toBe(403);
    expect((await revogar(req("faciais/id", { ativa: false }, porteiro, "PATCH"), params("id"))).status).toBe(403);
    expect((await simular(req("devices/max/facial-simulado", {}, porteiro), params("max"))).status).toBe(403);
    const semCsrf = req("faciais", dados);
    semCsrf.headers.delete("X-CSRF-Token");
    expect((await cadastrar(semCsrf)).status).toBe(403);
    for (const userId of [123, "1.5", "0", "18446744073709551616"]) {
      expect((await cadastrar(req("faciais", { ...dados, userId }))).status).toBe(422);
    }
  });

  it("T01/T08/T09/T11 — deduplica por Max, preserva incerteza, reconcilia evidência e recusa após revogação", async () => {
    const userId = "9007199254740993";
    const id = await vincular("morador", userId);
    const uuid = crypto.randomUUID();
    const tentativa = () => leitura(userId, "max", "TIMEOUT", uuid);
    const [a, b] = await Promise.all([tentativa(), tentativa()]);
    expect(a.resultado).toBe("AUTORIZADO");
    expect(a.acessoId).toBe(b.acessoId);
    expect(a.repetido).not.toBe(b.repetido);
    expect(await consultar(a.acessoId)).toMatchObject({ nome: "Morador fictício", tipo: "MORADOR", sentido: "ENTRADA",
      bloco: "A", apartamento: "101", comando: "INCERTO", passagemEm: null, foto: false,
      horarioOrigem: expect.any(String), horarioRecebimento: expect.any(String), ponto: "Recepção" });
    const fotoDoEvento = (token: string) => foto(req("access-events/" + a.acessoId + "/foto", undefined, token), params(a.acessoId));
    expect((await fotoDoEvento(porteiro)).status).toBe(403);
    expect((await fotoDoEvento(admin)).status).toBe(404);
    const arquivo = join(media, "ficticia.jpg");
    mkdirSync(media);
    writeFileSync(arquivo, new Uint8Array([255, 216, 255, 217]));
    try {
      const imagem = await fotoDoEvento(admin);
      expect(imagem.status).toBe(200);
      expect(imagem.headers.get("Content-Type")).toBe("image/jpeg");
      expect(imagem.headers.get("Cache-Control")).toContain("no-store");
    } finally {
      unlinkSync(arquivo);
      rmdirSync(media);
    }
    expect(await prisma.comandoAcesso.count({ where: { acessoId: a.acessoId } })).toBe(1);
    const outra = await leitura(userId, "max-o", "ACIONADO", uuid);
    expect(outra).toMatchObject({ resultado: "NAO_CADASTRADO", repetido: false });
    expect(await registrarEvidencia("max-o", a.acessoId, "ACIONADO", true)).toHaveProperty("error");
    expect(await registrarEvidencia("max", a.acessoId, "ACIONADO", false)).toHaveProperty("error");
    expect(await consultar(a.acessoId)).toMatchObject({ comando: "INCERTO", passagemEm: null });
    const evidencia = (estado: string, token = admin) => reconciliar(
      req("access-events/" + a.acessoId + "/evidencia-simulada", { estado }, token), params(a.acessoId));
    expect((await evidencia("ACIONADO", porteiro)).status).toBe(403);
    expect((await evidencia("ACIONADO")).status).toBe(200);
    expect(await consultar(a.acessoId)).toMatchObject({ comando: "ACIONADO", passagemEm: null });
    expect((await evidencia("PASSAGEM")).status).toBe(200);
    await tentativa();
    expect(await consultar(a.acessoId)).toMatchObject({ comando: "ACIONADO", passagemEm: expect.any(String) });
    expect((await revogar(req("faciais/" + id, { ativa: false }, admin, "PATCH"), params(id))).status).toBe(200);
    const negada = await leitura(userId);
    expect(negada.resultado).toBe("NEGADO");
    expect(await prisma.comandoAcesso.count({ where: { acessoId: negada.acessoId } })).toBe(0);
    expect(await prisma.auditoria.count({ where: { entidadeId: id, usuarioId: { not: null } } })).toBeGreaterThanOrEqual(2);
  }, 20_000);

  it.each([["visitante", "501"], ["prestador", "502"]] as const)(
    "T02/T03/T08 — %s pendente, negado e vencido, entrada única, saída e nova chegada", async (pessoaId, userId) => {
      await vincular(pessoaId, userId);
      await vincular(pessoaId, userId, "max-s");
      await vincular(pessoaId, userId, "max-o");
      const recusada = async (id: string) => {
        expect((await leitura(userId)).resultado).toBe("NEGADO");
        expect((await manual(id)).status).toBe(409);
      };
      const primeira = await abrir(pessoaId);
      await recusada(primeira);
      await decidir(primeira, "NEGADO");
      await recusada(primeira);
      const vencida = await abrir(pessoaId);
      await decidir(vencida);
      await prisma.atendimento.update({ where: { id: vencida }, data: {
        validadeInicio: new Date(Date.now() - 60_000), validadeFim: new Date(Date.now() - 1),
      } });
      await recusada(vencida);
      const atual = await abrir(pessoaId);
      await decidir(atual);
      expect((await leitura(userId, "max-o")).resultado).toBe("NEGADO");
      expect((await leitura(userId, "max-s")).resultado).toBe("NEGADO");
      const entrada = await leitura(userId);
      expect(entrada.resultado).toBe("AUTORIZADO");
      expect(await consultar(entrada.acessoId)).toMatchObject(pessoaId === "prestador"
        ? { tipo: "PRESTADOR", cpfMascarado: "***.654.321-**", destinoServico: "Jardim" }
        : { tipo: "VISITANTE", cpfMascarado: "***.456.789-**", bloco: "A", apartamento: "101" });
      await recusada(atual);
      const saida = await leitura(userId, "max-s");
      expect(saida.resultado).toBe("AUTORIZADO");
      expect(await consultar(saida.acessoId)).toMatchObject({ sentido: "SAIDA" });
      expect((await leitura(userId, "max-s")).resultado).toBe("NEGADO");
      await recusada(await abrir(pessoaId));
    }, 30_000);

  it("T08 — SSE exige sessão, filtra e retoma a página ao mudar uma evidência", async () => {
    const path = "access-events/stream?take=1&pontoId=entrada&sentido=ENTRADA";
    expect((await stream(new Request(origem + "/api/v1/" + path))).status).toBe(401);
    async function mensagem(cursor?: string) {
      const consulta = req(path, undefined, porteiro);
      if (cursor) consulta.headers.set("Last-Event-ID", cursor);
      const resposta = await stream(consulta);
      expect(resposta.headers.get("Content-Type")).toContain("text/event-stream");
      const reader = resposta.body!.getReader();
      try { return new TextDecoder().decode((await reader.read()).value); }
      finally { await reader.cancel(); }
    }
    await vincular("morador", "710");
    const acesso = await leitura("710", "max", "TIMEOUT");
    const primeira = await mensagem();
    expect(primeira).toContain(acesso.acessoId);
    expect(primeira).toContain("INCERTO");
    const cursor = primeira.split("\n")[0]!.slice(4);
    expect(await mensagem(cursor)).toBe(": ativo\n\n");
    await registrarEvidencia("max", acesso.acessoId, "ACIONADO", true);
    expect(await mensagem(cursor)).toContain("ACIONADO");
  }, 15_000);

  it("T04 — manual e facial disputam a mesma confirmação e produzem só uma intenção", async () => {
    await vincular("corrida", "601");
    const atendimentoId = await abrir("corrida");
    await decidir(atendimentoId);
    const [facial, abertura] = await Promise.all([leitura("601"), manual(atendimentoId)]);
    expect([facial.resultado, abertura.status]).toEqual(facial.resultado === "AUTORIZADO"
      ? ["AUTORIZADO", 409] : ["NEGADO", 200]);
    expect(await prisma.comandoAcesso.count({ where: { acesso: { atendimentoId } } })).toBe(1);
    expect((await prisma.atendimento.findUniqueOrThrow({ where: { id: atendimentoId } })).entradaEm).toBeInstanceOf(Date);
  }, 15_000);

  it("T07/T09/T11 — isola a identidade do Max e só devolve uma ação SecBox após recuperação", async () => {
    const token = "x".repeat(32);
    const userId = "711";
    const id = "max-o";
    const url = origem + "/api/control-id/" + id + "/new_user_identified.fcgi";
    const evento = { device_id: "11", portal_id: "1", user_id: userId, identifier_id: "123",
      uuid: crypto.randomUUID(), time: Math.floor(Date.now() / 1000).toString(), event: "7" };
    const callback = (campos: Partial<typeof evento> = {}, chave = token) => identificar(new Request(url, {
      method: "POST", headers: { Authorization: "Bearer " + chave },
      body: new URLSearchParams({ ...evento, ...campos }),
    }), params(id));
    vi.stubEnv("CONTROL_ID_DEVICES", JSON.stringify({
      [id]: { token, deviceId: "11", portalId: "1", identifierId: "123", secBoxId: "65793", secBoxFisicaId: "122641794705372814" },
    }));
    const credencial = await vincular("morador", userId, id);
    expect((await callback({}, admin)).status).toBe(401);
    for (const campos of [{ device_id: "12" }, { portal_id: "2" }, { identifier_id: "124" }]) {
      expect((await callback(campos)).status).toBeGreaterThanOrEqual(400);
    }
    vi.spyOn(logger, "error").mockImplementation(() => {});
    vi.spyOn(redis, "eval").mockRejectedValueOnce(new Error("Redis indisponível"));
    expect((await callback()).status).toBe(503);
    const where = { dispositivoId: id, eventoExterno: evento.uuid, simulado: false };
    expect(await prisma.acesso.count({ where })).toBe(0);
    const ping = (chave: string, logs = 0) => new Request(origem + "/api/control-id/" + id + "/device_is_alive.fcgi", {
      method: "POST", headers: { Authorization: "Bearer " + chave, "Content-Type": "application/json" },
      body: JSON.stringify({ access_logs: logs }),
    });
    expect((await conexao(ping(admin), params(id))).status).toBe(401);
    expect((await conexao(ping(token, -1), params(id))).status).toBe(422);
    const online = await conexao(ping(token), params(id));
    expect(online.status).toBe(200);
    expect(await online.text()).toBe("");
    expect((await prisma.dispositivo.findUniqueOrThrow({ where: { id } })).ultimaComunicacao).toBeInstanceOf(Date);
    expect(await (await sessao(ping(token), params(id))).json()).toEqual({ session_is_valid: true });
    expect(await prisma.acesso.count({ where })).toBe(0);
    const primeira = await callback();
    expect(primeira.status).toBe(200);
    expect((await primeira.json()).result).toMatchObject({ event: 7, user_image: false, user_name: "Morador",
      message: "Acesso autorizado", actions: [{ action: "sec_box" }] });
    const repetida = await callback();
    expect(repetida.status).toBe(200);
    expect((await repetida.json()).result.actions ?? []).toHaveLength(0);
    expect(await prisma.comandoAcesso.count({ where: { acesso: where } })).toBe(1);
    const acesso = await prisma.acesso.findFirstOrThrow({ where });
    expect((await simular(req("devices/" + id + "/facial-simulado", {}), params(id))).status).toBe(409);
    const evidencia = (estado: string, uuid = evento.uuid) => monitor(new Request(origem + "/api/control-id/" + id + "/evidencias", {
      method: "POST", headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
      body: JSON.stringify({ estado, uuid }),
    }), params(id));
    expect((await evidencia("PASSAGEM", crypto.randomUUID())).status).toBe(404);
    expect((await evidencia("TIMEOUT")).status).toBe(200);
    expect(await consultar(acesso.id)).toMatchObject({ simulado: false, comando: "INCERTO", passagemEm: null });
    const aviso = (uuid: string, caixa = "122641794705372814", open = true) =>
      bancada(new Request(origem + "/api/control-id/" + id + "/bancada", {
        method: "POST", headers: { Authorization: "Bearer " + token, "Content-Type": "application/json", "X-Control-ID-Event": "secbox" },
        body: JSON.stringify({ device_id: 11, secbox: { id: "CAIXA", open },
          event: { uuid, type: 1, name: "OPEN", time: Number(evento.time) } }).replace('"CAIXA"', caixa),
      }), params(id));
    expect((await aviso(crypto.randomUUID())).status).toBe(404);
    expect((await aviso(evento.uuid, "122641794705372815")).status).toBe(403);
    expect((await aviso(evento.uuid, "65793", false)).status).toBe(200);
    expect(await consultar(acesso.id)).toMatchObject({ comando: "INCERTO", passagemEm: null });
    const semUuid = (time: number, open = true) => bancada(new Request(origem + "/api/control-id/" + id + "/bancada", {
      method: "POST", headers: { Authorization: "Bearer " + token, "Content-Type": "application/json", "X-Control-ID-Event": "secbox" },
      body: JSON.stringify({ device_id: 11, secbox: { id: 65793, open }, time }),
    }), params(id));
    const segundo = Math.floor(acesso.processadoEm!.getTime() / 1000);
    expect((await semUuid(segundo - 60)).status).toBe(422);
    expect((await semUuid(segundo, false)).status).toBe(200);
    expect((await consultar(acesso.id)).releObservadoEm).toBeUndefined();
    for (let i = 0; i < 2; i++) expect((await semUuid(segundo)).status).toBe(200);
    expect(await prisma.auditoria.count({ where: { acao: "RELE_OBSERVADO", entidadeId: acesso.id } })).toBe(1);
    expect(await consultar(acesso.id)).toMatchObject({ comando: "INCERTO", releObservadoEm: expect.any(String),
      acionadoEm: null, passagemEm: null });
    expect((await aviso(evento.uuid)).status).toBe(200);
    expect((await consultar(acesso.id)).releObservadoEm).toBeUndefined();
    expect(await consultar(acesso.id)).toMatchObject({ comando: "ACIONADO", passagemEm: null });
    expect((await evidencia("ACIONADO")).status).toBe(200);
    expect(await consultar(acesso.id)).toMatchObject({ comando: "ACIONADO", acionadoEm: expect.any(String), passagemEm: null });
    expect((await evidencia("PASSAGEM")).status).toBe(200);
    expect(await consultar(acesso.id)).toMatchObject({ comando: "ACIONADO", passagemEm: expect.any(String) });
    expect((await revogar(req("faciais/" + credencial, { ativa: false }, admin, "PATCH"), params(credencial))).status).toBe(200);
    const negada = await callback({ uuid: crypto.randomUUID() });
    expect(negada.status).toBe(200);
    const { result } = await negada.json();
    expect(result.event).not.toBe(7);
    expect(result.actions ?? []).toHaveLength(0);
  }, 20_000);
});
