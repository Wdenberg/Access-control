import { z } from "zod";
import { formatarNomeProprio } from "@/lib/formatarNomeProprio";

export const pessoaSchema = z.object({
  tipo: z.enum(["MORADOR", "VISITANTE", "PRESTADOR"]),
  nome: z.string().transform(formatarNomeProprio).pipe(z.string().min(2, "Nome deve ter pelo menos 2 caracteres").max(100)),
  cpf: z.string().optional().refine(
    (val) => !val || /^\d{3}\.\d{3}\.\d{3}-\d{2}$/.test(val),
    "CPF deve estar no formato 000.000.000-00"
  ),
  email: z.string().email().optional(),
  telefone: z.string().optional(),
  unidadeId: z.string().trim().min(1).optional(),
  ativo: z.boolean().default(true),
});

export const cpfSchema = z.string().transform((val) => {
  return val.replace(/[^\d]/g, "");
}).refine(
  (val) => val.length === 11,
  "CPF deve ter 11 dígitos"
);

const campoBusca = z.string().trim().min(1).max(100);
export const buscaPessoaSchema = z.object({
  nome: campoBusca.optional(),
  bloco: campoBusca.optional(),
  apartamento: campoBusca.optional(),
  placa: campoBusca.optional(),
  tag: campoBusca.optional(),
  cpf: z.string().regex(/^(?:\d{11}|\d{3}\.\d{3}\.\d{3}-\d{2})$/).optional(),
  tipo: pessoaSchema.shape.tipo.optional(),
  unidadeId: campoBusca.optional(),
  ativo: z.boolean().optional(),
  take: z.coerce.number().int().min(1).max(100).default(20),
  cursor: campoBusca.optional(),
}).strict();

export const editarPessoaSchema = pessoaSchema.omit({ tipo: true }).partial().extend({
  cpf: pessoaSchema.shape.cpf.nullable(),
  email: pessoaSchema.shape.email.nullable(),
  telefone: pessoaSchema.shape.telefone.nullable(),
}).strict().refine(dados => Object.keys(dados).length > 0, "Informe uma alteração");

export { unidadeSchema } from "@/modules/unidades/unidade.schema";
export function mascararCpf(cpf: string | null | undefined): string | null {
  const digitos = cpf?.replace(/\D/g, "");
  return digitos?.length === 11 ? `***.${digitos.slice(3, 6)}.${digitos.slice(6, 9)}-**` : null;
}
