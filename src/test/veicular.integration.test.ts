// @vitest-environment node
import { execFileSync } from "node:child_process";
import sharp from "sharp";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { GET as csrfToken } from "@/app/api/v1/auth/csrf/route";
import { POST as simular } from "@/app/api/v1/devices/[id]/veicular-simulado/route";
import { GET as historico } from "@/app/api/v1/vehicle-events/route";
import { GET as foto } from "@/app/api/v1/vehicle-events/[id]/foto/route";
import { GET as stream } from "@/app/api/v1/vehicle-events/stream/route";
import { POST as receber } from "@/app/api/integracoes/veicular/[id]/route";
import { POST as cadastrarVeiculo } from "@/app/api/v1/veiculos/route";
import { POST as revogarTag } from "@/app/api/v1/veiculos/[id]/tags/[tagId]/revogar/route";
import { POST as vincularTag } from "@/app/api/v1/veiculos/[id]/tags/route";
import { signAccessToken } from "@/lib/auth/jwt";
import { logger } from "@/lib/logger";
import { prisma } from "@/lib/prisma";
import { redis } from "@/lib/redis";

const { schema, executar } = vi.hoisted(() => {
  const base = process.env["TEST_DATABASE_URL"];
  const schema = "z06_" + crypto.randomUUID().replaceAll("-", "");
  const banco = new URL(base || "postgresql://localhost/zartdomus_test");
  banco.searchParams.set("schema", schema);
  process.env["DATABASE_URL"] = banco.toString();
  process.env["REDIS_URL"] = process.env["TEST_REDIS_URL"] || "redis://localhost:6379/15";
  process.env["APP_URL"] = "http://localhost:3000";
  process.env["JWT_SECRET"] = "segredo-ficticio-para-teste-veicular";
  process.env["ENCRYPTION_KEY"] = "chave-ficticia-para-teste-veicular";
  process.env["VEHICLE_SIMULATION"] = "true";
  delete process.env["VEHICLE_DEVICES"];
  return { schema, executar: Boolean(base) };
});

const origem = "http://localhost:3000";
const tag = "00018446744073709551616";
const params = (id: string) => ({ params: Promise.resolve({ id }) });
const instante = (ms: number) => new Date(Date.UTC(2026, 11, 14, 12) + ms).toISOString();
const evento = (ms: number, dados: object) => ({ eventoId: crypto.randomUUID(), origemEm: instante(ms), ...dados });
let csrf: string;
let admin: string;
let porteiro: string;

async function sessao(papel: string, permissoes: string[]) {
  const usuario = await prisma.usuario.create({ data: {
    nome: papel, email: papel + "@example.invalid", senhaHash: "teste", papel,
    permissoes: { create: permissoes.map(codigo => ({ permissao: { connect: { codigo } } })) },
  } });
  const registro = await prisma.sessao.create({ data: {
    usuarioId: usuario.id, tokenHash: crypto.randomUUID(), expiraEm: new Date(Date.now() + 600_000),
  } });
  return signAccessToken({ usuarioId: usuario.id, email: usuario.email, papel, sessionId: registro.id });
}

function req(path: string, dados?: object, token = admin) {
  return new Request(origem + "/api/v1/" + path, {
    method: dados ? "POST" : "GET", body: JSON.stringify(dados),
    headers: { Origin: origem, Cookie: "csrf_token=" + csrf + "; access_token=" + token,
      "X-CSRF-Token": csrf, "Content-Type": "application/json" },
  });
}

const enviar = (id: string, dados: object, token = admin) =>
  simular(req("devices/" + id + "/veicular-simulado", dados, token), params(id));

async function leitura(id: string, ms: number, dados: object) {
  const resposta = await enviar(id, evento(ms, dados));
  expect(resposta.status).toBe(201);
  return (await resposta.json()).evento;
}

async function listar(filtro = "") {
  const resposta = await historico(req("vehicle-events?" + filtro, undefined, porteiro));
  expect(resposta.status).toBe(200);
  const dados = await resposta.json();
  expect(JSON.stringify(dados)).not.toMatch(/12345678900|00018446744073709551616|fotoBase64/);
  return dados;
}

