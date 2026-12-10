"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTheme } from "./ThemeProvider";

const menuItems = [
  {
    href: "/controle-acesso",
    label: "Controle de Acesso",
    icon: "👥",
    description: "Fluxo facial, filtros, fila aguardando",
  },
  {
    href: "/controle-acesso-veicular",
    label: "Controle de Acesso Veicular",
    icon: "🚗",
    description: "Foto, placa, dados, estados",
  },
  {
    href: "/cadastros",
    label: "Cadastros",
    icon: "📋",
    description: "Moradores, visitantes, prestadores",
  },
  {
    href: "/configuracoes",
    label: "Configurações",
    icon: "⚙️",
    description: "Usuários, pontos, dispositivos",
  },
] as const;

export function MainNavigation() {
  const pathname = usePathname();
  const { theme, toggleTheme } = useTheme();

  return (
    <nav
      className="fixed top-0 left-0 right-0 z-sticky bg-surface/95 backdrop-blur-sm border-b border-border"
      role="navigation"
      aria-label="Navegação principal"
    >
      <div className="container flex h-16 items-center justify-between">
        <div className="flex items-center gap-4">
          <Link
            href="/"
            className="flex items-center gap-2 font-semibold text-xl text-brand-primary"
            aria-label="ZartDomus - Início"
          >
            <span className="text-2xl" aria-hidden="true">🏢</span>
            <span>ZartDomus</span>
          </Link>

          <div className="hidden md:flex items-center gap-1 border-l border-border pl-4">
            {menuItems.map((item) => {
              const isActive = pathname === item.href || pathname.startsWith(item.href + "/");
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
                    isActive
                      ? "bg-brand-primary text-text-inverse"
                      : "text-text-secondary hover:bg-surface-hover hover:text-text-primary"
                  }`}
                  aria-current={isActive ? "page" : undefined}
                  title={item.description}
                >
                  <span aria-hidden="true">{item.icon}</span>
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </div>
        </div>

        <div className="flex items-center gap-4">
          <button
            onClick={toggleTheme}
            className="p-2 rounded-lg text-text-secondary hover:bg-surface-hover hover:text-text-primary transition-colors"
            aria-label={theme === "light" ? "Alternar para tema escuro" : "Alternar para tema claro"}
            title={theme === "light" ? "Tema escuro" : "Tema claro"}
          >
            {theme === "light" ? (
              <span aria-hidden="true" className="text-xl">🌙</span>
            ) : (
              <span aria-hidden="true" className="text-xl">☀️</span>
            )}
          </button>

          <div className="hidden sm:flex items-center gap-2 px-3 py-1.5 bg-bg-secondary rounded-lg text-xs text-text-muted font-mono">
            <span aria-hidden="true">🛠️</span>
            <span>DEV</span>
          </div>
        </div>
      </div>

      <div className="md:hidden border-t border-border px-4 py-2 overflow-x-auto">
        <div className="flex gap-1 min-w-max">
          {menuItems.map((item) => {
            const isActive = pathname === item.href || pathname.startsWith(item.href + "/");
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${
                  isActive
                    ? "bg-brand-primary text-text-inverse"
                    : "text-text-secondary hover:bg-surface-hover hover:text-text-primary"
                }`}
                aria-current={isActive ? "page" : undefined}
              >
                <span aria-hidden="true">{item.icon}</span>
                <span>{item.label}</span>
              </Link>
            );
          })}
        </div>
      </div>
    </nav>
  );
}