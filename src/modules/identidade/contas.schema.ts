import { z } from "zod";
import { formatarNomeProprio } from "@/lib/formatarNomeProprio";
import { emailContaSchema } from "./auth.schema";

export const gestao = "gerenciar_contas_permissoes_pontos_dispositivos";
export const liberacao = "liberar_manualmente_em_ponto";
export const papeis = ["porteiro", "operador", "administrador"] as const;

export const novaContaSchema = z.object({
  nome: z.string().transform(formatarNomeProprio).pipe(z.string().min(1, "Informe o nome").max(160)),
  email: emailContaSchema,
  senha: z.string().min(12, "Use ao menos 12 caracteres na senha").max(128),
  papel: z.enum(papeis),
  ativo: z.boolean().default(true),
  permissoes: z.array(z.string().min(1).max(200)).transform((p) => [...new Set(p)]),
}).strict();

export const alterarContaSchema = novaContaSchema.partial().refine(
  (dados) => Object.keys(dados).length > 0, "Informe uma alteração",
);

export const paginaContasSchema = z.object({
  take: z.coerce.number().int().min(1).max(100).default(20),
  cursor: z.string().min(1).optional(),
});
