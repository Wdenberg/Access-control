import { z } from "zod";

export const id = z.string().trim().min(1).max(100);
export const identificador = z.string().regex(/^[1-9]\d{0,18}$/, "Informe o ID numérico positivo do terminal.")
  .refine(v => v.length < 19 || v <= "9223372036854775807", "O ID ultrapassa 64 bits.");
export const evento = z.string().regex(/^[\w.:-]{1,100}$/);
export const vinculo = z.object({ pessoaId: id, dispositivoId: id, userId: identificador }).strict();
export const evidencia = z.enum(["ACIONADO", "TIMEOUT", "PASSAGEM"]);
export const simulacao = z.object({
  userId: identificador, eventoExterno: evento, horarioOrigem: z.string().datetime({ offset: true }),
  cenario: evidencia.default("ACIONADO"),
}).strict();
const horario = z.string().datetime({ offset: true });
export const filtros = z.object({
  pontoId: id.optional(), sentido: z.enum(["ENTRADA", "SAIDA", "DESCONHECIDO"]).optional(),
  inicio: horario.optional(), fim: horario.optional(), cursor: id.optional(),
  take: z.coerce.number().int().min(1).max(100).default(20),
}).strict().refine(f => !f.inicio || !f.fim || Date.parse(f.inicio) <= Date.parse(f.fim));

const texto = z.string().nullable();
export const eventoDTO = z.object({
  id, pontoId: id, ponto: z.string(), dispositivoId: texto, origem: z.enum(["FACIAL", "MANUAL"]),
  horarioOrigem: horario, horarioRecebimento: horario, sentido: z.enum(["ENTRADA","SAIDA","DESCONHECIDO"]),
  simulado: z.boolean(), resultado: z.string(), motivo: texto, comando: z.enum(["PENDENTE","INCERTO","ACIONADO"]).nullable(),
  acionadoEm: horario.nullable(), passagemEm: horario.nullable(), foto: z.boolean(),
  releObservadoEm: horario.optional(),
  nome: texto, tipo: z.enum(["MORADOR","VISITANTE","PRESTADOR"]).nullable(), cpfMascarado: texto,
  bloco: texto, apartamento: texto, destinoServico: texto,
});
export type Evento = z.infer<typeof eventoDTO>;
export type Vinculos = {
  simulado: boolean;
  dispositivos: { id: string; modelo: string; ponto: { nome: string } }[];
  credenciais: { id: string; dispositivoId: string | null; valor: string; ativa: boolean }[];
};
