import { checkRateLimitAsync, getClientIp } from '@/lib/rateLimit';
import { isValidSessionId } from '@/lib/sessionSchema';
import { deleteSessionByEditId } from '@/lib/sessionStore';

export async function POST(
  req: Request,
  context: { params: Promise<{ editId: string }> }
): Promise<Response> {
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

  const { editId } = await context.params;
  if (!isValidSessionId(editId)) {
    return Response.json({ error: 'Session not found.' }, { status: 404 });
  }

  try {
    await deleteSessionByEditId(editId);
    return Response.json({ deleted: true }, { status: 200 });
  } catch {
    return Response.json(
      { error: 'Unable to delete session right now.' },
      { status: 500 }
    );
  }
}
