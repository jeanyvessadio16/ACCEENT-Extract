import { prisma } from "@/lib/prisma";

export const AI_RATE_LIMITS = {
  extract: {
    maxRequests: 10,
    windowMs: 10 * 60 * 1000,
    label: "extractions OCR",
  },
  assistant: {
    maxRequests: 30,
    windowMs: 10 * 60 * 1000,
    label: "messages assistant",
  },
} as const;

export type AiRateLimitEndpoint = keyof typeof AI_RATE_LIMITS;

export async function checkAndRecordAiRateLimit(
  userId: string,
  endpoint: AiRateLimitEndpoint
): Promise<{ allowed: true } | { allowed: false; response: Response }> {
  const limit = AI_RATE_LIMITS[endpoint];
  const now = Date.now();
  const windowStart = new Date(now - limit.windowMs);

  const count = await prisma.aiRequestLog.count({
    where: {
      userId,
      endpoint,
      createdAt: { gte: windowStart },
    },
  });

  if (count >= limit.maxRequests) {
    const oldest = await prisma.aiRequestLog.findFirst({
      where: {
        userId,
        endpoint,
        createdAt: { gte: windowStart },
      },
      orderBy: { createdAt: "asc" },
      select: { createdAt: true },
    });

    const oldestTime = oldest ? oldest.createdAt.getTime() : now;
    const retryAfterSeconds = Math.max(
      1,
      Math.ceil((oldestTime + limit.windowMs - now) / 1000)
    );
    const waitLabel =
      retryAfterSeconds < 60
        ? `${retryAfterSeconds} s`
        : `${Math.ceil(retryAfterSeconds / 60)} min`;

    return {
      allowed: false,
      response: Response.json(
        {
          error: `Limite atteinte (${limit.maxRequests} ${limit.label} par 10 min). Réessayez dans ${waitLabel}.`,
        },
        {
          status: 429,
          headers: {
            "Retry-After": String(retryAfterSeconds),
          },
        }
      ),
    };
  }

  await prisma.aiRequestLog.create({
    data: {
      userId,
      endpoint,
    },
  });

  // Opportunistic cleanup of rate-limit logs older than 24h.
  void prisma.aiRequestLog
    .deleteMany({
      where: {
        createdAt: { lt: new Date(now - 24 * 60 * 60 * 1000) },
      },
    })
    .catch(() => {
      // Non-blocking cleanup failure must not affect the user request.
    });

  return { allowed: true };
}
