import { z } from 'zod';
import { checkRateLimitAsync, getClientIp } from '@/lib/rateLimit';
import { BriefResultSchema } from '@/lib/schema';
import { isValidSessionId } from '@/lib/sessionSchema';
import { updateSessionBrief } from '@/lib/sessionStore';

const UpdateSessionRequestSchema = z.object({
  brief: BriefResultSchema,
});

export async function POST(
  req: Request,
  context: { params: Promise<{ editId: string }> }
): Promise<Response> {
  const rateLimit = await checkRateLimitAsync(getClientIp(req));
  if (!rateLimit.allowed) {
    return Response.json(
      {
        error: 'Rate limit exceeded. Please wait before saving again.',
        retryAfterSec: rateLimit.retryAfterSec,
      },
      {
        status: 429,
        headers: { 'Retry-After': String(rateLimit.retryAfterSec) },
      }
    );
  }

  const { editId } = await context.params;
  if (!isValidSessionId(editId)) {
    return Response.json({ error: 'Session not found.' }, { status: 404 });
  }

  let rawBody: unknown;
  try {
    rawBody = await req.json();
  } catch {
    return Response.json({ error: 'Invalid JSON request body.' }, { status: 400 });
  }

  const parsed = UpdateSessionRequestSchema.safeParse(rawBody);
  if (!parsed.success) {
    return Response.json(
      { error: 'Invalid brief payload provided.' },
      { status: 400 }
    );
  }

  try {
    const updated = await updateSessionBrief(editId, parsed.data.brief);
    if (!updated) {
      return Response.json({ error: 'Session not found.' }, { status: 404 });
    }
    return Response.json(updated, { status: 200 });
  } catch {
    return Response.json(
      { error: 'Unable to update session right now.' },
      { status: 500 }
    );
  }
}
