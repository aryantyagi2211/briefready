import { RespondChangeOrderInputSchema } from '@/lib/changeOrder';
import { readBoundedJson } from '@/lib/http';
import { checkRateLimitAsync, getClientIp } from '@/lib/rateLimit';
import { isValidSessionId } from '@/lib/sessionSchema';
import { respondToChangeOrder } from '@/lib/sessionStore';

export async function POST(
  req: Request,
  context: { params: Promise<{ token: string }> }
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

  const { token } = await context.params;
  if (!isValidSessionId(token)) {
    return Response.json({ error: 'Change order not found.' }, { status: 404 });
  }

  const body = await readBoundedJson(req, 64_000);
  if (!body.ok) {
    return Response.json({ error: body.error }, { status: 400 });
  }

  const parsed = RespondChangeOrderInputSchema.safeParse(body.data);
  if (!parsed.success) {
    return Response.json(
      { error: 'Invalid response payload. Choose approved or declined.' },
      { status: 400 }
    );
  }

  try {
    const updated = await respondToChangeOrder(
      token,
      parsed.data.decision,
      parsed.data.clientNote
    );
    if (!updated) {
      return Response.json({ error: 'Change order not found.' }, { status: 404 });
    }
    return Response.json(updated, {
      status: 200,
      headers: { 'Cache-Control': 'no-store' },
    });
  } catch {
    return Response.json(
      { error: 'Unable to save your response right now.' },
      { status: 500 }
    );
  }
}
