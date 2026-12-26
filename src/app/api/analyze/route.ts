import { z } from 'zod';
import { readBoundedJson } from '@/lib/http';
import { MissingApiKeyError, UpstreamLLMError } from '@/lib/llm';
import { runBriefPipeline } from '@/lib/pipeline';
import { checkRateLimitAsync, getClientIp } from '@/lib/rateLimit';

const AnalyzeRequestSchema = z.object({
  requestText: z.string().trim().min(5).max(8000),
  workType: z
    .enum(['auto', 'website_app', 'design', 'content', 'general'])
    .optional()
    .default('auto'),
});

export async function POST(req: Request): Promise<Response> {
  // 1. Distributed sliding-window rate limit check (12 req / 60s per IP)
  const ip = getClientIp(req);
  const rateLimit = await checkRateLimitAsync(ip);
  if (!rateLimit.allowed) {
    return Response.json(
      {
        error: 'Rate limit exceeded. Please wait before submitting another request.',
        retryAfterSec: rateLimit.retryAfterSec,
      },
      {
        status: 429,
        headers: {
          'Retry-After': String(rateLimit.retryAfterSec),
        },
      }
    );
  }

  // 2. Parse and validate JSON request body
  const body = await readBoundedJson(req, 128_000);
  if (!body.ok) {
    return Response.json({ error: body.error }, { status: 400 });
  }
  const rawBody = body.data;

  const parsed = AnalyzeRequestSchema.safeParse(rawBody);
  if (!parsed.success) {
    return Response.json(
      {
        error:
          'Invalid request input. Provide requestText (5–8000 characters) and an optional valid workType.',
      },
      { status: 400 }
    );
  }

  // 3. Execute deterministic BriefReady pipeline
  try {
    const result = await runBriefPipeline(
      parsed.data.requestText,
      parsed.data.workType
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
      console.error('[BriefReady /api/analyze] UpstreamLLMError:', err.message);
      return Response.json({ error: err.message }, { status: 502 });
    }

    const safeName = err instanceof Error ? err.name : 'UnknownError';
    console.error('[BriefReady /api/analyze] Unexpected error:', { name: safeName });
    return Response.json(
      { error: 'An unexpected error occurred while analyzing the request.' },
      { status: 500 }
    );
  }
}
