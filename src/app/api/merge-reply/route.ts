import { z } from 'zod';
import { readBoundedJson } from '@/lib/http';
import { MissingApiKeyError, UpstreamLLMError } from '@/lib/llm';
import { runMergeReplyPipeline } from '@/lib/mergeReply';
import { checkRateLimitAsync, getClientIp } from '@/lib/rateLimit';
import { BriefResultSchema } from '@/lib/schema';

const MergeReplyRequestSchema = z.object({
  brief: BriefResultSchema,
  replyText: z.string().trim().min(2).max(8000),
});

export async function POST(req: Request): Promise<Response> {
  const rateLimit = await checkRateLimitAsync(getClientIp(req));
  if (!rateLimit.allowed) {
    return Response.json(
      {
        error: 'Rate limit exceeded. Please wait before trying again.',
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

  const parsed = MergeReplyRequestSchema.safeParse(rawBody);
  if (!parsed.success) {
    return Response.json(
      {
        error:
          'Invalid input. Provide a valid brief and replyText (2–8,000 characters).',
      },
      { status: 400 }
    );
  }

  try {
    const result = await runMergeReplyPipeline(
      parsed.data.brief,
      parsed.data.replyText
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
      console.error('[BriefReady /api/merge-reply] UpstreamLLMError:', err.message);
      return Response.json({ error: err.message }, { status: 502 });
    }

    const safeName = err instanceof Error ? err.name : 'UnknownError';
    console.error('[BriefReady /api/merge-reply] Unexpected error:', { name: safeName });
    return Response.json(
      { error: 'An unexpected error occurred while merging the client reply.' },
      { status: 500 }
    );
  }
}
