import { expect, test } from "@playwright/test";
import { PrismaClient } from "@prisma/client";
import { administrador, prepararContas } from "./fixtures";

test.beforeAll(async () => {
  await prepararContas();
  const db = new PrismaClient();
  try {
    await db.usuario.update({ where: { email: administrador.email }, data: {
      permissoes: { create: ["acessar_painel_e_historico", "cadastrar_moradores_visitantes_prestadores",
        "registrar_confirmacao_morador", "liberar_manualmente_em_ponto"]
        .map(codigo => ({ permissao: { connect: { codigo } } })) },
    } });
    await db.unidade.create({ data: { bloco: "Z", apartamento: "505", moradores: {
      create: { tipo: "MORADOR", nome: "Moradora de teste" },
    } } });
    await db.ponto.create({ data: { codigo: "PE", tipo: "ENTRADA_PEDESTRE", nome: "Hall Z05", dispositivos: {
      create: { tipo: "IDFACE_MAX", modelo: "Max Z05", responsavelAcionamento: true },
    } } });
  } finally { await db.$disconnect(); }
});

test("T10 — chegada, confirmação, acesso facial, reconciliação e revogação", async ({ page }) => {
  const botao = (name: string) => page.getByRole("button", { name, exact: true });
  await page.goto("/configuracoes");
  await page.getByLabel("E-mail", { exact: true }).fill(administrador.email);
  await page.getByLabel("Senha", { exact: true }).fill(administrador.senha);
  await botao("Entrar").click();
  await expect(botao("Sair")).toBeVisible();
  await page.goto("/cadastros");
  await botao("Novo cadastro").click();
  await page.getByLabel("Tipo de pessoa").selectOption("VISITANTE");
  await page.getByLabel("Nome completo").fill("Visita Z05");
  await page.getByLabel("CPF", { exact: true }).fill("123.456.789-00");
  await botao("Salvar cadastro").click();
  await page.getByLabel("Terminal facial").selectOption({ index: 1 });
  await page.getByLabel("ID do usuário no terminal").fill("789");
  await botao("Vincular facial").click();
  await expect(page.getByText("Credencial vinculada.")).toBeVisible();
  await page.getByLabel("Unidade responsável").selectOption({ index: 1 });
  await page.getByLabel("Ponto de chegada").selectOption({ index: 1 });
  await botao("Registrar chegada").click();
  await expect(page.getByText("Chegada registrada. Aguardando morador.")).toBeVisible();
  await botao("Simular reconhecimento").click();
  await expect(page.getByText("Reconhecimento simulado · NEGADO")).toBeVisible();

  await page.goto("/controle-acesso");
  await botao("Registrar decisão").click();
  await page.getByLabel("Morador responsável").selectOption({ index: 1 });
  await page.getByLabel("Canal de confirmação").fill("Interfone");
  await page.locator('select[name="decisao"]').selectOption("AUTORIZADO");
  await page.getByLabel("Validade até").fill(new Date(Date.now() + 86400000).toISOString().slice(0,16));
  await page.getByRole("checkbox", { name: "Hall Z05" }).check();
  await botao("Salvar decisão").click();
  await expect(botao("Liberar entrada")).toBeVisible();

  await page.goto("/cadastros");
  await botao("Abrir ficha de Visita Z05").click();
  await page.getByLabel("Resposta da SecBox").selectOption("TIMEOUT");
  await botao("Simular reconhecimento").press("Enter");
  await expect(page.getByText("Reconhecimento simulado · AUTORIZADO")).toBeVisible();
  page.once("dialog", d => d.accept());
  await botao("Revogar facial").click();
  await expect(page.getByText("Credencial revogada.")).toBeVisible();
  await botao("Simular reconhecimento").click();
  await expect(page.getByText("Reconhecimento simulado · NEGADO")).toBeVisible();

  await page.goto("/controle-acesso");
  const fluxo = page.getByRole("region", { name: "Acessos de pedestres" });
  await expect(fluxo.getByText("Credencial revogada")).toBeVisible();
  const entrada = fluxo.getByRole("article").filter({ hasText: "AUTORIZADO" });
  await expect(entrada.getByText(/Visitante.*456.789.*Bloco Z.*505/)).toBeVisible();
  await expect(entrada.getByText("Acionamento incerto")).toBeVisible();
  await botao("Simular acionamento").click();
  await expect(entrada.getByText(/Acionamento confirmado/)).toBeVisible();
  await botao("Simular passagem").click();
  await expect(entrada.getByText(/Passagem registrada/)).toBeVisible();
  await expect(page.getByText(/Entrada facial autorizada/)).toBeVisible();
  await expect(botao("Liberar entrada")).toHaveCount(0);
  for (const tema of ["light", "dark"]) {
    const html = page.locator("html");
    if (await html.getAttribute("data-theme") !== tema) {
      await page.getByRole("button", { name: /Alternar para tema/ }).click();
    }
    await expect(html).toHaveAttribute("data-theme", tema);
    const decisoes = fluxo.locator("strong.badge");
    await expect(decisoes).toHaveCount(3);
    await expect.poll(() => decisoes.evaluateAll(elementos => {
      function luminancia(rgb: string) {
        return rgb.match(/\d+/g)!.slice(0, 3).reduce((total, valor, i) => {
          const v = Number(valor) / 255;
          return total + [0.2126, 0.7152, 0.0722][i]! * (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
        }, 0.05);
      }
      return Math.min(...elementos.map(elemento => {
        const css = getComputedStyle(elemento);
        const a = luminancia(css.color), b = luminancia(css.backgroundColor);
        return Math.max(a / b, b / a);
      }));
    })).toBeGreaterThanOrEqual(4.5);
  }
  await fluxo.getByText("Filtrar por ponto, sentido e período").click();
  await fluxo.getByLabel("Sentido").selectOption("SAIDA");
  await botao("Aplicar filtros").click();
  await expect(fluxo.getByText("Nenhum acesso neste período.")).toBeVisible();
});
