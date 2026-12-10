import { z } from "zod";

export const pontoSchema = z.object({
  codigo: z.string().trim().min(1),
  nome: z.string().trim().min(1),
  tipo: z.enum(["ENTRADA_PEDESTRE", "SAIDA_PEDESTRE", "ENTRADA_VEICULAR", "SAIDA_VEICULAR", "MISTO"]),
  enderecoIp: z.string().ip().optional(),
  porta: z.number().int().min(1).max(65535).optional(),
  ativo: z.boolean().default(true),
});

export type PontoInput = z.infer<typeof pontoSchema>;

export const dispositivoSchema = z.object({
  pontoId: z.string().min(1),
  tipo: z.enum(["IDFACE_MAX", "IDFACE", "IDUHF_LITE", "IDUHF", "HIKVISION_LPR", "SECBOX", "OUTRO"]),
  modelo: z.string().trim().min(1),
  firmware: z.string().optional(),
  numeroSerie: z.string().optional(),
  macAddress: z.string().optional(),
  ativo: z.boolean().default(true),
});

export type DispositivoInput = z.infer<typeof dispositivoSchema>;