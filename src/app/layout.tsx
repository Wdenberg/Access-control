import type { Metadata } from "next";

import "./globals.css";
import { MainNavigation } from "@/components/layout/MainNavigation";
import { ThemeProvider } from "@/components/layout/ThemeProvider";

export const metadata: Metadata = {
  title: "ZartDomus — Controle de Acesso Local",
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "32x32" },
      { url: "/favicon.svg", type: "image/svg+xml", sizes: "any" },
    ],
    apple: { url: "/apple-touch-icon.png", sizes: "180x180" },
  },
  description: "Sistema de controle de acesso para condomínios",
  keywords: ["controle de acesso", "condomínio", "portaria", "segurança"],
  authors: [{ name: "ZartDomus Team" }],
  openGraph: {
    title: "ZartDomus",
    description: "Controle de Acesso Local para Condomínios",
    type: "website",
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="pt-BR">
      <body>
        <ThemeProvider>
          <MainNavigation />
          <main className="container">{children}</main>
        </ThemeProvider>
      </body>
    </html>
  );
}
