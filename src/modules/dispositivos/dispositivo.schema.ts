import { z } from "zod";

export const pontoSchema = z.object({
  codigo: z.string().trim().min(1),
  nome: z.string().trim().min(1),
  tipo: z.enum(["ENTRADA_PEDESTRE", "SAIDA_PEDESTRE", "ENTRADA_VEICULAR", "SAIDA_VEICULAR", "MISTO"]),
  enderecoIp: z.string().ip().nullish(),
  porta: z.number().int().min(1).max(65535).nullish(),
  ativo: z.boolean().default(true),
}).strict();

export type PontoInput = z.infer<typeof pontoSchema>;

export const dispositivoSchema = z.object({
  pontoId: z.string().trim().min(1),
  tipo: z.enum(["IDFACE_MAX", "IDFACE", "IDUHF_LITE", "IDUHF", "HIKVISION_LPR", "SECBOX", "OUTRO"]),
  faixa: z.string().trim().min(1).max(64).optional(),
  modelo: z.string().trim().min(1),
  firmware: z.string().trim().nullish(),
  numeroSerie: z.string().trim().nullish(),
  macAddress: z.string().trim().nullish(),
  ativo: z.boolean().default(true),
  responsavelAcionamento: z.boolean().default(false),
}).strict();

export type DispositivoInput = z.infer<typeof dispositivoSchema>;

const temCampos = (dados: object) => Object.keys(dados).length > 0;
export const atualizarPontoSchema = pontoSchema.partial().refine(temCampos, "Informe um campo para alterar");
export const atualizarDispositivoSchema = dispositivoSchema.partial().refine(temCampos, "Informe um campo para alterar");

export const testeConexaoSchema = z.object({
  cenario: z.enum(["ONLINE", "TIMEOUT"]).default("ONLINE"),
}).strict();

export const eventoSimuladoSchema = z.object({
  eventoExterno: z.string().trim().min(1).max(128),
  horarioOrigem: z.string().datetime({ offset: true }),
}).strict();
