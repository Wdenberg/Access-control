import { z } from "zod";

export const unidadeSchema = z.object({
  bloco: z.string().trim().min(1, "Bloco é obrigatório").max(10),
  apartamento: z.string().trim().min(1, "Apartamento é obrigatório").max(10),
  descricao: z.string().max(200).optional(),
  ativa: z.boolean().default(true),
});

export type UnidadeInput = z.infer<typeof unidadeSchema>;

export const unidadeResponseSchema = z.object({
  id: z.string(),
  bloco: z.string(),
  apartamento: z.string(),
  descricao: z.string().nullable(),
  ativa: z.boolean(),
  criadoEm: z.string(),
  atualizadoEm: z.string(),
});

export type UnidadeDTO = z.infer<typeof unidadeResponseSchema>;

export const unidadeListSchema = z.object({
  unidades: z.array(unidadeResponseSchema),
  total: z.number(),
  cursor: z.string().optional(),
});

export type UnidadeListDTO = z.infer<typeof unidadeListSchema>;
