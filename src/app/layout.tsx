import type { Metadata } from "next";

import "./globals.css";
import { MainNavigation } from "@/components/layout/MainNavigation";
import { ThemeProvider } from "@/components/layout/ThemeProvider";

export const metadata: Metadata = {
  title: "ZartDomus — Controle de Acesso Local",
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
          <main className="container pt-32 md:pt-20">{children}</main>
        </ThemeProvider>
      </body>
    </html>
  );
}