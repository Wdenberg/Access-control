import { expect, test } from "@playwright/test";
import { PrismaClient } from "@prisma/client";
import { administrador, prepararContas } from "./fixtures";

test.beforeAll(async () => {
  await prepararContas();
  const db = new PrismaClient();
  try {
    await db.usuario.update({ where: { email: administrador.email }, data: {
      permissoes: { create: { permissao: { connect: { codigo: "acessar_painel_e_historico" } } } },
    } });
    const unidade = await db.unidade.create({ data: { bloco: "Z", apartamento: "606" } });
    await db.pessoa.create({ data: {
      nome: "Moradora Z06", tipo: "MORADOR", unidadeId: unidade.id,
      veiculos: { create: { unidadeId: unidade.id, placa: "ABC1D23", tags: { create: { tag: "00012" } } } },
    } });
    await db.ponto.create({ data: { codigo: "VE", tipo: "ENTRADA_VEICULAR", nome: "Garagem Z06", dispositivos: {
      create: [
        { tipo: "IDUHF_LITE", modelo: "Lite Z06", responsavelAcionamento: true },
        { tipo: "HIKVISION_LPR", modelo: "LPR Z06" },
      ],
    } } });
  } finally { await db.$disconnect(); }
});

test("RF02 e T09 — painel ao vivo recebe leituras dos simuladores", async ({ page }) => {
  await page.goto("/configuracoes");
  await page.getByLabel("E-mail", { exact: true }).fill(administrador.email);
  await page.getByLabel("Senha", { exact: true }).fill(administrador.senha);
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
  const antena = page.getByRole("article", { name: "Lite Z06" });
  const camera = page.getByRole("article", { name: "LPR Z06" });
  for (const item of [antena, camera]) await item.getByText("Simular comunicação e evento").click();
  const painel = await page.context().newPage();
  await painel.goto("/controle-acesso-veicular");
  await expect(painel.getByText("Nenhuma leitura neste período.")).toBeVisible();
  async function emitir(valor: string, item = camera) {
    await item.locator("input[name=valor]").fill(valor);
    const resposta = page.waitForResponse(r => r.url().endsWith("/veicular-simulado"));
    await item.getByRole("button", { name: "Simular leitura veicular" }).press("Enter");
    expect((await resposta).status()).toBe(201);
  }
  await emitir("");
  await emitir("XYZ1234");
  await emitir("00012", antena);
  await emitir("ABC-1D23");
  await expect(painel.getByText("TAG E PLACA CONFEREM")).toHaveCount(2);
  await expect(painel.getByText("Moradora Z06 · Bloco Z · Ap. 606")).toHaveCount(2);
  await expect(painel.getByText("VEÍCULO NÃO CADASTRADO")).toBeVisible();
  await expect(painel.getByText("FALHA DE OCR")).toBeVisible();
  await expect(painel.getByText("Sem foto")).toHaveCount(3);
  await expect(painel.getByText("Autorizado · intenção registrada")).toHaveCount(1);
  await painel.getByText("Filtrar por ponto, sentido e período").click();
  await painel.getByRole("combobox", { name: "Sentido" }).selectOption("SAIDA");
  await painel.getByRole("button", { name: "Aplicar filtros" }).click();
  await expect(painel.getByText("Nenhuma leitura neste período.")).toBeVisible();
  await painel.close();
});
