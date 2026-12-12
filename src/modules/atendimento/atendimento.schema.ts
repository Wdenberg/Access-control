import { z } from "zod";

export const atendimentoSchema = z.object({
  pessoaId: z.string().min(1),
  visitanteId: z.string().min(1).optional(),
  unidadeResponsavelId: z.string().min(1),
  pontoId: z.string().min(1),
  destinoServico: z.string().trim().min(1).max(300).optional(),
  canalConfirmacao: z.string().optional(),
  pontosElegiveis: z.array(z.string()).default([]),
  observacoes: z.string().optional(),
});

export type AtendimentoInput = z.infer<typeof atendimentoSchema>;

export const confirmacaoSchema = z.object({
  unidadeResponsavelId: z.string().min(1),
  moradorId: z.string().min(1),
  canalConfirmacao: z.string().trim().min(1, "Canal de confirmação é obrigatório"),
  decisao: z.enum(["AUTORIZADO", "NEGADO"]).default("AUTORIZADO"),
  pontosElegiveis: z.array(z.string().min(1)).default([]),
  validadeFim: z.string().datetime({ offset: true }).optional(),
}).refine(d => d.decisao === "NEGADO" || (d.validadeFim && d.pontosElegiveis.length > 0), {
  message: "Autorização exige validade e pontos elegíveis",
});

export type ConfirmacaoInput = z.infer<typeof confirmacaoSchema>;

export const liberacaoManualSchema = z.object({
  motivo: z.string().trim().min(1, "Motivo é obrigatório").max(500),
  atendimentoId: z.string().min(1),
});

export type LiberacaoManualInput = z.infer<typeof liberacaoManualSchema>;
