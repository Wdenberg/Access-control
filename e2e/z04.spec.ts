import { expect, test, type Page } from "@playwright/test";
import { administrador, porteiro, prepararContas } from "./fixtures";

type Equipamento = { categoria: string; modelo: string; tipo: string };

async function entrar(page: Page, conta: { email: string; senha: string }) {
  await page.getByLabel("E-mail", { exact: true }).fill(conta.email);
  await page.getByLabel("Senha", { exact: true }).fill(conta.senha);
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
  await expect(page.getByRole("button", { name: "Sair" })).toBeVisible();
}

async function cadastrarPonto(page: Page, codigo: string) {
  const nome = "Portaria " + codigo;
  const pontos = page.getByRole("region", { name: "Pontos de acesso" });
  await pontos.getByText("Cadastrar ponto", { exact: true }).click();
  await pontos.getByRole("textbox", { name: "Código" }).fill(codigo);
  await pontos.getByRole("textbox", { name: "Nome do ponto" }).fill(nome);
  await pontos.getByRole("combobox", { name: "Tipo de ponto" }).selectOption("ENTRADA_VEICULAR");
  await pontos.getByRole("button", { name: "Salvar ponto" }).click();
  await expect(pontos.getByText(nome, { exact: true })).toBeVisible();
  return nome;
}

function cartao(page: Page, equipamento: Equipamento) {
  return page.getByRole("region", { name: equipamento.categoria, exact: true })
    .getByRole("article", { name: equipamento.modelo, exact: true });
}

async function vincular(page: Page, ponto: string, equipamento: Equipamento) {
  const cadastro = page.getByRole("region", { name: "Cadastro de equipamento" });
  await cadastro.getByText("Vincular dispositivo", { exact: true }).click();
  await cadastro.getByRole("combobox", { name: "Ponto de acesso" }).selectOption({ label: ponto });
  await cadastro.getByRole("combobox", { name: "Tipo de dispositivo" }).selectOption(equipamento.tipo);
  await cadastro.getByRole("textbox", { name: "Modelo" }).fill(equipamento.modelo);
  await cadastro.getByRole("button", { name: "Salvar dispositivo" }).click();
  const item = cartao(page, equipamento);
  await expect(item).toBeVisible();
  return item;
}

test.beforeAll(prepararContas);

test.beforeEach(async ({ page }) => {
  await page.goto("/configuracoes");
  await entrar(page, administrador);
  await expect(page.getByRole("region", { name: "Pontos e dispositivos" })).toBeVisible();
});

test("RF05 — mantém facial, antena e câmera LPR nas categorias e no mesmo ponto", async ({ page }) => {
  const ponto = await cadastrarPonto(page, "Z04-VINCULOS");
  const equipamentos = [
    { categoria: "Faciais", tipo: "IDFACE_MAX", modelo: "Facial da garagem" },
    { categoria: "Antenas", tipo: "IDUHF_LITE", modelo: "Antena da garagem" },
    { categoria: "Câmeras LPR", tipo: "HIKVISION_LPR", modelo: "Câmera da garagem" },
  ];
  for (const equipamento of equipamentos) await vincular(page, ponto, equipamento);

  await page.reload();
  for (const equipamento of equipamentos) {
    const vinculo = `${ponto} · ${equipamento.tipo} · Ativo`;
    await expect(cartao(page, equipamento).getByText(vinculo, { exact: true })).toBeVisible();
  }
});

