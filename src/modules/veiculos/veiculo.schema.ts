import { z } from "zod";

// Formatos brasileiros anterior e Mercosul usam a mesma chave no cadastro e no OCR.
export const placaSchema = z.string().trim().toUpperCase()
  .regex(/^[A-Z]{3}-?[0-9][A-Z0-9][0-9]{2}$/, "Placa inválida")
  .transform((placa) => placa.replace("-", ""));

export const veiculoSchema = z.object({
  placa: placaSchema,
  marca: z.string().optional(),
  modelo: z.string().optional(),
  cor: z.string().optional(),
  proprietarioId: z.string().min(1),
  unidadeId: z.string().optional(),
  ativo: z.boolean().default(true),
});

export type VeiculoInput = z.infer<typeof veiculoSchema>;

export const tagSchema = z.object({
  veiculoId: z.string().min(1),
  tag: z.string().trim().min(1).max(128),
  ativa: z.boolean().default(true),
});

export type TagInput = z.infer<typeof tagSchema>;