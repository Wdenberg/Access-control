import { z } from "zod";

export const emailContaSchema = z.string().trim().email("Informe um e-mail válido").max(254).toLowerCase();

export const loginSchema = z.object({
  email: emailContaSchema,
  senha: z.string().min(1, "Senha é obrigatória"),
});

export type LoginInput = z.infer<typeof loginSchema>;

export const refreshSchema = z.object({
  refreshToken: z.string().min(1, "Refresh token é obrigatório"),
});

export type RefreshInput = z.infer<typeof refreshSchema>;

export const usuarioSchema = z.object({
  id: z.string(),
  email: z.string().email(),
  nome: z.string(),
  papel: z.string(),
  ativo: z.boolean(),
  permissoes: z.array(z.string()),
});

export type UsuarioDTO = z.infer<typeof usuarioSchema>;

export const permissaoSchema = z.object({
  codigo: z.string().min(1),
  descricao: z.string().min(1),
  modulo: z.string().min(1),
  acao: z.string().min(1),
});

export type PermissaoDTO = z.infer<typeof permissaoSchema>;
