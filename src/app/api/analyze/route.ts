import { z } from 'zod';
import { MissingApiKeyError, UpstreamLLMError } from '@/lib/llm';
import { runBriefPipeline } from '@/lib/pipeline';
import { checkRateLimit, getClientIp } from '@/lib/rateLimit';

const AnalyzeRequestSchema = z.object({
  requestText: z.string().trim().min(5).max(8000),
  workType: z
    .enum(['auto', 'website_app', 'design', 'content', 'general'])
    .optional()
    .default('auto'),
});

export async function POST(req: Request): Promise<Response> {
  // 1. Sliding-window rate limit check (12 req / 60s per IP)
  const ip = getClientIp(req);
  const rateLimit = checkRateLimit(ip);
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
  let rawBody: unknown;
  try {
    rawBody = await req.json();
  } catch {
    return Response.json(
      { error: 'Invalid JSON request body.' },
      { status: 400 }
    );
  }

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