describe.skipIf(!executar)("Z06 — rotas veiculares com PostgreSQL e Redis", () => {
  beforeAll(async () => {
    execFileSync(process.execPath, [
      "node_modules/prisma/build/index.js", "migrate", "deploy", "--schema", "src/prisma/schema.prisma",
    ], { timeout: 60_000, stdio: "pipe" });
    await redis.ping();
    csrf = (await (await csrfToken(new Request(origem + "/api/v1/auth/csrf"))).json()).csrfToken;
    admin = await sessao("administrador", ["acessar_painel_e_historico", "gerenciar_contas_permissoes_pontos_dispositivos",
      "cadastrar_moradores_visitantes_prestadores"]);
    porteiro = await sessao("porteiro", ["acessar_painel_e_historico"]);
    await prisma.unidade.create({ data: { id: "apto", bloco: "B", apartamento: "202" } });
    await prisma.pessoa.create({ data: {
      id: "moradora", nome: "Moradora fictícia", unidadeId: "apto", cpf: "12345678900",
    } });
    for (const [placa, valor] of [["tst-1a23", tag], ["tst-1234", "revogavel"]] as const) {
      const cadastro = await cadastrarVeiculo(req("veiculos", { placa, proprietarioId: "moradora" }));
      expect(cadastro.status).toBe(201);
      const { veiculo } = await cadastro.json();
      const vinculo = await vincularTag(req("veiculos/" + veiculo.id + "/tags", { tag: valor }), params(veiculo.id));
      expect(vinculo.status).toBe(201);
      expect((await vinculo.json()).tag.tag).toBe(valor);
    }
    await prisma.ponto.createMany({ data: [
      { id: "entrada", codigo: "e", nome: "Garagem", tipo: "ENTRADA_VEICULAR" },
      { id: "saida", codigo: "s", nome: "Saída", tipo: "SAIDA_VEICULAR" },
    ] });
    await prisma.dispositivo.createMany({ data: [
      { id: "uhf", modelo: "iDUHF", tipo: "IDUHF", pontoId: "entrada", faixa: "1", responsavelAcionamento: true },
      { id: "lite", modelo: "iDUHF Lite", tipo: "IDUHF_LITE", pontoId: "saida", faixa: "1", responsavelAcionamento: true },
      { id: "aux", modelo: "iDUHF Lite", tipo: "IDUHF_LITE", pontoId: "entrada", faixa: "2" },
      { id: "lpr", modelo: "Hikvision", tipo: "HIKVISION_LPR", pontoId: "entrada", faixa: "1" },
      { id: "vizinha", modelo: "Hikvision", tipo: "HIKVISION_LPR", pontoId: "entrada", faixa: "2" },
      { id: "externa", modelo: "Hikvision", tipo: "HIKVISION_LPR", pontoId: "saida", faixa: "1" },
    ] });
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

  it("T06 — protege a simulação, valida o modelo de origem e recusa alteração de faixa pelo cliente", async () => {
    const dados = evento(0, { tag });
    const semCsrf = req("devices/uhf/veicular-simulado", dados);
    semCsrf.headers.delete("X-CSRF-Token");
    expect((await simular(semCsrf, params("uhf"))).status).toBe(403);
    expect((await enviar("uhf", dados, porteiro)).status).toBe(403);
    expect((await enviar("uhf", { ...dados, faixa: "2" })).status).toBe(422);
    expect((await enviar("lpr", dados)).status).toBe(422);
    expect((await enviar("uhf", evento(0, { placa: null }))).status).toBe(422);
    expect((await historico(req("vehicle-events", undefined, ""))).status).toBe(401);
    expect((await historico(req("vehicle-events?take=101"))).status).toBe(422);
    expect(await prisma.leituraVeicular.count({ where: { eventoId: dados.eventoId } })).toBe(0);
  });

  it("T09 — retransmissões concorrentes e tardias preservam uma única intenção por decisão", async () => {
    const dados = evento(0, { tag });
    const respostas = await Promise.all([enviar("uhf", dados), enviar("uhf", dados)]);
    expect(respostas.map(r => r.status).sort()).toEqual([200, 201]);
    const corpos = await Promise.all(respostas.map(r => r.json()));
    expect(corpos.map(c => c.repetido).sort()).toEqual([false, true]);
    const { id, comandoId } = corpos[0].evento;
    for (const corpo of corpos) expect(corpo.evento).toMatchObject({
      id, tipo: "TAG", decisao: "AUTORIZADO", sentido: "ENTRADA", ponto: "Garagem", faixa: "1",
      comandoId, nome: "Moradora fictícia", bloco: "B", apartamento: "202", placa: "TST1A23",
      origemEm: instante(0), recebidoEm: expect.any(String), simulado: true,
    });
    const placa = await enviar("lpr", { eventoId: dados.eventoId, origemEm: instante(5000), placa: "tst-1a23" });
    expect(placa.status).toBe(201);
    const par = (await placa.json()).evento;
    expect(par).toMatchObject({ resultado: "CORRELACIONADO", parId: id, decisao: null, comandoId: null });
    const tardia = await enviar("uhf", dados);
    expect(tardia.status).toBe(200);
    expect((await tardia.json()).evento).toMatchObject({ id, parId: par.id, resultado: "CORRELACIONADO" });
    expect(await prisma.comandoAcesso.findMany({ where: { acessoId: id } }))
      .toMatchObject([{ id: comandoId }]);
    expect(await prisma.auditoria.findMany({ where: { entidadeId: id } })).toMatchObject([{
      usuarioId: expect.any(String), acao: "LEITURA_VEICULAR", depois: { decisao: "AUTORIZADO", comandoId },
    }]);
    expect(await prisma.dispositivo.findUniqueOrThrow({ where: { id: "uhf" } })).toMatchObject({
      ultimaAtividadeSimulada: expect.any(Date), ultimaComunicacao: null,
    });
  });

  it("T09 — LPR primeiro, divergência explícita e nenhuma intenção pela câmera", async () => {
    const placa = await leitura("externa", 20_000, { placa: "TST-1234" });
    expect(placa).toMatchObject({ resultado: "OBSERVADO", decisao: null, comandoId: null, placa: "TST1234" });
    const antena = await leitura("lite", 19_000, { tag });
    expect(antena).toMatchObject({ sentido: "SAIDA", parId: placa.id, resultado: "DIVERGENCIA",
      placa: "TST1A23", decisao: "AUTORIZADO" });
    const { eventos } = await listar("sentido=SAIDA&pontoId=saida&take=100");
    expect(eventos).toContainEqual(expect.objectContaining({
      id: placa.id, resultado: "DIVERGENCIA", parId: antena.id, decisao: null, comandoId: null,
    }));
    expect(await prisma.comandoAcesso.count({ where: { acessoId: placa.id } })).toBe(0);
  });

  it("T09/T12 — separa ponto, faixa adjacente e diferença de 5.001 ms", async () => {
    const antena = await leitura("uhf", 40_000, { tag });
    for (const [id, ms] of [["externa", 40_000], ["vizinha", 40_000], ["lpr", 45_001]] as const) {
      expect(await leitura(id, ms, { placa: "TST1A23" })).toMatchObject({ resultado: "OBSERVADO", parId: null });
    }
    expect(await leitura("lpr", 40_000, { placa: "TST1A23" })).toMatchObject({
      resultado: "CORRELACIONADO", parId: antena.id,
    });
  });

  it("T12 — IDs diferentes na mesma rajada UHF não geram duas intenções", async () => {
    const leituras = await Promise.all([leitura("uhf", 140_000, { tag }), leitura("uhf", 145_000, { tag })]);
    expect(leituras.map(l => l.decisao).sort()).toEqual(["AUTORIZADO", "NEGADO"]);
    expect(await prisma.comandoAcesso.count({ where: { acessoId: { in: leituras.map(l => l.id) } } })).toBe(1);
    const placa = await leitura("lpr", 142_000, { placa: "TST1A23" });
    expect(placa.parId).toBe(leituras.find(l => l.decisao === "AUTORIZADO").id);
    expect(await leitura("uhf", 150_001, { tag })).toMatchObject({ decisao: "AUTORIZADO" });
  });

  it("T09 — duas placas candidatas na mesma janela não produzem par arbitrário", async () => {
    await leitura("lpr", 210_000, { placa: "TST1A23" });
    await leitura("lpr", 211_000, { placa: "TST1234" });
    expect(await leitura("uhf", 212_000, { tag })).toMatchObject({ resultado: "OBSERVADO", parId: null });
  });

  it("T09 — distingue placa ausente do cadastro, OCR vazio e tag desconhecida", async () => {
    const desconhecida = await leitura("lpr", 60_000, { placa: "zzz-9999" });
    expect(desconhecida).toMatchObject({ resultado: "NAO_CADASTRADO", placa: "ZZZ9999", foto: false,
      nome: null, bloco: null, apartamento: null, decisao: null, parId: null, comandoId: null });
    expect((await foto(req("vehicle-events/" + desconhecida.id + "/foto"), params(desconhecida.id))).status).toBe(404);
    expect(await leitura("lpr", 60_000, { placa: null })).toMatchObject({
      resultado: "FALHA_OCR", placa: null, foto: false, decisao: null, parId: null, comandoId: null,
    });
    expect(await leitura("uhf", 60_000, { tag: "inexistente" })).toMatchObject({
      resultado: "NAO_CADASTRADO", decisao: "NEGADO", comandoId: null, parId: null,
    });
  });

  it("T12 — recusa antena sem responsabilidade pelo acionamento e tag revogada", async () => {
    expect(await leitura("aux", 80_000, { tag })).toMatchObject({ decisao: "NEGADO", comandoId: null });
    const dados = { tag: "revogavel" };
    expect(await leitura("uhf", 80_000, dados)).toMatchObject({ decisao: "AUTORIZADO" });
    const { id: tagId, veiculoId } = await prisma.tagVeiculo.findUniqueOrThrow({ where: dados });
    const revogar = (id: string, token = admin) => revogarTag(req("veiculos/" + id + "/tags/" + tagId + "/revogar", {}, token),
      { params: Promise.resolve({ id, tagId }) });
    expect((await revogar(veiculoId, porteiro)).status).toBe(403);
    expect((await revogar("outro")).status).toBe(404);
    expect((await revogar(veiculoId)).status).toBe(200);
    expect((await revogar(veiculoId)).status).toBe(404);
    expect(await prisma.auditoria.count({ where: { entidadeId: tagId, acao: "REVOGAR" } })).toBe(1);
    expect(await leitura("uhf", 90_000, dados)).toMatchObject({ decisao: "NEGADO", comandoId: null });
  });

  it("RF02 — mantém JPEG privado e separa autorização do histórico paginado e da foto", async () => {
    const jpeg = await sharp({ create: { width: 32, height: 16, channels: 3, background: "#234567" } }).jpeg().toBuffer();
    const placa = await leitura("lpr", 110_000, { placa: "TST1A23", fotoBase64: jpeg.toString("base64") });
    expect(placa).toMatchObject({ foto: true, decisao: null, comandoId: null });
    const caminho = "vehicle-events/" + placa.id + "/foto";
    expect((await foto(req(caminho, undefined, porteiro), params(placa.id))).status).toBe(403);
    const imagem = await foto(req(caminho), params(placa.id));
    expect(imagem.status).toBe(200);
    expect(imagem.headers.get("Content-Type")).toContain("image/jpeg");
    expect(imagem.headers.get("Cache-Control")).toContain("no-store");
    expect(await sharp(Buffer.from(await imagem.arrayBuffer())).metadata()).toMatchObject({ format: "jpeg" });
    expect((await enviar("lpr", evento(110_000, { placa: null, fotoBase64: "/9j/2Q==" }))).status).toBe(422);
    await leitura("lpr", 120_000, { placa: null });
    const filtro = "pontoId=entrada&take=1";
    const pagina = await listar(filtro);
    expect(pagina.eventos).toHaveLength(1);
    expect(pagina.nextCursor).toEqual(expect.any(String));
    const proxima = await listar(filtro + "&cursor=" + pagina.nextCursor);
    expect(proxima.eventos).toHaveLength(1);
    expect(proxima.eventos[0].id).not.toBe(pagina.eventos[0].id);
  });

  it("RF02 — SSE exige sessão, retoma pela versão e mostra correlação posterior da câmera", async () => {
    const caminho = "vehicle-events/stream?sentido=SAIDA&take=100";
    expect((await stream(req(caminho, undefined, ""))).status).toBe(401);
    async function mensagem(versao?: string) {
      const consulta = req(caminho, undefined, porteiro);
      if (versao) consulta.headers.set("Last-Event-ID", versao);
      const resposta = await stream(consulta);
      expect(resposta.headers.get("Content-Type")).toContain("text/event-stream");
      const leitor = resposta.body!.getReader();
      try { return new TextDecoder().decode((await leitor.read()).value); }
      finally { await leitor.cancel(); }
    }
    const antena = await leitura("lite", 170_000, { tag });
    const inicial = await mensagem();
    expect(inicial).toContain(antena.id);
    const versao = inicial.split("\n")[0]!.slice(4);
    expect(await mensagem(versao)).toBe(": ativo\n\n");
    const placa = await leitura("externa", 170_000, { placa: "TST1A23" });
    const atualizada = await mensagem(versao);
    expect(atualizada).toContain(placa.id);
    expect(atualizada).toContain("CORRELACIONADO");
    expect(atualizada).not.toContain(tag);
  });

  it("T07/T09/T12 — autentica por dispositivo, separa modos e deduplica o reenvio após reconexão", async () => {
    const dados = evento(190_000, { tag });
    expect((await enviar("lite", dados)).status).toBe(201);
    const token = "L".repeat(32);
    const camera = "C".repeat(32);
    vi.stubEnv("VEHICLE_DEVICES", JSON.stringify({ lite: token, externa: camera }));
    function callback(id: string, chave: string, corpo: object) {
      return receber(new Request(origem + "/api/integracoes/veicular/" + id, {
        method: "POST", body: JSON.stringify(corpo),
        headers: { Authorization: "Bearer " + chave, "Content-Type": "application/json" },
      }), params(id));
    }
    expect((await enviar("lite", dados)).status).toBe(409);
    expect((await callback("lite", admin, dados)).status).toBe(401);
    expect((await callback("lite", camera, dados)).status).toBe(401);
    vi.spyOn(logger, "error").mockImplementation(() => {});
    vi.spyOn(redis, "eval").mockRejectedValueOnce(new Error("Redis indisponível"));
    expect((await callback("lite", token, dados)).status).toBe(503);
    const where = { dispositivoId: "lite", eventoId: dados.eventoId, simulado: false };
    expect(await prisma.leituraVeicular.count({ where })).toBe(0);
    const resposta = await callback("externa", camera, evento(190_000, { placa: "TST1A23" }));
    expect(resposta.status).toBe(201);
    const placa = await resposta.json();
    expect(await prisma.leituraVeicular.findUniqueOrThrow({ where: { id: placa.id } })).toMatchObject({
      simulado: false, parId: null, resultado: "OBSERVADO",
    });
    const primeira = await callback("lite", token, dados);
    expect(primeira.status).toBe(201);
    const { id } = await primeira.json();
    const repetida = await callback("lite", token, dados);
    expect(repetida.status).toBe(200);
    expect(await repetida.json()).toEqual({ id, repetido: true });
    expect(await prisma.leituraVeicular.findMany({ where })).toMatchObject([{
      id, resultado: "CORRELACIONADO", parId: placa.id,
    }]);
    expect(await prisma.comandoAcesso.count({ where: { acessoId: id } })).toBe(1);
    expect((await prisma.dispositivo.findUniqueOrThrow({ where: { id: "lite" } })).ultimaComunicacao).toBeInstanceOf(Date);
  });
});
