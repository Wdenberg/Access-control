import { z } from "zod";

const flag = z.enum(["true", "false"]).default("false").transform((value) => value === "true");

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
  APP_URL: z.string().url().default("http://localhost:3000"),
  APP_PORT: z.coerce.number().default(3000),
  TRUST_PROXY_IP: flag,
  CORS_ORIGINS: z.string().default("").transform((value) =>
    value.split(",").map((entry) => entry.trim()).filter(Boolean)
  ).pipe(z.array(z.string().url().refine((value) => {
    const origin = URL.canParse(value) ? new URL(value) : null;
    return !!origin && ["https:", "http:"].includes(origin.protocol) && origin.origin === value;
  }))),
  TZ: z.string().default("America/Sao_Paulo"),

  DATABASE_URL: z.string().min(1),
  REDIS_URL: z.string().url().default("redis://localhost:6379"),

  JWT_SECRET: z.string().min(32),
  JWT_ISSUER: z.string().default("zartdomus"),
  JWT_AUDIENCE: z.string().default("zartdomus-portaria"),
  JWT_ACCESS_TTL: z.coerce.number().int().positive().max(900).default(900),
  JWT_REFRESH_TTL: z.coerce.number().int().positive().max(604800).default(604800),

  ENCRYPTION_KEY: z.string().min(32),
  BCRYPT_ROUNDS: z.coerce.number().default(12),

  MEDIA_DIR: z.string().default("./data/media"),
  MAX_UPLOAD_SIZE: z.coerce.number().default(10485760),

  DEVICE_TIMEOUT_MS: z.coerce.number().default(5000),
  DEVICE_HEALTH_INTERVAL_MS: z.coerce.number().default(30000),

  LOG_LEVEL: z.enum(["debug", "info", "warn", "error"]).default("info"),
  LOG_FORMAT: z.enum(["json", "pretty"]).default("json"),

  ENABLE_SWAGGER: flag,
  ENABLE_DEBUG_ENDPOINTS: flag,
});

export type Env = z.infer<typeof envSchema>;

let cachedEnv: Env | null = null;

export function getConfig(): Env {
  if (cachedEnv) return cachedEnv;

  const result = envSchema.safeParse(process.env);

  if (!result.success) {
    console.error("❌ Variáveis de ambiente inválidas:");
    console.error(result.error.flatten().fieldErrors);
    throw new Error("Configuração inválida - verifique .env");
  }

  cachedEnv = result.data;
  return cachedEnv;
}

export function resetConfig(): void {
  cachedEnv = null;
}

// Export config as a getter-based proxy to avoid eager evaluation at import time
export const config = new Proxy({} as Env, {
  get(_target, prop: string | symbol) {
    if (typeof prop === "string") {
      return getConfig()[prop as keyof Env];
    }
    return undefined;
  },
});

export function isDevelopment(): boolean {
  return config.NODE_ENV === "development";
}

export function isProduction(): boolean {
  return config.NODE_ENV === "production";
}

export function isTest(): boolean {
  return config.NODE_ENV === "test";
}

export function canShowSwagger(): boolean {
  return config.ENABLE_SWAGGER && isDevelopment();
}