test("RF05 — exibe ONLINE e TIMEOUT e preserva a última atividade simulada", async ({ page }) => {
  const ponto = await cadastrarPonto(page, "Z04-COM");
  const equipamento = { categoria: "Faciais", tipo: "IDFACE_MAX", modelo: "Facial de comunicação" };
  const item = await vincular(page, ponto, equipamento);
  const valores = item.getByRole("definition");
  const mensagem = page.getByRole("region", { name: "Pontos e dispositivos" }).getByRole("status");
  await expect(item.getByRole("term")).toHaveText([
    "Última comunicação física", "Última atividade simulada", "Comunicação simulada",
  ]);
  await expect(valores).toHaveText(["Sem registro", "Sem registro", "Sem registro"]);
  await item.getByText("Simular comunicação e evento", { exact: true }).click();
  const horario = new Intl.DateTimeFormat("pt-BR", {
    dateStyle: "short", timeStyle: "medium", timeZone: process.env["TZ"] || "America/Sao_Paulo",
  });

  async function testar(cenario: "ONLINE" | "TIMEOUT") {
    await item.getByRole("combobox", { name: "Resposta do simulador" }).selectOption(cenario);
    const resposta = page.waitForResponse("**/devices/*/connection-test");
    await item.getByRole("button", { name: "Testar comunicação" }).click();
    const { teste } = await (await resposta).json();
    expect(teste).toMatchObject({
      estado: cenario, ponto, tipo: equipamento.tipo, simulado: true, dispositivoId: expect.any(String),
    });
    return teste;
  }

  const online = await testar("ONLINE");
  await expect(mensagem).toHaveText(`${equipamento.modelo} respondeu ao simulador em ${online.latenciaMs} ms.`);
  await expect(valores).toHaveText(["Sem registro", horario.format(new Date(online.timestamp)), "Online"]);
  const timeout = await testar("TIMEOUT");
  expect(timeout.dispositivoId).toBe(online.dispositivoId);
  await expect(mensagem).toHaveText(`${equipamento.modelo} excedeu o tempo de resposta simulado.`);
  const ultimaAtividade = ["Sem registro", horario.format(new Date(timeout.timestamp)), "Tempo esgotado"];
  await expect(valores).toHaveText(ultimaAtividade);
  await page.reload();
  await expect(valores).toHaveText(ultimaAtividade);
});

test("T09 — distingue o registro da repetição do mesmo evento na mesma antena", async ({ page }) => {
  const ponto = await cadastrarPonto(page, "Z04-EVENTO");
  const antena = { categoria: "Antenas", tipo: "IDUHF_LITE", modelo: "Antena de eventos" };
  const item = await vincular(page, ponto, antena);
  await item.getByText("Simular comunicação e evento", { exact: true }).click();
  const mensagem = page.getByRole("region", { name: "Pontos e dispositivos" }).getByRole("status");
  const identificador = "leitura-ficticia-04";
  for (const resultado of ["Evento simulado registrado", "Evento já registrado"]) {
    await item.getByLabel("Identificador externo do evento").fill(identificador);
    await item.getByRole("button", { name: "Registrar evento simulado" }).click();
    await expect(mensagem).toHaveText(`${resultado} · ${antena.modelo} · TAG · ENTRADA`);
  }
});

test("T06 — após o logout, porteiro não vê gestão e recebe 403 na API", async ({ page }) => {
  const dispositivos = "/api/v1/devices";
  await expect(page.getByRole("button", { name: "Nova conta" })).toBeVisible();
  expect((await page.request.get(dispositivos)).status()).toBe(200);
  const navegacao = page.getByRole("navigation", { name: "Navegação principal" });
  const sair = page.getByRole("button", { name: "Sair" });
  await expect.poll(async () => {
    const [barra, botao] = await Promise.all([navegacao.boundingBox(), sair.boundingBox()]);
    return barra && botao && botao.y >= barra.y + barra.height;
  }, { message: "O botão Sair deve ficar abaixo da navegação fixa" }).toBe(true);
  await sair.click();
  await expect(page.getByRole("heading", { name: "Entrar na portaria" })).toBeVisible();
  expect((await page.request.get(dispositivos)).status()).toBe(401);

  await entrar(page, porteiro);
  await expect(page.getByRole("main").getByRole("status"))
    .toHaveText("Sua conta precisa de permissão para gerenciar as configurações.");
  await expect(page.getByRole("region", { name: "Pontos e dispositivos" })).toBeHidden();
  await expect(page.getByRole("region", { name: "Usuários e permissões" })).toBeHidden();
  await expect(page.getByRole("button", { name: "Nova conta" })).toBeHidden();
  await expect(page.getByText("Cadastrar ponto", { exact: true })).toBeHidden();
  await expect(page.getByText("Vincular dispositivo", { exact: true })).toBeHidden();
  const resposta = await page.request.get(dispositivos);
  expect(resposta.status()).toBe(403);
  expect(await resposta.json()).toMatchObject({ error: "Permissão insuficiente" });
});
