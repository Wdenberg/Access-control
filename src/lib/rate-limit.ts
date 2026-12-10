import { NextResponse } from "next/server";
import { redis } from "@/lib/redis";
import { logger } from "@/lib/logger";

export class RateLimitExceededError extends Error {
  constructor(message: string, readonly retryAfter: number) { super(message); }
}

class RateLimitUnavailableError extends Error {}

const counter = `
  local count = redis.call('INCR', KEYS[1])
  if count == 1 or redis.call('TTL', KEYS[1]) < 0 then
    redis.call('EXPIRE', KEYS[1], ARGV[1])
  end
  return {count, redis.call('TTL', KEYS[1])}
`;

export async function checkRateLimit(key: string, maxRequests: number, windowSeconds: number) {
  let count: number, ttl: number;
  try {
    [count, ttl] = await redis.eval(counter, 1, `ratelimit:${key}`, windowSeconds) as [number, number];
  } catch (error) {
    logger.error("Redis indisponível para rate limit", error as Error);
    throw new RateLimitUnavailableError("Serviço de rate limit indisponível");
  }
  if (count > maxRequests) throw new RateLimitExceededError("Limite de requisições excedido", Math.max(ttl, 1));
  return { allowed: true, remaining: maxRequests - count, resetTime: ttl };
}

export async function limitResponse(key: string, limit: number, seconds: number) {
  try {
    await checkRateLimit(key, limit, seconds);
    return null;
  } catch (error) {
    if (error instanceof RateLimitExceededError) {
      return NextResponse.json({ error: error.message }, {
        status: 429, headers: { "Retry-After": String(error.retryAfter) },
      });
    }
    if (error instanceof RateLimitUnavailableError) {
      return NextResponse.json({ error: error.message }, { status: 503 });
    }
    throw error;
  }
}
