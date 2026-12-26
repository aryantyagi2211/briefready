import { z } from 'zod';
import { readBoundedJson } from '@/lib/http';
import { MissingApiKeyError, UpstreamLLMError } from '@/lib/llm';
import { checkRateLimitAsync, getClientIp } from '@/lib/rateLimit';
import { BriefResultSchema } from '@/lib/schema';
import { runScopeGuardPipeline } from '@/lib/scopeGuard';

const ScopeGuardRequestSchema = z.object({
  brief: BriefResultSchema,
  clientMessage: z.string().trim().min(2).max(8000),
});

export async function POST(req: Request): Promise<Response> {
  const rateLimit = await checkRateLimitAsync(getClientIp(req));
  if (!rateLimit.allowed) {
    return Response.json(
      {
        error: 'Rate limit exceeded. Please wait before checking another message.',
        retryAfterSec: rateLimit.retryAfterSec,
      },
      {
        status: 429,
        headers: { 'Retry-After': String(rateLimit.retryAfterSec) },
      }
    );
  }

  const body = await readBoundedJson(req, 256_000);
  if (!body.ok) {
    return Response.json({ error: body.error }, { status: 400 });
  }
  const rawBody = body.data;

  const parsed = ScopeGuardRequestSchema.safeParse(rawBody);
  if (!parsed.success) {
    return Response.json(
      {
        error:
          'Invalid input. Provide a valid brief and clientMessage (2–8,000 characters).',
      },
      { status: 400 }
    );
  }

  try {
    const result = await runScopeGuardPipeline(
      parsed.data.brief,
      parsed.data.clientMessage
    );
    return Response.json(result, { status: 200 });
  } catch (err) {
    if (err instanceof MissingApiKeyError) {
      return Response.json(
        {
          error:
            'Server is missing GEMINI_API_KEY configuration. Please set GEMINI_API_KEY and try again.',
        },
        { status: 503 }
      );
    }

    if (err instanceof UpstreamLLMError) {
      console.error('[BriefReady /api/scope-guard] UpstreamLLMError:', err.message);
      return Response.json({ error: err.message }, { status: 502 });
    }

    const safeName = err instanceof Error ? err.name : 'UnknownError';
    console.error('[BriefReady /api/scope-guard] Unexpected error:', { name: safeName });
    return Response.json(
      { error: 'An unexpected error occurred while checking scope.' },
      { status: 500 }
    );
  }
}
