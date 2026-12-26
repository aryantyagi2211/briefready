import {
  AssistantRequestSchema,
  runAssistantPipeline,
} from '@/lib/assistant';
import { readBoundedJson } from '@/lib/http';
import { MissingApiKeyError, UpstreamLLMError } from '@/lib/llm';
import { checkRateLimitAsync, getClientIp } from '@/lib/rateLimit';

export async function POST(req: Request): Promise<Response> {
  const rateLimit = await checkRateLimitAsync(getClientIp(req));
  if (!rateLimit.allowed) {
    return Response.json(
      {
        error: 'Rate limit exceeded. Please wait before asking again.',
        retryAfterSec: rateLimit.retryAfterSec,
      },
      {
        status: 429,
        headers: { 'Retry-After': String(rateLimit.retryAfterSec) },
      }
    );
  }

  const body = await readBoundedJson(req, 128_000);
  if (!body.ok) {
    return Response.json({ error: body.error }, { status: 400 });
  }

  const parsed = AssistantRequestSchema.safeParse(body.data);
  if (!parsed.success) {
    return Response.json(
      {
        error:
          'Invalid input. Provide a non-empty question (1–1,000 characters) and optional chatText (up to 8,000 characters).',
      },
      { status: 400 }
    );
  }

  try {
    const result = await runAssistantPipeline(parsed.data);
    return Response.json(result, {
      status: 200,
      headers: { 'Cache-Control': 'no-store' },
    });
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
      console.error('[BriefReady /api/assistant] UpstreamLLMError:', err.message);
      return Response.json({ error: err.message }, { status: 502 });
    }

    const errObj =
      typeof err === 'object' && err !== null ? (err as { name?: unknown }) : null;
    const safeName = typeof errObj?.name === 'string' ? errObj.name : 'UnknownError';

    if (safeName === 'AbortError') {
      return Response.json(
        { error: 'Co-Pilot timed out waiting for the AI response. Please try again.' },
        { status: 504 }
      );
    }

    console.error('[BriefReady /api/assistant] Unexpected error:', { name: safeName });
    return Response.json(
      { error: 'An unexpected error occurred while answering your question.' },
      { status: 500 }
    );
  }
}
