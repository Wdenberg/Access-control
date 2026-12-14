import { z } from "zod";

const id = z.string().trim().min(1).max(100).refine(v => !v.includes("\0"));
const horario = z.string().datetime({ offset: true }).refine(v => Number.isFinite(Date.parse(v)));
const sentido = z.enum(["ENTRADA", "SAIDA"]);
const origem = {
  eventoId: z.string().regex(/^[\w.:-]{1,100}$/),
  origemEm: horario,
};

// A tag é opaca. Conversões numéricas descartariam zeros e precisão.
export const leituraSchema = z.union([
  z.object({ ...origem, tag: z.string().trim().min(1).max(128).refine(v => !v.includes("\0")) }).strict(),
  z.object({
    ...origem,
    placa: z.string().trim().max(32).nullable(),
    fotoBase64: z.string().min(4).max(1_333_336).regex(/^[A-Za-z0-9+/]+={0,2}$/).optional(),
  }).strict(),
]);

export const filtrosSchema = z.object({
  pontoId: id.optional(), sentido: sentido.optional(),
  inicio: horario.optional(), fim: horario.optional(), cursor: id.optional(),
  take: z.coerce.number().int().min(1).max(100).default(20),
}).strict().refine(f => !f.inicio || !f.fim || Date.parse(f.inicio) <= Date.parse(f.fim));

const texto = z.string().nullable();
export const eventoVeicularSchema = z.object({
  id, dispositivoId: id, pontoId: id, ponto: z.string(), faixa: z.string(), sentido,
  simulado: z.boolean(), origemEm: horario, recebidoEm: horario, tipo: z.enum(["TAG", "PLACA"]),
  placa: texto, nome: texto, bloco: texto, apartamento: texto, foto: z.boolean(),
  resultado: z.enum(["OBSERVADO", "NAO_CADASTRADO", "FALHA_OCR", "CORRELACIONADO", "DIVERGENCIA"]),
  parId: texto, decisao: z.enum(["AUTORIZADO", "NEGADO"]).nullable(), motivo: texto, comandoId: texto,
});
export type EventoVeicular = z.infer<typeof eventoVeicularSchema>;
