import { z } from "zod";

export const pessoaSchema = z.object({
  tipo: z.enum(["MORADOR", "VISITANTE", "PRESTADOR"]),
  nome: z.string().min(2, "Nome deve ter pelo menos 2 caracteres").max(100),
  cpf: z.string().optional().refine(
    (val) => !val || /^\d{3}\.\d{3}\.\d{3}-\d{2}$/.test(val),
    "CPF deve estar no formato 000.000.000-00"
  ),
  email: z.string().email().optional(),
  telefone: z.string().optional(),
  unidadeId: z.string().optional(),
  ativo: z.boolean().default(true),
});

export const cpfSchema = z.string().transform((val) => {
  return val.replace(/[^\d]/g, "");
}).refine(
  (val) => val.length === 11,
  "CPF deve ter 11 dígitos"
);

export const unidadeSchema = z.object({
  bloco: z.string().min(1).max(10),
  apartamento: z.string().min(1).max(10),
  descricao: z.string().max(200).optional(),
  ativa: z.boolean().default(true),
});
export function mascararCpf(cpf: string | null | undefined): string | null {
  const digitos = cpf?.replace(/\D/g, "");
  return digitos?.length === 11 ? `***.${digitos.slice(3, 6)}.${digitos.slice(6, 9)}-**` : null;
}
