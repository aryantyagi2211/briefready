import { z } from 'zod';
import { checkRateLimit, getClientIp } from '@/lib/rateLimit';
import { BriefResultSchema } from '@/lib/schema';
import { createSession } from '@/lib/sessionStore';

const CreateSessionRequestSchema = z.object({
  brief: BriefResultSchema,
});

export async function POST(req: Request): Promise<Response> {
  const rateLimit = checkRateLimit(getClientIp(req));
  if (!rateLimit.allowed) {
    return Response.json(
      {
        error: 'Rate limit exceeded. Please wait before creating another link.',
        retryAfterSec: rateLimit.retryAfterSec,
      },
      {
        status: 429,
        headers: { 'Retry-After': String(rateLimit.retryAfterSec) },
      }
    );
  }

  let rawBody: unknown;
  try {
    rawBody = await req.json();
  } catch {
    return Response.json({ error: 'Invalid JSON request body.' }, { status: 400 });
  }

  const parsed = CreateSessionRequestSchema.safeParse(rawBody);
  if (!parsed.success) {
    return Response.json(
      { error: 'Invalid brief payload provided.' },
      { status: 400 }
    );
  }

  try {
    const session = await createSession(parsed.data.brief);
    return Response.json(
      {
        editId: session.editId,
        clientId: session.clientId,
        editPath: `/b/${session.editId}`,
        clientPath: `/c/${session.clientId}`,
        expiresAt: session.expiresAt,
      },
      { status: 201 }
    );
  } catch {
    return Response.json(
      { error: 'Unable to save session right now. Please try again.' },
      { status: 500 }
    );
  }
}
