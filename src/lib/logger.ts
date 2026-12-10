import { config } from "./config";

type LogLevel = "debug" | "info" | "warn" | "error";

interface LogEntry {
  level: LogLevel;
  message: string;
  timestamp: string;
  context?: Record<string, unknown>;
  error?: Error;
}

function formatJson(entry: LogEntry): string {
  return JSON.stringify({
    ...entry,
    timestamp: new Date().toISOString(),
    error: entry.error
      ? {
          name: entry.error.name,
          message: entry.error.message,
          stack: entry.error.stack,
        }
      : undefined,
  });
}

function formatPretty(entry: LogEntry): string {
  const time = new Date().toLocaleTimeString("pt-BR");
  const contextStr = entry.context ? ` ${JSON.stringify(entry.context)}` : "";
  const errorStr = entry.error ? `\n  Error: ${entry.error.message}\n  Stack: ${entry.error.stack}` : "";
  return `[${time}] ${entry.level.toUpperCase()}: ${entry.message}${contextStr}${errorStr}`;
}

function shouldLog(level: LogLevel): boolean {
  const levels: LogLevel[] = ["debug", "info", "warn", "error"];
  const configLevel = config.LOG_LEVEL;
  return levels.indexOf(level) >= levels.indexOf(configLevel);
}

function makeEntry(level: LogLevel, message: string, context?: Record<string, unknown>, error?: Error): LogEntry {
  return {
    level,
    message,
    timestamp: new Date().toISOString(),
    ...(context ? { context } : {}),
    ...(error ? { error } : {}),
  };
}

export const logger = {
  debug(message: string, context?: Record<string, unknown>) {
    if (shouldLog("debug")) {
      const entry = makeEntry("debug", message, context);
      console.log(config.LOG_FORMAT === "json" ? formatJson(entry) : formatPretty(entry));
    }
  },

  info(message: string, context?: Record<string, unknown>) {
    if (shouldLog("info")) {
      const entry = makeEntry("info", message, context);
      console.log(config.LOG_FORMAT === "json" ? formatJson(entry) : formatPretty(entry));
    }
  },

  warn(message: string, context?: Record<string, unknown>) {
    if (shouldLog("warn")) {
      const entry = makeEntry("warn", message, context);
      console.warn(config.LOG_FORMAT === "json" ? formatJson(entry) : formatPretty(entry));
    }
  },

  error(message: string, error?: Error, context?: Record<string, unknown>) {
    if (shouldLog("error")) {
      const entry = makeEntry("error", message, context, error);
      console.error(config.LOG_FORMAT === "json" ? formatJson(entry) : formatPretty(entry));
    }
  },
};

export function createChildLogger(baseContext: Record<string, unknown>) {
  return {
    debug: (message: string, context?: Record<string, unknown>) => logger.debug(message, { ...baseContext, ...context }),
    info: (message: string, context?: Record<string, unknown>) => logger.info(message, { ...baseContext, ...context }),
    warn: (message: string, context?: Record<string, unknown>) => logger.warn(message, { ...baseContext, ...context }),
    error: (message: string, error?: Error, context?: Record<string, unknown>) => logger.error(message, error, { ...baseContext, ...context }),
  };
}