import { z } from 'zod';
import { checkRateLimitAsync, getClientIp } from '@/lib/rateLimit';
import { ClientAnswerInputSchema, isValidSessionId } from '@/lib/sessionSchema';
import { submitClientAnswers } from '@/lib/sessionStore';

const SubmitClientAnswersRequestSchema = z.object({
  answers: z.array(ClientAnswerInputSchema),
  confirm: z.boolean().default(false),
});

export async function POST(
  req: Request,
  context: { params: Promise<{ clientId: string }> }
): Promise<Response> {
  const rateLimit = await checkRateLimitAsync(getClientIp(req));
  if (!rateLimit.allowed) {
    return Response.json(
      {
        error: 'Rate limit exceeded. Please wait before submitting again.',
        retryAfterSec: rateLimit.retryAfterSec,
      },
      {
        status: 429,
        headers: { 'Retry-After': String(rateLimit.retryAfterSec) },
      }
    );
  }

  const { clientId } = await context.params;
  if (!isValidSessionId(clientId)) {
    return Response.json({ error: 'Brief link not found.' }, { status: 404 });
  }

  let rawBody: unknown;
  try {
    rawBody = await req.json();
  } catch {
    return Response.json({ error: 'Invalid JSON request body.' }, { status: 400 });
  }

  const parsed = SubmitClientAnswersRequestSchema.safeParse(rawBody);
  if (!parsed.success) {
    return Response.json(
      { error: 'Invalid answer payload provided.' },
      { status: 400 }
    );
  }

  try {
    const updated = await submitClientAnswers(
      clientId,
      parsed.data.answers,
      parsed.data.confirm
    );
    if (!updated) {
      return Response.json({ error: 'Brief link not found.' }, { status: 404 });
    }
    return Response.json(updated, { status: 200 });
  } catch {
    return Response.json(
      { error: 'Unable to save answers right now.' },
      { status: 500 }
    );
  }
}
