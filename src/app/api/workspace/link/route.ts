import { z } from 'zod';
import { checkRateLimitAsync, getClientIp } from '@/lib/rateLimit';
import { linkWorkspaceEditId, getWorkspaceByToken } from '@/lib/sessionStore';
import { getWorkspaceTokenFromCookie } from '@/lib/workspaceAuth';

const LinkRequestSchema = z.object({
  editId: z.string().regex(/^[a-f0-9]{32}$/),
});

export async function POST(req: Request): Promise<Response> {
  const rateLimit = await checkRateLimitAsync(getClientIp(req));
  if (!rateLimit.allowed) {
    return Response.json(
      { error: 'Rate limit exceeded. Please wait before trying again.' },
      {
        status: 429,
        headers: { 'Retry-After': String(rateLimit.retryAfterSec) },
      }
    );
  }

  const token = getWorkspaceTokenFromCookie(req.headers.get('cookie'));
  try {
    const account = await getWorkspaceByToken(token);
    if (!account) {
      return Response.json({ error: 'Connect a sync workspace first.' }, { status: 401 });
    }

    let rawBody: unknown;
    try {
      rawBody = await req.json();
    } catch {
      return Response.json({ error: 'Invalid JSON request body.' }, { status: 400 });
    }
    const parsed = LinkRequestSchema.safeParse(rawBody);
    if (!parsed.success) {
      return Response.json({ error: 'Invalid saved brief ID.' }, { status: 400 });
    }

    const result = await linkWorkspaceEditId(account.handleHash, parsed.data.editId);
    if (result === 'not_found') {
      return Response.json({ error: 'Saved brief not found.' }, { status: 404 });
    }
    if (result === 'owned_elsewhere') {
      return Response.json(
        { error: 'This brief is already linked to another workspace.' },
        { status: 409 }
      );
    }
    return Response.json({ linked: true, editId: parsed.data.editId });
  } catch {
    return Response.json(
      { error: 'Unable to link this brief right now.' },
      { status: 500 }
    );
  }
}
