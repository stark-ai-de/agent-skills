import { z } from "zod";
import { ReaderContractError } from "./reader-errors.js";

const windowMs = 60_000;

// One Redis script decides and updates the fixed window atomically across all replicas.
const reserveScript = `
local ttl = redis.call('PTTL', KEYS[1])
if ttl == -2 then
  redis.call('SET', KEYS[1], 1, 'PX', ARGV[2])
  return 0
end
local used = tonumber(redis.call('GET', KEYS[1]))
if ttl < 0 or ttl > tonumber(ARGV[2]) or not used or used < 1 then return -1 end
if used >= tonumber(ARGV[1]) then return math.max(1, ttl) end
redis.call('INCR', KEYS[1])
return 0`;

const unavailable = () =>
  new ReaderContractError("unavailable", "Reader admission is unavailable.");

const config = z.object({
  UPSTASH_REDIS_REST_URL: z
    .url({ protocol: /^https$/u })
    .transform((value) => new URL(value))
    .refine((url) => ![url.username, url.password, url.search, url.hash].some(Boolean)),
  UPSTASH_REDIS_REST_TOKEN: z.string().trim().min(1),
  FOCUS_RATE_LIMIT_NAMESPACE: z.string().regex(/^[a-zA-Z0-9_-]{1,64}$/u),
  RATE_LIMIT_PER_MINUTE: z.coerce.number().int().positive().default(120),
});

const reply = z.object({ result: z.int().min(0).max(windowMs), error: z.never().optional() });

export type ReserveFormatting = (signal: AbortSignal) => Promise<void>;

export const createFormattingBudget = (
  env: NodeJS.ProcessEnv,
  request: typeof fetch = fetch,
): ReserveFormatting => {
  const settings = config.safeParse(env);

  if (!settings.success) {
    return async () => {
      await Promise.reject(unavailable());
    };
  }

  const { data } = settings;

  const command = JSON.stringify([
    "EVAL",
    reserveScript,
    1,
    `stark-ai-focus:format:${data.FOCUS_RATE_LIMIT_NAMESPACE}`,
    data.RATE_LIMIT_PER_MINUTE,
    windowMs,
  ]);

  return async (signal) => {
    let retryAfterMs: number;

    try {
      const response = await request(data.UPSTASH_REDIS_REST_URL, {
        method: "POST",
        headers: {
          authorization: `Bearer ${data.UPSTASH_REDIS_REST_TOKEN}`,
          "content-type": "application/json",
        },
        body: command,
        redirect: "error",
        signal: AbortSignal.any([signal, AbortSignal.timeout(1000)]),
      });

      if (!response.ok) {
        await response.body?.cancel();
        throw unavailable();
      }

      retryAfterMs = reply.parse(await response.json()).result;
    } catch {
      if (signal.aborted) {
        throw new ReaderContractError("unavailable", "Request was cancelled.");
      }

      throw unavailable();
    }

    if (retryAfterMs > 0) {
      throw new ReaderContractError("busy", "Reader rate limit reached.", retryAfterMs);
    }
  };
};

export const reserveFormatting = createFormattingBudget(process.env);
