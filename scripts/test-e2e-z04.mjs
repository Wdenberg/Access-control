import { spawnSync } from "node:child_process";
import { randomBytes, randomUUID } from "node:crypto";
import { PrismaClient } from "@prisma/client";
import Redis from "ioredis";

if (!process.env.TEST_DATABASE_URL || !process.env.TEST_REDIS_URL) {
  throw new Error("Defina TEST_DATABASE_URL e TEST_REDIS_URL para a bancada de teste.");
}

const schema = "z04_e2e_" + randomUUID().replaceAll("-", "");
const prefixo = schema + ":";
const db = new URL(process.env.TEST_DATABASE_URL);
db.searchParams.set("schema", schema);
const cache = new URL(process.env.TEST_REDIS_URL);
cache.searchParams.delete("keyPrefix");
// A limpeza usa chaves completas. Só a aplicação recebe o prefixo do ioredis.
const redis = new Redis(cache.href, { lazyConnect: true, retryStrategy: () => null });
cache.searchParams.set("keyPrefix", prefixo);
const banco = new PrismaClient({ datasourceUrl: db.href });
const env = {
  ...process.env,
  DATABASE_URL: db.href,
  REDIS_URL: cache.href,
  JWT_SECRET: randomBytes(32).toString("hex"),
  ENCRYPTION_KEY: randomBytes(32).toString("base64"),
  TZ: "America/Sao_Paulo",
};

function executar(...args) {
  const resultado = spawnSync(process.execPath, args, { stdio: "inherit", env });
  if (resultado.error) throw resultado.error;
  return resultado.status ?? 1;
}

async function limparRedis() {
  let cursor = "0";
  do {
    const [proximo, chaves] = await redis.scan(cursor, "MATCH", prefixo + "*", "COUNT", 100);
    if (chaves.length) await redis.del(...chaves);
    cursor = proximo;
  } while (cursor !== "0");
}

try {
  await redis.connect();
  // O nome vem exclusivamente do UUID local. Uma colisão interrompe antes do DROP.
  await banco.$executeRawUnsafe(`CREATE SCHEMA "${schema}"`);
  try {
    const migracao = executar("node_modules/prisma/build/index.js", "migrate", "deploy",
      "--schema", "src/prisma/schema.prisma");
    const args = process.argv.slice(2);
    if (!args.includes("z05.spec.ts") && !args.includes("z06.spec.ts")) args.unshift("z04.spec.ts");
    process.exitCode = migracao || executar("node_modules/@playwright/test/cli.js", "test", ...args);
  } finally {
    try {
      await banco.$executeRawUnsafe(`DROP SCHEMA "${schema}" CASCADE`);
    } finally {
      await limparRedis();
    }
  }
} finally {
  redis.disconnect();
  await banco.$disconnect();
}
