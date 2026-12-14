"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import AddressBookIcon from "@hugeicons/core-free-icons/AddressBookIcon";
import Building03Icon from "@hugeicons/core-free-icons/Building03Icon";
import MonitorDotIcon from "@hugeicons/core-free-icons/MonitorDotIcon";
import Car01Icon from "@hugeicons/core-free-icons/Car01Icon";
import Moon02Icon from "@hugeicons/core-free-icons/Moon02Icon";
import Settings01Icon from "@hugeicons/core-free-icons/Settings01Icon";
import Sun01Icon from "@hugeicons/core-free-icons/Sun01Icon";
import ToolsIcon from "@hugeicons/core-free-icons/ToolsIcon";
import UserMultipleIcon from "@hugeicons/core-free-icons/UserMultipleIcon";
import { Icone } from "@/components/ui/Icone";
import { useTheme } from "./ThemeProvider";

const menuItems = [
  {
    href: "/controle-acesso",
    label: "Controle de Acesso",
    compact: "Acesso",
    icon: UserMultipleIcon,
    description: "Fluxo facial, filtros, fila aguardando",
  },
  {
    href: "/controle-acesso-veicular",
    label: "Controle de Acesso Veicular",
    compact: "Veicular",
    icon: Car01Icon,
    description: "Foto, placa, dados, estados",
  },
  {
    href: "/eventos",
    label: "Monitoramento",
    icon: MonitorDotIcon,
    description: "Histórico de pedestres e veículos",
  },
  {
    href: "/cadastros",
    label: "Cadastros",
    icon: AddressBookIcon,
    description: "Moradores, visitantes, prestadores",
  },
  {
    href: "/configuracoes",
    label: "Configurações",
    compact: "Config.",
    icon: Settings01Icon,
    description: "Usuários, pontos, dispositivos",
  },
] as const;

export function MainNavigation() {
  const pathname = usePathname();
  const publico = pathname === "/" || pathname === "/recursos";
  const { theme, toggleTheme } = useTheme();

  return (
    <nav
      className="fixed top-0 left-0 right-0 z-sticky bg-surface/95 backdrop-blur-sm border-b border-border"
      role="navigation"
      aria-label="Navegação principal"
    >
      <div className="container flex flex-wrap items-center justify-between lg:flex-nowrap">
        <Link
          href="/"
          className="main-nav-brand flex h-16 items-center gap-2 font-semibold text-xl"
          aria-label="ZartDomus - Início"
        >
          <Icone icon={Building03Icon} size={28} />
          <span>ZartDomus</span>
        </Link>

        {!publico && <div className="main-nav-links gap-1 order-last w-full lg:order-none lg:w-auto">
          {menuItems.map((item) => {
            const isActive = pathname === item.href || pathname.startsWith(item.href + "/");
            return (
              <Link
                key={item.href}
                href={item.href}
                className="flex items-center gap-2 rounded-lg text-xs lg:text-sm font-medium whitespace-nowrap transition-colors"
                aria-label={item.label}
                aria-current={isActive ? "page" : undefined}
                title={item.description}
              >
                <Icone icon={item.icon} />
                {"compact" in item ? (
                  <>
                    <span className="xl:hidden">{item.compact}</span>
                    <span className="hidden xl:inline">{item.label}</span>
                  </>
                ) : <span>{item.label}</span>}
              </Link>
            );
          })}
        </div>}

        <div className="flex items-center gap-4">
          <button
            onClick={toggleTheme}
            className="main-nav-theme rounded-lg text-text-secondary hover:bg-surface-hover hover:text-text-primary transition-colors"
            aria-label={theme === "light" ? "Alternar para tema escuro" : "Alternar para tema claro"}
            title={theme === "light" ? "Tema escuro" : "Tema claro"}
          >
            <Icone icon={theme === "light" ? Moon02Icon : Sun01Icon} size={22} />
          </button>

          {!publico && <div className="main-nav-dev hidden sm:flex items-center gap-2 bg-bg-secondary rounded-lg text-xs text-text-secondary font-mono">
            <Icone icon={ToolsIcon} size={16} />
            <span>DEV</span>
          </div>}
        </div>
      </div>
    </nav>
  );
}
