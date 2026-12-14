import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { MainNavigation } from "./MainNavigation";
import { ThemeProvider } from "./ThemeProvider";

vi.mock("next/navigation", () => ({ usePathname: () => "/cadastros" }));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  document.documentElement.removeAttribute("data-theme");
});

it("mantém os nomes dos menus e alterna o ícone do tema sem duplicar anúncios", () => {
  vi.stubGlobal("localStorage", { getItem: () => "light", setItem: vi.fn() });
  render(<ThemeProvider><MainNavigation /></ThemeProvider>);
  const nav = within(screen.getByRole("navigation", { name: "Navegação principal" }));
  const menus = [
    "ZartDomus - Início", "Controle de Acesso", "Controle de Acesso Veicular", "Monitoramento", "Cadastros", "Configurações",
  ];
  expect(nav.getAllByRole("link")).toHaveLength(menus.length);
  for (const name of menus) {
    const link = nav.getByRole("link", { name });
    expect(link.querySelector("svg")).toHaveAttribute("aria-hidden", "true");
  }
  expect(nav.getByRole("link", { current: "page" })).toHaveAccessibleName("Cadastros");

  const tema = nav.getByRole("button", { name: "Alternar para tema escuro" });
  const lua = tema.querySelector("svg")!.innerHTML;
  fireEvent.click(tema);
  expect(tema).toHaveAccessibleName("Alternar para tema claro");
  expect(tema.querySelector("svg")!.innerHTML).not.toBe(lua);
});
